'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { AnimatePresence, motion } from 'framer-motion';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
import {
  FileText,
  Plus,
  RotateCw,
  Search,
  CheckCircle2,
  Clock,
  AlertTriangle,
  ExternalLink,
  Phone,
  Copy,
  Check,
  Send,
  Trash2,
  ArrowLeft,
  Smartphone,
  Sparkles,
  ShieldCheck,
  CheckCheck,
  SlidersHorizontal,
  KeyRound,
  FileDown,
  Play,
  Image as ImageIcon,
  ChevronDown,
  ChevronUp,
  X
} from 'lucide-react';
import { MetaTemplate, Tenant, Customer } from '@/types';
import { apiClient } from '@/lib/api';
import { CreateTemplateModal } from './CreateTemplateModal';
import { DispatchTemplateModal } from './DispatchTemplateModal';
import { RoleGuard } from '../auth/RoleGuard';
import styles from './TemplatesView.module.css';

interface TemplatesViewProps {
  tenant: Tenant | null;
  activeCustomer: Customer | null;
  onRefreshWallet: () => void;
  onSelectForBroadcast: (templateName: string) => void;
}

type CategoryTab = 'ALL' | 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';

const CATEGORY_TABS: Array<{ id: CategoryTab; label: string }> = [
  { id: 'ALL', label: 'All' },
  { id: 'UTILITY', label: 'Utility' },
  { id: 'MARKETING', label: 'Marketing' },
  { id: 'AUTHENTICATION', label: 'Auth & OTP' }
];

const TAB_SPRING = {
  type: 'spring',
  stiffness: 500,
  damping: 36
} as const;

const DRAWER_SPRING = {
  type: 'spring',
  stiffness: 420,
  damping: 34
} as const;

const TEST_PRESETS: Record<string, { label: string; values: string[] }> = {
  dental_recall: {
    label: 'Dental Recall',
    values: ['Amit Patel', 'Tomorrow at 11:30 AM', 'Dr. Saachi Sharma', 'Dental Care Desk']
  },
  billing_invoice: {
    label: 'Billing & Invoice',
    values: ['Priya Shah', '₹2,450', 'INV-2026-881', 'Accounts Desk']
  },
  post_treatment: {
    label: 'Care Follow-up',
    values: ['Rajesh Kumar', 'Root Canal Therapy', '20% Privilege Offer', 'Clinic Helpline']
  },
  auth_otp: {
    label: 'Auth OTP',
    values: ['849201', '10 minutes']
  }
};

const DEFAULT_FALLBACK_TEMPLATES: MetaTemplate[] = [
  {
    _id: 'mock_tpl_001',
    name: 'appointment_reminder',
    displayName: 'Appointment Confirmation & Reminder',
    language: 'en',
    category: 'UTILITY',
    status: 'APPROVED',
    bodyVariableCount: 4,
    hasButtons: true,
    qualityScore: 'HIGH',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Appointment Confirmation' },
      {
        type: 'BODY',
        text: 'Hello {{1}}, this is a reminder for your upcoming appointment with {{2}} scheduled on {{3}} at {{4}}. Please let us know if you need to reschedule.'
      },
      { type: 'FOOTER', text: 'Tharo Health & Wellness' },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'QUICK_REPLY', text: 'Confirm Booking' },
          { type: 'QUICK_REPLY', text: 'Reschedule Visit' }
        ]
      }
    ]
  },
  {
    _id: 'mock_tpl_002',
    name: 'consultation_followup',
    displayName: 'Post Consultation Care & Privilege Offer',
    language: 'en',
    category: 'MARKETING',
    status: 'APPROVED',
    bodyVariableCount: 2,
    hasButtons: true,
    qualityScore: 'HIGH',
    components: [
      { type: 'HEADER', format: 'IMAGE', text: 'Personalized Care Plan' },
      {
        type: 'BODY',
        text: 'Hi {{1}}, thank you for visiting us today. As discussed, your personalized treatment plan is ready. Book your next appointment within 7 days to receive {{2}} courtesy savings.'
      },
      { type: 'FOOTER', text: 'Valid for one week from visit' },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'URL', text: 'View Care Plan', url: 'https://tharo.tech/plan' },
          { type: 'PHONE_NUMBER', text: 'Call Clinic Desk', phone_number: '+919876543210' }
        ]
      }
    ]
  },
  {
    _id: 'mock_tpl_003',
    name: 'payment_receipt_ack',
    displayName: 'Payment Acknowledgment & Invoice Receipt',
    language: 'en',
    category: 'UTILITY',
    status: 'APPROVED',
    bodyVariableCount: 3,
    hasButtons: true,
    qualityScore: 'HIGH',
    components: [
      { type: 'HEADER', format: 'DOCUMENT', text: 'Payment Receipt' },
      {
        type: 'BODY',
        text: 'Dear {{1}}, we have confirmed your transaction of INR {{2}} for invoice #{{3}}. Your treatment file has been updated.'
      },
      { type: 'FOOTER', text: 'Billing Department' },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'URL', text: 'Download Tax Invoice', url: 'https://tharo.tech/invoices' }
        ]
      }
    ]
  },
  {
    _id: 'mock_tpl_004',
    name: 'security_verification_code',
    displayName: 'Patient Portal One-Time Passcode',
    language: 'en',
    category: 'AUTHENTICATION',
    status: 'APPROVED',
    bodyVariableCount: 2,
    hasButtons: true,
    qualityScore: 'HIGH',
    components: [
      {
        type: 'BODY',
        text: 'Your Tharo Portal verification code is {{1}}. This passcode is valid for {{2}}. Never share this code with anyone.'
      },
      { type: 'FOOTER', text: 'Security Verification Service' },
      {
        type: 'BUTTONS',
        buttons: [
          { type: 'COPY_CODE', text: 'Copy Verification Code' }
        ]
      }
    ]
  },
  {
    _id: 'mock_tpl_005',
    name: 'festive_discount_blast',
    displayName: 'Seasonal Aesthetic Privilege Announcement',
    language: 'en',
    category: 'MARKETING',
    status: 'REJECTED',
    bodyVariableCount: 2,
    hasButtons: false,
    qualityScore: 'LOW',
    rejectionReason: 'PROMOTIONAL_CONTENT_IN_UTILITY: Template classified as Utility but contains commercial promotional offers. Re-submit under Marketing category.',
    components: [
      { type: 'HEADER', format: 'TEXT', text: 'Exclusive Festive Offer' },
      {
        type: 'BODY',
        text: 'Dear {{1}}, celebrate the festive season with a brighter smile! Enjoy {{2}} discount on teeth whitening and smile designing.'
      },
      { type: 'FOOTER', text: 'Terms and conditions apply' }
    ]
  }
];

