'use client';

import './WeddingPlannerDarkSurfaces.css';
import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  Eye,
  EyeOff,
  FileText,
  HelpCircle,
  Info,
  Key,
  Layers,
  LayoutGrid,
  Link2,
  List,
  Lock,
  MailPlus,
  Megaphone,
  MessageSquare,
  MicOff,
  PanelLeftClose,
  Pencil,
  Phone,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Trash2,
  Users,
  Workflow,
  X,
  Zap,
  ArrowRight,
  CalendarDays,
} from 'lucide-react';
import type { Tenant } from '@/types';
import { launchMetaEmbeddedSignupV5 } from '@/lib/metaEmbeddedSignup';
import { MicroGradientRing, MicroProportionalTrack } from '@/components/widgets/SalonBentoCharts';
import { buildWeddingAbsoluteUrl, copyTextSafe } from '@/weds/lib/routing';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { TahoeSwitch, TahoeSwitchRow } from '@/components/shared/TahoeSwitch';
import { IPhone18ProFrame } from '@/components/weds/themes/IPhone18ProFrame';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import {
  SalonValidationPopover,
  type SalonValidationError,
} from '@/components/salon/shared/SalonValidationPopover';
import {
  paginateSalonItems,
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarIconButton,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
  useSalonScrollSelectedIntoView,
} from '@/components/salon/shared/SalonSemanticAtlas';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from '@/components/salon/shared/SalonStatusTheme';
import {
  getSalonTableIconBtnClass,
  SalonDrawerActionsMenu,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
} from '@/components/salon/shared/SalonInspectorPrimitives';
import {
  useSuggestionsEngine,
  type SuggestionItem,
  type SuggestionsEngineResult,
} from '@/components/suggestions/useSuggestionsEngine';
import type { SuggestionNavigationTarget } from '@/components/suggestions/NextStepPopup';
import type { PageGuideEntry } from '@/components/suggestions/pageGuidanceCatalog';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  getWeddingMetaCategoryRate,
  normalizeApiTemplate,
  useActiveWeddingBundle,
  WEDDING_SENDER_EVENT,
  type WeddingTemplateItem,
} from './weddingTopBarShared';
import {
  pluralize,
  WEDDING_SLATE_INPUT_CLASS,
} from './WeddingFormControls';

function extractTemplateVars(body: string): string[] {
  const matches = body.match(/\{\{[a-zA-Z0-9_]+\}\}/g) || [];
  return Array.from(new Set(matches));
}

function highlightTemplateTokens(body: string): React.ReactNode {
  const parts = body.split(/(\{\{[a-zA-Z0-9_]+\}\})/g);
  return parts.map((part, idx) =>
    /^\{\{[a-zA-Z0-9_]+\}\}$/.test(part) ? (
      <span
        key={`${part}-${idx}`}
        className="inline-block px-1 py-0.2 mx-0.5 rounded bg-teal-500/12 dark:bg-teal-400/15 text-teal-800 dark:text-teal-300 font-mono text-[10.5px] font-semibold"
      >
        {part}
      </span>
    ) : (
      <React.Fragment key={idx}>{part}</React.Fragment>
    )
  );
}

import { WeddingPaperTemplateEditor } from './WeddingPaperTemplateEditor';
export { WeddingWhatsAppChatsView } from './WeddingWhatsAppChatsView';
export { WeddingBroadcastView } from './WeddingBroadcastView';
export {
  type WeddingSenderConfig,
  type WeddingSenderMode,
} from './weddingTopBarShared';

/* ==========================================================================
   1. ISOLATED WEDDING TEMPLATES VIEW (3-Column Salon TemplatesView Parity)
   ========================================================================== */

