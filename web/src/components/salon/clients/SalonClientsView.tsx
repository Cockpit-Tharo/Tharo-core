'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import { AnimatePresence, motion, MotionConfig, useDragControls } from 'framer-motion';
import { Tenant } from '@/types';
import { SalonClient, SalonClientTreatment } from '@/types/salon';
import { apiClient } from '@/lib/api';
import {
  ALL_SALON_SERVICES,
  SALON_STYLISTS,
} from '@/components/salon/schedule/SalonScheduleView';
import {
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  CalendarPlus,
  CheckCircle2,
  ChevronRight,
  Edit2,
  History,
  LayoutGrid,
  List,
  Mail,
  MessageSquare,
  Phone,
  Plus,
  RotateCw,
  Search,
  ShieldAlert,
  Trash2,
  Users,
  X,
} from 'lucide-react';

interface SalonClientsViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: (phone?: string) => void;
  onNavigateToSchedule?: () => void;
  onBack?: () => void;
}

type ViewMode = 'grid' | 'list';
type PanelMode = 'details' | 'form' | null;
type SortField = 'lastVisit' | 'totalSpent' | 'totalVisits' | 'loyaltyPoints' | 'name' | 'alerts';
type SortDirection = 'asc' | 'desc';

const INSPECTOR_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 36,
  mass: 0.85,
} as const;

const SEGMENT_FILTERS: Array<'All' | SalonClient['segment']> = [
  'All',
  'VIP',
  'Regular',
  'At-Risk',
  'New',
];

const SORT_OPTIONS: Array<{ value: SortField; label: string }> = [
  { value: 'lastVisit', label: 'Recent Visit' },
  { value: 'totalSpent', label: 'Lifetime Spend' },
  { value: 'totalVisits', label: 'Total Visits' },
  { value: 'loyaltyPoints', label: 'Loyalty Points' },
  { value: 'name', label: 'Name (A–Z)' },
  { value: 'alerts', label: 'Allergy Alerts First' },
];

const SERVICE_CATEGORIES = Array.from(new Set(ALL_SALON_SERVICES.map((s) => s.category)));

function formatShortDate(dateValue?: string): string {
  if (!dateValue) return 'No visits yet';
  const parsed = new Date(dateValue);
  if (Number.isNaN(parsed.getTime())) return 'No visits yet';
  return parsed.toLocaleDateString('en-IN', {
    day: 'numeric',
    month: 'short',
    year: 'numeric',
  });
}

function getSegmentTextClass(segment: SalonClient['segment']): string {
  if (segment === 'At-Risk' || segment === 'Inactive') {
    return 'text-rose-700 dark:text-rose-400 font-medium';
  }
  if (segment === 'VIP') {
    return 'text-teal-700 dark:text-teal-400 font-medium';
  }
  return 'text-slate-500 dark:text-zinc-400 font-medium';
}

function getSegmentDisplayLabel(segment: SalonClient['segment']): string {
  if (segment === 'At-Risk') return 'Follow-Up Due';
  return segment;
}