export const TemplatesView: React.FC<TemplatesViewProps> = ({
  tenant,
  activeCustomer,
  onRefreshWallet,
  onSelectForBroadcast
}) => {
  const [templates, setTemplates] = useState<MetaTemplate[]>([]);
  const [activeTemplate, setActiveTemplate] = useState<MetaTemplate | null>(null);
  const [selectedCategory, setSelectedCategory] = useState<CategoryTab>('ALL');
  const [selectedStatus, setSelectedStatus] = useState<string>('ALL');
  const [selectedLanguage, setSelectedLanguage] = useState<string>('ALL');
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSyncing, setIsSyncing] = useState<boolean>(false);
  const [stats, setStats] = useState({ total: 0, approved: 0, pending: 0, rejected: 0 });
  const [mobileView, setMobileView] = useState<'list' | 'preview'>('list');
  const [isDarkMode, setIsDarkMode] = useState<boolean>(false);

  // Simulator Mode: 'preview' (Chat Bubble Focus) vs 'parameters' (Dedicated Variable Test Bench)
  const [simulatorTab, setSimulatorTab] = useState<'preview' | 'parameters'>('preview');
  // Collapsible Parameter Drawer inside the preview canvas
  const [isDrawerOpen, setIsDrawerOpen] = useState<boolean>(false);

  // Dynamic variable playground values
  const [variableValues, setVariableValues] = useState<Record<string, string>>({});
  const [copiedCodeNotice, setCopiedCodeNotice] = useState<string | null>(null);
  const [copiedToken, setCopiedToken] = useState<string | null>(null);

  // Modals & Cloned State
  const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
  const [isDispatchModalOpen, setIsDispatchModalOpen] = useState(false);
  const [templateToClone, setTemplateToClone] = useState<MetaTemplate | null>(null);
  const [templateNotice, setTemplateNotice] = useState<string | null>(null);

  // Two-Step Destructive Morph Delete State (holds template id pending confirmation)
  const [pendingDeleteId, setPendingDeleteId] = useState<string | null>(null);

  // Dynamic Scroll Edge Fading
  const scrollRef = useRef<HTMLDivElement>(null);
  const [hasScrollTop, setHasScrollTop] = useState(false);
  const [hasScrollBottom, setHasScrollBottom] = useState(false);

  // Check dark mode
  useEffect(() => {
    const checkDark = () => {
      setIsDarkMode(document.documentElement.classList.contains('dark'));
    };
    checkDark();
    const observer = new MutationObserver(checkDark);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  // Update dynamic scroll masks
  const handleScrollUpdate = useCallback(() => {
    const el = scrollRef.current;
    if (!el) return;
    const topFade = el.scrollTop > 8;
    const bottomFade = el.scrollHeight - el.scrollTop - el.clientHeight > 8;
    setHasScrollTop(topFade);
    setHasScrollBottom(bottomFade);
  }, []);

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    handleScrollUpdate();
    const ro = new ResizeObserver(handleScrollUpdate);
    ro.observe(el);
    return () => ro.disconnect();
  }, [handleScrollUpdate, templates]);

  // Cancel pending delete on outside click or Escape
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && pendingDeleteId) {
        setPendingDeleteId(null);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [pendingDeleteId]);

  const fetchTemplates = useCallback(async () => {
    if (!tenant) return;
    setIsLoading(true);
    try {
      let url = `/api/tenants/${tenant.slug}/templates?category=${selectedCategory}&status=${selectedStatus}`;
      if (searchQuery.trim()) {
        url += `&search=${encodeURIComponent(searchQuery.trim())}`;
      }
      const res = await apiClient(url);
      let list: MetaTemplate[] = res.templates || [];
      if (list.length === 0 && selectedCategory === 'ALL' && selectedStatus === 'ALL' && !searchQuery.trim()) {
        list = DEFAULT_FALLBACK_TEMPLATES;
      }
      setTemplates(list);
      setStats({
        total: res.total || list.length,
        approved: res.approvedCount || list.filter((t) => t.status === 'APPROVED').length,
        pending: res.pendingCount || list.filter((t) => t.status === 'PENDING').length,
        rejected: res.rejectedCount || list.filter((t) => t.status === 'REJECTED').length
      });

      if (!activeTemplate && list.length > 0) {
        selectTemplate(list[0]);
      } else if (activeTemplate) {
        const current = list.find((t) => t._id === activeTemplate._id);
        if (current) selectTemplate(current);
        else if (list.length > 0) selectTemplate(list[0]);
      }
    } catch (err: any) {
      console.warn('Could not load templates, using verified fallback library:', err.message);
      setTemplates(DEFAULT_FALLBACK_TEMPLATES);
      selectTemplate(DEFAULT_FALLBACK_TEMPLATES[0]);
      setStats({
        total: DEFAULT_FALLBACK_TEMPLATES.length,
        approved: DEFAULT_FALLBACK_TEMPLATES.filter((t) => t.status === 'APPROVED').length,
        pending: DEFAULT_FALLBACK_TEMPLATES.filter((t) => t.status === 'PENDING').length,
        rejected: DEFAULT_FALLBACK_TEMPLATES.filter((t) => t.status === 'REJECTED').length
      });
    } finally {
      setIsLoading(false);
    }
  }, [tenant?.slug, selectedCategory, selectedStatus, searchQuery]);

  useEffect(() => {
    fetchTemplates();

    const handleSync = () => {
      fetchTemplates();
    };
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('tharo:vertical_changed', handleSync);
    return () => {
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('tharo:vertical_changed', handleSync);
    };
  }, [fetchTemplates]);

  const selectTemplate = (tpl: MetaTemplate, openMobilePreview = false) => {
    setActiveTemplate(tpl);
    const bodyComp = (tpl.components || []).find((c) => c.type === 'BODY');
    const rawBody = bodyComp?.text || '';
    const matches = rawBody.match(/\{\{\d+\}\}/g) || [];
    const unique: string[] = Array.from(new Set(matches));

    const initialVars: Record<string, string> = {};
    unique.forEach((v: string, idx: number) => {
      if (idx === 0) initialVars[v] = activeCustomer?.name || 'Amit Patel';
      else if (idx === 1) initialVars[v] = 'Tomorrow at 11:30 AM';
      else if (idx === 2) initialVars[v] = 'Dr. Saachi Sharma';
      else initialVars[v] = 'Care Desk';
    });
    setVariableValues(initialVars);
    setPendingDeleteId(null);
    if (openMobilePreview) {
      setMobileView('preview');
    }
  };

  const applyTestPreset = (presetKey: string) => {
    const preset = TEST_PRESETS[presetKey];
    if (!preset || !activeTemplate) return;
    const bodyComp = (activeTemplate.components || []).find((c) => c.type === 'BODY');
    const rawBody = bodyComp?.text || '';
    const matches = rawBody.match(/\{\{\d+\}\}/g) || [];
    const unique: string[] = Array.from(new Set(matches));

    const updated: Record<string, string> = {};
    unique.forEach((token, idx) => {
      updated[token] = preset.values[idx] || `Sample ${idx + 1}`;
    });
    setVariableValues(updated);
  };

  const handleSyncFromMeta = async () => {
    if (!tenant) return;
    setIsSyncing(true);
    try {
      await apiClient(`/api/tenants/${tenant.slug}/templates/sync`, { method: 'POST' });
      await fetchTemplates();
      emitWorkspaceAction('templates_synced');
      setTemplateNotice('Templates successfully synchronized with Meta WhatsApp Cloud.');
    } catch (err: any) {
      setTemplateNotice(err.message || 'Failed to sync templates with Meta.');
    } finally {
      setIsSyncing(false);
    }
  };

  const handleConfirmDelete = async (templateId: string, e: React.MouseEvent) => {
    e.stopPropagation();
    if (!tenant) return;
    try {
      await apiClient(`/api/tenants/${tenant.slug}/templates/${templateId}`, { method: 'DELETE' });
      setPendingDeleteId(null);
      if (activeTemplate?._id === templateId) {
        setActiveTemplate(null);
      }
      await fetchTemplates();
      emitWorkspaceAction('template_deleted');
      setTemplateNotice('Template deleted successfully.');
    } catch (err: any) {
      setTemplateNotice(err.message || 'Failed to delete template.');
    }
  };

  const handleCloneTemplate = (tpl: MetaTemplate, e: React.MouseEvent) => {
    e.stopPropagation();
    setTemplateToClone(tpl);
    setIsCreateModalOpen(true);
  };

  const copyMergeToken = (token: string) => {
    navigator.clipboard.writeText(token);
    setCopiedToken(token);
    setTimeout(() => setCopiedToken(null), 1800);
  };

  const handleCopyCodeAction = (code: string) => {
    navigator.clipboard.writeText(code);
    setCopiedCodeNotice('Verification code copied to clipboard');
    setTimeout(() => setCopiedCodeNotice(null), 2500);
  };

  // Render formatted template body with styled variable badges
  const renderFormattedCardBody = (rawText: string) => {
    if (!rawText) return 'No content defined';
    const parts = rawText.split(/(\{\{\d+\}\})/g);
    return parts.map((part, idx) => {
      if (/^\{\{\d+\}\}$/.test(part)) {
        return (
          <span
            key={idx}
            className="inline-block px-1.5 py-0.5 mx-0.5 rounded-md bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 font-mono text-[11px] font-semibold"
          >
            {part}
          </span>
        );
      }
      return part;
    });
  };

  // Render live bubble body with dynamic replaced parameters
  const renderBubbleBody = () => {
    if (!activeTemplate) return 'Select a template from the library to preview its layout and test dynamic parameters';
    const bodyComp = (activeTemplate.components || []).find((c) => c.type === 'BODY');
    let text = bodyComp?.text || '';
    for (const [key, val] of Object.entries(variableValues)) {
      text = text.replaceAll(key, val || key);
    }
    return text;
  };

  // Filter templates by language
  const filteredTemplates = useMemo(() => {
    return templates.filter((tpl) => {
      if (selectedLanguage !== 'ALL' && tpl.language !== selectedLanguage) {
        return false;
      }
      return true;
    });
  }, [templates, selectedLanguage]);

  const headerComp = (activeTemplate?.components || []).find((c) => c.type === 'HEADER');
  const footerComp = (activeTemplate?.components || []).find((c) => c.type === 'FOOTER');
  const buttonsComp = (activeTemplate?.components || []).find((c) => c.type === 'BUTTONS');

  return (
    <div className="relative flex-1 flex flex-col h-full bg-[#f8fafc] dark:bg-[#121216] overflow-hidden select-none font-sans transition-colors duration-200">
      {/* Template error / info banner */}
      <AnimatePresence>
        {templateNotice && (
          <motion.div
            initial={{ opacity: 0, y: -10 }}
            animate={{ opacity: 1, y: 0 }}
            exit={{ opacity: 0, y: -10 }}
            className="bg-emerald-50 dark:bg-emerald-950/40 border-b border-emerald-200 dark:border-emerald-800/60 px-5 py-2.5 text-xs text-emerald-800 dark:text-emerald-200 flex items-center justify-between shrink-0 z-20"
          >
            <div className="flex items-center gap-2">
              <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
              <span>{templateNotice}</span>
            </div>
            <button
              onClick={() => setTemplateNotice(null)}
              className="text-emerald-600 hover:text-emerald-800 dark:hover:text-emerald-100 font-bold text-xs p-1 cursor-pointer"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </motion.div>
        )}
      </AnimatePresence>

      {/* ── 1. UNIFIED COMMAND STRIP (Tactile, Balanced, macOS Tahoe Specular Glass) ── */}
      <div className="px-4 sm:px-6 lg:px-8 py-3 shrink-0 flex flex-col lg:flex-row lg:items-center justify-between gap-2.5 border-b border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-[#18181c]/70 backdrop-blur-md z-10">
        {/* Left: Quick Search & Tahoe Segmented Category Tabs */}
        <div className="flex items-center gap-2 flex-wrap flex-1 min-w-0">
          {/* Mobile View Switcher (Visible on small screens) */}
          <div className="flex lg:hidden items-center p-0.5 rounded-xl bg-slate-200/70 dark:bg-white/10 shrink-0">
            <button
              onClick={() => setMobileView('list')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mobileView === 'list' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              Library ({filteredTemplates.length})
            </button>
            <button
              onClick={() => setMobileView('preview')}
              className={`px-2.5 py-1 text-xs font-semibold rounded-lg transition-colors cursor-pointer ${
                mobileView === 'preview' ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-xs' : 'text-slate-500'
              }`}
            >
              Preview & Test
            </button>
          </div>

          {/* Quick Search */}
          <div className="relative w-40 sm:w-52 shrink-0">
            <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
            <input
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              placeholder="Search templates"
              className="w-full pl-8.5 pr-2.5 py-1.5 text-xs bg-slate-100/90 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-xl outline-none focus:border-[#008069] dark:focus:border-emerald-500 text-slate-900 dark:text-white placeholder:text-slate-400 transition"
            />
          </div>

          {/* Gliding Segmented Control Track */}
          <div
            className={`flex items-center p-0.5 rounded-xl ${
              isDarkMode ? styles.segmentedTrackDark : styles.segmentedTrackLight
            }`}
          >
            {CATEGORY_TABS.map((tab) => {
              const isActive = selectedCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  onClick={() => setSelectedCategory(tab.id)}
                  className={`relative px-2.5 py-1 text-xs font-medium rounded-lg transition-colors cursor-pointer whitespace-nowrap ${
                    isActive
                      ? 'text-slate-900 dark:text-white font-semibold'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {isActive && (
                    <motion.div
                      layoutId="template-category-tab"
                      transition={TAB_SPRING}
                      className={`absolute inset-0 rounded-lg ${
                        isDarkMode ? styles.activeSegmentDark : styles.activeSegmentLight
                      }`}
                    />
                  )}
                  <span className="relative z-10">{tab.label}</span>
                </button>
              );
            })}
          </div>

          {/* Status Filter Dropdown */}
          <div className="hidden sm:flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 pl-0.5">
            <span className="font-medium text-[11px]">Status</span>
            <select
              value={selectedStatus}
              onChange={(e) => setSelectedStatus(e.target.value)}
              aria-label="Filter templates by status"
              className="text-xs font-medium bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-lg px-2 py-1 outline-none text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="ALL">All statuses</option>
              <option value="APPROVED">Approved</option>
              <option value="PENDING">Pending</option>
              <option value="REJECTED">Rejected</option>
              <option value="PAUSED">Paused</option>
            </select>
          </div>

          {/* Language Selector */}
          <div className="hidden xl:flex items-center gap-1 text-xs text-slate-500 dark:text-slate-400 pl-0.5">
            <span className="font-medium text-[11px]">Language</span>
            <select
              value={selectedLanguage}
              onChange={(e) => setSelectedLanguage(e.target.value)}
              aria-label="Filter templates by language"
              className="text-xs font-medium bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 rounded-lg px-2 py-1 outline-none text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="ALL">All languages</option>
              <option value="en">English (en)</option>
              <option value="hi">Hindi (hi)</option>
              <option value="gu">Gujarati (gu)</option>
              <option value="es">Spanish (es)</option>
            </select>
          </div>
        </div>

        {/* Right: Telemetry Count & Actions */}
        <div className="flex items-center gap-2 shrink-0">
          <div className="hidden md:flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs font-medium text-slate-700 dark:text-slate-300">
            <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
            <span>{stats.approved} Approved Templates</span>
          </div>

          <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
            <button
              onClick={handleSyncFromMeta}
              disabled={isSyncing}
              className={`flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-medium cursor-pointer disabled:opacity-50 ${
                isDarkMode ? styles.specularGlassDark : styles.specularGlassLight
              }`}
              title="Sync live status with Meta Cloud API"
            >
              <RotateCw className={`w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 ${isSyncing ? 'animate-spin' : ''}`} />
              <span>Sync</span>
            </button>
          </RoleGuard>

          <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
            <button
              onClick={() => {
                setTemplateToClone(null);
                setIsCreateModalOpen(true);
              }}
              className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-[#008069] hover:bg-[#00725c] text-white shadow-sm transition cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              <span>Create Template</span>
            </button>
          </RoleGuard>
        </div>
      </div>

      {/* ── 2. TWO-COLUMN RESPONSIVE WORKSPACE (Layer 1 Sibling Backdrop) ── */}
      <div className="relative flex-1 p-2.5 sm:p-4 lg:p-4.5 grid grid-cols-1 lg:grid-cols-[1fr_390px] xl:grid-cols-[1fr_430px] 2xl:grid-cols-[1.1fr_450px] gap-3 sm:gap-4 overflow-hidden min-h-0 z-10">
        {/* Layer 1 Sibling Feathered Tray Backdrop */}
        <div
          aria-hidden="true"
          className={`pointer-events-none absolute -top-2.5 -right-2.5 -bottom-3 -left-3.5 rounded-[34px] z-0 ${
            isDarkMode ? styles.trayGlassDark : styles.trayGlassLight
          }`}
        />

        {/* LEFT COLUMN: Clean High-Density Template Library */}
        <div
          ref={scrollRef}
          onScroll={handleScrollUpdate}
          data-scroll-top={hasScrollTop}
          data-scroll-bottom={hasScrollBottom}
          className={`${
            mobileView === 'list' ? 'flex' : 'hidden'
          } lg:flex flex-col relative z-10 pr-0 lg:pr-1.5 space-y-2.5 pb-20 lg:pb-0 ${styles.scrollViewport}`}
        >
          {filteredTemplates.length === 0 ? (
            <div className="bg-white/80 dark:bg-[#18181c]/80 rounded-2xl p-12 text-center border border-dashed border-slate-200 dark:border-white/10 text-slate-400">
              <FileText className="w-10 h-10 mx-auto mb-3 opacity-30 text-[#008069]" />
              <div className="font-semibold text-sm text-slate-800 dark:text-slate-200">No Meta Templates Found</div>
              <div className="text-xs text-slate-400 mt-1">Adjust search filters or select Create Template to submit a new message template</div>
            </div>
          ) : (
            filteredTemplates.map((tpl) => {
              const isSelected = activeTemplate?._id === tpl._id;
              const body = (tpl.components || []).find((c) => c.type === 'BODY');
              const status = tpl.status || 'PENDING';
              const isApproved = status === 'APPROVED';
              const isRejected = status === 'REJECTED';
              const isPendingDelete = pendingDeleteId === tpl._id;

              // Solid App Anchor Squircle Visuals
              let squircleClass = 'bg-sky-600 text-white';
              let SquircleIcon = ShieldCheck;
              let categoryLabel = 'Utility';

              if (tpl.category === 'MARKETING') {
                squircleClass = 'bg-rose-600 text-white';
                SquircleIcon = Sparkles;
                categoryLabel = 'Marketing';
              } else if (tpl.category === 'AUTHENTICATION') {
                squircleClass = 'bg-indigo-600 text-white';
                SquircleIcon = KeyRound;
                categoryLabel = 'Auth & OTP';
              }

              return (
                <div
                  key={tpl._id}
                  onClick={() => selectTemplate(tpl, true)}
                  className={`rounded-2xl p-3.5 sm:p-4 transition-all duration-140 cursor-pointer ${styles.cardWrapper} ${
                    isDarkMode
                      ? isSelected
                        ? styles.cardGlassDarkSelected
                        : styles.cardGlassDark
                      : isSelected
                      ? styles.cardGlassLightSelected
                      : styles.cardGlassLight
                  }`}
                >
                  {/* Top Bar: Anchor Squircle + Title + Language */}
                  <div className="flex items-start justify-between gap-3 mb-2">
                    <div className="flex items-center gap-3 min-w-0">
                      {/* Solid App Anchor Squircle (36x36px rounded-[9px]) */}
                      <div
                        className={`w-9 h-9 rounded-[9px] flex items-center justify-center shrink-0 shadow-sm ${squircleClass}`}
                      >
                        <SquircleIcon className="w-4 h-4" />
                      </div>

                      <div className="min-w-0">
                        <div className="flex items-center gap-2">
                          <h4 className="font-semibold text-sm text-slate-900 dark:text-white truncate">
                            {tpl.name}
                          </h4>
                          <span className="text-[11px] font-mono text-slate-400 shrink-0">
                            ({tpl.language})
                          </span>
                        </div>
                        {tpl.displayName && tpl.displayName !== tpl.name && (
                          <p className="text-xs text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {tpl.displayName}
                          </p>
                        )}
                      </div>
                    </div>

                    {/* Metadata & Status */}
                    <div className="flex items-center gap-1.5 shrink-0">
                      <span className="text-xs font-medium px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/5 text-slate-600 dark:text-slate-300">
                        {categoryLabel}
                      </span>

                      <span
                        className={`text-xs font-semibold px-2 py-0.5 rounded-md ${
                          isApproved
                            ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                            : isRejected
                            ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                            : 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                        }`}
                      >
                        {status === 'APPROVED' ? 'Approved' : status === 'REJECTED' ? 'Rejected' : 'Pending'}
                      </span>
                    </div>
                  </div>

                  {/* Rejection Diagnostics Warning (if rejected by Meta) */}
                  {isRejected && tpl.rejectionReason && (
                    <div className="mb-2.5 p-2.5 rounded-xl bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 text-xs flex items-start gap-2">
                      <AlertTriangle className="w-4 h-4 shrink-0 mt-0.5" />
                      <div className="min-w-0">
                        <span className="font-semibold block">Meta Rejection Diagnosis</span>
                        <p className="text-[11px] leading-relaxed mt-0.5 opacity-90">{tpl.rejectionReason}</p>
                      </div>
                    </div>
                  )}

                  {/* Body Preview with Highlighted Variables */}
                  <div className="text-xs text-slate-700 dark:text-slate-300 bg-black/5 dark:bg-black/30 p-2.5 sm:p-3 rounded-xl leading-relaxed font-sans line-clamp-2">
                    {renderFormattedCardBody(body?.text || '')}
                  </div>

                  {/* Card Footer: Telemetry & Stationary Hover Choreography */}
                  <div className="flex items-center justify-between mt-2.5 pt-2 border-t border-slate-200/50 dark:border-white/5 text-xs">
                    <div className="flex items-center gap-3 text-slate-500 dark:text-slate-400">
                      <span>{tpl.bodyVariableCount || 0} variables</span>
                      <span>Estimated fee: <strong className="text-slate-800 dark:text-slate-200 font-medium">₹0.85</strong></span>
                    </div>

                    {/* Stationary Action Buttons (Zero-jump invariant) */}
                    <div className="flex items-center gap-1.5">
                      <button
                        onClick={(e) => handleCloneTemplate(tpl, e)}
                        className={`p-1.5 text-slate-500 hover:text-slate-900 dark:hover:text-white rounded-lg transition cursor-pointer ${styles.stationaryAction} ${styles.hoverOnlyAction}`}
                        title="Duplicate template"
                      >
                        <Copy className="w-3.5 h-3.5" />
                      </button>

                      {/* Two-Step Destructive Morph Delete */}
                      <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                        {isPendingDelete ? (
                          <div className="flex items-center gap-1" onClick={(e) => e.stopPropagation()}>
                            <button
                              onClick={(e) => handleConfirmDelete(tpl._id, e)}
                              className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-rose-600 text-white hover:bg-rose-700 transition cursor-pointer"
                            >
                              Confirm Delete
                            </button>
                            <button
                              onClick={(e) => {
                                e.stopPropagation();
                                setPendingDeleteId(null);
                              }}
                              className="px-2 py-1 text-xs font-medium rounded-lg bg-slate-200 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-slate-300 transition cursor-pointer"
                            >
                              Cancel
                            </button>
                          </div>
                        ) : (
                          <button
                            onClick={(e) => {
                              e.stopPropagation();
                              setPendingDeleteId(tpl._id);
                            }}
                            className={`p-1.5 text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 rounded-lg transition cursor-pointer ${styles.stationaryAction} ${styles.hoverOnlyAction}`}
                            title="Delete template"
                          >
                            <Trash2 className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </RoleGuard>

                      <button
                        onClick={(e) => {
                          e.stopPropagation();
                          selectTemplate(tpl, true);
                        }}
                        className={`px-3 py-1 text-xs font-semibold rounded-lg transition cursor-pointer ${
                          isSelected
                            ? 'bg-[#008069] text-white shadow-sm'
                            : 'bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-200 hover:bg-[#008069]/10 hover:text-[#008069]'
                        }`}
                      >
                        Preview & Test
                      </button>
                    </div>
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* RIGHT COLUMN: Authentic WhatsApp Phone Simulator & Test Bench */}
        <div
          className={`${
            mobileView === 'preview' ? 'flex' : 'hidden'
          } lg:flex flex-col relative z-10 bg-white dark:bg-[#18181c] rounded-3xl border border-slate-200/90 dark:border-white/10 shadow-lg overflow-hidden h-full min-h-0`}
        >
          {/* Simulated WhatsApp Phone Top Bar with View Mode Switcher */}
          <div className="bg-[#008069] text-white px-3.5 py-2.5 sm:px-4 sm:py-3 flex items-center justify-between shrink-0 shadow-sm">
            <div className="flex items-center gap-2.5 min-w-0">
              <button
                onClick={() => setMobileView('list')}
                className="lg:hidden p-1 -ml-1 rounded-lg hover:bg-white/20 text-white transition mr-0.5 cursor-pointer"
                title="Back to list"
              >
                <ArrowLeft className="w-5 h-5" />
              </button>

              <div className="w-8 h-8 rounded-full bg-white/20 text-white flex items-center justify-center font-bold text-xs shrink-0 ring-2 ring-white/30">
                {tenant?.name?.charAt(0) || 'T'}
              </div>

              <div className="min-w-0">
                <div className="font-semibold text-xs leading-tight truncate flex items-center gap-1.5">
                  <span>{tenant?.name || 'Tharo Healthcare'}</span>
                  {/* Verified WhatsApp Enterprise SVG Checkmark */}
                  <svg className="w-3.5 h-3.5 text-emerald-300 shrink-0 fill-current" viewBox="0 0 24 24">
                    <path d="M12 2C6.48 2 2 6.48 2 12s4.48 10 10 10 10-4.48 10-10S17.52 2 12 2zm-2 15l-5-5 1.41-1.41L10 14.17l7.59-7.59L19 8l-9 9z" />
                  </svg>
                </div>
                <div className="text-[11px] text-emerald-100 flex items-center gap-1 mt-0.5">
                  <span>Official Business Account</span>
                </div>
              </div>
            </div>

            {/* View Mode Switcher: Preview vs Parameters */}
            <div className="flex items-center p-0.5 rounded-lg bg-black/20 text-[11px] font-medium">
              <button
                onClick={() => setSimulatorTab('preview')}
                className={`px-2.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                  simulatorTab === 'preview' ? 'bg-white text-[#008069] font-semibold shadow-xs' : 'text-emerald-100 hover:text-white'
                }`}
              >
                Preview
              </button>
              <button
                onClick={() => setSimulatorTab('parameters')}
                className={`px-2.5 py-0.5 rounded-md transition-colors cursor-pointer ${
                  simulatorTab === 'parameters' ? 'bg-white text-[#008069] font-semibold shadow-xs' : 'text-emerald-100 hover:text-white'
                }`}
              >
                Parameters ({Object.keys(variableValues).length})
              </button>
            </div>
          </div>

          {/* MAIN SIMULATOR AREA: TAB 1 (Preview Focus) OR TAB 2 (Parameters Focus) */}
          {simulatorTab === 'preview' ? (
            /* ── TAB 1: WhatsApp Chat Bubble Focus with Collapsible Bottom Drawer ── */
            <div className="relative flex-1 flex flex-col min-h-0 overflow-hidden">
              {/* WhatsApp Chat Canvas */}
              <div
                className={`flex-1 bg-[#efeae2] dark:bg-[#0b141a] p-3.5 sm:p-4 overflow-y-auto flex flex-col justify-start min-h-0 relative ${styles.chatCanvas}`}
              >
                {!activeTemplate ? (
                  <div className="flex-1 flex flex-col items-center justify-center p-6 text-center text-slate-400 my-auto">
                    <Smartphone className="w-10 h-10 opacity-30 text-[#008069] mb-2" />
                    <div className="font-semibold text-sm text-slate-700 dark:text-slate-300">Select a template</div>
                    <p className="text-xs text-slate-500 mt-1">Pick any Meta-approved template to preview its bubble and test parameters</p>
                  </div>
                ) : (
                  <div className="w-full max-w-[340px] mx-auto my-auto sm:my-2 space-y-2">
                    {/* Outbound WhatsApp Message Bubble */}
                    <div className="bg-[#d9fdd3] dark:bg-[#005c4b] text-[#111b21] dark:text-[#e9edef] rounded-2xl rounded-tr-none p-3.5 shadow-sm space-y-2 border border-emerald-600/10">
                      {/* Header Component Rendering */}
                      {headerComp && (
                        <div className="pb-1 border-b border-black/5 dark:border-white/10">
                          {headerComp.format === 'IMAGE' ? (
                            <div className="rounded-xl overflow-hidden bg-emerald-800/20 dark:bg-black/25 p-3.5 text-center mb-1.5 flex flex-col items-center justify-center gap-1.5 border border-emerald-600/15">
                              <ImageIcon className="w-7 h-7 text-[#008069] dark:text-emerald-300 opacity-80" />
                              <span className="text-[11px] font-medium text-[#008069] dark:text-emerald-200">
                                {headerComp.text || 'High-Resolution Clinical Media'}
                              </span>
                            </div>
                          ) : headerComp.format === 'DOCUMENT' ? (
                            <div className="rounded-xl bg-white/70 dark:bg-black/25 p-2.5 flex items-center gap-2.5 mb-1.5 border border-black/5 dark:border-white/10">
                              <FileDown className="w-6 h-6 text-[#008069] dark:text-emerald-300 shrink-0" />
                              <div className="min-w-0 text-left">
                                <span className="text-xs font-semibold text-slate-900 dark:text-white truncate block">
                                  {headerComp.text || 'Treatment_Plan_Summary.pdf'}
                                </span>
                                <span className="text-[10px] text-slate-500 dark:text-slate-400">PDF Document • 240 KB</span>
                              </div>
                            </div>
                          ) : headerComp.format === 'VIDEO' ? (
                            <div className="rounded-xl bg-emerald-800/20 dark:bg-black/25 p-3.5 text-center mb-1.5 flex flex-col items-center justify-center gap-1 border border-emerald-600/15">
                              <Play className="w-6 h-6 text-[#008069] dark:text-emerald-300 opacity-80" />
                              <span className="text-[11px] font-medium text-[#008069] dark:text-emerald-200">
                                {headerComp.text || 'Video Presentation'}
                              </span>
                            </div>
                          ) : (
                            headerComp.text && (
                              <div className="font-semibold text-xs text-[#008069] dark:text-emerald-300">
                                {headerComp.text}
                              </div>
                            )
                          )}
                        </div>
                      )}

                      {/* Body Text with Live Dynamic Substitution */}
                      <div className="text-xs leading-relaxed whitespace-pre-wrap font-sans">
                        {renderBubbleBody()}
                      </div>

                      {/* Footer Text */}
                      {footerComp?.text && (
                        <div className="text-[10.5px] text-[#667781] dark:text-[#8696a0] pt-0.5">
                          {footerComp.text}
                        </div>
                      )}

                      {/* Timestamp & Double Blue Ticks */}
                      <div className="flex items-center justify-end gap-1 text-[10px] text-[#667781] dark:text-[#8696a0] pt-0.5 font-mono">
                        <span>10:45 AM</span>
                        <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                      </div>
                    </div>

                    {/* Interactive WhatsApp Action Buttons */}
                    {buttonsComp?.buttons && buttonsComp.buttons.length > 0 && (
                      <div className="space-y-1.5">
                        {buttonsComp.buttons.map((btn, idx) => (
                          <button
                            key={idx}
                            onClick={() => {
                              if (btn.type === 'COPY_CODE') {
                                handleCopyCodeAction(variableValues['{{1}}'] || '849201');
                              }
                            }}
                            className="w-full bg-white dark:bg-[#202c33] border border-slate-200/90 dark:border-white/10 text-[#008069] dark:text-emerald-400 text-xs font-semibold py-2 px-3 rounded-xl text-center flex items-center justify-center gap-1.5 shadow-sm hover:bg-slate-50 dark:hover:bg-[#2a3942] transition cursor-pointer"
                          >
                            {btn.type === 'URL' && <ExternalLink className="w-3 h-3" />}
                            {btn.type === 'PHONE_NUMBER' && <Phone className="w-3 h-3" />}
                            {btn.type === 'COPY_CODE' && <Copy className="w-3 h-3" />}
                            <span>{btn.text}</span>
                          </button>
                        ))}
                      </div>
                    )}

                    {/* Copied Code Notification */}
                    <AnimatePresence>
                      {copiedCodeNotice && (
                        <motion.div
                          initial={{ opacity: 0, y: 5 }}
                          animate={{ opacity: 1, y: 0 }}
                          exit={{ opacity: 0, y: 5 }}
                          className="p-2 rounded-xl bg-slate-900 text-white text-[11px] text-center font-medium shadow-md flex items-center justify-center gap-1.5"
                        >
                          <Check className="w-3.5 h-3.5 text-emerald-400" />
                          <span>{copiedCodeNotice}</span>
                        </motion.div>
                      )}
                    </AnimatePresence>
                  </div>
                )}
              </div>

              {/* Collapsible Parameter Bottom Drawer (Preserves 100% Bubble Visibility by Default) */}
              {activeTemplate && Object.keys(variableValues).length > 0 && (
                <div
                  className={`shrink-0 transition-colors ${
                    isDarkMode ? styles.parameterDrawerGlassDark : styles.parameterDrawerGlassLight
                  }`}
                >
                  {/* Slim Toggle Bar with Presets */}
                  <div className="px-3.5 py-2 flex items-center justify-between gap-2 border-b border-black/5 dark:border-white/5">
                    <button
                      onClick={() => setIsDrawerOpen(!isDrawerOpen)}
                      className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-slate-200 hover:text-[#008069] transition cursor-pointer"
                    >
                      <SlidersHorizontal className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                      <span>Test Parameters ({Object.keys(variableValues).length})</span>
                      {isDrawerOpen ? <ChevronDown className="w-3.5 h-3.5" /> : <ChevronUp className="w-3.5 h-3.5" />}
                    </button>

                    {/* 1-Click Domain Presets (Always accessible in bar) */}
                    <div className="flex items-center gap-1 overflow-x-auto scrollbar-none">
                      {Object.entries(TEST_PRESETS).map(([k, p]) => (
                        <button
                          key={k}
                          onClick={() => applyTestPreset(k)}
                          className="px-2 py-0.5 rounded-md text-[10px] font-medium bg-slate-200/70 dark:bg-white/10 text-slate-700 dark:text-slate-300 hover:bg-[#008069]/15 hover:text-[#008069] transition cursor-pointer whitespace-nowrap"
                        >
                          {p.label}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Expandable Inputs Drawer */}
                  <AnimatePresence>
                    {isDrawerOpen && (
                      <motion.div
                        initial={{ height: 0, opacity: 0 }}
                        animate={{ height: 'auto', opacity: 1 }}
                        exit={{ height: 0, opacity: 0 }}
                        transition={DRAWER_SPRING}
                        className="overflow-hidden"
                      >
                        <div className="p-3 max-h-[140px] overflow-y-auto space-y-1.5">
                          {Object.keys(variableValues).map((varKey) => (
                            <div key={varKey} className="flex items-center gap-2">
                              <button
                                onClick={() => copyMergeToken(varKey)}
                                className="font-mono text-[11px] font-semibold bg-emerald-500/10 text-[#008069] dark:text-emerald-300 px-2 py-1 rounded-md min-w-[36px] text-center border border-emerald-500/20 hover:bg-emerald-500/20 transition cursor-pointer shrink-0"
                                title="Click to copy token"
                              >
                                {copiedToken === varKey ? <Check className="w-3 h-3 mx-auto" /> : varKey}
                              </button>
                              <input
                                type="text"
                                value={variableValues[varKey]}
                                onChange={(e) =>
                                  setVariableValues({ ...variableValues, [varKey]: e.target.value })
                                }
                                className="flex-1 px-2.5 py-1 text-xs bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-lg text-slate-900 dark:text-white focus:border-[#008069] outline-none transition font-medium"
                              />
                            </div>
                          ))}
                        </div>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              )}
            </div>
          ) : (
            /* ── TAB 2: Dedicated Variable Parameters Test Bench ── */
            <div className="flex-1 p-4 overflow-y-auto flex flex-col justify-between min-h-0 space-y-4">
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                    Dynamic Parameters Test Bench
                  </h4>
                  <span className="text-xs text-slate-400">
                    {Object.keys(variableValues).length} placeholder{Object.keys(variableValues).length !== 1 ? 's' : ''}
                  </span>
                </div>

                {/* 1-Click Presets */}
                <div>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block mb-1.5">
                    Apply One-Click Domain Presets
                  </span>
                  <div className="grid grid-cols-2 gap-2">
                    {Object.entries(TEST_PRESETS).map(([k, p]) => (
                      <button
                        key={k}
                        onClick={() => applyTestPreset(k)}
                        className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-[#008069]/10 hover:text-[#008069] hover:border-[#008069]/30 transition text-left cursor-pointer"
                      >
                        {p.label}
                      </button>
                    ))}
                  </div>
                </div>

                {/* Parameter inputs list */}
                <div className="space-y-2 pt-1">
                  <span className="text-[11px] font-medium text-slate-500 dark:text-slate-400 block">
                    Parameter Values
                  </span>
                  {Object.keys(variableValues).map((varKey, idx) => (
                    <div key={varKey} className="space-y-1">
                      <div className="flex items-center justify-between text-xs">
                        <span className="font-medium text-slate-700 dark:text-slate-300">
                          Placeholder {varKey}
                        </span>
                        <button
                          onClick={() => copyMergeToken(varKey)}
                          className="text-[10.5px] text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer flex items-center gap-1 font-mono"
                        >
                          {copiedToken === varKey ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                          <span>Copy Token</span>
                        </button>
                      </div>
                      <input
                        type="text"
                        value={variableValues[varKey]}
                        onChange={(e) =>
                          setVariableValues({ ...variableValues, [varKey]: e.target.value })
                        }
                        className="w-full px-3 py-1.5 text-xs bg-slate-50 dark:bg-white/5 border border-slate-200 dark:border-white/10 rounded-xl text-slate-900 dark:text-white focus:border-[#008069] outline-none transition font-medium"
                      />
                    </div>
                  ))}
                </div>
              </div>

              {/* Live body preview snippet */}
              <div className="p-3 rounded-xl bg-slate-100 dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs">
                <span className="font-semibold text-slate-700 dark:text-slate-300 block mb-1">
                  Resolved Output Preview
                </span>
                <p className="text-slate-600 dark:text-slate-400 text-[11px] leading-relaxed line-clamp-3">
                  {renderBubbleBody()}
                </p>
              </div>
            </div>
          )}

          {/* Simulator Action Footer (With Right Safe Area Clearance for Voice Mic) */}
          <div className="px-4 sm:px-5 py-3 bg-white dark:bg-[#18181c] border-t border-slate-200/80 dark:border-white/10 flex items-center justify-between shrink-0 relative z-20">
            <button
              onClick={() => {
                if (activeTemplate) onSelectForBroadcast(activeTemplate.name);
              }}
              disabled={!activeTemplate || activeTemplate.status !== 'APPROVED'}
              className="text-xs font-semibold text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white transition disabled:opacity-40 cursor-pointer"
            >
              Use in Broadcast
            </button>

            {/* Clear margin on right so Pipo floating voice assistant never overlaps */}
            <div className="flex items-center gap-2 pr-12 sm:pr-14 xl:pr-16">
              <button
                onClick={() => setIsDispatchModalOpen(true)}
                disabled={!activeTemplate || activeTemplate.status !== 'APPROVED'}
                className="flex items-center gap-1.5 bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold px-4 py-2 rounded-xl shadow-sm transition cursor-pointer disabled:opacity-40"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{activeCustomer ? `Dispatch to ${activeCustomer.name.split(' ')[0]}` : 'Dispatch Test'}</span>
              </button>
            </div>
          </div>
        </div>
      </div>

      {/* Modals: Create Template & Dispatch Test */}
      {isCreateModalOpen && (
        <CreateTemplateModal
          tenantSlug={tenant?.slug || 'tharo-demo'}
          templateToClone={templateToClone}
          onClose={() => {
            setIsCreateModalOpen(false);
            setTemplateToClone(null);
          }}
          onSuccess={async () => {
            setIsCreateModalOpen(false);
            setTemplateToClone(null);
            await fetchTemplates();
            emitWorkspaceAction('template_created');
            window.dispatchEvent(new CustomEvent('tharo:metadata_updated'));
          }}
        />
      )}

      {isDispatchModalOpen && (
        <DispatchTemplateModal
          tenant={tenant}
          templates={templates.filter((t) => t.status === 'APPROVED')}
          defaultTemplate={activeTemplate}
          activeCustomer={activeCustomer}
          onClose={() => setIsDispatchModalOpen(false)}
          onSuccess={() => {
            onRefreshWallet();
            window.dispatchEvent(new CustomEvent('tharo:metadata_updated'));
          }}
        />
      )}
    </div>
  );
};