export function WeddingTemplatesView({
  onNavigateWeddingSubTab,
  onSelectForBroadcast,
  embedded = false,
  externalShowKpiWidgets,
}: {
  isDarkMode?: boolean;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onSelectForBroadcast?: (templateBody: string) => void;
  embedded?: boolean;
  externalShowKpiWidgets?: boolean;
}) {
  const { wedding, templates, wabaConfig: senderCfg, silentReload } = useActiveWeddingBundle({
    skipCoreData: true,
  });
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | 'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'APPROVED' | 'PENDING_META' | 'DRAFT' | 'REJECTED'>('ALL');
  const [langFilter, setLangFilter] = useState<string>('ALL');
  const [sortBy, setSortBy] = useState<'featured' | 'title'>('featured');
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'atlas'>('grid');
  const [page, setPage] = useState(1);
  const listContainerRef = useRef<HTMLDivElement | null>(null);
  const tplActionsMenuWrapRef = useRef<HTMLDivElement | null>(null);
  const [highlightedTplId, triggerTplPulse] = useSalonAtlasReturnPulse();

  const [catOpen, setCatOpen] = useState(true);
  const [langOpen, setLangOpen] = useState(true);
  const [statusOpen, setStatusOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(true);

  const [selectedTemplate, setSelectedTemplate] = useState<WeddingTemplateItem | null>(null);
  const [previewTab, setPreviewTab] = useState<'template' | 'open_window'>('template');
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [editingTemplateId, setEditingTemplateId] = useState<string | null>(null);
  const [savingTpl, setSavingTpl] = useState(false);
  const [tplNotice, setTplNotice] = useState<{
    id?: string;
    message: string;
    tone?: 'info' | 'success' | 'error';
  } | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sampleOverrides, setSampleOverrides] = useState<Record<string, string>>({});
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
    anchorEl: HTMLElement | null;
  } | null>(null);

  const inspectorOpen = !isCreateOpen && Boolean(selectedTemplate);
  const filterController = useSalonFilterController(
    'tharo_wedding_templates_filters_open',
    false,
    inspectorOpen,
    'wedding-os-workspace'
  );

  const availableLanguages = useMemo(() => {
    const langs = Array.from(new Set(templates.map((t) => (t.language || 'en').toLowerCase())));
    return langs.sort();
  }, [templates]);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = templates.filter((t) => {
      if (category !== 'ALL' && t.category !== category) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (langFilter !== 'ALL' && (t.language || 'en').toLowerCase() !== langFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q) ||
        (t.headerText || '').toLowerCase().includes(q) ||
        (t.footerText || '').toLowerCase().includes(q)
      );
    });
    if (sortBy === 'title') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }, [templates, search, category, statusFilter, langFilter, sortBy]);

  useSalonGridZoomGesture({
    containerRef: listContainerRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  const showKpiRow = externalShowKpiWidgets !== undefined ? externalShowKpiWidgets : true;
  const pageSize = useSalonDynamicPageSize({
    layoutKey: 'wedding-templates',
    viewMode: viewMode === 'table' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: showKpiRow,
    tableRowHeight: 60,
    gridCardHeight: 248,
    mobileCardHeight: 210,
    maxGridCols: 3,
    containerRef: listContainerRef,
  });

  const { pagedItems: pagedTemplates, safePage } = useMemo(
    () => paginateSalonItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  useSalonAnchorPage({
    items: filtered,
    getItemId: (t) => t.id,
    activeId: selectedTemplate?.id || null,
    pageSize,
    currentPage: safePage,
    onPageChange: setPage,
    isActive: viewMode !== 'atlas',
  });

  useSalonScrollSelectedIntoView(
    listContainerRef,
    selectedTemplate?.id || null,
    inspectorOpen && viewMode !== 'atlas'
  );

  const atlasTemplateItems = useMemo(
    () =>
      filtered.map((tpl, index) => {
        const statusSurface =
          tpl.status === 'APPROVED'
            ? SALON_BENTO_STATUS_SURFACES.teal
            : tpl.status === 'PENDING_META'
            ? SALON_BENTO_STATUS_SURFACES.pastelYellow
            : SALON_BENTO_STATUS_SURFACES.slate;
        const catLabel =
          tpl.category === 'AUTHENTICATION'
            ? 'Auth OTP'
            : tpl.category === 'UTILITY'
            ? 'Hospitality Utility'
            : 'Invites & Memories';
        return {
          id: tpl.id,
          index,
          title: tpl.title,
          subtitle: tpl.name,
          metric: `${tpl.language.toUpperCase()} · ${pluralize(extractTemplateVars(tpl.body).length, 'field')}`,
          statusLabel: tpl.status.replace(/_/g, ' ').toLowerCase(),
          statusBadgeClass: `${SALON_STATUS_BADGE_BASE} ${statusSurface}`,
          domainGroup: catLabel,
          isSelected: selectedTemplate?.id === tpl.id,
        };
      }),
    [filtered, selectedTemplate]
  );

  const resetAllTemplateFilters = () => {
    setCategory('ALL');
    setStatusFilter('ALL');
    setLangFilter('ALL');
    setSortBy('featured');
    setSearch('');
    setPage(1);
  };

  const approvedCount = templates.filter((t) => t.status === 'APPROVED').length;
  const utilityCount = templates.filter((t) => t.category === 'UTILITY').length;
  const marketingCount = templates.filter((t) => t.category === 'MARKETING').length;
  const authCount = templates.filter((t) => t.category === 'AUTHENTICATION').length;
  const customCount = templates.filter((t) => t.isCustom).length;

  const activeFiltersCount =
    (category !== 'ALL' ? 1 : 0) +
    (statusFilter !== 'ALL' ? 1 : 0) +
    (langFilter !== 'ALL' ? 1 : 0) +
    (sortBy !== 'featured' ? 1 : 0);

  const openEditTemplate = (tpl: WeddingTemplateItem) => {
    setSelectedTemplate(null);
    setEditingTemplateId(tpl.id);
    setIsCreateOpen(true);
  };

  const mapServerTemplate = (t: any): WeddingTemplateItem => ({
    ...normalizeApiTemplate(t),
    isCustom: true,
  });

  const handleDuplicateTemplate = async (tpl: WeddingTemplateItem) => {
    setSavingTpl(true);
    try {
      const slugSuffix = Date.now().toString(36).slice(-4);
      const res = await weddingApiFetch('/planner/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: `${tpl.name}_copy_${slugSuffix}`,
          title: `${tpl.title} Copy`,
          category: tpl.category,
          language: tpl.language || 'en',
          headerType: tpl.headerType || 'NONE',
          headerText: tpl.headerText || '',
          body: tpl.body,
          footerText: tpl.footerText || '',
          buttons: tpl.buttons || [],
        }),
      });
      await silentReload();
      if (res?.template) {
        setSelectedTemplate(mapServerTemplate(res.template));
      }
      setTplNotice({
        id: String(Date.now()),
        message: `Saved "${tpl.title} Copy" to studio database`,
        tone: 'success',
      });
    } catch (err: any) {
      setTplNotice({
        id: String(Date.now()),
        message: err?.message || 'Unable to duplicate template',
        tone: 'error',
      });
    } finally {
      setSavingTpl(false);
    }
  };

  const handleConfirmDeleteTemplate = async () => {
    if (!deleteTarget) return;
    const { id: tplId, title } = deleteTarget;
    setSavingTpl(true);
    try {
      await weddingApiFetch(`/planner/templates/${encodeURIComponent(tplId)}`, {
        method: 'DELETE',
      });
      if (selectedTemplate?.id === tplId) setSelectedTemplate(null);
      setDeleteTarget(null);
      await silentReload();
      setTplNotice({
        id: String(Date.now()),
        message: `Deleted "${title}" from studio database`,
        tone: 'info',
      });
    } catch (err: any) {
      setTplNotice({
        id: String(Date.now()),
        message: err?.message || 'Unable to delete template',
        tone: 'error',
      });
    } finally {
      setSavingTpl(false);
    }
  };

  const handleSyncMetaTemplates = async () => {
    setSavingTpl(true);
    try {
      const res = await weddingApiFetch('/planner/templates/sync', {
        method: 'POST',
      });
      await silentReload();
      setTplNotice({
        id: String(Date.now()),
        message: `Synced ${res?.syncedCount ?? 0} Meta template status updates${
          res?.liveMetaChecked ? '' : ' (local status ledger)'
        }`,
        tone: 'success',
      });
    } catch (err: any) {
      setTplNotice({
        id: String(Date.now()),
        message: err?.message || 'Unable to sync Meta template statuses',
        tone: 'error',
      });
    } finally {
      setSavingTpl(false);
    }
  };

  useEffect(() => {
    setSelectedTemplate((prev) => {
      if (!prev) return null;
      return templates.find((t) => t.id === prev.id) || prev;
    });
  }, [templates]);

  const defaultSampleFor = (token: string): string => {
    if (sampleOverrides[token] !== undefined) return sampleOverrides[token];
    switch (token) {
      case '{{salutation}}':
        return 'Shri';
      case '{{household_name}}':
        return 'Verma Parivar';
      case '{{member_name}}':
        return 'Vikram Verma';
      case '{{portal_link}}':
        return buildWeddingAbsoluteUrl(wedding?.subdomainSlug || 'wedding', 'g/demo');
      default:
        return token.replace(/\{\{|\}\}/g, '');
    }
  };

  const renderSampleText = (body: string) => {
    let resolved = body;
    for (const token of extractTemplateVars(body)) {
      resolved = resolved.replaceAll(token, defaultSampleFor(token) || token);
    }
    return resolved;
  };

  return (
    <div
      data-tahoe-tooltip-scope={embedded ? undefined : 'true'}
      data-wedding-surface="true"
      className={
        embedded
          ? '@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden text-slate-900 dark:text-zinc-100 font-sans select-none'
          : '@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans select-none'
      }
    >
      {!embedded && <TahoeDelegatedTooltips />}

      {!embedded && (
        <header className="px-3 sm:px-6 pt-3 pb-2 bg-transparent shrink-0">
          <h1 className="text-xl sm:text-2xl font-semibold tracking-tight text-slate-900 dark:text-white leading-tight">
            Wedding WhatsApp Templates
          </h1>
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
            Design paper-style invitations, reminders, and room reveals with live WhatsApp preview
          </p>
        </header>
      )}

      <div
        id={embedded ? undefined : 'wedding-os-workspace'}
        data-wedding-surface="true"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        className={
          embedded
            ? '@container flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden'
            : '@container flex-1 min-h-0 min-w-0 flex flex-col overflow-y-auto overflow-x-hidden lg:overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-4'
        }
      >
        {isCreateOpen ? (
          <WeddingPaperTemplateEditor
            initialTemplate={
              editingTemplateId ? templates.find((t) => t.id === editingTemplateId) || null : null
            }
            weddingTitle={wedding?.title || 'Wedding Celebration'}
            onSaved={async (saved, msg) => {
              setIsCreateOpen(false);
              setEditingTemplateId(null);
              setSelectedTemplate(saved);
              setTplNotice({ message: msg, tone: 'success' });
              await silentReload();
            }}
            onClose={() => {
              setIsCreateOpen(false);
              setEditingTemplateId(null);
            }}
          />
        ) : (
        <>
        <SalonKpiStrip visible={showKpiRow} columns={4}>
          <SalonKpiCard
            label="Meta Approved"
            value={approvedCount}
            subtext={`${pluralize(templates.length, 'wedding template')} synced`}
            tone="teal"
            isActive={statusFilter === 'APPROVED'}
            onClick={() => {
              setStatusFilter((prev) => (prev === 'APPROVED' ? 'ALL' : 'APPROVED'));
              setPage(1);
            }}
            microVisual={
              <MicroGradientRing
                pct={templates.length > 0 ? Math.round((approvedCount / templates.length) * 100) : 0}
                tone="teal"
                sizePx={36}
              />
            }
          />
          <SalonKpiCard
            label="Template Mix"
            value={`${utilityCount + authCount} / ${marketingCount}`}
            subtext="Hospitality updates vs. Invites"
            tone="blue"
            isActive={category !== 'ALL'}
            onClick={() => {
              setCategory((prev) => (prev === 'UTILITY' ? 'MARKETING' : prev === 'MARKETING' ? 'ALL' : 'UTILITY'));
              setPage(1);
            }}
            bottomVisual={(() => {
              const total = templates.length || 1;
              const hospPct = Math.round(((utilityCount + authCount) / total) * 100);
              const invPct = Math.max(0, 100 - hospPct);
              return (
                <MicroProportionalTrack
                  segments={
                    templates.length > 0
                      ? [
                          { label: 'Hospitality', pct: hospPct, tone: 'blue' },
                          { label: 'Invite', pct: invPct, tone: 'amber' },
                        ]
                      : [{ label: 'Empty', pct: 0, tone: 'blue' }]
                  }
                />
              );
            })()}
          />
          <SalonKpiCard
            label="Custom Drafts"
            value={customCount}
            subtext="Studio customized message copy"
            tone="blue"
            isActive={statusFilter === 'DRAFT'}
            onClick={() => {
              setStatusFilter((prev) => (prev === 'DRAFT' ? 'ALL' : 'DRAFT'));
              setPage(1);
            }}
          />
          <SalonKpiCard
            label="Active Sender"
            value={senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName}
            subtext={senderCfg.phoneNumber}
            tone="amber"
          />
        </SalonKpiStrip>

        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          width={252}
        >
          <div className="flex flex-col h-full min-h-0 overflow-hidden">
            <div className="p-3 pb-2 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">Filters</span>
              <div className="flex items-center gap-1 shrink-0">
                {(activeFiltersCount > 0 || search.trim() !== '') && (
                  <button
                    type="button"
                    onClick={resetAllTemplateFilters}
                    className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {filterController.mode !== 'overlay' && (
                  <button
                    type="button"
                    onClick={filterController.mode === 'docked' ? filterController.toggleFilters : filterController.closeOverlay}
                    aria-label="Hide filters panel"
                    data-tahoe-tooltip={filterController.mode === 'docked' ? 'Hide Filters Panel' : 'Close Filters'}
                    className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
                  >
                    {filterController.mode === 'docked' ? (
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    ) : (
                      <X className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="px-3 pt-2 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
              <SalonAtlasFilterSection
                layoutId="wedding-templates-atlas"
                domainLabel="Category"
                hasDateValues={false}
                isVisible={viewMode === 'atlas'}
              />

              <SalonFilterDisclosureSection
                title="Template Category"
                isOpen={catOpen}
                onToggle={() => setCatOpen((v) => !v)}
                summary={
                  category === 'ALL'
                    ? 'All Categories'
                    : category === 'UTILITY'
                    ? 'Utility'
                    : category === 'MARKETING'
                    ? 'Invites & Memories'
                    : 'Auth & OTP'
                }
              >
                {[
                  { value: 'ALL', label: 'All Categories', count: templates.length },
                  {
                    value: 'UTILITY',
                    label: 'Hospitality Utility',
                    count: utilityCount,
                  },
                  {
                    value: 'MARKETING',
                    label: 'Invites & Memories',
                    count: marketingCount,
                  },
                  {
                    value: 'AUTHENTICATION',
                    label: 'Auth & OTP Check-In',
                    count: authCount,
                  },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setCategory(opt.value as any);
                      setPage(1);
                    }}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      category === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Language"
                isOpen={langOpen}
                onToggle={() => setLangOpen((v) => !v)}
                summary={langFilter === 'ALL' ? 'All Languages' : langFilter.toUpperCase()}
              >
                <SalonSelect
                  value={langFilter}
                  onChange={(e) => {
                    setLangFilter(e.target.value);
                    setPage(1);
                  }}
                  aria-label="Filter templates by language"
                  className="w-full h-8 rounded-lg bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  <option value="ALL">All Languages ({templates.length})</option>
                  {availableLanguages.map((lang) => (
                    <option key={lang} value={lang}>
                      {lang.toUpperCase()} ({templates.filter((t) => (t.language || 'en').toLowerCase() === lang).length})
                    </option>
                  ))}
                </SalonSelect>
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Approval Status"
                isOpen={statusOpen}
                onToggle={() => setStatusOpen((v) => !v)}
                summary={
                  statusFilter === 'ALL'
                    ? 'All'
                    : statusFilter === 'APPROVED'
                    ? 'Approved'
                    : statusFilter === 'PENDING_META'
                    ? 'Pending Meta'
                    : statusFilter === 'DRAFT'
                    ? 'Draft'
                    : 'Rejected'
                }
              >
                {['ALL', 'APPROVED', 'PENDING_META', 'DRAFT', 'REJECTED'].map((st) => (
                  <button
                    key={st}
                    type="button"
                    onClick={() => {
                      setStatusFilter(st as any);
                      setPage(1);
                    }}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] capitalize transition cursor-pointer ${
                      statusFilter === st
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{st === 'ALL' ? 'All Statuses' : st.replace(/_/g, ' ').toLowerCase()}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Sort By"
                isOpen={sortOpen}
                onToggle={() => setSortOpen((v) => !v)}
                summary={sortBy === 'featured' ? 'Curated' : 'Title A–Z'}
              >
                {[
                  { value: 'featured', label: 'Curated Wedding Flow' },
                  { value: 'title', label: 'Title (A–Z)' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => {
                      setSortBy(opt.value as any);
                      setPage(1);
                    }}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      sortBy === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>
            </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
          <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={880}>
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  compact={filterController.isToolbarCompact}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFiltersCount}
                />
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
              <SalonToolbarSearch
                value={search}
                onChange={(val) => {
                  setSearch(val);
                  setPage(1);
                }}
                placeholder="Search templates"
                compact={filterController.isSearchCompact}
              />
              <SalonListPagination
                totalItems={filtered.length}
                currentPage={safePage}
                pageSize={pageSize}
                onPageChange={setPage}
                onOpenAtlas={() => setViewMode('atlas')}
              />
              <SalonToolbarOverflowMenu
                compact={filterController.isToolbarCompact || filterController.isRightDocked ? true : undefined}
                viewToggle={{
                  layoutId: 'wedding-templates-layout',
                  ariaLabel: 'Templates layout',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as 'grid' | 'table' | 'atlas'),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
                items={[
                  {
                    id: 'sync-meta-templates',
                    label: savingTpl ? 'Syncing Meta' : 'Sync Meta Statuses',
                    icon: <RefreshCw className="w-3.5 h-3.5" />,
                    disabled: savingTpl,
                    onClick: () => void handleSyncMetaTemplates(),
                  },
                ]}
              />
              <SalonToolbarPrimaryButton
                label="Create Template"
                mobileLabel="Create"
                compact={filterController.isToolbarCompact || filterController.isRightDocked}
                icon={<Plus className="w-3.5 h-3.5" />}
                onClick={() => {
                  setEditingTemplateId(null);
                  setSelectedTemplate(null);
                  setIsCreateOpen(true);
                }}
              />
            </div>
          </SalonToolbarBar>

          <div
            ref={listContainerRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-24 lg:pb-2 @container ${
              filtered.length > 0 && viewMode === 'table'
                ? 'lg:flex lg:flex-col lg:overflow-hidden'
                : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                    filtered.length > 0 && (viewMode === 'grid' || viewMode === 'atlas')
                      ? 'salon-grid-shadow-canvas'
                      : ''
                  }`
            }`}
          >
            {filtered.length === 0 ? (
              <SalonEmptyState
                icon={<FileText className="w-5 h-5" />}
                title="No templates match current filters"
                hint="Clear search or reset Category, Language, and Approval Status filters."
                actionLabel="Create Template"
                onAction={() => {
                  setEditingTemplateId(null);
                  setSelectedTemplate(null);
                  setIsCreateOpen(true);
                }}
                secondaryLabel={activeFiltersCount > 0 || search.trim() !== '' ? 'Reset Filters' : undefined}
                onSecondaryAction={activeFiltersCount > 0 || search.trim() !== '' ? resetAllTemplateFilters : undefined}
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId="wedding-templates-atlas"
                domainLabel="Category"
                gridPageSize={pageSize}
                items={atlasTemplateItems}
                onSelectItem={(item, targetPage) => {
                  const target = filtered[item.index];
                  setPage(targetPage);
                  setViewMode('grid');
                  triggerTplPulse(item.id);
                  if (target) {
                    setIsCreateOpen(false);
                    setSelectedTemplate(target);
                  }
                }}
                onFocusGroup={(groupKey) => {
                  if (groupKey.includes('Auth')) setCategory('AUTHENTICATION');
                  else if (groupKey.includes('Utility')) setCategory('UTILITY');
                  else if (groupKey.includes('Invite')) setCategory('MARKETING');
                  setPage(1);
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            ) : (
              <>
                {viewMode === 'table' && (
                  <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                    <div className="overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                        <thead className="sticky top-0 z-10">
                          <tr>
                            <th className="py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">
                              Template
                            </th>
                            <th className="hidden @[700px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Category
                            </th>
                            <th className="hidden @[860px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Lang
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Status
                            </th>
                            <th className="hidden @[980px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Personalization
                            </th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                              Actions
                            </th>
                          </tr>
                        </thead>
                        <tbody>
                          {pagedTemplates.map((tpl) => {
                            const isSelected = selectedTemplate?.id === tpl.id;
                            const vars = extractTemplateVars(tpl.body);
                            return (
                              <tr
                                key={tpl.id}
                                data-salon-selected={isSelected ? 'true' : undefined}
                                onClick={() => {
                                  setIsCreateOpen(false);
                                  setSelectedTemplate(tpl);
                                }}
                                className={`cursor-pointer ${
                                  isSelected ? 'salon-row-selected' : ''
                                } ${highlightedTplId === tpl.id ? 'salon-atlas-target-ring' : ''}`}
                              >
                                <td className="py-2.5 px-3 align-middle text-left">
                                  <div className="flex items-center gap-2.5 min-w-0">
                                    <div
                                      className={`w-7 h-7 rounded-[7px] shrink-0 flex items-center justify-center ${
                                        tpl.category === 'AUTHENTICATION'
                                          ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                          : tpl.category === 'UTILITY'
                                          ? 'bg-blue-500/12 text-blue-700 dark:text-blue-300'
                                          : 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                                      }`}
                                    >
                                      {tpl.category === 'AUTHENTICATION' ? (
                                        <ShieldCheck className="w-3.5 h-3.5" />
                                      ) : tpl.category === 'UTILITY' ? (
                                        <FileText className="w-3.5 h-3.5" />
                                      ) : (
                                        <Sparkles className="w-3.5 h-3.5" />
                                      )}
                                    </div>
                                    <div className="min-w-0">
                                      <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                        {tpl.title}
                                      </p>
                                      <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 whitespace-normal break-all">
                                        {tpl.name}
                                      </p>
                                    </div>
                                  </div>
                                </td>
                                <td className="hidden @[700px]:table-cell py-2.5 px-3 align-middle text-center capitalize text-slate-700 dark:text-zinc-300">
                                  {tpl.category === 'AUTHENTICATION'
                                    ? 'Auth OTP'
                                    : tpl.category === 'UTILITY'
                                    ? 'Utility'
                                    : 'Invite'}
                                </td>
                                <td className="hidden @[860px]:table-cell py-2.5 px-3 align-middle text-center uppercase text-[11px] font-semibold tabular-nums text-slate-600 dark:text-zinc-300">
                                  {tpl.language}
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <span className="text-xs font-semibold text-teal-700 dark:text-teal-300 capitalize">
                                    {tpl.status.replace(/_/g, ' ').toLowerCase()}
                                  </span>
                                </td>
                                <td className="hidden @[980px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums text-slate-600 dark:text-zinc-300">
                                  {pluralize(vars.length, 'field')}{tpl.attachPortalLink !== false ? ' · Link' : ''}
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <div className="inline-flex items-center justify-center gap-1">
                                    <SalonViewActionButton
                                      onClick={() => {
                                        setIsCreateOpen(false);
                                        setSelectedTemplate(tpl);
                                      }}
                                      isSelected={isSelected}
                                      tooltip="Preview & Simulator"
                                      label={`Preview ${tpl.title}`}
                                    />
                                    {tpl.isCustom && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          openEditTemplate(tpl);
                                        }}
                                        aria-label={`Edit ${tpl.title}`}
                                        data-tahoe-tooltip="Edit Template"
                                        className={getSalonTableIconBtnClass('default')}
                                      >
                                        <Pencil className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                    <button
                                      type="button"
                                      onClick={(e) => {
                                        e.stopPropagation();
                                        void handleDuplicateTemplate(tpl);
                                      }}
                                      aria-label={`Duplicate ${tpl.title}`}
                                      data-tahoe-tooltip="Duplicate Template"
                                      className={getSalonTableIconBtnClass('default')}
                                    >
                                      <Copy className="w-3.5 h-3.5" />
                                    </button>
                                    {tpl.isCustom && (
                                      <button
                                        type="button"
                                        onClick={(e) => {
                                          e.stopPropagation();
                                          setDeleteTarget({
                                            id: tpl.id,
                                            title: tpl.title,
                                            anchorEl: e.currentTarget,
                                          });
                                        }}
                                        aria-label={`Delete ${tpl.title}`}
                                        data-tahoe-tooltip="Delete Custom Template"
                                        className={getSalonTableIconBtnClass('rose')}
                                      >
                                        <Trash2 className="w-3.5 h-3.5" />
                                      </button>
                                    )}
                                  </div>
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <SalonZoomCanvas
                  modeKey="wedding-templates-grid"
                  className={viewMode === 'table' ? 'lg:hidden' : ''}
                >
                  <div className={viewMode === 'grid' ? SALON_STANDARD_GRID_COLS_CLASS : SALON_MOBILE_CARD_GRID_CLASS}>
                    {pagedTemplates.map((tpl) => {
                      const isSelected = selectedTemplate?.id === tpl.id;
                      const vars = extractTemplateVars(tpl.body);
                      return (
                        <div
                          key={tpl.id}
                          data-salon-selected={isSelected ? 'true' : undefined}
                          onClick={() => {
                            setIsCreateOpen(false);
                            setSelectedTemplate(tpl);
                          }}
                          className={`h-full salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3 cursor-pointer ${
                            isSelected ? 'salon-card-selected' : ''
                          } ${highlightedTplId === tpl.id ? 'salon-atlas-target-ring' : ''}`}
                        >
                          <div className="space-y-2.5">
                            <div className="flex items-start justify-between gap-2.5">
                              <div className="flex items-start gap-2.5 min-w-0">
                                <div
                                  className={`w-9 h-9 rounded-[9px] shrink-0 flex items-center justify-center ${
                                    tpl.category === 'AUTHENTICATION'
                                      ? 'bg-amber-500/12 text-amber-700 dark:text-amber-300'
                                      : tpl.category === 'UTILITY'
                                      ? 'bg-blue-500/12 text-blue-700 dark:text-blue-300'
                                      : 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                                  }`}
                                >
                                  {tpl.category === 'AUTHENTICATION' ? (
                                    <ShieldCheck className="w-4 h-4" />
                                  ) : tpl.category === 'UTILITY' ? (
                                    <FileText className="w-4 h-4" />
                                  ) : (
                                    <Sparkles className="w-4 h-4" />
                                  )}
                                </div>
                                <div className="min-w-0">
                                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                    {tpl.title}
                                  </h3>
                                  <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 whitespace-normal break-all">
                                    {tpl.name} · {tpl.language.toUpperCase()}
                                  </p>
                                </div>
                              </div>
                              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 capitalize shrink-0">
                                {tpl.category === 'AUTHENTICATION'
                                  ? 'Auth'
                                  : tpl.category === 'UTILITY'
                                  ? 'Utility'
                                  : 'Invite'}
                              </span>
                            </div>

                            <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1.5">
                              {tpl.headerType === 'IMAGE' && tpl.headerMediaUrl && (
                                <img
                                  src={tpl.headerMediaUrl}
                                  alt={tpl.title}
                                  className="w-full max-h-24 object-cover rounded-lg mb-1"
                                />
                              )}
                              <div className="flex items-center justify-between gap-2">
                                <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                                  Sender:{' '}
                                  {senderCfg.mode === 'platform_shared'
                                    ? 'Wedding Invite'
                                    : senderCfg.brandName}
                                </p>
                                {(tpl.buttons?.length || 0) > 0 && (
                                  <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                                    {pluralize(tpl.buttons?.length || 0, 'button')}
                                  </span>
                                )}
                              </div>
                              {tpl.headerType === 'TEXT' && tpl.headerText && (
                                <p className="text-xs font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                  {tpl.headerText}
                                </p>
                              )}
                              <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed max-h-14 overflow-y-auto scrollbar-none whitespace-normal break-words">
                                {highlightTemplateTokens(tpl.body)}
                              </p>
                              {tpl.footerText && (
                                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                                  {tpl.footerText}
                                </p>
                              )}
                            </div>
                          </div>

                          <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] space-y-2">
                            <div className="flex items-center justify-between gap-2 text-[11px] tabular-nums text-slate-500 dark:text-zinc-400">
                              <span className="whitespace-normal break-words">
                                {pluralize(vars.length, 'field')}{tpl.attachPortalLink !== false ? ' · Invite Link' : ''}
                              </span>
                              <span className="font-semibold text-slate-700 dark:text-zinc-300 capitalize shrink-0">
                                {tpl.status.replace(/_/g, ' ').toLowerCase()}
                              </span>
                            </div>
                            <div className="flex items-center gap-1.5">
                              <SalonViewActionButton
                                onClick={() => {
                                  setIsCreateOpen(false);
                                  setSelectedTemplate(tpl);
                                }}
                                isSelected={isSelected}
                                tooltip="Preview template"
                                label={`Preview ${tpl.title}`}
                              />
                              {tpl.isCustom && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    openEditTemplate(tpl);
                                  }}
                                  aria-label={`Edit ${tpl.title}`}
                                  data-tahoe-tooltip="Edit Template"
                                  className={getSalonTableIconBtnClass('default')}
                                >
                                  <Pencil className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void handleDuplicateTemplate(tpl);
                                }}
                                aria-label={`Duplicate ${tpl.title}`}
                                data-tahoe-tooltip="Duplicate Template"
                                className={getSalonTableIconBtnClass('default')}
                              >
                                <Copy className="w-3.5 h-3.5" />
                              </button>
                              {tpl.isCustom && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    setDeleteTarget({
                                      id: tpl.id,
                                      title: tpl.title,
                                      anchorEl: e.currentTarget,
                                    });
                                  }}
                                  aria-label={`Delete ${tpl.title}`}
                                  data-tahoe-tooltip="Delete Template"
                                  className={getSalonTableIconBtnClass('rose')}
                                >
                                  <Trash2 className="w-3.5 h-3.5" />
                                </button>
                              )}
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  if (onSelectForBroadcast) onSelectForBroadcast(tpl.body);
                                  else onNavigateWeddingSubTab('broadcast');
                                }}
                                className="ml-auto flex-1 h-8 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
                              >
                                <Send className="w-3.5 h-3.5" />
                                <span>Use Now</span>
                              </button>
                            </div>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </SalonZoomCanvas>
              </>
            )}
          </div>
        </div>

        {/* Right Split Inspector: Live Phone Preview & Simulator */}
        <SalonSplitInspector
          isOpen={inspectorOpen}
          panelKey={selectedTemplate?.id || null}
          onClose={() => setSelectedTemplate(null)}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Template details and preview"
        >
          {selectedTemplate && (
            <div className="flex flex-col h-full min-h-0">
              <div className="shrink-0 px-4 pt-4 pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08] flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                    {selectedTemplate.title}
                  </h3>
                  <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 whitespace-normal break-all">
                    {selectedTemplate.name} · {selectedTemplate.language.toUpperCase()}
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  <div ref={tplActionsMenuWrapRef}>
                    <SalonDrawerActionsMenu
                      ariaLabel="Template actions"
                      actions={[
                        ...(selectedTemplate.isCustom
                          ? [
                              {
                                id: 'edit-tpl',
                                label: 'Edit Template',
                                icon: <Pencil className="w-3.5 h-3.5" />,
                                onSelect: () => openEditTemplate(selectedTemplate),
                              },
                            ]
                          : []),
                        {
                          id: 'dup-tpl',
                          label: 'Duplicate Template',
                          icon: <Copy className="w-3.5 h-3.5" />,
                          onSelect: () => void handleDuplicateTemplate(selectedTemplate),
                        },
                        ...(selectedTemplate.isCustom
                          ? [
                              {
                                id: 'del-tpl',
                                label: 'Delete Template',
                                icon: <Trash2 className="w-3.5 h-3.5" />,
                                tone: 'danger' as const,
                                onSelect: () =>
                                  setDeleteTarget({
                                    id: selectedTemplate.id,
                                    title: selectedTemplate.title,
                                    anchorEl: tplActionsMenuWrapRef.current,
                                  }),
                              },
                            ]
                          : []),
                      ]}
                    />
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTemplate(null)}
                    aria-label="Close inspector"
                    className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                  </button>
                </div>
              </div>

              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none p-4 space-y-3.5">
                <SalonSegmentedControl
                  layoutId="wedding-tpl-preview-mode"
                  ariaLabel="Message preview mode"
                  equalWidth
                  value={previewTab}
                  onChange={(v) => setPreviewTab(v as 'template' | 'open_window')}
                  options={[
                    { value: 'template', label: 'Template Preview' },
                    { value: 'open_window', label: '24h Open Window' },
                  ]}
                />

                {/* Live iPhone 18 Pro WhatsApp Preview */}
                <IPhone18ProFrame
                  compact
                  maxWidthClass="max-w-[288px]"
                  statusTone="light"
                  statusBarClassName="bg-[#075e54]"
                  screenClassName="bg-[#efeae2] dark:bg-[#0b141a]"
                >
                  <div className="px-3.5 py-2 bg-[#075e54] text-white flex items-center gap-2">
                    <div className="w-7 h-7 rounded-full bg-white/15 flex items-center justify-center text-[10px] font-bold">
                      {senderCfg.mode === 'platform_shared'
                        ? 'WI'
                        : senderCfg.brandName.slice(0, 2).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold whitespace-normal break-words">
                        {senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName}
                      </div>
                      <div className="text-[10px] text-white/75 tabular-nums">
                        {senderCfg.phoneNumber}
                      </div>
                    </div>
                  </div>
                  <div className="p-3 flex-1 space-y-2">
                    {previewTab === 'template' ? (
                      <div className="rounded-xl rounded-tl-sm bg-white dark:bg-[#202c33] text-slate-900 dark:text-zinc-100 p-3 text-xs leading-relaxed shadow-2xs space-y-1.5 break-words">
                        {selectedTemplate.headerType === 'IMAGE' && selectedTemplate.headerMediaUrl && (
                          <img
                            src={selectedTemplate.headerMediaUrl}
                            alt={selectedTemplate.title}
                            className="w-full max-h-28 object-cover rounded-lg mb-1"
                          />
                        )}
                        {selectedTemplate.headerType === 'TEXT' && selectedTemplate.headerText && (
                          <div className="font-bold text-slate-900 dark:text-white">
                            {selectedTemplate.headerText}
                          </div>
                        )}
                        <div>{renderSampleText(selectedTemplate.body)}</div>
                        {selectedTemplate.footerText && (
                          <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 pt-1">
                            {selectedTemplate.footerText}
                          </div>
                        )}
                        {selectedTemplate.buttons && selectedTemplate.buttons.length > 0 && (
                          <div className="pt-2 border-t border-slate-200/70 dark:border-white/10 space-y-1">
                            {selectedTemplate.buttons.map((b, idx) => (
                              <div
                                key={`${b.text}-${idx}`}
                                className="h-7 rounded-lg bg-teal-500/10 text-teal-700 dark:text-teal-300 text-[11px] font-semibold flex items-center justify-center"
                              >
                                {b.text}
                              </div>
                            ))}
                          </div>
                        )}
                      </div>
                    ) : (
                      <div className="space-y-2">
                        <div className="ml-auto max-w-[85%] rounded-xl rounded-tr-sm bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-zinc-100 p-2.5 text-[11px] shadow-2xs">
                          Namaste! Reaching Udaipur early at 11:30 AM — can we confirm cab &amp; room check-in?
                        </div>
                        <div className="rounded-xl rounded-tl-sm bg-white dark:bg-[#202c33] text-slate-900 dark:text-zinc-100 p-2.5 text-[11.5px] leading-relaxed shadow-2xs">
                          {renderSampleText(selectedTemplate.body)}
                          <div className="text-[10px] text-emerald-700 dark:text-emerald-300 font-semibold mt-1">
                            Free reply inside active 24h guest service window
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                </IPhone18ProFrame>

                {/* Meta Oct 2026 India Pricing Card */}
                {(() => {
                  const rate = getWeddingMetaCategoryRate(selectedTemplate.category);
                  return (
                    <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 text-[11px] space-y-1 tabular-nums">
                      <div className="flex items-center justify-between font-semibold text-slate-800 dark:text-zinc-100">
                        <span>Meta Oct 2026 India ({rate.label})</span>
                        <span>{previewTab === 'open_window' ? '₹0.00 (Free Window)' : `₹${rate.inclGst.toFixed(4)} incl. GST`}</span>
                      </div>
                      <p className="text-slate-500 dark:text-zinc-400">
                        Ex-GST ₹{rate.exGst.toFixed(4)} + 18% GST ₹{rate.gstAmount.toFixed(4)} per conversation
                      </p>
                    </div>
                  );
                })()}

                {/* Interactive Variable Simulator matching Salon TemplatesView */}
                {extractTemplateVars(selectedTemplate.body).length > 0 && (
                  <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                    <p className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                      Live Token Simulator ({extractTemplateVars(selectedTemplate.body).length} variables)
                    </p>
                    <div className="grid grid-cols-1 gap-2">
                      {extractTemplateVars(selectedTemplate.body).map((token) => (
                        <label key={token} className="block space-y-1">
                          <span className="text-[10.5px] font-mono font-semibold text-teal-700 dark:text-teal-300">
                            {token}
                          </span>
                          <input
                            type="text"
                            value={defaultSampleFor(token)}
                            onChange={(e) =>
                              setSampleOverrides((prev) => ({ ...prev, [token]: e.target.value }))
                            }
                            className={WEDDING_SLATE_INPUT_CLASS}
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}
              </div>

              <div className="shrink-0 px-4 py-3 border-t border-slate-200/75 dark:border-white/[0.08] flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    void copyTextSafe(selectedTemplate.body);
                    setCopiedId(selectedTemplate.id);
                    setTimeout(() => setCopiedId(null), 1600);
                  }}
                  className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
                >
                  {copiedId === selectedTemplate.id ? (
                    <Check className="w-3.5 h-3.5 text-teal-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5" />
                  )}
                  <span>{copiedId === selectedTemplate.id ? 'Copied' : 'Copy'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (onSelectForBroadcast) onSelectForBroadcast(selectedTemplate.body);
                    else onNavigateWeddingSubTab('broadcast');
                  }}
                  className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>Use in New Broadcast</span>
                </button>
              </div>
            </div>
          )}
        </SalonSplitInspector>
        </div>
        </>
        )}
      </div>

      <TahoeConfirmPopover
        open={Boolean(deleteTarget)}
        title={`Delete "${deleteTarget?.title || 'Template'}"?`}
        description="This removes the custom template permanently from your studio database across all devices."
        confirmLabel="Delete Template"
        tone="danger"
        isBusy={savingTpl}
        anchorEl={deleteTarget?.anchorEl}
        onConfirm={() => void handleConfirmDeleteTemplate()}
        onCancel={() => setDeleteTarget(null)}
      />

      <SalonNoticeToast notice={tplNotice} onDismiss={() => setTplNotice(null)} />
    </div>
  );
}

/* ==========================================================================
   2. ISOLATED WEDDING CONNECTORS VIEW (Matches ConnectorsView.tsx 1:1 + Dual Senders)
   ========================================================================== */

type ConnectorPanelKey =
  | 'our_number'
  | 'own_number'
  | 'meta_webhook'
  | 'ics_feed'
  | 'vault'
  | 'zero_audio'
  | null;

export function WeddingConnectorsView({
  onNavigateWeddingSubTab,
}: {
  isDarkMode?: boolean;
  onNavigateWeddingSubTab: (subTab: string) => void;
}) {
  const { wedding, wabaConfig: senderCfg, reload, silentReload, loading, loadFailed } = useActiveWeddingBundle({
    skipCoreData: true,
  });
  const [category, setCategory] = useState<'all' | 'senders' | 'sync' | 'security'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [viewMode, setViewMode] = useState<'grid' | 'table' | 'atlas'>('grid');
  const [activePanel, setActivePanel] = useState<ConnectorPanelKey>(null);
  const [catSectionOpen, setCatSectionOpen] = useState(true);
  const connectorFilterController = useSalonFilterController(
    'tharo_wedding_connectors_filters_open',
    false,
    activePanel !== null,
    'wedding-os-workspace'
  );
  const connectorsScrollRef = useRef<HTMLDivElement | null>(null);
  const [highlightedConnectorId, triggerConnectorPulse] = useSalonAtlasReturnPulse();

  useSalonGridZoomGesture({
    containerRef: connectorsScrollRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });

  useSalonScrollSelectedIntoView(
    connectorsScrollRef,
    activePanel,
    activePanel !== null && viewMode !== 'atlas'
  );

  const [brandName, setBrandName] = useState('');
  const [ownPhone, setOwnPhone] = useState('');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [accessTokenInput, setAccessTokenInput] = useState('');
  const [showAccessToken, setShowAccessToken] = useState(false);
  const [coEx, setCoEx] = useState(true);
  const [savingSender, setSavingSender] = useState(false);
  const [launchingMetaCoex, setLaunchingMetaCoex] = useState(false);
  const [showOwnManual, setShowOwnManual] = useState(false);
  const [showPoolManual, setShowPoolManual] = useState(false);
  const [hostInviteName, setHostInviteName] = useState('');
  const [hostInviteEmail, setHostInviteEmail] = useState('');
  const [invitingHost, setInvitingHost] = useState(false);
  const [hostInviteUrl, setHostInviteUrl] = useState<string | null>(null);
  const [copiedHostInvite, setCopiedHostInvite] = useState(false);
  const [poolFormOpen, setPoolFormOpen] = useState(false);
  const [poolLabel, setPoolLabel] = useState('');
  const [poolPhone, setPoolPhone] = useState('');
  const [poolPid, setPoolPid] = useState('');
  const [poolWabaId, setPoolWabaId] = useState('');
  const [poolToken, setPoolToken] = useState('');
  const [validationErr, setValidationErr] = useState<SalonValidationError | null>(null);
  const [savedNotice, setSavedNotice] = useState<{
    id?: string;
    message: string;
    tone?: 'info' | 'success' | 'error';
  } | null>(null);

  const brandRef = useRef<HTMLInputElement>(null);
  const phoneRef = useRef<HTMLInputElement>(null);
  const phoneIdRef = useRef<HTMLInputElement>(null);
  const wabaIdRef = useRef<HTMLInputElement>(null);

  const webhookCallbackUrl =
    typeof window !== 'undefined' ? `${window.location.origin}/api/webhook` : 'https://weds.tharo.tech/api/webhook';

  const notifyConnector = (message: string, tone: 'info' | 'success' | 'error' = 'success') => {
    setSavedNotice({ id: String(Date.now()), message, tone });
  };

  useEffect(() => {
    if (senderCfg.mode === 'agency_waba') {
      setBrandName(
        senderCfg.brandName && senderCfg.brandName !== 'Wedding Invite'
          ? senderCfg.brandName
          : wedding?.title || 'Wedding Studio'
      );
      setOwnPhone(senderCfg.phoneNumber || '');
    } else if (wedding?.coupleNames) {
      setBrandName(`${wedding.coupleNames.partner1} Weds ${wedding.coupleNames.partner2}`);
      setOwnPhone(senderCfg.phoneNumber || '');
    } else {
      setBrandName(wedding?.title || 'Wedding Studio');
      setOwnPhone(senderCfg.phoneNumber || '');
    }
    setPhoneNumberId(senderCfg.phoneNumberId || '');
    setWabaId(senderCfg.wabaId || '');
    setCoEx(senderCfg.coExHandReply);
  }, [
    senderCfg.mode,
    senderCfg.brandName,
    senderCfg.phoneNumber,
    senderCfg.phoneNumberId,
    senderCfg.wabaId,
    senderCfg.coExHandReply,
    wedding?.coupleNames,
    wedding?.title,
  ]);

  const selectSharedNumber = async () => {
    setSavingSender(true);
    try {
      await weddingApiFetch('/planner/waba-config', {
        method: 'PATCH',
        body: JSON.stringify({ mode: 'platform_shared' }),
      });
      await silentReload();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(WEDDING_SENDER_EVENT));
      notifyConnector('Switched to Shared Platform Number ("Wedding Invite") — synced across all devices', 'success');
    } catch (err: any) {
      notifyConnector(err?.message || 'Unable to switch sender number', 'error');
    } finally {
      setSavingSender(false);
    }
  };

  const activateOwnNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    setValidationErr(null);

    if (!brandName.trim()) {
      setValidationErr({
        anchorEl: brandRef.current,
        fieldLabel: 'Display Brand Name',
        message: 'Enter a couple or agency display name',
      });
      return;
    }

    const digits = ownPhone.replace(/\D/g, '');
    if (digits.length < 10 || digits.length > 15) {
      setValidationErr({
        anchorEl: phoneRef.current,
        fieldLabel: 'WhatsApp Business Phone',
        message: 'Enter a valid 10-digit WhatsApp number (with +91)',
      });
      return;
    }

    if (phoneNumberId.trim() && !wabaId.trim()) {
      setValidationErr({
        anchorEl: wabaIdRef.current,
        fieldLabel: 'Meta WABA ID',
        message: 'Enter Meta WABA ID alongside Phone Number ID',
      });
      return;
    }

    if (wabaId.trim() && !phoneNumberId.trim()) {
      setValidationErr({
        anchorEl: phoneIdRef.current,
        fieldLabel: 'Phone Number ID',
        message: 'Enter Phone Number ID alongside Meta WABA ID',
      });
      return;
    }

    setSavingSender(true);
    try {
      const payload: Record<string, unknown> = {
        mode: 'agency_waba',
        brandName: brandName.trim(),
        displayPhoneNumber: ownPhone.trim(),
        phoneNumberId: phoneNumberId.trim(),
        wabaId: wabaId.trim(),
        coExEnabled: coEx,
      };
      if (accessTokenInput.trim()) {
        payload.accessToken = accessTokenInput.trim();
      }
      await weddingApiFetch('/planner/waba-config', {
        method: 'PATCH',
        body: JSON.stringify(payload),
      });
      setAccessTokenInput('');
      setShowAccessToken(false);
      await silentReload();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(WEDDING_SENDER_EVENT));
      notifyConnector(
        `Saved Own WhatsApp Number ("${payload.brandName}" · ${payload.displayPhoneNumber})`,
        'success'
      );
    } catch (err: any) {
      notifyConnector(err?.message || 'Failed to save WABA configuration', 'error');
    } finally {
      setSavingSender(false);
    }
  };

  const saveBrandNameOnly = async () => {
    const trimmed = brandName.trim();
    if (trimmed.length < 2) {
      setValidationErr({
        anchorEl: brandRef.current,
        fieldLabel: 'Display Brand Name',
        message: 'Enter a couple or agency display name (min 2 chars)',
      });
      return;
    }
    setSavingSender(true);
    try {
      await weddingApiFetch('/planner/waba-config', {
        method: 'PATCH',
        body: JSON.stringify({
          brandName: trimmed,
          ...(senderCfg.mode === 'agency_waba' ? { mode: 'agency_waba' } : {}),
        }),
      });
      await silentReload();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(WEDDING_SENDER_EVENT));
      notifyConnector(`Saved Display Brand Name "${trimmed}"`, 'success');
    } catch (err: any) {
      notifyConnector(err?.message || 'Unable to save Display Brand Name', 'error');
    } finally {
      setSavingSender(false);
    }
  };

  const handleLaunchWeddingMetaCoex = async (
    scope: 'agency_primary' | 'pool' | 'wedding_override',
    explicitLabel?: string
  ) => {
    const effectiveLabel = (explicitLabel || brandName || wedding?.title || 'Wedding Desk').trim();
    if (!effectiveLabel) {
      notifyConnector('Enter a Display Name / Label before connecting via Meta v5', 'error');
      return;
    }
    if (!senderCfg.metaAppId || !senderCfg.metaConfigId) {
      notifyConnector(
        'Configure META_APP_ID, META_APP_SECRET & META_EMBEDDED_SIGNUP_CONFIG_ID in Kernel OS env for 1-click Meta QR connect, or expand Manual Setup below',
        'error'
      );
      return;
    }
    setLaunchingMetaCoex(true);
    try {
      const { code, sessionMeta } = await launchMetaEmbeddedSignupV5({
        metaAppId: senderCfg.metaAppId,
        metaConfigId: senderCfg.metaConfigId,
      });
      const res = await weddingApiFetch('/planner/embedded-signup', {
        method: 'POST',
        body: JSON.stringify({
          code,
          label: effectiveLabel,
          brandName: effectiveLabel,
          weddingId: scope === 'wedding_override' && wedding?._id ? wedding._id : undefined,
          setAsPrimary: scope === 'agency_primary',
          sessionMeta,
        }),
      });
      await silentReload();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(WEDDING_SENDER_EVENT));
      setPoolFormOpen(false);
      setPoolLabel('');
      notifyConnector(
        res?.detectedMode === 'coexistence' || res?.detectedMode === 'coex'
          ? `Connected WhatsApp Business App (CoEx QR) for "${effectiveLabel}" — replies synced to phone & CRM`
          : `Connected Cloud API WhatsApp number for "${effectiveLabel}" via Meta v5`,
        'success'
      );
    } catch (err: unknown) {
      notifyConnector(err instanceof Error ? err.message : 'Meta Embedded Signup failed', 'error');
    } finally {
      setLaunchingMetaCoex(false);
    }
  };

  const handleInviteWeddingHost = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanEmail = hostInviteEmail.trim().toLowerCase();
    if (!cleanEmail || !wedding?._id) return;
    setInvitingHost(true);
    setHostInviteUrl(null);
    try {
      const res = await weddingApiFetch('/planner/host-invites', {
        method: 'POST',
        body: JSON.stringify({
          name: hostInviteName.trim() || undefined,
          email: cleanEmail,
          weddingId: String(wedding._id),
        }),
      });
      setHostInviteName('');
      setHostInviteEmail('');
      if (res?.inviteUrl) {
        setHostInviteUrl(res.inviteUrl);
        await copyTextSafe(res.inviteUrl);
      }
      notifyConnector(
        res?.inviteUrl
          ? `Host invite created for ${cleanEmail} & link copied`
          : `Host invite sent to ${cleanEmail}`,
        'success'
      );
    } catch (err: unknown) {
      notifyConnector(err instanceof Error ? err.message : 'Unable to send host invite', 'error');
    } finally {
      setInvitingHost(false);
    }
  };

  const connectorCards = useMemo(() => {
    const items = [
      {
        id: 'our_number' as const,
        category: 'senders' as const,
        name: 'Our Number (Wedding Invite)',
        statusLabel: senderCfg.mode === 'platform_shared' ? 'Active Sender' : 'Available',
        isActiveSender: senderCfg.mode === 'platform_shared',
        tagline: 'Instant dispatch with zero Meta registration, no new SIM, and verified Wedding Invite branding',
        detail: 'Wedding Invite · Shared Platform Sender',
        specs: ['Included on all plans', 'Zero setup wait'],
        icon: <Zap className="w-5 h-5 text-rose-700 dark:text-rose-300" />,
        iconBg: 'bg-rose-500/10',
      },
      {
        id: 'own_number' as const,
        category: 'senders' as const,
        name: 'Your Own Number (Couple Brand)',
        statusLabel:
          senderCfg.mode === 'agency_waba'
            ? 'Active Sender'
            : senderCfg.hasAccessToken || Boolean(senderCfg.phoneNumberId)
            ? 'Linked'
            : 'Not Linked',
        isActiveSender: senderCfg.mode === 'agency_waba',
        tagline: 'Display couple initials/photo in guest chat lists with hand-reply CoEx team support',
        detail: [brandName || wedding?.title || 'Couple Brand', ownPhone].filter(Boolean).join(' · '),
        specs: [
          senderCfg.hasAccessToken
            ? `Encrypted ${senderCfg.accessTokenMask || 'Linked'}`
            : Boolean(senderCfg.phoneNumberId)
            ? 'Phone ID Saved · Access Token Needed'
            : 'Connect via Coex QR or Manual Token',
          coEx ? 'CoEx Echo Sync On' : 'Cloud API Only',
        ],
        icon: <Phone className="w-5 h-5 text-teal-700 dark:text-teal-300" />,
        iconBg: 'bg-teal-500/12',
      },
      {
        id: 'meta_webhook' as const,
        category: 'sync' as const,
        name: 'Meta Cloud API Webhook',
        statusLabel: webhookCallbackUrl ? 'Configured' : 'Inactive',
        isActiveSender: Boolean(webhookCallbackUrl),
        tagline: 'Inbound WhatsApp delivery receipts, CoEx echoes, and reply triage webhook callback URL',
        detail: webhookCallbackUrl,
        specs: ['HMAC-SHA256 Signed', 'Fail-Closed Verify Token'],
        icon: <Link2 className="w-5 h-5 text-emerald-700 dark:text-emerald-300" />,
        iconBg: 'bg-emerald-500/12',
      },
      {
        id: 'ics_feed' as const,
        category: 'sync' as const,
        name: 'Apple & Google Calendar (.ics)',
        statusLabel: wedding?.subdomainSlug ? 'Live Feed' : 'Pending Slug',
        isActiveSender: Boolean(wedding?.subdomainSlug),
        tagline: 'Live subscription calendar pushing timing updates and venue switches to guest phones',
        detail: wedding?.subdomainSlug
          ? `${typeof window !== 'undefined' ? window.location.host : 'weds.tharo.tech'}${
              typeof window !== 'undefined' && (window.location.host.startsWith('weds.') ? '' : '/weds')
            }/${wedding.subdomainSlug}/calendar.ics`
          : 'Configure wedding subdomain slug in Setup to publish .ics feed',
        specs: ['Dynamic Delay Sync', 'Gate 1 Filtered'],
        icon: <CalendarDays className="w-5 h-5 text-teal-700 dark:text-teal-300" />,
        iconBg: 'bg-teal-500/12',
      },
      {
        id: 'vault' as const,
        category: 'security' as const,
        name: 'Private ID & Media Vault',
        statusLabel: 'Policy Active',
        isActiveSender: true,
        tagline: 'Signed S3/R2 document lane enforcing 10-day automatic Aadhaar/ticket purge post-wedding',
        detail: `${wedding?.idRetentionDays || 10}d ID Purge · ${wedding?.galleryRetentionDays || 45}d Gallery`,
        specs: ['Guest ID Proof Retention', 'Zero Admin Exports'],
        icon: <Lock className="w-5 h-5 text-amber-700 dark:text-amber-300" />,
        iconBg: 'bg-amber-500/12',
      },
      {
        id: 'zero_audio' as const,
        category: 'security' as const,
        name: 'Zero-Audio Meta Webhook',
        statusLabel: 'Enforced',
        isActiveSender: true,
        tagline: 'Captures inbound guest metadata & wa.me jump links without downloading voice notes',
        detail: 'Metadata + Open in WhatsApp only',
        specs: ['Zero Server Audio', '1-Click Triage'],
        icon: <MicOff className="w-5 h-5 text-slate-700 dark:text-zinc-300" />,
        iconBg: 'bg-slate-500/12',
      },
    ];
    const q = searchQuery.trim().toLowerCase();
    return items.filter((item) => {
      if (category !== 'all' && item.category !== category) return false;
      if (!q) return true;
      return (
        item.name.toLowerCase().includes(q) ||
        item.tagline.toLowerCase().includes(q) ||
        item.detail.toLowerCase().includes(q)
      );
    });
  }, [
    category,
    searchQuery,
    senderCfg.mode,
    senderCfg.hasAccessToken,
    senderCfg.accessTokenMask,
    brandName,
    ownPhone,
    coEx,
    webhookCallbackUrl,
    wedding,
  ]);

  return (
    <div
      data-tahoe-tooltip-scope="true"
      data-wedding-surface="true"
      className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
    >
      <TahoeDelegatedTooltips />

      <header className="px-3 sm:px-6 pt-3 pb-2 bg-transparent flex flex-col xl:flex-row xl:items-center justify-between gap-2.5 shrink-0">
        <div className="min-w-0 py-0.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight whitespace-normal break-words">
            Wedding Senders &amp; Connectors
          </h1>
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
            Configure Our Number (&ldquo;Wedding Invite&rdquo;) vs Your Own Number, webhooks, calendar feeds, and privacy vaults
          </p>
        </div>
        <button
          type="button"
          disabled={!wedding}
          onClick={() => {
            if (wedding) onNavigateWeddingSubTab('broadcast');
          }}
          data-tahoe-tooltip={
            !wedding ? 'Select a wedding from All Weddings to compose broadcasts' : undefined
          }
          className={`h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 self-start md:self-auto shrink-0 ${
            !wedding
              ? 'bg-slate-200 dark:bg-white/10 text-slate-400 cursor-not-allowed opacity-60'
              : 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white cursor-pointer'
          }`}
        >
          <Send className="w-3.5 h-3.5" />
          <span>Open Broadcast Studio</span>
        </button>
      </header>

      <div
        id="wedding-os-workspace"
        data-wedding-surface="true"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        className="@container flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto overflow-x-hidden lg:overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-4"
      >
        <SalonKpiStrip visible columns={4}>
          <SalonKpiCard
            label="Connectors Ready"
            value={6}
            subtext="WhatsApp, Webhooks, .ics & Vault"
            tone="teal"
            isActive={category === 'all'}
            onClick={() => setCategory('all')}
            microVisual={<MicroGradientRing pct={100} tone="teal" sizePx={36} />}
          />
          <SalonKpiCard
            label="Active Sender"
            value={senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName}
            subtext={senderCfg.mode === 'platform_shared' ? 'Shared instant line' : ownPhone}
            tone="blue"
            isActive={category === 'senders'}
            onClick={() => setCategory((prev) => (prev === 'senders' ? 'all' : 'senders'))}
          />
          <SalonKpiCard
            label="Live Sync Endpoints"
            value="2 / 2"
            subtext="Meta Webhook & Apple/Google .ics"
            tone="amber"
            isActive={category === 'sync'}
            onClick={() => setCategory((prev) => (prev === 'sync' ? 'all' : 'sync'))}
          />
          <SalonKpiCard
            label="Vault & Audio Policy"
            value={`${wedding?.idRetentionDays || 10}d ID`}
            subtext="Zero-audio + auto-purge active"
            tone="blue"
            isActive={category === 'security'}
            onClick={() => setCategory((prev) => (prev === 'security' ? 'all' : 'security'))}
          />
        </SalonKpiStrip>

        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
        <SalonAdaptiveFilterDrawer
          mode={connectorFilterController.mode}
          isDockedOpen={connectorFilterController.isDockedOpen}
          isOverlayOpen={connectorFilterController.isOverlayOpen}
          onCloseOverlay={connectorFilterController.closeOverlay}
          width={248}
        >
          <div className="flex flex-col h-full min-h-0 overflow-hidden">
            <div className="p-3 pb-2 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">Filters</span>
              <div className="flex items-center gap-1 shrink-0">
                {(category !== 'all' || searchQuery.trim() !== '') && (
                  <button
                    type="button"
                    onClick={() => {
                      setCategory('all');
                      setSearchQuery('');
                    }}
                    className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {connectorFilterController.mode !== 'overlay' && (
                  <button
                    type="button"
                    onClick={connectorFilterController.mode === 'docked' ? connectorFilterController.toggleFilters : connectorFilterController.closeOverlay}
                    aria-label="Hide filters panel"
                    data-tahoe-tooltip={connectorFilterController.mode === 'docked' ? 'Hide Filters Panel' : 'Close Filters'}
                    className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
                  >
                    {connectorFilterController.mode === 'docked' ? (
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    ) : (
                      <X className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="px-3 pt-2 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
              <SalonAtlasFilterSection
                layoutId="wedding-connectors-atlas"
                domainLabel="Category"
                hasDateValues={false}
                isVisible={viewMode === 'atlas'}
              />

              <SalonFilterDisclosureSection
                title="Connector Category"
                isOpen={catSectionOpen}
                onToggle={() => setCatSectionOpen((v) => !v)}
                summary={
                  category === 'all'
                    ? 'All'
                    : category === 'senders'
                    ? 'Senders'
                    : category === 'sync'
                    ? 'Sync & .ics'
                    : 'Privacy Vault'
                }
              >
                {[
                  { value: 'all', label: 'All Connectors', count: 6 },
                  { value: 'senders', label: 'WhatsApp Senders', count: 2 },
                  { value: 'sync', label: 'Guest Sync & .ics', count: 2 },
                  { value: 'security', label: 'Privacy Vault & Audio', count: 2 },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCategory(opt.value as any)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      category === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>
            </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
          <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={880} className="shrink-0">
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              {!connectorFilterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={connectorFilterController.mode !== 'docked' && connectorFilterController.isOverlayOpen}
                  compact={connectorFilterController.isToolbarCompact}
                  onClick={connectorFilterController.toggleFilters}
                  activeCount={category !== 'all' ? 1 : 0}
                />
              )}
            </div>

            <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
              <SalonToolbarSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search connectors"
                compact={connectorFilterController.isSearchCompact}
              />
              <SalonToolbarOverflowMenu
                compact={connectorFilterController.isToolbarCompact || connectorFilterController.isRightDocked ? true : undefined}
                viewToggle={{
                  layoutId: 'wedding-connectors-view',
                  ariaLabel: 'Connectors view layout',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as 'grid' | 'table' | 'atlas'),
                  options: appendAtlasViewOption([
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ]),
                }}
                items={[]}
              />
              <SalonToolbarIconButton
                icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
                label="Refresh connector status"
                title="Refresh connector status"
                onClick={() => void reload()}
              />
            </div>
          </SalonToolbarBar>

          <div
            ref={connectorsScrollRef}
            data-salon-scroll-canvas="true"
            className="@container flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none pb-6 salon-grid-shadow-canvas"
          >
            {loading && !wedding && !loadFailed ? (
              <div className={SALON_STANDARD_GRID_COLS_CLASS}>
                {[0, 1, 2, 3, 4, 5].map((i) => (
                  <div
                    key={i}
                    className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3 animate-pulse"
                  >
                    <div className="flex items-center gap-3">
                      <div className="w-10 h-10 rounded-xl bg-slate-200/70 dark:bg-white/10" />
                      <div className="space-y-1.5 flex-1">
                        <div className="h-3.5 w-32 rounded bg-slate-200/70 dark:bg-white/10" />
                        <div className="h-2.5 w-20 rounded bg-slate-200/60 dark:bg-white/10" />
                      </div>
                    </div>
                    <div className="h-8 rounded-lg bg-slate-200/60 dark:bg-white/[0.06]" />
                    <div className="h-8 rounded-xl bg-slate-200/60 dark:bg-white/[0.06]" />
                  </div>
                ))}
              </div>
            ) : !loading && loadFailed ? (
              <div className="salon-tahoe-grid-card rounded-2xl p-6 text-center space-y-3">
                <p className="text-sm font-semibold text-slate-900 dark:text-white">
                  Unable to load Wedding Connector state
                </p>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  Check studio connection and retry loading active sender credentials.
                </p>
                <button
                  type="button"
                  onClick={() => void reload()}
                  className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  <span>Retry Connector Sync</span>
                </button>
              </div>
            ) : connectorCards.length === 0 ? (
              <SalonEmptyState
                icon={<Link2 className="w-5 h-5" />}
                title="No connectors match your search"
                hint="Clear search or reset Category filter."
                secondaryLabel="Reset Filters"
                onSecondaryAction={() => {
                  setCategory('all');
                  setSearchQuery('');
                }}
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId="wedding-connectors-atlas"
                domainLabel="Category"
                gridPageSize={6}
                items={connectorCards.map((c, index) => ({
                  id: c.id,
                  index,
                  title: c.name,
                  subtitle: c.tagline,
                  metric: c.detail,
                  statusLabel: c.statusLabel,
                  statusBadgeClass: `${SALON_STATUS_BADGE_BASE} ${
                    c.isActiveSender
                      ? SALON_BENTO_STATUS_SURFACES.teal
                      : SALON_BENTO_STATUS_SURFACES.slate
                  }`,
                  domainGroup:
                    c.category === 'senders'
                      ? 'WhatsApp Senders'
                      : c.category === 'sync'
                      ? 'Guest Sync & .ics'
                      : 'Privacy Vault & Audio',
                  isSelected: activePanel === c.id,
                }))}
                onSelectItem={(item) => {
                  const target = connectorCards[item.index];
                  setViewMode('grid');
                  triggerConnectorPulse(item.id);
                  if (target) setActivePanel(target.id);
                }}
                onFocusGroup={(groupKey) => {
                  if (groupKey.includes('Sender')) setCategory('senders');
                  else if (groupKey.includes('Sync')) setCategory('sync');
                  else if (groupKey.includes('Vault')) setCategory('security');
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            ) : (
              <>
                {viewMode === 'table' && (
                  <div className="@container hidden lg:flex h-fit max-h-full flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                    <div className="overflow-x-auto overscroll-x-contain flex-initial min-h-0 scrollbar-none">
                      <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                        <thead className="sticky top-0 z-10">
                          <tr>
                            <th className="py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">Connector</th>
                            <th className="hidden @[700px]:table-cell py-2.5 px-3 text-left align-middle whitespace-nowrap text-[11px] font-semibold">Endpoint / Detail</th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">Status</th>
                            <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">Action</th>
                          </tr>
                        </thead>
                        <tbody>
                          {connectorCards.map((c) => {
                            const isSelected = activePanel === c.id;
                            return (
                              <tr
                                key={c.id}
                                data-salon-selected={isSelected ? 'true' : undefined}
                                onClick={() => setActivePanel(c.id)}
                                className={`cursor-pointer ${
                                  isSelected ? 'salon-row-selected' : ''
                                } ${highlightedConnectorId === c.id ? 'salon-atlas-target-ring' : ''}`}
                              >
                                <td className="py-2.5 px-3 align-middle text-left">
                                  <p className="font-semibold text-slate-900 dark:text-white">{c.name}</p>
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">{c.specs.join(' · ')}</p>
                                </td>
                                <td className="hidden @[700px]:table-cell py-2.5 px-3 align-middle text-left font-mono text-[11px] text-slate-600 dark:text-zinc-300 break-all">
                                  {c.detail}
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <span className={`text-xs font-semibold ${c.isActiveSender ? 'text-teal-700 dark:text-teal-300' : 'text-slate-500 dark:text-zinc-400'}`}>
                                    {c.statusLabel}
                                  </span>
                                </td>
                                <td className="py-2.5 px-3 align-middle text-center">
                                  <SalonViewActionButton
                                    onClick={() => setActivePanel(c.id)}
                                    isSelected={isSelected}
                                    tooltip={`Configure ${c.name}`}
                                    label={`Configure ${c.name}`}
                                  />
                                </td>
                              </tr>
                            );
                          })}
                        </tbody>
                      </table>
                    </div>
                  </div>
                )}

                <SalonZoomCanvas modeKey="wedding-connectors-grid" className={viewMode === 'table' ? 'lg:hidden' : ''}>
                  <div className={viewMode === 'grid' ? SALON_STANDARD_GRID_COLS_CLASS : SALON_MOBILE_CARD_GRID_CLASS}>
                    {connectorCards.map((c) => {
                      const isSelected = activePanel === c.id;
                      return (
                        <article
                          key={c.id}
                          data-salon-selected={isSelected ? 'true' : undefined}
                          onClick={() => setActivePanel(c.id)}
                          className={`salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3 min-w-0 cursor-pointer ${
                            isSelected ? 'salon-card-selected' : ''
                          } ${highlightedConnectorId === c.id ? 'salon-atlas-target-ring' : ''}`}
                        >
                          <div className="space-y-3">
                            <div className="flex items-start gap-3 min-w-0">
                              <div className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${c.iconBg}`}>
                                {c.icon}
                              </div>
                              <div className="min-w-0 flex-1">
                                <h2 className="font-semibold text-sm text-slate-900 dark:text-zinc-100 leading-snug whitespace-normal break-words">
                                  {c.name}
                                </h2>
                                <span
                                  className={`text-[11px] font-semibold inline-block mt-0.5 ${
                                    c.isActiveSender
                                      ? 'text-teal-700 dark:text-teal-300'
                                      : 'text-slate-500 dark:text-zinc-400'
                                  }`}
                                >
                                  {c.statusLabel}
                                </span>
                              </div>
                            </div>

                            <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">{c.tagline}</p>

                            <div className="salon-tahoe-inset-well rounded-xl px-2.5 py-1.5 text-[11px] font-mono text-slate-700 dark:text-zinc-300 whitespace-normal break-all tabular-nums">
                              {c.detail}
                            </div>

                            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                              {c.specs.join(' · ')}
                            </div>
                          </div>

                          <div
                            onClick={(e) => e.stopPropagation()}
                            className="mt-auto pt-3 border-t border-slate-200/70 dark:border-white/[0.08] grid grid-cols-2 gap-2"
                          >
                            <button
                              type="button"
                              onClick={() => setActivePanel(c.id)}
                              className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                                isSelected
                                  ? 'bg-teal-700 dark:bg-teal-600 text-white'
                                  : 'salon-tahoe-control-pill text-slate-800 dark:text-zinc-100'
                              }`}
                            >
                              <Key className="w-3.5 h-3.5 shrink-0" />
                              <span>Configure</span>
                            </button>

                            {c.id === 'our_number' ? (
                              <button
                                type="button"
                                disabled={savingSender}
                                onClick={() => void selectSharedNumber()}
                                className="h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#17181b] text-slate-700 dark:text-zinc-200 cursor-pointer disabled:opacity-50"
                              >
                                {senderCfg.mode === 'platform_shared' ? 'Active' : 'Use Shared'}
                              </button>
                            ) : c.id === 'own_number' ? (
                              <button
                                type="button"
                                onClick={() => setActivePanel('own_number')}
                                className="h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#17181b] text-slate-700 dark:text-zinc-200 cursor-pointer"
                              >
                                {senderCfg.mode === 'agency_waba' ? 'Active' : 'Setup Brand'}
                              </button>
                            ) : c.id === 'meta_webhook' ? (
                              <button
                                type="button"
                                onClick={async () => {
                                  await copyTextSafe(webhookCallbackUrl);
                                  notifyConnector('Copied Meta Cloud API Webhook URL', 'info');
                                }}
                                className="h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#17181b] text-slate-700 dark:text-zinc-200 cursor-pointer"
                              >
                                <Copy className="w-3 h-3 shrink-0" />
                                <span>Copy URL</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() =>
                                  onNavigateWeddingSubTab(
                                    c.id === 'ics_feed' ? 'live_control' : c.id === 'vault' ? 'retention' : 'triage'
                                  )
                                }
                                className="h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#17181b] text-slate-700 dark:text-zinc-200 cursor-pointer"
                              >
                                <span>Open Module</span>
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                </SalonZoomCanvas>
              </>
            )}

            {/* Multi-WABA Agency Pool & Per-Wedding Sender Override */}
            <div className="mt-4 grid grid-cols-1 lg:grid-cols-2 gap-3">
              <div className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Agency Multi-Number WABA Pool
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Connect extra Meta WhatsApp numbers for dedicated high-volume weddings
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setPoolFormOpen((v) => !v)}
                    className="h-7.5 px-2.5 rounded-xl bg-teal-700 text-white text-[11px] font-semibold cursor-pointer"
                  >
                    {poolFormOpen ? 'Cancel' : '+ Add WABA'}
                  </button>
                </div>

                {poolFormOpen && (
                  <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/90 dark:bg-[#17181b] p-3 space-y-2.5">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="min-w-0">
                        <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                          <Smartphone className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" />
                          <span>1-Click Connect via Meta v5 (CoEx QR / Cloud API)</span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Scan host or concierge QR — automatically mirrors replies and binds this wedding
                        </p>
                      </div>
                      <button
                        type="button"
                        disabled={launchingMetaCoex || !senderCfg.metaAppId || !senderCfg.metaConfigId}
                        onClick={() => void handleLaunchWeddingMetaCoex(wedding ? 'wedding_override' : 'pool', poolLabel || wedding?.title)}
                        className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-[11px] font-semibold disabled:opacity-45 cursor-pointer shrink-0"
                      >
                        {launchingMetaCoex ? 'Connecting' : 'Connect via Meta v5'}
                      </button>
                    </div>

                    <input
                      type="text"
                      value={poolLabel}
                      onChange={(e) => setPoolLabel(e.target.value)}
                      placeholder="Sender Label (e.g., VIP Concierge or Sharma Family Phone)"
                      className={WEDDING_SLATE_INPUT_CLASS}
                    />

                    <div className="pt-1 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                      <button
                        type="button"
                        onClick={() => setShowPoolManual((v) => !v)}
                        className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 cursor-pointer"
                      >
                        {showPoolManual ? 'Hide Manual Setup (Advanced)' : 'Manual Setup (Advanced)'}
                      </button>

                      {showPoolManual && (
                        <>
                          <div className="grid grid-cols-2 gap-2">
                            <input
                              type="tel"
                              value={poolPhone}
                              onChange={(e) => setPoolPhone(e.target.value)}
                              placeholder="+91 98201 00000"
                              className={WEDDING_SLATE_INPUT_CLASS}
                            />
                            <input
                              type="text"
                              value={poolPid}
                              onChange={(e) => setPoolPid(e.target.value)}
                              placeholder="Phone Number ID"
                              className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
                            />
                            <input
                              type="text"
                              value={poolWabaId}
                              onChange={(e) => setPoolWabaId(e.target.value)}
                              placeholder="WABA ID"
                              className={`${WEDDING_SLATE_INPUT_CLASS} font-mono col-span-2`}
                            />
                          </div>
                          <input
                            type="password"
                            value={poolToken}
                            onChange={(e) => setPoolToken(e.target.value)}
                            placeholder="Meta Permanent Access Token"
                            className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
                          />
                          <button
                            type="button"
                            disabled={savingSender}
                            onClick={async () => {
                              setSavingSender(true);
                              try {
                                await weddingApiFetch('/planner/waba-pool', {
                                  method: 'POST',
                                  body: JSON.stringify({
                                    label: poolLabel.trim(),
                                    displayPhoneNumber: poolPhone.trim(),
                                    phoneNumberId: poolPid.trim(),
                                    wabaId: poolWabaId.trim(),
                                    accessToken: poolToken.trim() || undefined,
                                  }),
                                });
                                setPoolFormOpen(false);
                                setPoolLabel('');
                                setPoolPhone('');
                                setPoolPid('');
                                setPoolWabaId('');
                                setPoolToken('');
                                await silentReload();
                                notifyConnector('Added WABA number to agency pool', 'success');
                              } catch (err: any) {
                                notifyConnector(err?.message || 'Unable to add WABA number', 'error');
                              } finally {
                                setSavingSender(false);
                              }
                            }}
                            className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer"
                          >
                            Save Manual WABA Number
                          </button>
                        </>
                      )}
                    </div>
                  </div>
                )}

                <div className="space-y-1.5">
                  {(senderCfg.wabaPool || []).length === 0 ? (
                    <p className="text-xs text-slate-500 dark:text-zinc-400">
                      No extra WABA pool numbers added yet. Active weddings default to your primary sender above.
                    </p>
                  ) : (
                    (senderCfg.wabaPool || []).map((entry) => (
                      <div
                        key={entry.entryId}
                        className="rounded-xl border border-slate-200/75 dark:border-white/10 bg-white/90 dark:bg-[#17181b] px-3 py-2 flex items-center justify-between gap-2"
                      >
                        <div className="min-w-0">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {entry.label} · {entry.displayPhoneNumber}
                          </div>
                          <div className="text-[10.5px] font-mono text-slate-500 dark:text-zinc-400">
                            PID {entry.phoneNumberId}
                          </div>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            try {
                              await weddingApiFetch(
                                `/planner/waba-pool/${encodeURIComponent(entry.entryId)}`,
                                { method: 'DELETE' }
                              );
                              await silentReload();
                              notifyConnector('Removed WABA number from pool', 'info');
                            } catch (err: any) {
                              notifyConnector(err?.message || 'Failed to remove WABA', 'error');
                            }
                          }}
                          className="h-7 px-2 rounded-lg text-[11px] font-medium text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer tahoe-touch-target relative"
                        >
                          Remove
                        </button>
                      </div>
                    ))
                  )}
                </div>
              </div>

              {wedding && (
                <div className="salon-tahoe-grid-card rounded-2xl p-4 space-y-2.5">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      Active Wedding Sender Override ({wedding.title})
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Use Agency Default or route this wedding exclusively through a WABA pool number
                    </p>
                  </div>
                  <SalonSelect
                    aria-label="Select WABA override for active wedding"
                    value={
                      wedding.wabaOverride?.useAgencyDefault === false
                        ? wedding.wabaOverride?.wabaEntryId || ''
                        : ''
                    }
                    onChange={async (e) => {
                      const entryId = e.target.value;
                      try {
                        await weddingApiFetch(
                          `/planner/weddings/${encodeURIComponent(wedding._id)}/waba-override`,
                          {
                            method: 'PATCH',
                            body: JSON.stringify(
                              entryId
                                ? { useAgencyDefault: false, wabaEntryId: entryId }
                                : { useAgencyDefault: true }
                            ),
                          }
                        );
                        await silentReload();
                        if (typeof window !== 'undefined') {
                          window.dispatchEvent(new Event(WEDDING_SENDER_EVENT));
                        }
                        notifyConnector(
                          entryId
                            ? `Assigned dedicated WABA sender to ${wedding.title}`
                            : `${wedding.title} reverted to Agency Default sender`,
                          'success'
                        );
                      } catch (err: any) {
                        notifyConnector(err?.message || 'Failed to save wedding sender override', 'error');
                      }
                    }}
                    className="h-9 w-full rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-white/[0.06] px-3 text-base md:text-xs"
                  >
                    <option value="">Use Agency Default Sender ({senderCfg.brandName})</option>
                    {(senderCfg.wabaPool || []).map((p) => (
                      <option key={p.entryId} value={p.entryId}>
                        {p.label} ({p.displayPhoneNumber})
                      </option>
                    ))}
                  </SalonSelect>

                  {/* Invite Wedding Host / Couple to Self-Connect Their WhatsApp */}
                  <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/10 space-y-2">
                    <div className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                      <MailPlus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                      <span>Invite Couple / Family Host to Connect Own WhatsApp</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Sends a secure invite link so the host can scan their own WhatsApp Business App QR and use their Display Name &amp; DP
                    </p>
                    <form onSubmit={handleInviteWeddingHost} className="flex flex-col sm:flex-row gap-2">
                      <input
                        type="text"
                        value={hostInviteName}
                        onChange={(e) => setHostInviteName(e.target.value)}
                        placeholder="Host Name (e.g. Kabir)"
                        className={`${WEDDING_SLATE_INPUT_CLASS} sm:w-36 !h-8`}
                      />
                      <input
                        type="email"
                        required
                        value={hostInviteEmail}
                        onChange={(e) => setHostInviteEmail(e.target.value)}
                        placeholder="host@family.com"
                        className={`${WEDDING_SLATE_INPUT_CLASS} flex-1 !h-8`}
                      />
                      <button
                        type="submit"
                        disabled={invitingHost}
                        className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 disabled:opacity-50 cursor-pointer shrink-0"
                      >
                        <MailPlus className="w-3.5 h-3.5" />
                        <span>{invitingHost ? 'Inviting' : 'Invite Host'}</span>
                      </button>
                    </form>
                    {hostInviteUrl && (
                      <div className="flex items-center justify-between gap-2 px-2.5 py-1.5 rounded-lg bg-emerald-50/80 dark:bg-emerald-500/10 border border-emerald-200/80 dark:border-emerald-500/20 text-[11px]">
                        <span className="font-mono text-emerald-900 dark:text-emerald-200 truncate">{hostInviteUrl}</span>
                        <button
                          type="button"
                          onClick={async () => {
                            await copyTextSafe(hostInviteUrl);
                            setCopiedHostInvite(true);
                            setTimeout(() => setCopiedHostInvite(false), 2000);
                          }}
                          className="font-semibold text-emerald-700 dark:text-emerald-300 shrink-0 cursor-pointer"
                        >
                          {copiedHostInvite ? 'Copied' : 'Copy'}
                        </button>
                      </div>
                    )}
                  </div>
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Non-Blocking Right Split Inspector: Live Sender Chat-List / Tap Mockup & Brand Setup */}
        <SalonSplitInspector
          isOpen={activePanel !== null}
          panelKey={activePanel}
          onClose={() => setActivePanel(null)}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Connector configuration"
        >
          {activePanel === 'our_number' && (
            <div className="p-4 flex flex-col gap-3.5 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Our Number (Start Today)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Nothing to set up. Guests see Wedding Invite straight away
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              {/* Chat list & Tap Card Preview */}
              <div className="space-y-2.5">
                <p className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">In Their Chat List</p>
                <div className="rounded-xl bg-[#111b21] text-white px-3.5 py-2.5 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <div className="w-9 h-9 rounded-full bg-rose-900/60 border border-white/15 flex items-center justify-center shrink-0 text-xs font-semibold">
                      WI
                    </div>
                    <div className="min-w-0">
                      <div className="text-xs font-semibold">Wedding Invite</div>
                      <div className="text-[11px] text-zinc-400">
                        Mehendi is at 4 PM tomorrow at Heritage Resort
                      </div>
                    </div>
                  </div>
                  <span className="text-[10.5px] text-zinc-400 tabular-nums shrink-0">11:02</span>
                </div>

                <div className="text-center text-[11px] text-slate-400 dark:text-zinc-500">
                  ↓ when guests tap the sender
                </div>

                <div className="rounded-xl bg-[#111b21] text-white p-3.5 text-center space-y-1">
                  <div className="w-10 h-10 rounded-full bg-rose-900/60 border border-white/15 flex items-center justify-center mx-auto text-xs font-semibold">
                    WI
                  </div>
                  <div className="text-sm font-semibold">Wedding Invite</div>
                  <div className="text-[11px] text-zinc-400">Verified Platform Channel</div>
                  <div className="text-[10.5px] text-zinc-500">~Wedding Invite</div>
                </div>
              </div>

              <button
                type="button"
                disabled={savingSender}
                onClick={() => void selectSharedNumber()}
                className="mt-auto w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {senderCfg.mode === 'platform_shared' ? 'Active: Using Wedding Invite' : 'Switch to Our Number'}
              </button>
            </div>
          )}

          {activePanel === 'own_number' && (
            <form
              noValidate
              onSubmit={activateOwnNumber}
              className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none"
            >
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Your Own Number (Couple Brand)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Encrypted securely for WhatsApp Cloud &amp; mobile companion sync
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  aria-label="Close inspector"
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <div className="rounded-xl bg-[#111b21] text-white p-3.5 text-center space-y-1">
                <div className="w-10 h-10 rounded-full bg-teal-800/70 border border-white/15 flex items-center justify-center mx-auto text-xs font-semibold">
                  {(brandName || wedding?.title || 'WS').slice(0, 2).toUpperCase()}
                </div>
                <div className="text-sm font-semibold">{brandName || wedding?.title || 'Couple Brand'}</div>
                <div className="text-[11px] text-zinc-400 tabular-nums">
                  {ownPhone || 'Link WhatsApp Business number below'}
                </div>
              </div>

              <div className="block space-y-1">
                <label
                  htmlFor="connector-brand-name-input"
                  className="block text-[11px] font-semibold text-slate-600 dark:text-zinc-300"
                >
                  Display Brand Name
                </label>
                <div className="flex items-center gap-2">
                  <input
                    id="connector-brand-name-input"
                    ref={brandRef}
                    type="text"
                    value={brandName}
                    onChange={(e) => setBrandName(e.target.value)}
                    placeholder={wedding?.title || 'e.g. Kapoor Wedding Desk'}
                    className="flex-1 min-w-0 h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-base md:text-xs text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    disabled={savingSender || brandName.trim().length < 2}
                    onClick={() => void saveBrandNameOnly()}
                    className="h-9 px-3 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                  >
                    {savingSender ? 'Saving' : 'Save Name'}
                  </button>
                </div>
              </div>

              {/* Primary 1-Click Meta v5 QR Connect + Coex Checklist */}
              <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-teal-500/25 p-3 space-y-2.5">
                <div className="space-y-0.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">
                    1-Click Meta Embedded Signup v5 (Coex QR)
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Link the couple or agency WhatsApp Business App number by scanning a QR code — guests see your real Name &amp; DP
                  </p>
                </div>

                <div className="p-2 rounded-lg bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 text-[10.5px] text-amber-900 dark:text-amber-200 space-y-0.5">
                  <div className="font-semibold flex items-center gap-1">
                    <Info className="w-3 h-3 shrink-0" />
                    <span>Pre-Flight Coex Checklist</span>
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5">
                    <li>WhatsApp Business App updated and actively used on phone.</li>
                    <li>Phone <strong>Settings &gt; Account &gt; Business Platform</strong> is empty.</li>
                    <li>Automatic Events &amp; Automatic Labels turned off before QR scan.</li>
                  </ul>
                </div>

                <button
                  type="button"
                  disabled={launchingMetaCoex || !senderCfg.metaAppId || !senderCfg.metaConfigId}
                  onClick={() => void handleLaunchWeddingMetaCoex('agency_primary', brandName)}
                  className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {launchingMetaCoex ? 'Connecting via Meta...' : 'Connect via Meta v5 (Coex QR)'}
                </button>
              </div>

              <div className="pt-1 border-t border-slate-200/70 dark:border-white/10">
                <button
                  type="button"
                  onClick={() => setShowOwnManual((v) => !v)}
                  className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200 cursor-pointer"
                >
                  {showOwnManual ? 'Hide Manual Setup (Advanced)' : 'Manual Setup (Advanced)'}
                </button>
              </div>

              {showOwnManual && (
                <>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      WhatsApp Business Phone
                    </span>
                    <input
                      ref={phoneRef}
                      type="tel"
                      data-salon-phone="true"
                      value={ownPhone}
                      onChange={(e) => setOwnPhone(e.target.value)}
                      className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-base md:text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </label>

                  <div className="grid grid-cols-2 gap-2">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Phone Number ID
                      </span>
                      <input
                        ref={phoneIdRef}
                        type="text"
                        value={phoneNumberId}
                        onChange={(e) => setPhoneNumberId(e.target.value)}
                        placeholder="1098..."
                        className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-base md:text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Meta WABA ID
                      </span>
                      <input
                        ref={wabaIdRef}
                        type="text"
                        value={wabaId}
                        onChange={(e) => setWabaId(e.target.value)}
                        placeholder="2147..."
                        className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-base md:text-xs font-mono text-slate-900 dark:text-white"
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Meta Permanent Access Token
                    </span>
                    <div className="relative flex items-center">
                      <input
                        type={showAccessToken ? 'text' : 'password'}
                        value={accessTokenInput}
                        onChange={(e) => setAccessTokenInput(e.target.value)}
                        placeholder={
                          senderCfg.hasAccessToken
                            ? `Encrypted token saved (${senderCfg.accessTokenMask || '••••'}) — leave blank to keep`
                            : 'Paste Meta Graph System User token'
                        }
                        className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 pl-3 pr-9 text-base md:text-xs font-mono text-slate-900 dark:text-white"
                      />
                      <button
                        type="button"
                        onClick={() => setShowAccessToken((v) => !v)}
                        aria-label={showAccessToken ? 'Hide access token' : 'Show access token'}
                        data-tahoe-tooltip={showAccessToken ? 'Hide Token' : 'Show Token'}
                        className="tahoe-touch-target absolute right-1.5 w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                      >
                        {showAccessToken ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>
                  </label>

              <div className="rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 py-2.5">
                <TahoeSwitchRow
                  checked={coEx}
                  onChange={setCoEx}
                  title="Sync mobile WhatsApp replies (CoEx Echo)"
                  description="Mirrors hand-typed WhatsApp Business app replies directly into Wedding Chats"
                  size="mini"
                  accent="teal"
                />
              </div>

              <button
                type="submit"
                disabled={savingSender}
                className="mt-auto w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingSender
                  ? 'Saving'
                  : senderCfg.mode === 'agency_waba'
                  ? 'Save Manual Number Changes'
                  : 'Save Manual Number Setup'}
              </button>
                </>
              )}
            </form>
          )}

          {activePanel === 'meta_webhook' && (
            <div className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Meta Cloud API Webhook Setup
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Connect Meta Developer Console to Wedding OS reply triage &amp; CoEx
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  aria-label="Close inspector"
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <div className="space-y-2 rounded-xl bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-3">
                <p className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                  Callback URL
                </p>
                <p className="text-[11px] font-mono break-all text-slate-700 dark:text-zinc-200">
                  {webhookCallbackUrl}
                </p>
                <button
                  type="button"
                  onClick={async () => {
                    await copyTextSafe(webhookCallbackUrl);
                    notifyConnector('Copied Meta Cloud API Webhook URL', 'info');
                  }}
                  className="h-8 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/15 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                >
                  <Copy className="w-3 h-3" />
                  <span>Copy Webhook URL</span>
                </button>
              </div>

              <div className="space-y-1.5 rounded-xl bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-3 text-xs text-slate-600 dark:text-zinc-300">
                <p className="font-semibold text-slate-800 dark:text-zinc-100 text-[11px]">
                  Verification &amp; Subscribed Fields
                </p>
                <p className="text-[11px] leading-relaxed">
                  Webhook verification is secured automatically by your deployment settings. Subscribe to incoming messages and mobile reply sync events.
                </p>
              </div>

              <button
                type="button"
                onClick={() => onNavigateWeddingSubTab('triage')}
                className="mt-auto w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                Open Reply Triage Queue
              </button>
            </div>
          )}

          {(activePanel === 'ics_feed' || activePanel === 'vault' || activePanel === 'zero_audio') && (
            <div className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  {activePanel === 'ics_feed'
                    ? 'Live Calendar (.ics) Sync'
                    : activePanel === 'vault'
                    ? 'Private ID & Media Vault'
                    : 'Zero-Audio Meta Policy'}
                </h3>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                {activePanel === 'ics_feed'
                  ? 'Every ceremony delay or contingency venue update automatically reflects in guest Apple and Google Calendar subscriptions.'
                  : activePanel === 'vault'
                  ? 'Encrypted storage isolates Aadhaar/Passport documents from general hotel & catering spreadsheets.'
                  : 'Inbound WhatsApp voice notes never download audio files to Tharo storage; planners click Open in WhatsApp safely.'}
              </p>
              {activePanel === 'ics_feed' && wedding?.subdomainSlug && (
                <div className="space-y-2 rounded-xl bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-3">
                  <p className="text-[11px] font-mono break-all text-slate-700 dark:text-zinc-200">
                    {buildWeddingAbsoluteUrl(wedding.subdomainSlug, 'calendar.ics')}
                  </p>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={async () => {
                        await copyTextSafe(buildWeddingAbsoluteUrl(wedding.subdomainSlug, 'calendar.ics'));
                        notifyConnector('Copied live Calendar (.ics) feed URL', 'info');
                      }}
                      className="h-8 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/15 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Copy className="w-3 h-3" />
                      <span>Copy Feed URL</span>
                    </button>
                    <a
                      href={buildWeddingAbsoluteUrl(wedding.subdomainSlug, 'calendar.ics')}
                      target="_blank"
                      rel="noreferrer"
                      className="h-8 px-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-[11px] font-semibold inline-flex items-center gap-1"
                    >
                      <span>Download .ics</span>
                    </a>
                  </div>
                </div>
              )}
              <button
                type="button"
                onClick={() =>
                  onNavigateWeddingSubTab(
                    activePanel === 'ics_feed'
                      ? 'live_control'
                      : activePanel === 'vault'
                      ? 'retention'
                      : 'triage'
                  )
                }
                className="mt-auto w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
              >
                Manage in Wedding Workspace
              </button>
            </div>
          )}
        </SalonSplitInspector>
        </div>
      </div>

      <SalonValidationPopover error={validationErr} onDismiss={() => setValidationErr(null)} />
      <SalonNoticeToast notice={savedNotice} onDismiss={() => setSavedNotice(null)} />
    </div>
  );
}

/* ==========================================================================
   3. ISOLATED WEDDING AUTOMATIONS STUDIO (Matches AutomationView.tsx Ergonomics)
   ========================================================================== */

interface WeddingAutomationRule {
  id: string;
  title: string;
  category: 'rsvp' | 'logistics' | 'privacy';
  triggerLabel: string;
  gateLabel: string;
  actionLabel: string;
  timingValue: string;
  desc: string;
  targetTab: string;
  enabled: boolean;
}

export function WeddingAutomationsView({
  onNavigateWeddingSubTab,
}: {
  isDarkMode?: boolean;
  onNavigateWeddingSubTab: (subTab: string) => void;
}) {
  const { wedding, households, ceremonies, wabaConfig, silentReload } = useActiveWeddingBundle();
  const rsvpCfg = wedding?.rsvpConfig || {};
  const prepEnabled = rsvpCfg.prepReminderEnabled !== false;
  const autoRsvpEnabled = rsvpCfg.autoRsvpNudgeEnabled !== false;
  const autoRoomGuardEnabled = rsvpCfg.autoRoomRevealGuardEnabled !== false;
  const prepLeadMins = Number(rsvpCfg.prepReminderLeadMinutes ?? 120);
  const gate3Enabled = rsvpCfg.gate3TravelFilterEnabled !== false;
  const transitMins = Number(rsvpCfg.transitBufferMinutes ?? 45);
  const idRetDays = Number(wedding?.idRetentionDays ?? 10);
  const galleryRetDays = Number(wedding?.galleryRetentionDays ?? 45);

  const rules = useMemo<WeddingAutomationRule[]>(
    () => [
      {
        id: 'auto_prep',
        title: 'Ceremony Prep & Delay Rules',
        category: 'rsvp',
        triggerLabel: 'Before Ceremony Start',
        gateLabel: gate3Enabled ? `Arrival Window + Check-In Check` : 'Invited & Confirmed Only',
        actionLabel: `Send via ${wabaConfig.mode === 'platform_shared' ? 'Wedding Invite' : wabaConfig.brandName}`,
        timingValue: `${prepLeadMins}m before start · ${transitMins}m transit buffer`,
        desc: 'Dispatches WhatsApp prep reminders automatically unless travel arrival delays past attendance cutoff or crew hasn’t checked in the family.',
        targetTab: 'ceremonies',
        enabled: prepEnabled,
      },
      {
        id: 'auto_rsvp',
        title: 'Gentle RSVP Reminder Cadence',
        category: 'rsvp',
        triggerLabel: 'Pending RSVP',
        gateLabel: 'Exclude Declined & Unlinked',
        actionLabel: `Sync D-7 / D-2 Queue`,
        timingValue: 'D-7 & D-2 auto-nudge',
        desc: 'Sends personalized reminder via active WhatsApp sender to undecided households cleanly excluding Declined.',
        targetTab: 'live_control',
        enabled: autoRsvpEnabled,
      },
      {
        id: 'auto_pickup',
        title: 'Airport Arrival Batch & Transit Guard',
        category: 'logistics',
        triggerLabel: 'Flight / PNR Submitted',
        gateLabel: 'Match Terminal & Window',
        actionLabel: 'Re-sync Crew Check-In',
        timingValue: `${transitMins} min transit buffer`,
        desc: 'Uses configurable transit buffer to determine when arriving guests can make a ceremony, and auto-requeues reminders once crew checks them in.',
        targetTab: 'pickups',
        enabled: gate3Enabled,
      },
      {
        id: 'auto_reveal',
        title: 'Hidden from Guests Room Guard',
        category: 'logistics',
        triggerLabel: 'Auto-Suggest Suites',
        gateLabel: 'Hold Draft Privacy Lock',
        actionLabel: 'Publish on Planner Trigger',
        timingValue: 'Instant Lock Hold',
        desc: 'Hides hotel suite numbers from guests and host exports until explicitly lifted in Rooms studio.',
        targetTab: 'rooms',
        enabled: autoRoomGuardEnabled,
      },
      {
        id: 'auto_retention',
        title: 'Split ID Purge + Keepsake Vault',
        category: 'privacy',
        triggerLabel: 'Wedding Check-Out Complete',
        gateLabel: 'Separate Sensitive Docs',
        actionLabel: 'Purge IDs · Open Memories',
        timingValue: `${idRetDays}d IDs / ${galleryRetDays}d Gallery`,
        desc: 'Schedules automatic Aadhaar/Passport wipe post-checkout while keeping memories live per wedding retention policy.',
        targetTab: 'retention',
        enabled: true,
      },
    ],
    [
      prepEnabled,
      autoRsvpEnabled,
      autoRoomGuardEnabled,
      prepLeadMins,
      gate3Enabled,
      transitMins,
      idRetDays,
      galleryRetDays,
      wabaConfig,
    ]
  );

  const [catFilter, setCatFilter] = useState<'all' | 'rsvp' | 'logistics' | 'privacy'>('all');
  const [stateFilter, setStateFilter] = useState<'all' | 'enabled' | 'paused'>('all');
  const [search, setSearch] = useState('');
  const [libOpen, setLibOpen] = useState(true);
  const [triggerStateOpen, setTriggerStateOpen] = useState(true);
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [logsPanelOpen, setLogsPanelOpen] = useState(false);
  const [inspectorTab, setInspectorTab] = useState<'config' | 'dry_run' | 'logs'>('config');

  const [leadInput, setLeadInput] = useState(String(prepLeadMins));
  const [transitInput, setTransitInput] = useState(String(transitMins));
  const [savingAuto, setSavingAuto] = useState(false);
  const [testNotice, setTestNotice] = useState<{
    id?: string;
    message: string;
    tone?: 'info' | 'success' | 'error';
  } | null>(null);

  const [runLogData, setRunLogData] = useState<{
    queuedPrep: number;
    queuedNudge: number;
    queuedLive: number;
    completedCount: number;
    gateDiagnostics?: {
      gate1Skipped: number;
      gate2Skipped: number;
      gate3Suppressed: number;
      cancelledNudges: number;
      prepDisabledCancelled: number;
    };
    recentJobs: Array<{
      _id: string;
      recipientName: string;
      recipientPhoneE164?: string;
      autoStage?: string;
      status: string;
      lastError?: string;
      scheduledFor?: string;
      sentAt?: string;
      isDemoSimulated?: boolean;
    }>;
  } | null>(null);
  const [loadingLogs, setLoadingLogs] = useState(false);

  const [dryHouseholdId, setDryHouseholdId] = useState('');
  const [dryCeremonyId, setDryCeremonyId] = useState('');
  const [dryRunning, setDryRunning] = useState(false);
  const [dryResult, setDryResult] = useState<{
    eligibleCount: number;
    skippedCounts: { gate1: number; gate2: number; gate3: number; total: number };
    skippedSamples: Array<{ name: string; reason: string; gateStage: string }>;
    sampleBody?: string;
  } | null>(null);

  useEffect(() => {
    setLeadInput(String(prepLeadMins));
  }, [prepLeadMins]);

  useEffect(() => {
    setTransitInput(String(transitMins));
  }, [transitMins]);

  useEffect(() => {
    if (!dryHouseholdId && households.length > 0) {
      setDryHouseholdId(households[0]._id);
    }
  }, [dryHouseholdId, households]);

  useEffect(() => {
    if (!dryCeremonyId && ceremonies.length > 0) {
      setDryCeremonyId(ceremonies[0]._id);
    }
  }, [dryCeremonyId, ceremonies]);

  const notifyAuto = (message: string, tone: 'info' | 'success' | 'error' = 'success') => {
    setTestNotice({ id: String(Date.now()), message, tone });
  };

  const selectedRule = useMemo(
    () => rules.find((r) => r.id === selectedRuleId) || null,
    [rules, selectedRuleId]
  );

  const inspectorOpen = selectedRule !== null || logsPanelOpen;
  const filterController = useSalonFilterController(
    'tharo_wedding_auto_library_open',
    false,
    inspectorOpen,
    'wedding-os-workspace'
  );

  const fetchReminderLogs = async () => {
    if (!wedding?._id) return;
    setLoadingLogs(true);
    try {
      const logRes = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/reminders/log`
      );
      setRunLogData(logRes);
    } catch (err: any) {
      notifyAuto(err?.message || 'Unable to load execution run logs', 'error');
    } finally {
      setLoadingLogs(false);
    }
  };

  useEffect(() => {
    if (wedding?._id) {
      void fetchReminderLogs();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wedding?._id]);

  const persistRsvpConfigPatch = async (patch: Record<string, unknown>, label: string) => {
    if (!wedding?._id) return;
    setSavingAuto(true);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/invite-config`, {
        method: 'PATCH',
        body: JSON.stringify({ rsvpConfig: patch }),
      });
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/reminders/sync`, {
        method: 'POST',
      });
      await silentReload();
      await fetchReminderLogs();
      notifyAuto(`${label} — saved & reminder schedule updated`, 'success');
    } catch (err: any) {
      notifyAuto(err?.message || 'Unable to update automation configuration', 'error');
    } finally {
      setSavingAuto(false);
    }
  };

  const toggleRuleEnabled = async (rule: WeddingAutomationRule) => {
    if (rule.id === 'auto_prep') {
      await persistRsvpConfigPatch(
        { prepReminderEnabled: !rule.enabled },
        !rule.enabled ? 'Prep Reminders Enabled' : 'Prep Reminders Paused'
      );
      return;
    }
    if (rule.id === 'auto_rsvp') {
      await persistRsvpConfigPatch(
        { autoRsvpNudgeEnabled: !rule.enabled },
        !rule.enabled ? 'Auto RSVP Reminders Enabled' : 'Auto RSVP Reminders Paused'
      );
      return;
    }
    if (rule.id === 'auto_pickup') {
      await persistRsvpConfigPatch(
        { gate3TravelFilterEnabled: !rule.enabled },
        !rule.enabled ? 'Gate 3 Travel Guard Enabled' : 'Gate 3 Travel Guard Paused'
      );
      return;
    }
    if (rule.id === 'auto_reveal') {
      await persistRsvpConfigPatch(
        { autoRoomRevealGuardEnabled: !rule.enabled },
        !rule.enabled ? 'Room Reveal Privacy Guard Enabled' : 'Room Reveal Privacy Guard Paused'
      );
      return;
    }
    onNavigateWeddingSubTab(rule.targetTab);
  };

  const runLiveReminderSyncCheck = async () => {
    if (!wedding?._id) return;
    setSavingAuto(true);
    try {
      const syncRes = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/reminders/sync`,
        {
          method: 'POST',
        }
      );
      const logRes = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/reminders/log`
      );
      setRunLogData(logRes);
      const jobsCount = Array.isArray(logRes?.recentJobs) ? logRes.recentJobs.length : 0;
      const queuedCount = syncRes?.queuedCount ?? 0;
      notifyAuto(
        `Reminder engine synced: ${queuedCount} active updates · ${jobsCount} recent tracked jobs in DB`,
        'success'
      );
    } catch (err: any) {
      notifyAuto(err?.message || 'Unable to inspect reminder log', 'error');
    } finally {
      setSavingAuto(false);
    }
  };

  const runGateDryTest = async () => {
    if (!wedding?._id || !dryHouseholdId) return;
    setDryRunning(true);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/messages/custom/preview`,
        {
          method: 'POST',
          body: JSON.stringify({
            audienceMode: 'household',
            messageTemplate:
              'Namaste {{salutation}} {{household_name}}! Prep reminder check — portal: {{portal_link}}',
            householdIds: [dryHouseholdId],
            ceremonyId: dryCeremonyId || undefined,
            ceremonyGateMode: 'full_3_gate',
          }),
        }
      );
      const targets = Array.isArray(res?.targets) ? res.targets : [];
      setDryResult({
        eligibleCount: targets.length,
        skippedCounts: res?.skippedCounts || { gate1: 0, gate2: 0, gate3: 0, total: 0 },
        skippedSamples: Array.isArray(res?.skippedSamples) ? res.skippedSamples : [],
        sampleBody: targets[0]?.renderedMessage || targets[0]?.resolvedBody,
      });
    } catch (err: any) {
      notifyAuto(err?.message || 'Unable to run Ceremony Rule dry test', 'error');
    } finally {
      setDryRunning(false);
    }
  };

  const filteredRules = useMemo(() => {
    const q = search.trim().toLowerCase();
    return rules.filter((r) => {
      if (catFilter !== 'all' && r.category !== catFilter) return false;
      if (stateFilter === 'enabled' && !r.enabled) return false;
      if (stateFilter === 'paused' && r.enabled) return false;
      if (!q) return true;
      return (
        r.title.toLowerCase().includes(q) ||
        r.desc.toLowerCase().includes(q) ||
        r.triggerLabel.toLowerCase().includes(q)
      );
    });
  }, [rules, catFilter, stateFilter, search]);

  return (
    <div
      data-tahoe-tooltip-scope="true"
      data-wedding-surface="true"
      className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
    >
      <TahoeDelegatedTooltips />

      <header className="px-3 sm:px-6 pt-3 pb-2 bg-transparent flex flex-col xl:flex-row xl:items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Wedding Automation Studio
          </h1>
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 whitespace-normal break-words">
            Visual trigger-to-action hospitality flows isolated exclusively to Event Planner OS
          </p>
        </div>
        <div className="flex flex-wrap items-center gap-2 self-start md:self-auto">
          <button
            type="button"
            onClick={() => {
              setSelectedRuleId(null);
              setLogsPanelOpen(true);
              setInspectorTab('logs');
              void fetchReminderLogs();
            }}
            className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <Eye className="w-3.5 h-3.5" />
            <span>Run Logs &amp; Dry Test</span>
          </button>
          <button
            type="button"
            disabled={savingAuto}
            onClick={() => void runLiveReminderSyncCheck()}
            className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Play className="w-3.5 h-3.5" />
            <span>{savingAuto ? 'Syncing' : 'Sync Queue'}</span>
          </button>
          <button
            type="button"
            disabled={savingAuto || !wedding?._id}
            onClick={async () => {
              if (!wedding?._id) return;
              setSavingAuto(true);
              try {
                await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/reminders/dispatch-now`, {
                  method: 'POST',
                });
                await fetchReminderLogs();
                notifyAuto(
                  wedding?.isDemo ? 'Demo queue dispatch simulated cleanly.' : 'Dispatched due WhatsApp reminders cleanly.',
                  'success'
                );
              } catch (err: any) {
                notifyAuto(err?.message || 'Unable to dispatch due reminders', 'error');
              } finally {
                setSavingAuto(false);
              }
            }}
            className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{wedding?.isDemo ? 'Test Dispatch (Demo)' : 'Dispatch Due Now'}</span>
          </button>
        </div>
      </header>

      <div
        id="wedding-os-workspace"
        data-wedding-surface="true"
        data-tharo-workspace="true"
        data-salon-mint-selects="true"
        className="@container flex-1 min-h-0 flex flex-col gap-3 overflow-y-auto overflow-x-hidden lg:overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-4"
      >
        <SalonKpiStrip visible columns={4}>
          <SalonKpiCard
            label="Active Rules"
            value={rules.filter((r) => r.enabled).length}
            subtext="Wedding triggers"
            tone="teal"
            isActive={stateFilter === 'enabled'}
            onClick={() => setStateFilter((prev) => (prev === 'enabled' ? 'all' : 'enabled'))}
          />
          <SalonKpiCard
            label="Queued Jobs"
            value={(runLogData?.queuedPrep ?? 0) + (runLogData?.queuedNudge ?? 0) + (runLogData?.queuedLive ?? 0)}
            subtext={`${runLogData?.completedCount ?? 0} sent/simulated`}
            tone="teal"
            isActive={logsPanelOpen}
            onClick={() => {
              setSelectedRuleId(null);
              setLogsPanelOpen(true);
              setInspectorTab('logs');
              void fetchReminderLogs();
            }}
          />
          <SalonKpiCard
            label="Protected Skips"
            value={
              (runLogData?.gateDiagnostics?.gate1Skipped ?? 0) +
              (runLogData?.gateDiagnostics?.gate2Skipped ?? 0) +
              (runLogData?.gateDiagnostics?.gate3Suppressed ?? 0)
            }
            subtext="Opted-out or uninvited families skipped"
            tone="amber"
          />
          <SalonKpiCard
            label="Retention Vault"
            value={`${idRetDays}d / ${galleryRetDays}d`}
            subtext="ID purge & photo archive"
            tone="blue"
            isActive={catFilter === 'privacy'}
            onClick={() => setCatFilter((prev) => (prev === 'privacy' ? 'all' : 'privacy'))}
          />
        </SalonKpiStrip>

        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          width={252}
        >
          <div className="flex flex-col h-full min-h-0 overflow-hidden">
            <div className="p-3 pb-2 flex items-center justify-between gap-2 shrink-0">
              <span className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                Playbook Library
              </span>
              <div className="flex items-center gap-1 shrink-0">
                {(catFilter !== 'all' || stateFilter !== 'all' || search.trim() !== '') && (
                  <button
                    type="button"
                    onClick={() => {
                      setCatFilter('all');
                      setStateFilter('all');
                      setSearch('');
                    }}
                    className="tahoe-touch-target relative text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {filterController.mode !== 'overlay' && (
                  <button
                    type="button"
                    onClick={filterController.mode === 'docked' ? filterController.toggleFilters : filterController.closeOverlay}
                    aria-label="Hide playbook library"
                    data-tahoe-tooltip={filterController.mode === 'docked' ? 'Hide Filters Panel' : 'Close Filters'}
                    className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] flex items-center justify-center cursor-pointer"
                  >
                    {filterController.mode === 'docked' ? (
                      <PanelLeftClose className="w-3.5 h-3.5" />
                    ) : (
                      <X className="w-3.5 h-3.5" />
                    )}
                  </button>
                )}
              </div>
            </div>

            <div className="px-3 pt-2 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
              <SalonFilterDisclosureSection
                title="Workflow Category"
                isOpen={libOpen}
                onToggle={() => setLibOpen((v) => !v)}
                summary={
                  catFilter === 'all'
                    ? 'All'
                    : catFilter === 'rsvp'
                    ? 'Guest RSVP'
                    : catFilter === 'logistics'
                    ? 'Logistics'
                    : 'Privacy Vault'
                }
              >
                {[
                  { value: 'all', label: 'All Workflows', count: rules.length },
                  { value: 'rsvp', label: 'Guest RSVP Nudge', count: rules.filter((r) => r.category === 'rsvp').length },
                  { value: 'logistics', label: 'Hospitality & Rooms', count: rules.filter((r) => r.category === 'logistics').length },
                  { value: 'privacy', label: 'Guest ID Proof & Vault', count: rules.filter((r) => r.category === 'privacy').length },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setCatFilter(opt.value as any)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      catFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>

              <SalonFilterDisclosureSection
                title="Trigger State"
                isOpen={triggerStateOpen}
                onToggle={() => setTriggerStateOpen((v) => !v)}
                summary={stateFilter === 'all' ? 'All' : stateFilter === 'enabled' ? 'Active' : 'Paused'}
              >
                {[
                  { value: 'all', label: 'All Rules', count: rules.length },
                  { value: 'enabled', label: 'Active Only', count: rules.filter((r) => r.enabled).length },
                  { value: 'paused', label: 'Paused Only', count: rules.filter((r) => !r.enabled).length },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setStateFilter(opt.value as any)}
                    className={`tahoe-touch-target relative w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                      stateFilter === opt.value
                        ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                        : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                    }`}
                  >
                    <span>{opt.label}</span>
                    <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>
            </div>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
          <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={780}>
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  compact={filterController.isToolbarCompact}
                  onClick={filterController.toggleFilters}
                  activeCount={(catFilter !== 'all' ? 1 : 0) + (stateFilter !== 'all' ? 1 : 0)}
                />
              )}
              <SalonSegmentedControl
                layoutId="wedding-auto-state"
                ariaLabel="Filter workflow state"
                equalWidth={false}
                value={stateFilter}
                onChange={(v) => setStateFilter(v as any)}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'enabled', label: 'Active' },
                  { value: 'paused', label: 'Paused' },
                ]}
              />
            </div>

            <SalonToolbarSearch
              value={search}
              onChange={setSearch}
              placeholder="Search triggers or actions"
              compact={filterController.isSearchCompact}
            />
          </SalonToolbarBar>

          {/* Dotted Visual Pipeline Canvas (Responsive Vertical Stack on Mobile -> Horizontal Steps on Tablet/Desktop) */}
          <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none salon-grid-shadow-canvas rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/65 dark:bg-[#14151a]/85 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:18px_18px] p-3 sm:p-4 space-y-3">
            {filteredRules.length === 0 ? (
              <SalonEmptyState
                icon={<Workflow className="w-5 h-5" />}
                title="No automation workflows match current filters"
                hint="Clear search or reset Workflow Category and Trigger State filters."
                secondaryLabel="Reset Filters"
                onSecondaryAction={() => {
                  setCatFilter('all');
                  setStateFilter('all');
                  setSearch('');
                }}
              />
            ) : (
            filteredRules.map((r) => {
              const isSelected = selectedRuleId === r.id;
              const isToggleable = r.id !== 'auto_retention';
              return (
                <article
                  key={r.id}
                  data-salon-selected={isSelected ? 'true' : undefined}
                  onClick={() => {
                    setLogsPanelOpen(false);
                    setSelectedRuleId(r.id);
                    setInspectorTab('config');
                  }}
                  className={`rounded-2xl salon-tahoe-grid-card p-4 space-y-3 cursor-pointer ${
                    isSelected ? 'salon-card-selected' : ''
                  }`}
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <Workflow className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                      <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{r.title}</h3>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                        {r.timingValue}
                      </span>
                      {isToggleable ? (
                        <button
                          type="button"
                          disabled={savingAuto}
                          onClick={(e) => {
                            e.stopPropagation();
                            void toggleRuleEnabled(r);
                          }}
                          className={`tahoe-touch-target relative h-7 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                            r.enabled
                              ? 'bg-teal-700/12 dark:bg-teal-400/15 text-teal-800 dark:text-teal-200'
                              : 'bg-slate-100 dark:bg-[#17181b] text-slate-500 dark:text-zinc-400'
                          }`}
                        >
                          {r.enabled ? 'Active · Pause' : 'Paused · Enable'}
                        </button>
                      ) : (
                        <span className="h-7 px-2.5 rounded-lg text-[11px] font-semibold bg-teal-700/12 dark:bg-teal-400/15 text-teal-800 dark:text-teal-200 inline-flex items-center">
                          Protected Privacy Default
                        </span>
                      )}
                    </div>
                  </div>

                  {/* Responsive Node Pipeline: Stacked on Phone -> Horizontal on md+ */}
                  <div className="flex flex-col md:flex-row md:items-center gap-2">
                    <div className="flex-1 rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/[0.08] px-3 py-2 text-xs">
                      <span className="text-[10.5px] font-semibold text-slate-400 block">Trigger</span>
                      <span className="font-semibold text-slate-800 dark:text-zinc-100">{r.triggerLabel}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 hidden md:block shrink-0" />
                    <div className="flex-1 rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/[0.08] px-3 py-2 text-xs">
                      <span className="text-[10.5px] font-semibold text-slate-400 block">Guardrail</span>
                      <span className="font-semibold text-slate-800 dark:text-zinc-100">{r.gateLabel}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 hidden md:block shrink-0" />
                    <div className="flex-1 rounded-xl bg-teal-50/70 dark:bg-teal-950/35 border border-teal-500/20 px-3 py-2 text-xs">
                      <span className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 block">Action</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{r.actionLabel}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <p className="text-slate-500 dark:text-zinc-400">{r.desc}</p>
                    <SalonViewActionButton
                      onClick={() => {
                        setLogsPanelOpen(false);
                        setSelectedRuleId(r.id);
                        setInspectorTab('config');
                      }}
                      isSelected={isSelected}
                      tooltip="Configure & Dry Run"
                      label={`Configure ${r.title}`}
                    />
                  </div>
                </article>
              );
            }))}
          </div>
        </div>

        {/* Right Split Inspector: Rule Timing, Dry-Run Rule Tester & Execution Run Logs */}
        <SalonSplitInspector
          isOpen={inspectorOpen}
          panelKey={selectedRule ? `rule-${selectedRule.id}` : logsPanelOpen ? 'auto-run-logs' : null}
          onClose={() => {
            setSelectedRuleId(null);
            setLogsPanelOpen(false);
          }}
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Workflow step configuration and logs"
        >
          {inspectorOpen && (
            <div className="p-4 flex flex-col gap-3.5 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {selectedRule ? selectedRule.title : 'Automation Diagnostics'}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {selectedRule
                      ? selectedRule.enabled
                        ? 'Enabled in Wedding Studio'
                        : 'Paused'
                      : 'DB Queue Run Logs & Dry-Run Gate Tester'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setSelectedRuleId(null);
                    setLogsPanelOpen(false);
                  }}
                  aria-label="Close inspector"
                  className="tahoe-touch-target relative w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <SalonSegmentedControl
                layoutId="wedding-auto-inspector-tab"
                ariaLabel="Automation inspector mode"
                equalWidth
                value={selectedRule ? inspectorTab : inspectorTab === 'config' ? 'logs' : inspectorTab}
                onChange={(v) => setInspectorTab(v as any)}
                options={[
                  ...(selectedRule ? [{ value: 'config', label: 'Rule Timing' }] : []),
                  { value: 'dry_run', label: 'Dry Run' },
                  { value: 'logs', label: 'Run Logs' },
                ]}
              />

              {selectedRule && inspectorTab === 'config' && (
                <>
                  {selectedRule.id === 'auto_prep' || selectedRule.id === 'auto_pickup' ? (
                    <div className="space-y-2.5">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          {selectedRule.id === 'auto_prep'
                            ? 'Prep Lead Time Before Ceremony (15–360 mins)'
                            : 'Transit / Arrival Buffer (0–360 mins)'}
                        </span>
                        <input
                          type="number"
                          min={selectedRule.id === 'auto_prep' ? 15 : 0}
                          max={360}
                          value={selectedRule.id === 'auto_prep' ? leadInput : transitInput}
                          onChange={(e) =>
                            selectedRule.id === 'auto_prep'
                              ? setLeadInput(e.target.value)
                              : setTransitInput(e.target.value)
                          }
                          className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-base md:text-xs tabular-nums text-slate-900 dark:text-white"
                        />
                      </label>
                      <button
                        type="button"
                        disabled={savingAuto}
                        onClick={() => {
                          if (selectedRule.id === 'auto_prep') {
                            const val = Math.max(15, Math.min(360, Number(leadInput) || 120));
                            void persistRsvpConfigPatch(
                              { prepReminderLeadMinutes: val },
                              `Prep reminder lead updated to ${val}m`
                            );
                          } else {
                            const val = Math.max(0, Math.min(360, Number(transitInput) || 45));
                            void persistRsvpConfigPatch(
                              { transitBufferMinutes: val },
                              `Transit buffer updated to ${val}m`
                            );
                          }
                        }}
                        className="h-8 px-3 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer disabled:opacity-50"
                      >
                        {savingAuto ? 'Saving' : 'Save Timing to DB'}
                      </button>
                    </div>
                  ) : (
                    <div className="rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 py-2 text-xs text-slate-700 dark:text-zinc-200 tabular-nums">
                      {selectedRule.timingValue}
                    </div>
                  )}

                  <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                    {selectedRule.desc}
                  </p>

                  <div className="mt-auto pt-3 flex items-center gap-2">
                    <button
                      type="button"
                      disabled={savingAuto}
                      onClick={() => void runLiveReminderSyncCheck()}
                      className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer disabled:opacity-50"
                    >
                      <Play className="w-3.5 h-3.5" />
                      <span>Sync Queue</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => onNavigateWeddingSubTab(selectedRule.targetTab)}
                      className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer"
                    >
                      Open Linked Module
                    </button>
                  </div>
                </>
              )}

              {inspectorTab === 'dry_run' && (
                <div className="space-y-3">
                  <p className="text-[11px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                    Simulate Ceremony &amp; Delay Rules for any family and ceremony without queueing live WhatsApp jobs.
                  </p>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Household to Test
                    </span>
                    <SalonSelect
                      value={dryHouseholdId}
                      onChange={(e) => setDryHouseholdId(e.target.value)}
                      className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-base md:text-xs"
                    >
                      {households.map((hh) => (
                        <option key={hh._id} value={hh._id}>
                          {hh.householdName} ({hh.rsvpStatus})
                        </option>
                      ))}
                    </SalonSelect>
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Ceremony Gate
                    </span>
                    <SalonSelect
                      value={dryCeremonyId}
                      onChange={(e) => setDryCeremonyId(e.target.value)}
                      className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-base md:text-xs"
                    >
                      <option value="">All Ceremonies (No Specific Gate)</option>
                      {ceremonies.map((c) => (
                        <option key={c._id} value={c._id}>
                          {c.title}
                        </option>
                      ))}
                    </SalonSelect>
                  </label>
                  <button
                    type="button"
                    disabled={dryRunning || !dryHouseholdId}
                    onClick={() => void runGateDryTest()}
                    className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>{dryRunning ? 'Running Rule Check...' : 'Run Ceremony Rule Test'}</span>
                  </button>

                  {dryResult && (
                    <div className="rounded-xl bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-3 space-y-2 text-xs">
                      <div className="flex items-center justify-between font-semibold">
                        <span>Result</span>
                        <span
                          className={
                            dryResult.eligibleCount > 0
                              ? 'text-teal-700 dark:text-teal-300'
                              : 'text-amber-700 dark:text-amber-300'
                          }
                        >
                          {dryResult.eligibleCount > 0 ? 'ELIGIBLE' : 'SUPPRESSED'}
                        </span>
                      </div>
                      {dryResult.sampleBody && (
                        <p className="text-[11px] text-slate-600 dark:text-zinc-300 rounded-lg bg-slate-100/80 dark:bg-white/[0.04] p-2">
                          {dryResult.sampleBody}
                        </p>
                      )}
                      {dryResult.skippedSamples.length > 0 && (
                        <div className="space-y-1">
                          {dryResult.skippedSamples.map((s, idx) => (
                            <p key={idx} className="text-[11px] text-amber-700 dark:text-amber-300">
                              {s.gateStage.toUpperCase()}: {s.reason}
                            </p>
                          ))}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              )}

              {(inspectorTab === 'logs' || (!selectedRule && inspectorTab === 'config')) && (
                <div className="space-y-3">
                  <div className="flex items-center justify-between">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                      Recent Reminder &amp; Broadcast Jobs
                    </span>
                    <button
                      type="button"
                      disabled={loadingLogs}
                      onClick={() => void fetchReminderLogs()}
                      className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      {loadingLogs ? 'Loading...' : 'Refresh Logs'}
                    </button>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
                    <div className="rounded-lg bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-2">
                      <div className="text-slate-500 dark:text-zinc-400">Queued Prep</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {runLogData?.queuedPrep ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-2">
                      <div className="text-slate-500 dark:text-zinc-400">RSVP Nudges</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {runLogData?.queuedNudge ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-2">
                      <div className="text-slate-500 dark:text-zinc-400">Sent / Sim</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {runLogData?.completedCount ?? 0}
                      </div>
                    </div>
                  </div>
                  <div className="grid grid-cols-3 gap-1.5 text-[11px] tabular-nums">
                    <div className="rounded-lg bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-2">
                      <div className="text-slate-500 dark:text-zinc-400">Gate 1 Skips</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {runLogData?.gateDiagnostics?.gate1Skipped ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-2">
                      <div className="text-slate-500 dark:text-zinc-400">Gate 2 Skips</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {runLogData?.gateDiagnostics?.gate2Skipped ?? 0}
                      </div>
                    </div>
                    <div className="rounded-lg bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-2">
                      <div className="text-slate-500 dark:text-zinc-400">Gate 3 Hold</div>
                      <div className="font-bold text-slate-900 dark:text-white">
                        {runLogData?.gateDiagnostics?.gate3Suppressed ?? 0}
                      </div>
                    </div>
                  </div>
                  <div className="space-y-2">
                    {(runLogData?.recentJobs || []).length === 0 ? (
                      <p className="text-xs text-slate-500 dark:text-zinc-400 py-4 text-center">
                        No reminder execution jobs logged yet. Click Sync Queue to generate schedule jobs.
                      </p>
                    ) : (
                      (runLogData?.recentJobs || []).map((job) => (
                        <div
                          key={job._id}
                          className="rounded-xl bg-white/82 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-2.5 text-[11px] space-y-1"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-900 dark:text-white">
                              {job.recipientName}
                            </span>
                            <span
                              className={`font-semibold uppercase text-[10px] ${
                                job.status === 'sent' || job.status === 'simulated'
                                  ? 'text-teal-700 dark:text-teal-300'
                                  : job.status === 'cancelled' || job.status === 'failed'
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-slate-600 dark:text-zinc-300'
                              }`}
                            >
                              {job.status}
                            </span>
                          </div>
                          <div className="flex items-center justify-between text-slate-500 dark:text-zinc-400 tabular-nums">
                            <span>{job.autoStage || 'manual'}</span>
                            <span>
                              {job.sentAt
                                ? new Date(job.sentAt).toLocaleString()
                                : job.scheduledFor
                                ? `Sched: ${new Date(job.scheduledFor).toLocaleString()}`
                                : ''}
                            </span>
                          </div>
                          {job.lastError && (
                            <p className="text-[10.5px] font-mono text-amber-700 dark:text-amber-300">
                              {job.lastError}
                            </p>
                          )}
                        </div>
                      ))
                    )}
                  </div>
                </div>
              )}
            </div>
          )}
        </SalonSplitInspector>
        </div>
      </div>

      <SalonNoticeToast notice={testNotice} onDismiss={() => setTestNotice(null)} />
    </div>
  );
}

/* ==========================================================================
   4. ISOLATED WEDDING SUGGESTIONS HUB (Matches SuggestionsView.tsx 1:1)
   ========================================================================== */

function getWeddingSuggestionCategoryMeta(category: SuggestionItem['category']) {
  switch (category) {
    case 'Chats':
      return {
        squircleClass: 'bg-emerald-600 text-white shadow-[0_2px_6px_rgba(5,150,105,0.22)]',
        Icon: MessageSquare,
      };
    case 'Automate':
      return {
        squircleClass: 'bg-teal-700 text-white shadow-[0_2px_6px_rgba(15,118,110,0.22)]',
        Icon: Workflow,
      };
    case 'Templates':
      return {
        squircleClass: 'bg-sky-600 text-white shadow-[0_2px_6px_rgba(2,132,199,0.22)]',
        Icon: FileText,
      };
    case 'Contacts':
      return {
        squircleClass: 'bg-amber-600 text-white shadow-[0_2px_6px_rgba(217,119,6,0.22)]',
        Icon: Users,
      };
    case 'Campaigns':
      return {
        squircleClass: 'bg-rose-600 text-white shadow-[0_2px_6px_rgba(225,29,72,0.22)]',
        Icon: Megaphone,
      };
    case 'Account':
    default:
      return {
        squircleClass: 'bg-zinc-700 text-white shadow-[0_2px_6px_rgba(63,63,70,0.22)]',
        Icon: ShieldCheck,
      };
  }
}

export function WeddingSuggestionsView({
  tenant,
  onNavigateWeddingSubTab,
  onNavigateTab,
  isPopupDismissed = false,
  onSetPopupDismissed,
  engine,
  originPageGuide,
  onExecuteTarget,
}: {
  tenant?: Tenant | null;
  isDarkMode?: boolean;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onNavigateTab: (tab: string) => void;
  isPopupDismissed?: boolean;
  onSetPopupDismissed?: (dismissed: boolean) => void;
  engine?: SuggestionsEngineResult;
  originPageGuide?: PageGuideEntry;
  onExecuteTarget?: (target: SuggestionNavigationTarget) => void;
}) {
  const { wedding, loading: bundleLoading, reload } = useActiveWeddingBundle({
    skipCoreData: true,
  });
  const [queueFilter, setQueueFilter] = useState<'recommended' | 'done' | 'dismissed'>('recommended');
  const [selectedPlaybookId, setSelectedPlaybookId] = useState<string>('lead_flow');

  const fallbackEngine = useSuggestionsEngine({
    tenant: engine ? null : (tenant ?? null),
    activeTab: 'suggestions',
    activeVertical: 'wedding_os',
  });

  const {
    isLoading,
    isReady,
    hadPartialError,
    currentPageGuide,
    readinessItems,
    activeSuggestions,
    completedSuggestions,
    dismissedSuggestions,
    playbooks,
    autoSurfaceAfterActions,
    refreshTelemetry,
    dismissSuggestion,
    markSuggestionDone,
    restoreSuggestion,
    restoreAllDismissed,
    toggleAutoSurfaceAfterActions,
  } = engine ?? fallbackEngine;

  const resolvedPageGuide = originPageGuide ?? currentPageGuide;

  const handleExecute = (target: SuggestionNavigationTarget) => {
    if (onExecuteTarget) {
      onExecuteTarget(target);
      return;
    }
    if (target.externalUrl) {
      window.open(target.externalUrl, '_blank', 'noopener,noreferrer');
      return;
    }
    if (target.weddingSubTab) {
      onNavigateWeddingSubTab(target.weddingSubTab);
      return;
    }
    if (target.targetTab) {
      onNavigateTab(target.targetTab);
    }
  };

  const activePlaybook = playbooks.find((pb) => pb.id === selectedPlaybookId) ?? playbooks[0];
  const readyCount = readinessItems.filter((x) => x.isReady).length;
  const visibleList =
    queueFilter === 'recommended'
      ? activeSuggestions
      : queueFilter === 'done'
      ? completedSuggestions
      : dismissedSuggestions;

  const isRefreshing = loadingOrBusy(isLoading, bundleLoading);

  return (
    <div
      id="wedding-os-workspace"
      data-wedding-surface="true"
      data-tharo-workspace="true"
      data-salon-mint-selects="true"
      data-tahoe-tooltip-scope="true"
      className="flex-1 flex flex-col h-full salon-tahoe-canvas overflow-y-auto px-4 sm:px-8 pt-6 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-10 space-y-7 select-none font-sans"
    >
      <TahoeDelegatedTooltips />

      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[10px] bg-teal-700 dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Suggested Next Steps
            </h1>
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400">
              Live wedding hospitality readiness &amp; playbooks for {wedding?.title || 'Wedding Studio'}
            </p>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2 self-start lg:self-auto">
          {onSetPopupDismissed && (
            <button
              type="button"
              onClick={() => onSetPopupDismissed(!isPopupDismissed)}
              className={`h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 transition-colors cursor-pointer border ${
                isPopupDismissed
                  ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white border-transparent'
                  : 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 border-slate-200/90 dark:border-white/[0.08]'
              }`}
            >
              {isPopupDismissed ? (
                <>
                  <Eye className="w-3.5 h-3.5" />
                  <span>Show Floating Guide</span>
                </>
              ) : (
                <>
                  <EyeOff className="w-3.5 h-3.5" />
                  <span>Hide Floating Guide</span>
                </>
              )}
            </button>
          )}

          <div
            role="button"
            tabIndex={0}
            onClick={toggleAutoSurfaceAfterActions}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') {
                e.preventDefault();
                toggleAutoSurfaceAfterActions();
              }
            }}
            data-tahoe-tooltip="Automatically show next-step guide after completing wedding studio actions"
            className="h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-2.5 salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 border border-slate-200/90 dark:border-white/[0.08] cursor-pointer"
          >
            <span>Auto-Surface</span>
            <span
              className={`w-7 h-4 rounded-full p-0.5 transition-colors inline-flex items-center ${
                autoSurfaceAfterActions
                  ? 'bg-teal-700 dark:bg-teal-600 justify-end'
                  : 'bg-slate-300 dark:bg-white/20 justify-start'
              }`}
            >
              <span className="w-3 h-3 rounded-full bg-white shadow-2xs" />
            </span>
          </div>

          <button
            type="button"
            onClick={() => {
              void reload();
              void refreshTelemetry();
            }}
            disabled={isRefreshing}
            className="h-8 px-3 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${isRefreshing ? 'animate-spin' : ''}`} />
            <span>Refresh</span>
          </button>
        </div>
      </header>

      {/* Contextual Page Guide Banner */}
      {resolvedPageGuide && (
        <section
          aria-label="Contextual wedding page guidance"
          className="rounded-3xl salon-tahoe-grid-card p-5 space-y-4"
        >
          <div className="flex flex-col md:flex-row md:items-start justify-between gap-3">
            <div className="flex items-start gap-3">
              <div className="w-9 h-9 rounded-[10px] salon-tahoe-inset-well text-teal-700 dark:text-teal-400 flex items-center justify-center shrink-0">
                <HelpCircle className="w-4.5 h-4.5" />
              </div>
              <div className="space-y-1">
                <div className="text-[12px] font-semibold text-teal-700 dark:text-teal-300">
                  Right Now on {resolvedPageGuide.pageLabel}
                </div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug">
                  {resolvedPageGuide.headline}
                </h2>
                <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                  {resolvedPageGuide.summary}
                </p>
              </div>
            </div>
            <div className="rounded-xl bg-amber-50/80 dark:bg-amber-950/30 border border-amber-200/75 dark:border-amber-500/20 px-3 py-2 text-xs text-amber-900 dark:text-amber-200 md:max-w-[300px] shrink-0">
              <span className="font-semibold">Tip: </span>
              {resolvedPageGuide.whenStuckHint}
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
            {resolvedPageGuide.steps.map((step, idx) => {
              const hasTarget = Boolean(
                step.targetTab || step.weddingSubTab || step.openSettingsSection || step.studioCommand
              );
              return (
                <div
                  key={step.id}
                  className="rounded-2xl salon-tahoe-inset-well p-3.5 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-1.5">
                    <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                      Step {idx + 1}
                    </span>
                    <h3 className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                      {step.title}
                    </h3>
                    <p className="text-xs leading-relaxed text-slate-600 dark:text-zinc-300">
                      {step.detail}
                    </p>
                  </div>
                  {hasTarget && step.actionLabel && (
                    <button
                      type="button"
                      onClick={() =>
                        handleExecute({
                          targetTab: step.targetTab,
                          verticalSubTab: step.verticalSubTab,
                          weddingSubTab: step.weddingSubTab,
                          openSettingsSection: step.openSettingsSection,
                          studioCommand: step.studioCommand,
                        })
                      }
                      className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-between cursor-pointer"
                    >
                      <span>{step.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                    </button>
                  )}
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* Calm Initial Loading Skeleton */}
      {isRefreshing && !isReady && (
        <section aria-label="Loading live telemetry" className="space-y-3">
          <div className="h-4 w-44 rounded-lg bg-slate-200/80 dark:bg-white/[0.08] animate-pulse" />
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
            {[0, 1, 2, 3, 4].map((idx) => (
              <div
                key={idx}
                className="h-20 rounded-2xl salon-tahoe-grid-card animate-pulse p-3.5"
              />
            ))}
          </div>
        </section>
      )}

      {/* 1. Workspace Readiness 5-Card Grid */}
      <section className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Workspace Readiness</h2>
          <span className="text-xs font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
            {readyCount} of {readinessItems.length} checks ready
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
          {readinessItems.map((check) => (
            <button
              key={check.id}
              type="button"
              onClick={() =>
                handleExecute({
                  targetTab: check.targetTab,
                  verticalSubTab: check.verticalSubTab,
                  weddingSubTab: check.weddingSubTab,
                  openSettingsSection: check.openSettingsSection,
                })
              }
              className="text-left p-3.5 rounded-2xl salon-tahoe-grid-card cursor-pointer flex flex-col justify-between gap-2"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-medium text-slate-500 dark:text-zinc-400">{check.label}</span>
                {check.isReady ? (
                  <CheckCircle2 className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
                ) : (
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
                )}
              </div>
              <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums whitespace-normal break-words">
                {check.statusText}
              </span>
            </button>
          ))}
        </div>

        {hadPartialError && (
          <p className="text-xs text-amber-700 dark:text-amber-300">
            Some workspace metrics could not be refreshed right now. Click Refresh to retry.
          </p>
        )}
      </section>

      {/* 2. Prioritized Recommended Actions Queue (Recommended | Done | Dismissed) */}
      <section className="space-y-4">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
          <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recommended Next Actions</h2>
          <div className="flex flex-wrap items-center gap-2">
            {dismissedSuggestions.length > 0 && queueFilter === 'dismissed' && (
              <button
                type="button"
                onClick={restoreAllDismissed}
                className="h-8 px-3 rounded-lg text-xs font-semibold salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
              >
                <RotateCcw className="w-3.5 h-3.5" />
                <span>Restore All</span>
              </button>
            )}
            <SalonSegmentedControl
              layoutId="wedding-suggestions-queue-seg"
              ariaLabel="Filter suggestions queue"
              equalWidth={false}
              value={queueFilter}
              onChange={(v) => setQueueFilter(v as 'recommended' | 'done' | 'dismissed')}
              options={[
                { value: 'recommended', label: `Recommended (${activeSuggestions.length})` },
                { value: 'done', label: `Done (${completedSuggestions.length})` },
                { value: 'dismissed', label: `Dismissed (${dismissedSuggestions.length})` },
              ]}
            />
          </div>
        </div>

        {visibleList.length === 0 ? (
          <div className="rounded-2xl salon-tahoe-grid-card p-6 text-center space-y-1.5">
            <p className="text-sm font-semibold text-slate-900 dark:text-white">
              {queueFilter === 'recommended'
                ? 'All active wedding recommendations handled'
                : queueFilter === 'done'
                ? 'No completed steps recorded yet'
                : 'No dismissed recommendations'}
            </p>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              {queueFilter === 'recommended'
                ? 'Review the Before, During & After operational playbooks below or refresh live telemetry anytime.'
                : 'Items you complete or dismiss appear here so you can restore them anytime.'}
            </p>
          </div>
        ) : (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
            {visibleList.map((item) => {
              const { squircleClass, Icon } = getWeddingSuggestionCategoryMeta(item.category);
              return (
                <article
                  key={item.id}
                  className="rounded-2xl salon-tahoe-grid-card p-4 flex flex-col justify-between gap-3"
                >
                  <div className="space-y-2">
                    <div className="flex items-start justify-between gap-2.5">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <div className={`w-8 h-8 rounded-[9px] shrink-0 flex items-center justify-center ${squircleClass}`}>
                          <Icon className="w-4 h-4" />
                        </div>
                        <div className="min-w-0">
                          <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                            {item.contextLabel}
                          </span>
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white leading-snug whitespace-normal break-words">
                            {item.title}
                          </h3>
                        </div>
                      </div>
                    </div>
                    <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed whitespace-normal break-words">
                      {item.description}
                    </p>
                  </div>

                  <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex flex-wrap items-center gap-1.5">
                    <button
                      type="button"
                      onClick={() =>
                        handleExecute({
                          targetTab: item.targetTab,
                          verticalSubTab: item.verticalSubTab,
                          weddingSubTab: item.weddingSubTab,
                          openSettingsSection: item.openSettingsSection,
                          externalUrl: item.externalUrl,
                          customer: item.customer,
                          studioCommand: item.studioCommand,
                        })
                      }
                      className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <span>{item.actionLabel}</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>

                    {queueFilter === 'recommended' ? (
                      <>
                        <button
                          type="button"
                          onClick={() => markSuggestionDone(item.id)}
                          data-tahoe-tooltip="Mark Done"
                          className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer ml-auto"
                        >
                          Done
                        </button>
                        <button
                          type="button"
                          onClick={() => dismissSuggestion(item.id)}
                          data-tahoe-tooltip="Dismiss"
                          className="h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/10 text-xs font-semibold text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                        >
                          Dismiss
                        </button>
                      </>
                    ) : (
                      <button
                        type="button"
                        onClick={() => restoreSuggestion(item.id)}
                        className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer ml-auto"
                      >
                        <RotateCcw className="w-3 h-3" />
                        <span>Restore</span>
                      </button>
                    )}
                  </div>
                </article>
              );
            })}
          </div>
        )}
      </section>

      {/* 3. Interactive Before -> During -> After Playbooks */}
      {activePlaybook && (
        <section className="rounded-3xl salon-tahoe-grid-card p-5 space-y-4">
          <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-3">
            <div className="flex items-center gap-2.5">
              <Layers className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0" />
              <div>
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Interactive Wedding Playbooks
                </h2>
                <p className="text-xs text-slate-500 dark:text-zinc-400">
                  {activePlaybook.subtitle}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              {playbooks.map((pb) => {
                const isSelected = pb.id === activePlaybook.id;
                return (
                  <button
                    key={pb.id}
                    type="button"
                    onClick={() => setSelectedPlaybookId(pb.id)}
                    className={`h-8 px-3 rounded-xl text-xs font-semibold transition cursor-pointer ${
                      isSelected
                        ? 'bg-teal-700 text-white'
                        : 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                    }`}
                  >
                    {pb.title}
                  </button>
                );
              })}
            </div>
          </div>

          <div
            className={`grid grid-cols-1 gap-3 ${
              activePlaybook.steps.length === 3
                ? 'md:grid-cols-3'
                : 'md:grid-cols-2 xl:grid-cols-4'
            }`}
          >
            {activePlaybook.steps.map((step, index) => (
              <div
                key={step.id}
                className="rounded-2xl salon-tahoe-inset-well p-4 flex flex-col justify-between gap-3"
              >
                <div className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2 text-[11px] font-semibold">
                    <span className="text-slate-500 dark:text-zinc-400">
                      Step {index + 1} · {step.stage}
                    </span>
                    {step.isSatisfied ? (
                      <span className="inline-flex items-center gap-1 text-teal-700 dark:text-teal-300">
                        <CheckCircle2 className="w-3.5 h-3.5" />
                        <span>Ready</span>
                      </span>
                    ) : (
                      <span className="text-amber-700 dark:text-amber-300">Action</span>
                    )}
                  </div>
                  <h3 className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                    {step.title}
                  </h3>
                  <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
                    {step.detail}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() =>
                    handleExecute({
                      targetTab: step.targetTab,
                      verticalSubTab: step.verticalSubTab,
                      weddingSubTab: step.weddingSubTab,
                      openSettingsSection: step.openSettingsSection,
                      studioCommand: step.studioCommand,
                    })
                  }
                  className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center justify-between cursor-pointer"
                >
                  <span>{step.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400" />
                </button>
              </div>
            ))}
          </div>
        </section>
      )}
    </div>
  );
}

function loadingOrBusy(a: boolean, b: boolean) {
  return a || b;
}