export const SalonClientsView: React.FC<SalonClientsViewProps> = ({
  tenant,
  onNavigateToChats,
  onNavigateToSchedule,
  onBack,
}) => {
  const [clients, setClients] = useState<SalonClient[]>([]);
  const [selectedSegment, setSelectedSegment] = useState<string>('All');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<ViewMode>('grid');
  const [sortField, setSortField] = useState<SortField>('lastVisit');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Unified single inspector / sheet state (never stacked)
  const [panelMode, setPanelMode] = useState<PanelMode>(null);
  const [selectedClient, setSelectedClient] = useState<SalonClient | null>(null);
  const [editingClient, setEditingClient] = useState<SalonClient | null>(null);
  const [confirmingDeleteId, setConfirmingDeleteId] = useState<string | null>(null);
  const [isTreatmentComposerOpen, setIsTreatmentComposerOpen] = useState<boolean>(false);

  const [formError, setFormError] = useState<string>('');
  const [toastMessage, setToastMessage] = useState<string | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const treatmentSectionRef = useRef<HTMLDivElement | null>(null);

  const sheetDragControls = useDragControls();

  // Treatment logger state
  const defaultService = ALL_SALON_SERVICES[0];
  const [selectedPresetServiceId, setSelectedPresetServiceId] = useState<string>(
    defaultService?.id || ''
  );
  const [treatmentForm, setTreatmentForm] = useState({
    serviceName: defaultService?.name || '',
    stylistName: defaultService?.recommendedStylist || SALON_STYLISTS[0]?.name || 'Simran K.',
    price: defaultService?.price || 1500,
    colorFormula: '',
    notes: '',
  });

  // Client Add / Edit form state (every field bound cleanly to UI)
  const [formData, setFormData] = useState({
    name: '',
    phone: '+91 ',
    email: '',
    gender: 'female' as 'female' | 'male' | 'other',
    segment: 'New' as SalonClient['segment'],
    membershipTier: 'None' as SalonClient['membershipTier'],
    preferredStylist: '',
    colorFormulaNotes: '',
    patchTestAlert: '',
    generalNotes: '',
    tagsInput: '',
  });

  const showToast = (message: string) => {
    setToastMessage(message);
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 2800);
  };

  useEffect(() => {
    return () => {
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, []);

  const fetchClients = async () => {
    setIsLoading(true);
    try {
      const res = await apiClient<{ clients: SalonClient[] }>('/api/salon/clients');
      if (res && Array.isArray(res.clients)) {
        setClients(res.clients);
        setSelectedClient((prev) =>
          prev ? res.clients.find((c) => c._id === prev._id) || prev : null
        );
      }
    } catch {
      // Fallback gracefully when offline
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    let active = true;
    (async () => {
      try {
        const res = await apiClient<{ clients: SalonClient[] }>('/api/salon/clients');
        if (!active) return;
        if (res && Array.isArray(res.clients)) {
          setClients(res.clients);
          setSelectedClient((prev) =>
            prev ? res.clients.find((c) => c._id === prev._id) || prev : null
          );
        }
      } catch {
        // Fallback gracefully when offline
      }
    })();
    return () => {
      active = false;
    };
  }, []);

  const closeInspector = () => {
    setPanelMode(null);
    setConfirmingDeleteId(null);
    setFormError('');
    setIsTreatmentComposerOpen(false);
  };

  // Close active panel or cancel two-step delete on Escape
  useEffect(() => {
    if (!panelMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (confirmingDeleteId) {
        setConfirmingDeleteId(null);
      } else {
        closeInspector();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [panelMode, confirmingDeleteId]);

  const handleSelectClient = (client: SalonClient) => {
    // Toggle closed when re-clicking the currently inspected client in details mode
    if (panelMode === 'details' && selectedClient?._id === client._id) {
      closeInspector();
      return;
    }
    setSelectedClient(client);
    setEditingClient(null);
    setConfirmingDeleteId(null);
    setIsTreatmentComposerOpen(false);
    setFormError('');
    setTreatmentForm((prev) => ({
      ...prev,
      stylistName: client.preferredStylist || prev.stylistName,
      colorFormula: client.colorFormulaNotes || '',
      notes: '',
    }));
    setPanelMode('details');
  };

  const handleOpenAdd = () => {
    if (panelMode === 'form' && !editingClient) {
      closeInspector();
      return;
    }
    setEditingClient(null);
    setConfirmingDeleteId(null);
    setFormError('');
    setFormData({
      name: '',
      phone: '+91 ',
      email: '',
      gender: 'female',
      segment: 'New',
      membershipTier: 'None',
      preferredStylist: '',
      colorFormulaNotes: '',
      patchTestAlert: '',
      generalNotes: '',
      tagsInput: '',
    });
    setPanelMode('form');
  };

  const handleOpenEdit = (client: SalonClient) => {
    setSelectedClient(client);
    setEditingClient(client);
    setConfirmingDeleteId(null);
    setFormError('');
    setFormData({
      name: client.name,
      phone: client.phone,
      email: client.email || '',
      gender: client.gender || 'female',
      segment: client.segment,
      membershipTier: client.membershipTier,
      preferredStylist: client.preferredStylist || '',
      colorFormulaNotes: client.colorFormulaNotes || '',
      patchTestAlert: client.patchTestAlert || '',
      generalNotes: client.generalNotes || '',
      tagsInput: (client.tags || []).join(', '),
    });
    setPanelMode('form');
  };

  const handleSaveClient = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanName = formData.name.trim();
    const cleanPhone = formData.phone.trim();
    if (!cleanName) {
      setFormError('Client name is required');
      return;
    }
    if (cleanPhone.replace(/\D/g, '').length < 7) {
      setFormError('Enter a valid phone number');
      return;
    }

    setFormError('');
    setIsSaving(true);

    const parsedTags = formData.tagsInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    const payload = {
      name: cleanName,
      phone: cleanPhone,
      email: formData.email.trim() || undefined,
      gender: formData.gender,
      segment: formData.segment,
      membershipTier: formData.membershipTier,
      preferredStylist: formData.preferredStylist.trim() || undefined,
      colorFormulaNotes: formData.colorFormulaNotes.trim() || undefined,
      patchTestAlert: formData.patchTestAlert.trim() || undefined,
      generalNotes: formData.generalNotes.trim() || undefined,
      tags: parsedTags,
    };

    try {
      if (editingClient) {
        const updatedClient: SalonClient = {
          ...editingClient,
          ...payload,
          updatedAt: new Date().toISOString(),
        };

        try {
          const res = await apiClient<{ client?: SalonClient }>(
            `/api/salon/clients/${editingClient._id}`,
            {
              method: 'PUT',
              body: JSON.stringify(payload),
            }
          );
          const merged = res?.client ? { ...updatedClient, ...res.client } : updatedClient;
          setClients((prev) => prev.map((c) => (c._id === editingClient._id ? merged : c)));
          setSelectedClient(merged);
        } catch {
          setClients((prev) =>
            prev.map((c) => (c._id === editingClient._id ? updatedClient : c))
          );
          setSelectedClient(updatedClient);
        }

        setEditingClient(null);
        setPanelMode('details');
        showToast(`${cleanName} updated`);
      } else {
        const tempId = `cli-${Date.now()}`;
        const localClient: SalonClient = {
          _id: tempId,
          tenantId: tenant?.id || 'salon-1',
          ...payload,
          loyaltyPoints: 0,
          walletBalance: 0,
          totalVisits: 0,
          totalSpent: 0,
          packages: [],
          treatmentHistory: [],
        };

        try {
          const res = await apiClient<{ client?: SalonClient }>('/api/salon/clients', {
            method: 'POST',
            body: JSON.stringify(payload),
          });
          const created = res?.client || localClient;
          setClients((prev) => [created, ...prev]);
          setSelectedClient(created);
        } catch {
          setClients((prev) => [localClient, ...prev]);
          setSelectedClient(localClient);
        }

        setPanelMode('details');
        showToast(`${cleanName} added to CRM`);
      }
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDeleteClient = async (client: SalonClient) => {
    setClients((prev) => prev.filter((c) => c._id !== client._id));
    setSelectedClient(null);
    setEditingClient(null);
    setConfirmingDeleteId(null);
    setPanelMode(null);
    showToast(`${client.name} removed`);

    try {
      await apiClient(`/api/salon/clients/${client._id}`, {
        method: 'DELETE',
      });
    } catch {
      // Removed optimistically
    }
  };

  const handlePresetServiceChange = (serviceId: string) => {
    setSelectedPresetServiceId(serviceId);
    const found = ALL_SALON_SERVICES.find((s) => s.id === serviceId);
    if (found) {
      setTreatmentForm((prev) => ({
        ...prev,
        serviceName: found.name,
        price: found.price,
        stylistName: prev.stylistName || found.recommendedStylist,
      }));
    }
  };

  const handleAddTreatment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedClient || !treatmentForm.serviceName.trim()) return;

    const priceNum = Number(treatmentForm.price) || 0;
    const newTreatment: SalonClientTreatment = {
      date: new Date().toISOString(),
      serviceName: treatmentForm.serviceName.trim(),
      stylistName: treatmentForm.stylistName.trim() || 'Simran K.',
      price: priceNum,
      colorFormula: treatmentForm.colorFormula.trim() || undefined,
      notes: treatmentForm.notes.trim() || undefined,
    };

    const earnedPoints = Math.max(0, Math.floor(priceNum / 10));
    const updatedClient: SalonClient = {
      ...selectedClient,
      totalVisits: (selectedClient.totalVisits || 0) + 1,
      totalSpent: (selectedClient.totalSpent || 0) + priceNum,
      loyaltyPoints: (selectedClient.loyaltyPoints || 0) + earnedPoints,
      lastVisit: newTreatment.date,
      colorFormulaNotes: newTreatment.colorFormula || selectedClient.colorFormulaNotes,
      treatmentHistory: [newTreatment, ...(selectedClient.treatmentHistory || [])],
    };

    setClients((prev) =>
      prev.map((c) => (c._id === selectedClient._id ? updatedClient : c))
    );
    setSelectedClient(updatedClient);
    setIsTreatmentComposerOpen(false);
    setTreatmentForm((prev) => ({
      ...prev,
      colorFormula: '',
      notes: '',
    }));
    showToast(`Recorded ${newTreatment.serviceName}`);

    try {
      await apiClient(`/api/salon/clients/${selectedClient._id}/treatment`, {
        method: 'POST',
        body: JSON.stringify(newTreatment),
      });
    } catch {
      // Updated optimistically
    }
  };

  const handleSortColumn = (field: SortField) => {
    if (sortField === field) {
      setSortDirection((prev) => (prev === 'asc' ? 'desc' : 'asc'));
    } else {
      setSortField(field);
      setSortDirection(field === 'name' ? 'asc' : 'desc');
    }
  };

  // Real computed metrics across all clients
  const summaryStats = useMemo(() => {
    const totalClients = clients.length;
    const totalVisitsAll = clients.reduce((sum, c) => sum + (c.totalVisits || 0), 0);
    const totalRevenueAll = clients.reduce((sum, c) => sum + (c.totalSpent || 0), 0);
    const vipAndTierCount = clients.filter(
      (c) => c.segment === 'VIP' || c.membershipTier === 'Platinum' || c.membershipTier === 'Gold'
    ).length;
    const followUpDueCount = clients.filter(
      (c) => c.segment === 'At-Risk' || c.segment === 'Inactive'
    ).length;
    const activePackages = clients.flatMap((c) =>
      (c.packages || []).filter((p) => p.isActive && p.remainingSessions > 0)
    );
    const activePackagePasses = activePackages.length;
    const remainingPackageSessions = activePackages.reduce(
      (sum, p) => sum + (p.remainingSessions || 0),
      0
    );

    return {
      totalClients,
      totalVisitsAll,
      totalRevenueAll,
      vipAndTierCount,
      followUpDueCount,
      activePackagePasses,
      remainingPackageSessions,
    };
  }, [clients]);

  // Filter + sort clients
  const visibleClients = useMemo(() => {
    const query = searchQuery.trim().toLowerCase();
    const filtered = clients.filter((c) => {
      const matchesSegment =
        selectedSegment === 'All' ||
        (selectedSegment === 'At-Risk'
          ? c.segment === 'At-Risk' || c.segment === 'Inactive'
          : c.segment === selectedSegment);

      if (!matchesSegment) return false;
      if (!query) return true;

      return (
        c.name.toLowerCase().includes(query) ||
        c.phone.toLowerCase().includes(query) ||
        (c.email && c.email.toLowerCase().includes(query)) ||
        (c.preferredStylist && c.preferredStylist.toLowerCase().includes(query)) ||
        (c.colorFormulaNotes && c.colorFormulaNotes.toLowerCase().includes(query)) ||
        (c.patchTestAlert && c.patchTestAlert.toLowerCase().includes(query)) ||
        (c.tags && c.tags.some((t) => t.toLowerCase().includes(query)))
      );
    });

    const directionFactor = sortDirection === 'asc' ? 1 : -1;
    return [...filtered].sort((a, b) => {
      if (sortField === 'name') {
        return a.name.localeCompare(b.name) * directionFactor;
      }
      if (sortField === 'totalSpent') {
        return ((a.totalSpent || 0) - (b.totalSpent || 0)) * directionFactor;
      }
      if (sortField === 'totalVisits') {
        return ((a.totalVisits || 0) - (b.totalVisits || 0)) * directionFactor;
      }
      if (sortField === 'loyaltyPoints') {
        return ((a.loyaltyPoints || 0) - (b.loyaltyPoints || 0)) * directionFactor;
      }
      if (sortField === 'alerts') {
        const aHas = a.patchTestAlert ? 1 : 0;
        const bHas = b.patchTestAlert ? 1 : 0;
        if (aHas !== bHas) return (aHas - bHas) * directionFactor;
      }
      const aTime = a.lastVisit ? new Date(a.lastVisit).getTime() : 0;
      const bTime = b.lastVisit ? new Date(b.lastVisit).getTime() : 0;
      return (aTime - bTime) * directionFactor;
    });
  }, [clients, selectedSegment, searchQuery, sortField, sortDirection]);

  const isAnyPanelOpen = panelMode !== null;

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 dark:text-zinc-500" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3 h-3 text-teal-600 dark:text-teal-400" />
    ) : (
      <ArrowDown className="w-3 h-3 text-teal-600 dark:text-teal-400" />
    );
  };

  // Single unified inspector / sheet body renderer
  const renderInspectorContent = () => {
    if (panelMode === 'form') {
      return (
        <form
          onSubmit={handleSaveClient}
          className="flex flex-col flex-1 min-h-0 overflow-hidden"
        >
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {editingClient && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingClient(null);
                    setPanelMode('details');
                  }}
                  title="Back to profile"
                  className="p-1.5 -ml-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                  {editingClient ? 'Edit Client Profile' : 'New Client Profile'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
                  {editingClient
                    ? `Updating ${editingClient.name}`
                    : 'Contact, preferences, and safety notes'}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={closeInspector}
              aria-label="Close panel"
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Form Fields */}
          <div className="flex-1 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-3.5">
            {formError && (
              <div className="px-3 py-2 rounded-xl border border-rose-200 dark:border-rose-900/60 bg-rose-50/70 dark:bg-rose-950/30 text-xs text-rose-700 dark:text-rose-300">
                {formError}
              </div>
            )}

            <div className="space-y-3">
              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Client Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Kavita Sundaram"
                  value={formData.name}
                  onChange={(e) => setFormData((p) => ({ ...p, name: e.target.value }))}
                  className="w-full min-h-[40px] md:min-h-[34px] px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                />
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    WhatsApp Phone *
                  </label>
                  <input
                    type="tel"
                    required
                    placeholder="+91 98201 11223"
                    value={formData.phone}
                    onChange={(e) => setFormData((p) => ({ ...p, phone: e.target.value }))}
                    className="w-full min-h-[40px] md:min-h-[34px] px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-teal-600"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Email Address
                  </label>
                  <input
                    type="email"
                    placeholder="client@example.com"
                    value={formData.email}
                    onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                    className="w-full min-h-[40px] md:min-h-[34px] px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  />
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Segment
                  </label>
                  <SalonSelect
                    value={formData.segment}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        segment: e.target.value as SalonClient['segment'],
                      }))
                    }
                    className="w-full min-h-[40px] md:min-h-[34px] px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  >
                    <option value="New">New</option>
                    <option value="Regular">Regular</option>
                    <option value="VIP">VIP</option>
                    <option value="At-Risk">Follow-Up Due (At-Risk)</option>
                    <option value="Inactive">Inactive</option>
                  </SalonSelect>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Membership Tier
                  </label>
                  <SalonSelect
                    value={formData.membershipTier}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        membershipTier: e.target.value as SalonClient['membershipTier'],
                      }))
                    }
                    className="w-full min-h-[40px] md:min-h-[34px] px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  >
                    <option value="None">None</option>
                    <option value="Silver">Silver</option>
                    <option value="Gold">Gold</option>
                    <option value="Platinum">Platinum</option>
                  </SalonSelect>
                </div>
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Gender
                  </label>
                  <SalonSelect
                    value={formData.gender}
                    onChange={(e) =>
                      setFormData((p) => ({
                        ...p,
                        gender: e.target.value as 'female' | 'male' | 'other',
                      }))
                    }
                    className="w-full min-h-[40px] md:min-h-[34px] px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  >
                    <option value="female">Female</option>
                    <option value="male">Male</option>
                    <option value="other">Other</option>
                  </SalonSelect>
                </div>

                <div>
                  <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                    Preferred Stylist
                  </label>
                  <SalonSelect
                    value={formData.preferredStylist}
                    onChange={(e) =>
                      setFormData((p) => ({ ...p, preferredStylist: e.target.value }))
                    }
                    className="w-full min-h-[40px] md:min-h-[34px] px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                  >
                    <option value="">No Preference</option>
                    {SALON_STYLISTS.map((stylist) => (
                      <option key={stylist.name} value={stylist.name}>
                        {stylist.name}
                      </option>
                    ))}
                  </SalonSelect>
                </div>
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Scalp &amp; Allergy Alert
                </label>
                <input
                  type="text"
                  placeholder="e.g. Sensitive to ammonia fumes"
                  value={formData.patchTestAlert}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, patchTestAlert: e.target.value }))
                  }
                  className="w-full min-h-[40px] md:min-h-[34px] px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Color Formula Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. L'Oréal Majirel 7.1 + 20 Vol root touchup"
                  value={formData.colorFormulaNotes}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, colorFormulaNotes: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Client Notes
                </label>
                <textarea
                  rows={2}
                  placeholder="Beverage preference, quiet chair request, consultation details"
                  value={formData.generalNotes}
                  onChange={(e) =>
                    setFormData((p) => ({ ...p, generalNotes: e.target.value }))
                  }
                  className="w-full px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                />
              </div>

              <div>
                <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                  Profile Keywords (Comma Separated)
                </label>
                <input
                  type="text"
                  placeholder="e.g. Prepaid Package, Keratin Care"
                  value={formData.tagsInput}
                  onChange={(e) => setFormData((p) => ({ ...p, tagsInput: e.target.value }))}
                  className="w-full min-h-[40px] md:min-h-[34px] px-3 py-2 text-[15px] md:text-xs rounded-xl bg-slate-50/80 dark:bg-white/[0.04] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                />
              </div>
            </div>
          </div>

          {/* Sticky Footer */}
          <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-end gap-2 shrink-0 bg-white/80 dark:bg-[#14151a]/80">
            <button
              type="button"
              onClick={() => {
                if (editingClient) {
                  setEditingClient(null);
                  setPanelMode('details');
                } else {
                  closeInspector();
                }
              }}
              className="px-3.5 py-2 rounded-xl text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={isSaving}
              className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 disabled:opacity-60 text-white text-xs font-semibold transition cursor-pointer"
            >
              {isSaving
                ? 'Saving...'
                : editingClient
                  ? 'Save Changes'
                  : 'Create Client'}
            </button>
          </div>
        </form>
      );
    }

    if (panelMode === 'details' && selectedClient) {
      const activePackages = (selectedClient.packages || []).filter(
        (p) => p.isActive && p.remainingSessions > 0
      );
      const history = selectedClient.treatmentHistory || [];

      return (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-slate-200/80 dark:border-white/10 flex items-start justify-between gap-2 shrink-0">
            <div className="min-w-0">
              <div className="flex items-center gap-2 flex-wrap">
                <h2 className="text-base font-semibold text-slate-900 dark:text-white truncate">
                  {selectedClient.name}
                </h2>
                <span className={`text-xs ${getSegmentTextClass(selectedClient.segment)}`}>
                  {getSegmentDisplayLabel(selectedClient.segment)}
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 truncate">
                {selectedClient.membershipTier !== 'None'
                  ? `${selectedClient.membershipTier} Tier`
                  : 'Standard Member'}
                {selectedClient.preferredStylist
                  ? ` · Stylist ${selectedClient.preferredStylist}`
                  : ''}
              </p>
            </div>

            <div className="flex items-center gap-1 shrink-0">
              <button
                type="button"
                onClick={() => handleOpenEdit(selectedClient)}
                title="Edit client profile"
                className="p-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <Edit2 className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={closeInspector}
                aria-label="Close dossier"
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          </div>

          {/* Scrollable Dossier Body */}
          <div className="flex-1 overflow-y-auto overscroll-contain scrollbar-none p-4 space-y-4">
            {/* Direct Contact Links */}
            <div className="flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-slate-600 dark:text-zinc-300">
              <a
                href={`tel:${selectedClient.phone.replace(/\s+/g, '')}`}
                className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white tabular-nums transition"
              >
                <Phone className="w-3.5 h-3.5 text-slate-400" />
                <span>{selectedClient.phone}</span>
              </a>
              {selectedClient.email && (
                <a
                  href={`mailto:${selectedClient.email}`}
                  className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white transition truncate"
                >
                  <Mail className="w-3.5 h-3.5 text-slate-400" />
                  <span className="truncate">{selectedClient.email}</span>
                </a>
              )}
            </div>

            {/* Quick Workflow Actions */}
            <div className="grid grid-cols-2 gap-2">
              {onNavigateToSchedule ? (
                <button
                  type="button"
                  onClick={onNavigateToSchedule}
                  className="min-h-[38px] md:min-h-[34px] px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <CalendarPlus className="w-3.5 h-3.5" />
                  <span>Book Appointment</span>
                </button>
              ) : (
                <button
                  type="button"
                  onClick={() => {
                    setIsTreatmentComposerOpen(true);
                    treatmentSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                  }}
                  className="min-h-[38px] md:min-h-[34px] px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Log Visit</span>
                </button>
              )}

              {onNavigateToChats && (
                <button
                  type="button"
                  onClick={() => onNavigateToChats(selectedClient.phone)}
                  className="min-h-[38px] md:min-h-[34px] px-3 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/10 text-slate-700 dark:text-zinc-200 text-xs font-medium flex items-center justify-center gap-1.5 transition cursor-pointer"
                >
                  <MessageSquare className="w-3.5 h-3.5" />
                  <span>Send WhatsApp</span>
                </button>
              )}
            </div>

            {/* 4 Key Client Figures (Monochrome tabular metrics) */}
            <div className="grid grid-cols-2 gap-2">
              <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Total Visits</div>
                <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {selectedClient.totalVisits || 0}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Lifetime Spend</div>
                <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  ₹{(selectedClient.totalSpent || 0).toLocaleString('en-IN')}
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Loyalty Points</div>
                <div className="text-base font-semibold text-slate-900 dark:text-white tabular-nums mt-0.5">
                  {(selectedClient.loyaltyPoints || 0).toLocaleString('en-IN')} pts
                </div>
              </div>
              <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10">
                <div className="text-[11px] text-slate-500 dark:text-zinc-400">Last Visit</div>
                <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                  {formatShortDate(selectedClient.lastVisit)}
                </div>
              </div>
            </div>

            {/* Technical & Safety Dossier */}
            {(selectedClient.patchTestAlert ||
              selectedClient.colorFormulaNotes ||
              selectedClient.generalNotes ||
              (selectedClient.tags && selectedClient.tags.length > 0)) && (
              <div className="space-y-2.5">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                  Clinical &amp; Styling Profile
                </h3>

                {selectedClient.patchTestAlert && (
                  <div className="p-2.5 rounded-xl border-l-2 border-amber-500 bg-slate-50 dark:bg-white/[0.04] flex items-start gap-2">
                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
                    <div className="min-w-0">
                      <div className="text-[11px] font-semibold text-slate-800 dark:text-zinc-200">
                        Scalp &amp; Allergy Alert
                      </div>
                      <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed mt-0.5">
                        {selectedClient.patchTestAlert}
                      </p>
                    </div>
                  </div>
                )}

                {selectedClient.colorFormulaNotes && (
                  <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      Color Formula Recipe
                    </div>
                    <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed mt-0.5">
                      {selectedClient.colorFormulaNotes}
                    </p>
                  </div>
                )}

                {selectedClient.generalNotes && (
                  <div className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10">
                    <div className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      Consultation Notes
                    </div>
                    <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed mt-0.5">
                      {selectedClient.generalNotes}
                    </p>
                  </div>
                )}

                {selectedClient.tags && selectedClient.tags.length > 0 && (
                  <div className="text-xs text-slate-500 dark:text-zinc-400">
                    <span className="font-medium text-slate-700 dark:text-zinc-300">Focus: </span>
                    {selectedClient.tags.map((t) => t.replace(/^#/, '')).join(' · ')}
                  </div>
                )}
              </div>
            )}

            {/* Active Prepaid Packages */}
            {activePackages.length > 0 && (
              <div className="space-y-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                  Active Packages
                </h3>
                {activePackages.map((pkg) => {
                  const pct = Math.min(
                    100,
                    Math.max(
                      0,
                      Math.round((pkg.remainingSessions / Math.max(1, pkg.totalSessions)) * 100)
                    )
                  );
                  return (
                    <div
                      key={pkg._id}
                      className="p-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-800 dark:text-white truncate">
                          {pkg.name}
                        </span>
                        <span className="text-slate-600 dark:text-zinc-300 tabular-nums shrink-0">
                          {pkg.remainingSessions}/{pkg.totalSessions} left
                        </span>
                      </div>
                      <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                        <div
                          className="h-full bg-teal-600 dark:bg-teal-500 rounded-full"
                          style={{ width: `${pct}%` }}
                        />
                      </div>
                      {pkg.expiryDate && (
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Expires {formatShortDate(pkg.expiryDate)}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}

            {/* Quick Treatment / Visit Logger */}
            <div ref={treatmentSectionRef} className="space-y-2">
              <div className="flex items-center justify-between gap-2">
                <h3 className="text-xs font-semibold text-slate-800 dark:text-zinc-200">
                  Treatment History
                </h3>
                <button
                  type="button"
                  onClick={() => setIsTreatmentComposerOpen((p) => !p)}
                  className="text-xs font-medium text-teal-700 dark:text-teal-400 hover:underline cursor-pointer"
                >
                  {isTreatmentComposerOpen ? 'Close Form' : '+ Record Visit'}
                </button>
              </div>

              <AnimatePresence initial={false}>
                {isTreatmentComposerOpen && (
                  <motion.form
                    initial={{ opacity: 0, height: 0 }}
                    animate={{ opacity: 1, height: 'auto' }}
                    exit={{ opacity: 0, height: 0 }}
                    transition={{ duration: 0.18 }}
                    onSubmit={handleAddTreatment}
                    className="overflow-hidden"
                  >
                    <div className="p-3 rounded-xl bg-slate-50 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 space-y-2.5 mb-2">
                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                          Service Preset
                        </label>
                        <SalonSelect
                          value={selectedPresetServiceId}
                          onChange={(e) => handlePresetServiceChange(e.target.value)}
                          className="w-full min-h-[38px] md:min-h-[32px] px-2.5 py-1.5 text-[15px] md:text-xs rounded-lg bg-white dark:bg-[#181920] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                        >
                          {SERVICE_CATEGORIES.map((group) => (
                            <optgroup key={group} label={group}>
                              {ALL_SALON_SERVICES.filter((s) => s.category === group).map((s) => (
                                <option key={s.id} value={s.id}>
                                  {s.name} (₹{s.price})
                                </option>
                              ))}
                            </optgroup>
                          ))}
                        </SalonSelect>
                      </div>

                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                            Service Performed
                          </label>
                          <input
                            type="text"
                            required
                            value={treatmentForm.serviceName}
                            onChange={(e) =>
                              setTreatmentForm((p) => ({ ...p, serviceName: e.target.value }))
                            }
                            className="w-full min-h-[38px] md:min-h-[32px] px-2.5 py-1.5 text-[15px] md:text-xs rounded-lg bg-white dark:bg-[#181920] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                          />
                        </div>
                        <div>
                          <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                            Bill Amount (₹)
                          </label>
                          <input
                            type="number"
                            min={0}
                            required
                            value={treatmentForm.price}
                            onChange={(e) =>
                              setTreatmentForm((p) => ({
                                ...p,
                                price: Number(e.target.value) || 0,
                              }))
                            }
                            className="w-full min-h-[38px] md:min-h-[32px] px-2.5 py-1.5 text-[15px] md:text-xs rounded-lg bg-white dark:bg-[#181920] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:border-teal-600"
                          />
                        </div>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                          Stylist
                        </label>
                        <SalonSelect
                          value={treatmentForm.stylistName}
                          onChange={(e) =>
                            setTreatmentForm((p) => ({ ...p, stylistName: e.target.value }))
                          }
                          className="w-full min-h-[38px] md:min-h-[32px] px-2.5 py-1.5 text-[15px] md:text-xs rounded-lg bg-white dark:bg-[#181920] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                        >
                          {SALON_STYLISTS.map((stylist) => (
                            <option key={stylist.name} value={stylist.name}>
                              {stylist.name}
                            </option>
                          ))}
                        </SalonSelect>
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                          Color Formula Used (Optional)
                        </label>
                        <input
                          type="text"
                          placeholder="e.g. Majirel 7.1 + 20 Vol"
                          value={treatmentForm.colorFormula}
                          onChange={(e) =>
                            setTreatmentForm((p) => ({ ...p, colorFormula: e.target.value }))
                          }
                          className="w-full min-h-[38px] md:min-h-[32px] px-2.5 py-1.5 text-[15px] md:text-xs rounded-lg bg-white dark:bg-[#181920] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                        />
                      </div>

                      <div>
                        <label className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400 mb-1">
                          Session Notes (Optional)
                        </label>
                        <input
                          type="text"
                          placeholder="Processing time, aftercare recommended"
                          value={treatmentForm.notes}
                          onChange={(e) =>
                            setTreatmentForm((p) => ({ ...p, notes: e.target.value }))
                          }
                          className="w-full min-h-[38px] md:min-h-[32px] px-2.5 py-1.5 text-[15px] md:text-xs rounded-lg bg-white dark:bg-[#181920] border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                        />
                      </div>

                      <div className="flex justify-end pt-1">
                        <button
                          type="submit"
                          className="px-3.5 py-1.5 rounded-lg bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer"
                        >
                          Save Visit Record
                        </button>
                      </div>
                    </div>
                  </motion.form>
                )}
              </AnimatePresence>

              {/* Chronological History List */}
              {history.length === 0 ? (
                <div className="p-3 rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/60 dark:border-white/10 text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-2">
                  <History className="w-3.5 h-3.5 shrink-0" />
                  <span>No past visits recorded yet</span>
                </div>
              ) : (
                <div className="space-y-2">
                  {history.map((item, index) => (
                    <div
                      key={`${item.date}-${index}`}
                      className="p-2.5 rounded-xl bg-white dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/10 space-y-1"
                    >
                      <div className="flex items-start justify-between gap-2 text-xs">
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {item.serviceName}
                        </span>
                        <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums shrink-0">
                          ₹{(item.price || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                      <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                        <span>{item.stylistName}</span>
                        <span className="tabular-nums">{formatShortDate(item.date)}</span>
                      </div>
                      {item.colorFormula && (
                        <div className="text-[11px] text-slate-600 dark:text-zinc-300">
                          Formula: {item.colorFormula}
                        </div>
                      )}
                      {item.notes && (
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                          {item.notes}
                        </div>
                      )}
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>

          {/* Two-Step Non-Blocking Delete Footer */}
          <div className="px-4 py-3 border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 bg-white/80 dark:bg-[#14151a]/80">
            {confirmingDeleteId === selectedClient._id ? (
              <div className="flex items-center justify-between w-full gap-2">
                <span className="text-xs text-rose-700 dark:text-rose-400 font-medium truncate">
                  Remove client permanently?
                </span>
                <div className="flex items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setConfirmingDeleteId(null)}
                    className="px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    onClick={() => handleConfirmDeleteClient(selectedClient)}
                    className="px-3 py-1.5 rounded-lg bg-rose-600 hover:bg-rose-700 text-white text-xs font-semibold transition cursor-pointer"
                  >
                    Confirm Delete
                  </button>
                </div>
              </div>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => setConfirmingDeleteId(selectedClient._id)}
                  className="inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-rose-600 dark:text-zinc-400 dark:hover:text-rose-400 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                  <span>Delete Profile</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenEdit(selectedClient)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/10 text-xs font-medium text-slate-800 dark:text-white transition cursor-pointer"
                >
                  Edit Profile
                </button>
              </>
            )}
          </div>
        </div>
      );
    }

    return null;
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-4">
        {/* Status Toast Feedback */}
        <AnimatePresence>
          {toastMessage && (
            <motion.div
              initial={{ opacity: 0, y: -8 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -8 }}
              className="fixed top-4 right-4 z-50 px-3.5 py-2 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-medium shadow-lg flex items-center gap-2"
            >
              <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 dark:text-teal-600" />
              <span>{toastMessage}</span>
            </motion.div>
          )}
        </AnimatePresence>

        {/* Split Layout Shell (Main Content + Single Right Inspector on lg+) */}
        <div className="flex items-start min-w-0">
          {/* Main Left Workspace */}
          <div className="flex-1 min-w-0 space-y-4">
            {/* ── EXECUTIVE MONOCHROME KPI STRIP (All Real Computed Values) ── */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <button
                type="button"
                onClick={() => setSelectedSegment('All')}
                className="text-left p-3.5 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 transition cursor-pointer"
              >
                <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  Total Clients
                </div>
                <div className="text-xl font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                  {summaryStats.totalClients}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                  {summaryStats.totalVisitsAll.toLocaleString('en-IN')} visits recorded
                </div>
              </button>

              <button
                type="button"
                onClick={() => setSelectedSegment('VIP')}
                className="text-left p-3.5 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 transition cursor-pointer"
              >
                <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  VIP &amp; Tier Members
                </div>
                <div className="text-xl font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                  {summaryStats.vipAndTierCount}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                  ₹{summaryStats.totalRevenueAll.toLocaleString('en-IN')} lifetime spend
                </div>
              </button>

              <button
                type="button"
                onClick={() =>
                  setSelectedSegment((prev) => (prev === 'At-Risk' ? 'All' : 'At-Risk'))
                }
                className="text-left p-3.5 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20 transition cursor-pointer"
              >
                <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  Follow-Up Due
                </div>
                <div className="text-xl font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                  {summaryStats.followUpDueCount}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  {summaryStats.followUpDueCount > 0
                    ? 'Tap to review inactive clients'
                    : 'All clients recently active'}
                </div>
              </button>

              <div className="p-3.5 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200/80 dark:border-white/10">
                <div className="text-xs font-medium text-slate-500 dark:text-zinc-400">
                  Active Packages
                </div>
                <div className="text-xl font-semibold text-slate-900 dark:text-white tabular-nums mt-1">
                  {summaryStats.activePackagePasses}
                </div>
                <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                  {summaryStats.remainingPackageSessions} sessions remaining
                </div>
              </div>
            </div>

            {/* ── UNIFIED CONTROLS TOOLBAR ── */}
            <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-2.5">
              {/* Segment Filter Track (No decorative pill-inside-pill clutter) */}
              <div className="flex items-center gap-1 overflow-x-auto scrollbar-none p-1 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10 w-fit max-w-full">
                {onBack && (
                  <button
                    type="button"
                    onClick={onBack}
                    title="Back"
                    className="p-1.5 rounded-lg text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                  >
                    <ArrowLeft className="w-3.5 h-3.5" />
                  </button>
                )}
                {SEGMENT_FILTERS.map((segment) => {
                  const isActive = selectedSegment === segment;
                  const count =
                    segment === 'All'
                      ? clients.length
                      : segment === 'At-Risk'
                        ? clients.filter(
                            (c) => c.segment === 'At-Risk' || c.segment === 'Inactive'
                          ).length
                        : clients.filter((c) => c.segment === segment).length;
                  const label = segment === 'At-Risk' ? 'Follow-Up' : segment;

                  return (
                    <button
                      key={segment}
                      type="button"
                      onClick={() => setSelectedSegment(segment)}
                      className={`px-3 py-1.5 rounded-lg text-xs font-medium whitespace-nowrap transition cursor-pointer shrink-0 tabular-nums ${
                        isActive
                          ? 'bg-white dark:bg-[#1e2028] text-slate-900 dark:text-white shadow-2xs'
                          : 'text-slate-600 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                      }`}
                    >
                      {label} ({count})
                    </button>
                  );
                })}
              </div>

              {/* Search, Sort, View Switcher & Primary Action */}
              <div className="flex flex-wrap items-center gap-2">
                {/* Clearable Search */}
                <div className="relative flex-1 min-w-[180px] sm:w-52 sm:flex-none">
                  <Search className="w-3.5 h-3.5 text-slate-400 absolute left-3 top-1/2 -translate-y-1/2 pointer-events-none" />
                  <input
                    type="text"
                    placeholder="Search name, phone, formula..."
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full min-h-[38px] md:min-h-[34px] pl-8 pr-7 py-1.5 text-[15px] md:text-xs rounded-xl bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-white/10 focus:outline-none focus:border-teal-600 text-slate-900 dark:text-white"
                  />
                  {searchQuery && (
                    <button
                      type="button"
                      onClick={() => setSearchQuery('')}
                      aria-label="Clear search"
                      className="absolute right-2 top-1/2 -translate-y-1/2 p-0.5 rounded text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>

                {/* Sort Select */}
                <SalonSelect
                  aria-label="Sort clients"
                  value={sortField}
                  onChange={(e) => {
                    const nextField = e.target.value as SortField;
                    setSortField(nextField);
                    setSortDirection(nextField === 'name' ? 'asc' : 'desc');
                  }}
                  className="min-h-[38px] md:min-h-[34px] px-2.5 py-1.5 text-[15px] md:text-xs rounded-xl bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-white/10 text-slate-700 dark:text-zinc-200 focus:outline-none focus:border-teal-600 cursor-pointer"
                >
                  {SORT_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      Sort: {opt.label}
                    </option>
                  ))}
                </SalonSelect>

                {/* Grid | List View Switcher */}
                <div
                  role="group"
                  aria-label="View layout"
                  className="inline-flex items-center p-0.5 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/70 dark:border-white/10"
                >
                  <button
                    type="button"
                    onClick={() => setViewMode('grid')}
                    title="Grid View"
                    aria-pressed={viewMode === 'grid'}
                    className={`min-h-[32px] md:min-h-[30px] px-2.5 py-1 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                      viewMode === 'grid'
                        ? 'bg-white dark:bg-[#1e2028] text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <LayoutGrid className="w-3.5 h-3.5" />
                    <span className={isAnyPanelOpen ? 'hidden' : 'hidden sm:inline'}>Grid</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setViewMode('list')}
                    title="List View"
                    aria-pressed={viewMode === 'list'}
                    className={`min-h-[32px] md:min-h-[30px] px-2.5 py-1 rounded-[10px] text-xs font-medium inline-flex items-center gap-1.5 transition cursor-pointer ${
                      viewMode === 'list'
                        ? 'bg-white dark:bg-[#1e2028] text-slate-900 dark:text-white shadow-2xs'
                        : 'text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <List className="w-3.5 h-3.5" />
                    <span className={isAnyPanelOpen ? 'hidden' : 'hidden sm:inline'}>List</span>
                  </button>
                </div>

                {/* Refresh */}
                <button
                  type="button"
                  onClick={fetchClients}
                  title="Refresh client records"
                  className="min-h-[38px] min-w-[38px] md:min-h-[34px] md:min-w-[34px] p-2 rounded-xl bg-white dark:bg-[#121216] border border-slate-200/90 dark:border-white/10 text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white transition flex items-center justify-center cursor-pointer"
                >
                  <RotateCw className={`w-3.5 h-3.5 ${isLoading ? 'animate-spin' : ''}`} />
                </button>

                {/* Primary CTA (Toggle-to-close) */}
                <button
                  type="button"
                  onClick={handleOpenAdd}
                  title={panelMode === 'form' && !editingClient ? 'Close Add Client' : 'Add Client'}
                  className={`min-h-[38px] md:min-h-[34px] px-3.5 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                    panelMode === 'form' && !editingClient
                      ? 'ring-2 ring-teal-500/40 ring-offset-1 dark:ring-offset-[#0a0a0c]'
                      : ''
                  }`}
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span className={isAnyPanelOpen ? 'hidden' : 'inline'}>Add Client</span>
                </button>
              </div>
            </div>

            {/* ── EMPTY STATE ── */}
            {visibleClients.length === 0 ? (
              <div className="p-8 rounded-2xl bg-white dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 text-center space-y-3">
                <div className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 mx-auto flex items-center justify-center">
                  <Users className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    {clients.length === 0 ? 'No clients yet' : 'No matching clients'}
                  </div>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    {clients.length === 0
                      ? 'Add your first salon client to track formulas, visits, and loyalty.'
                      : 'Try adjusting your search keywords or segment filter.'}
                  </p>
                </div>
                <div className="pt-1">
                  {clients.length === 0 ? (
                    <button
                      type="button"
                      onClick={handleOpenAdd}
                      className="px-4 py-2 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-xs font-semibold transition cursor-pointer"
                    >
                      Add First Client
                    </button>
                  ) : (
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedSegment('All');
                        setSearchQuery('');
                      }}
                      className="px-4 py-2 rounded-xl border border-slate-200 dark:border-white/15 bg-white dark:bg-white/[0.04] hover:bg-slate-50 dark:hover:bg-white/10 text-xs font-medium text-slate-700 dark:text-zinc-200 transition cursor-pointer"
                    >
                      Clear Filters
                    </button>
                  )}
                </div>
              </div>
            ) : viewMode === 'grid' ? (
              /* ── GRID VIEW (Calm Monochrome Clickable Cards) ── */
              <div
                className={`grid gap-3 ${
                  isAnyPanelOpen
                    ? 'grid-cols-1 md:grid-cols-2'
                    : 'grid-cols-1 md:grid-cols-2 xl:grid-cols-3'
                }`}
              >
                {visibleClients.map((client) => {
                  const isSelected = selectedClient?._id === client._id && panelMode !== null;
                  const activePasses = (client.packages || []).filter(
                    (p) => p.isActive && p.remainingSessions > 0
                  ).length;

                  return (
                    <div
                      key={client._id}
                      role="button"
                      tabIndex={0}
                      onClick={() => handleSelectClient(client)}
                      onKeyDown={(e) => {
                        if (e.key === 'Enter' || e.key === ' ') {
                          e.preventDefault();
                          handleSelectClient(client);
                        }
                      }}
                      className={`group rounded-2xl p-4 bg-white dark:bg-[#121216] border transition flex flex-col justify-between gap-3 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600 ${
                        isSelected
                          ? 'border-teal-600/80 ring-1 ring-teal-600/20'
                          : 'border-slate-200/80 dark:border-white/10 hover:border-slate-300 dark:hover:border-white/20'
                      }`}
                    >
                      <div className="space-y-2.5">
                        {/* Identity Header */}
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="flex items-center gap-2 min-w-0">
                              <h3 className="font-semibold text-[15px] text-slate-900 dark:text-white truncate">
                                {client.name}
                              </h3>
                              {client.membershipTier !== 'None' && (
                                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 shrink-0">
                                  {client.membershipTier}
                                </span>
                              )}
                            </div>
                            <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5 truncate">
                              {client.phone}
                              {client.preferredStylist
                                ? ` · ${client.preferredStylist}`
                                : ''}
                            </div>
                          </div>

                          <span className={`text-xs shrink-0 ${getSegmentTextClass(client.segment)}`}>
                            {getSegmentDisplayLabel(client.segment)}
                          </span>
                        </div>

                        {/* Allergy / Formula Highlights (Minimal Monochrome + Clinical Accent Only) */}
                        {client.patchTestAlert && (
                          <div className="pl-2.5 border-l-2 border-amber-500/80 text-xs text-slate-700 dark:text-zinc-300 line-clamp-1 flex items-center gap-1.5">
                            <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400 shrink-0" />
                            <span className="truncate">{client.patchTestAlert}</span>
                          </div>
                        )}

                        {client.colorFormulaNotes && (
                          <div className="px-2.5 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10">
                            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                              Color Formula
                            </div>
                            <div className="text-xs text-slate-700 dark:text-zinc-200 line-clamp-1 mt-0.5">
                              {client.colorFormulaNotes}
                            </div>
                          </div>
                        )}

                        {!client.patchTestAlert && !client.colorFormulaNotes && (
                          <div className="text-xs text-slate-500 dark:text-zinc-400">
                            Last visit: {formatShortDate(client.lastVisit)}
                          </div>
                        )}
                      </div>

                      {/* Card Footer: Tabular Stats & Quiet Action Icons */}
                      <div className="pt-2.5 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                        <div className="text-xs text-slate-600 dark:text-zinc-300 tabular-nums truncate">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            ₹{(client.totalSpent || 0).toLocaleString('en-IN')}
                          </span>
                          <span className="text-slate-400 dark:text-zinc-500"> · </span>
                          <span>{client.totalVisits || 0} visits</span>
                          {activePasses > 0 && (
                            <>
                              <span className="text-slate-400 dark:text-zinc-500"> · </span>
                              <span className="text-teal-700 dark:text-teal-400 font-medium">
                                {activePasses} pass{activePasses > 1 ? 'es' : ''}
                              </span>
                            </>
                          )}
                        </div>

                        <div
                          className="flex items-center gap-1 shrink-0"
                          onClick={(e) => e.stopPropagation()}
                        >
                          {onNavigateToChats && (
                            <button
                              type="button"
                              onClick={() => onNavigateToChats(client.phone)}
                              title="Send WhatsApp"
                              className="w-8 h-8 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
                            >
                              <MessageSquare className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={() => handleOpenEdit(client)}
                            title="Edit client"
                            className="w-8 h-8 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center transition cursor-pointer"
                          >
                            <Edit2 className="w-3.5 h-3.5" />
                          </button>
                          <ChevronRight className="w-4 h-4 text-slate-400 group-hover:text-slate-700 dark:group-hover:text-white transition" />
                        </div>
                      </div>
                    </div>
                  );
                })}
              </div>
            ) : (
              /* ── LIST / TABLE VIEW (Apple HIG Sortable Desktop Table + Zero-Scroll Mobile Rows) ── */
              <div className="rounded-2xl bg-white dark:bg-[#121216] border border-slate-200/80 dark:border-white/10 overflow-hidden">
                {/* Desktop Sortable Table */}
                <div className="hidden md:block overflow-x-auto scrollbar-none">
                  <table className="w-full text-left border-collapse">
                    <thead>
                      <tr className="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-xs font-semibold text-slate-600 dark:text-zinc-400">
                        <th className="py-2.5 px-4">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('name')}
                            className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Client</span>
                            {renderSortIcon('name')}
                          </button>
                        </th>
                        <th className="py-2.5 px-3">Phone</th>
                        <th className="py-2.5 px-3">Segment</th>
                        <th className="py-2.5 px-3">Stylist</th>
                        <th className="py-2.5 px-3">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('lastVisit')}
                            className="inline-flex items-center gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Last Visit</span>
                            {renderSortIcon('lastVisit')}
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('totalVisits')}
                            className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer ml-auto"
                          >
                            <span>Visits</span>
                            {renderSortIcon('totalVisits')}
                          </button>
                        </th>
                        <th className="py-2.5 px-3 text-right">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('totalSpent')}
                            className="inline-flex items-center justify-end gap-1.5 hover:text-slate-900 dark:hover:text-white cursor-pointer ml-auto"
                          >
                            <span>Spend</span>
                            {renderSortIcon('totalSpent')}
                          </button>
                        </th>
                        <th className="py-2.5 px-4 text-right">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-xs">
                      {visibleClients.map((client) => {
                        const isSelected =
                          selectedClient?._id === client._id && panelMode !== null;

                        return (
                          <tr
                            key={client._id}
                            onClick={() => handleSelectClient(client)}
                            className={`cursor-pointer transition ${
                              isSelected
                                ? 'bg-teal-50/70 dark:bg-teal-950/25'
                                : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]'
                            }`}
                          >
                            <td className="py-3 px-4">
                              <div className="flex items-center gap-2 min-w-0">
                                <span className="font-semibold text-slate-900 dark:text-white truncate">
                                  {client.name}
                                </span>
                                {client.patchTestAlert && (
                                  <span
                                    title={client.patchTestAlert}
                                    className="inline-flex shrink-0"
                                  >
                                    <ShieldAlert className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                                  </span>
                                )}
                              </div>
                              {client.membershipTier !== 'None' && (
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                                  {client.membershipTier} Tier
                                </div>
                              )}
                            </td>
                            <td className="py-3 px-3 text-slate-600 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                              {client.phone}
                            </td>
                            <td className="py-3 px-3 whitespace-nowrap">
                              <span className={getSegmentTextClass(client.segment)}>
                                {getSegmentDisplayLabel(client.segment)}
                              </span>
                            </td>
                            <td className="py-3 px-3 text-slate-600 dark:text-zinc-300 whitespace-nowrap">
                              {client.preferredStylist || 'Any'}
                            </td>
                            <td className="py-3 px-3 text-slate-600 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                              {formatShortDate(client.lastVisit)}
                            </td>
                            <td className="py-3 px-3 text-right font-medium text-slate-800 dark:text-zinc-200 tabular-nums whitespace-nowrap">
                              {client.totalVisits || 0}
                            </td>
                            <td className="py-3 px-3 text-right font-semibold text-slate-900 dark:text-white tabular-nums whitespace-nowrap">
                              ₹{(client.totalSpent || 0).toLocaleString('en-IN')}
                            </td>
                            <td
                              className="py-3 px-4 text-right whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              <div className="inline-flex items-center justify-end gap-1">
                                {onNavigateToChats && (
                                  <button
                                    type="button"
                                    onClick={() => onNavigateToChats(client.phone)}
                                    title="Send WhatsApp"
                                    className="w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center justify-center transition cursor-pointer"
                                  >
                                    <MessageSquare className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => handleOpenEdit(client)}
                                  title="Edit client"
                                  className="w-7 h-7 rounded-lg text-slate-500 dark:text-zinc-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 inline-flex items-center justify-center transition cursor-pointer"
                                >
                                  <Edit2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Mobile Stacked List Rows (Zero Horizontal Overflow) */}
                <div className="md:hidden divide-y divide-slate-100 dark:divide-white/[0.06]">
                  {visibleClients.map((client) => {
                    const isSelected =
                      selectedClient?._id === client._id && panelMode !== null;

                    return (
                      <div
                        key={client._id}
                        role="button"
                        tabIndex={0}
                        onClick={() => handleSelectClient(client)}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectClient(client);
                          }
                        }}
                        className={`p-3.5 flex items-center justify-between gap-3 transition cursor-pointer ${
                          isSelected
                            ? 'bg-teal-50/70 dark:bg-teal-950/25'
                            : 'hover:bg-slate-50 dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <div className="min-w-0 space-y-0.5">
                          <div className="flex items-center gap-2">
                            <span className="text-sm font-semibold text-slate-900 dark:text-white truncate">
                              {client.name}
                            </span>
                            <span className={`text-[11px] shrink-0 ${getSegmentTextClass(client.segment)}`}>
                              {getSegmentDisplayLabel(client.segment)}
                            </span>
                          </div>
                          <div className="text-xs text-slate-500 dark:text-zinc-400 tabular-nums truncate">
                            {client.phone} · {client.totalVisits || 0} visits
                          </div>
                        </div>

                        <div className="flex items-center gap-2 shrink-0">
                          <div className="text-right tabular-nums">
                            <div className="text-xs font-semibold text-slate-900 dark:text-white">
                              ₹{(client.totalSpent || 0).toLocaleString('en-IN')}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {client.membershipTier !== 'None' ? client.membershipTier : 'Member'}
                            </div>
                          </div>
                          <ChevronRight className="w-4 h-4 text-slate-400" />
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* ── DESKTOP RIGHT SPLIT INSPECTOR (Un-blurred, matching Schedule & Apple HIG) ── */}
          <AnimatePresence initial={false}>
            {isAnyPanelOpen && (
              <motion.aside
                key="salon-clients-right-inspector"
                aria-label="Client Inspector Panel"
                initial={{ width: 0, opacity: 0, marginLeft: 0 }}
                animate={{ width: 'auto', opacity: 1, marginLeft: 12 }}
                exit={{ width: 0, opacity: 0, marginLeft: 0 }}
                transition={INSPECTOR_SPRING}
                className="hidden lg:block shrink-0 overflow-hidden sticky top-0 z-30"
              >
                <motion.div
                  initial={{ x: 28, opacity: 0 }}
                  animate={{ x: 0, opacity: 1 }}
                  exit={{ x: 28, opacity: 0 }}
                  transition={INSPECTOR_SPRING}
                  className="w-[336px] xl:w-[384px] max-h-[calc(100dvh-14.25rem)] flex flex-col rounded-2xl bg-white/92 dark:bg-[#14151a]/92 backdrop-blur-xl border border-slate-200/90 dark:border-white/15 shadow-[0_12px_36px_rgba(15,23,42,0.08)] dark:shadow-[0_14px_40px_rgba(0,0,0,0.42)] overflow-hidden"
                >
                  <AnimatePresence mode="wait" initial={false}>
                    <motion.div
                      key={`${panelMode}-${selectedClient?._id || 'new'}`}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      exit={{ opacity: 0, y: -4 }}
                      transition={{ duration: 0.14 }}
                      className="flex flex-col flex-1 min-h-0 max-h-[calc(100dvh-14.25rem)] overflow-hidden"
                    >
                      {renderInspectorContent()}
                    </motion.div>
                  </AnimatePresence>
                </motion.div>
              </motion.aside>
            )}
          </AnimatePresence>
        </div>

        {/* ── MOBILE / TABLET BOTTOM SHEET PRESENTATION (< lg viewports, Apple HIG grabber + swipe-to-dismiss) ── */}
        <AnimatePresence>
          {isAnyPanelOpen && (
            <motion.div
              key="salon-clients-mobile-sheet"
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              transition={{ duration: 0.16 }}
              onClick={closeInspector}
              className="fixed inset-0 z-50 lg:hidden bg-black/25 backdrop-blur-[2px] flex items-end justify-center p-0"
            >
              <motion.div
                initial={{ y: '100%' }}
                animate={{ y: 0 }}
                exit={{ y: '100%' }}
                transition={INSPECTOR_SPRING}
                drag="y"
                dragControls={sheetDragControls}
                dragListener={false}
                dragConstraints={{ top: 0, bottom: 0 }}
                dragElastic={{ top: 0, bottom: 0.45 }}
                onDragEnd={(_, info) => {
                  if (info.offset.y > 90 || info.velocity.y > 500) {
                    closeInspector();
                  }
                }}
                onClick={(e) => e.stopPropagation()}
                className="w-full max-h-[86dvh] flex flex-col rounded-t-[24px] rounded-b-none bg-white/96 dark:bg-[#14151a]/96 backdrop-blur-xl border-t border-x border-slate-200/90 dark:border-white/15 shadow-2xl overflow-hidden pb-[env(safe-area-inset-bottom)]"
              >
                {/* Apple HIG Sheet Grabber */}
                <div
                  onPointerDown={(e) => sheetDragControls.start(e)}
                  className="pt-2.5 pb-1 flex justify-center shrink-0 cursor-grab active:cursor-grabbing touch-none"
                  aria-hidden="true"
                >
                  <div className="w-9 h-1 rounded-full bg-slate-300 dark:bg-white/25" />
                </div>
                <div className="flex flex-col flex-1 min-h-0 max-h-[calc(86dvh-1.75rem)] overflow-hidden">
                  {renderInspectorContent()}
                </div>
              </motion.div>
            </motion.div>
          )}
        </AnimatePresence>
      </div>
    </MotionConfig>
  );
};
