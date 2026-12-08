'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  CalendarDays,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  Copy,
  FileText,
  Key,
  LayoutGrid,
  List,
  ListChecks,
  Lock,
  MicOff,
  Phone,
  Play,
  Plug,
  Plus,
  RefreshCw,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
  Users,
  Workflow,
  X,
  Zap,
} from 'lucide-react';
import { MicroGradientRing, MicroProportionalTrack } from '@/components/widgets/SalonBentoCharts';
import { buildWeddingAbsoluteUrl, copyTextSafe } from '@/weds/lib/routing';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { IPhone18ProFrame } from '@/components/weds/themes/IPhone18ProFrame';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import {
  paginateSalonItems,
  SalonAdaptiveFilterDrawer,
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
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  useActiveWeddingBundle,
  WEDDING_SENDER_EVENT,
  type WeddingSenderConfig,
  type WeddingTemplateItem,
} from './weddingTopBarShared';

function extractTemplateVars(body: string): string[] {
  const matches = body.match(/\{\{[a-zA-Z0-9_]+\}\}/g) || [];
  return Array.from(new Set(matches));
}

function estimateWeddingTemplateFee(category: WeddingTemplateItem['category']): string {
  return category === 'MARKETING' ? '₹0.88' : '₹0.13';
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
}: {
  isDarkMode?: boolean;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onSelectForBroadcast?: (templateBody: string) => void;
}) {
  const { wedding, templates, wabaConfig: senderCfg, silentReload } = useActiveWeddingBundle();
  const [search, setSearch] = useState('');
  const [category, setCategory] = useState<'ALL' | 'UTILITY' | 'MARKETING'>('ALL');
  const [statusFilter, setStatusFilter] = useState<'ALL' | 'APPROVED' | 'DRAFT'>('ALL');
  const [sortBy, setSortBy] = useState<'featured' | 'title'>('featured');
  const [viewMode, setViewMode] = useState<'grid' | 'table'>('grid');
  const [page, setPage] = useState(1);

  const [catOpen, setCatOpen] = useState(true);
  const [statusOpen, setStatusOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(true);

  const [selectedTemplate, setSelectedTemplate] = useState<WeddingTemplateItem | null>(null);
  const [isCreateOpen, setIsCreateOpen] = useState(false);
  const [savingTpl, setSavingTpl] = useState(false);
  const [tplNotice, setTplNotice] = useState<string | null>(null);
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [sampleOverrides, setSampleOverrides] = useState<Record<string, string>>({});

  // Create template form
  const [newTitle, setNewTitle] = useState('');
  const [newCodeName, setNewCodeName] = useState('');
  const [newCategory, setNewCategory] = useState<'UTILITY' | 'MARKETING'>('UTILITY');
  const [newBody, setNewBody] = useState(
    'Namaste {{salutation}} {{household_name}}! Quick update for {{member_name}}: {{portal_link}}'
  );

  const inspectorOpen = Boolean(selectedTemplate) || isCreateOpen;
  const filterController = useSalonFilterController(
    'tharo_wedding_templates_filters_open',
    true,
    inspectorOpen,
    'wedding-os-workspace'
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = templates.filter((t) => {
      if (category !== 'ALL' && t.category !== category) return false;
      if (statusFilter !== 'ALL' && t.status !== statusFilter) return false;
      if (!q) return true;
      return (
        t.title.toLowerCase().includes(q) ||
        t.name.toLowerCase().includes(q) ||
        t.body.toLowerCase().includes(q)
      );
    });
    if (sortBy === 'title') {
      return [...list].sort((a, b) => a.title.localeCompare(b.title));
    }
    return list;
  }, [templates, search, category, statusFilter, sortBy]);

  const pageSize = useSalonDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: inspectorOpen,
    hasKpiRow: true,
    tableRowHeight: 60,
    gridCardHeight: 236,
    maxGridCols: 3,
  });

  const { pagedItems: pagedTemplates, safePage } = useMemo(
    () => paginateSalonItems(filtered, page, pageSize),
    [filtered, page, pageSize]
  );

  const approvedCount = templates.filter((t) => t.status === 'APPROVED').length;
  const utilityCount = templates.filter((t) => t.category === 'UTILITY').length;
  const marketingCount = templates.filter((t) => t.category === 'MARKETING').length;
  const customCount = templates.filter((t) => t.isCustom).length;

  const activeFiltersCount =
    (category !== 'ALL' ? 1 : 0) + (statusFilter !== 'ALL' ? 1 : 0) + (sortBy !== 'featured' ? 1 : 0);

  const handleDuplicateTemplate = async (tpl: WeddingTemplateItem) => {
    setSavingTpl(true);
    setTplNotice(null);
    try {
      const slugSuffix = Date.now().toString(36).slice(-4);
      const res = await weddingApiFetch('/planner/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: `${tpl.name}_copy_${slugSuffix}`,
          title: `${tpl.title} Copy`,
          category: tpl.category,
          body: tpl.body,
        }),
      });
      await silentReload();
      if (res?.template) {
        setSelectedTemplate({
          id: String(res.template._id || res.template.name),
          name: res.template.name,
          title: res.template.title,
          category: res.template.category,
          status: res.template.status || 'APPROVED',
          language: res.template.language || 'en',
          body: res.template.body,
          isCustom: true,
        });
      }
      setTplNotice(`Saved "${tpl.title} Copy" to studio database`);
    } catch (err: any) {
      setTplNotice(err?.message || 'Unable to duplicate template');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleDeleteTemplate = async (tplId: string) => {
    setSavingTpl(true);
    setTplNotice(null);
    try {
      await weddingApiFetch(`/planner/templates/${encodeURIComponent(tplId)}`, {
        method: 'DELETE',
      });
      if (selectedTemplate?.id === tplId) setSelectedTemplate(null);
      await silentReload();
      setTplNotice('Template deleted from studio database');
    } catch (err: any) {
      setTplNotice(err?.message || 'Unable to delete template');
    } finally {
      setSavingTpl(false);
    }
  };

  const handleSaveCustomTemplate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTitle.trim() || !newBody.trim()) return;
    setSavingTpl(true);
    setTplNotice(null);
    const codeName =
      newCodeName.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_') ||
      newTitle.trim().toLowerCase().replace(/[^a-z0-9]+/g, '_');
    try {
      const res = await weddingApiFetch('/planner/templates', {
        method: 'POST',
        body: JSON.stringify({
          name: codeName,
          title: newTitle.trim(),
          category: newCategory,
          body: newBody.trim(),
        }),
      });
      await silentReload();
      setIsCreateOpen(false);
      if (res?.template) {
        setSelectedTemplate({
          id: String(res.template._id || res.template.name),
          name: res.template.name,
          title: res.template.title,
          category: res.template.category,
          status: res.template.status || 'APPROVED',
          language: res.template.language || 'en',
          body: res.template.body,
          isCustom: true,
        });
      }
      setNewTitle('');
      setNewCodeName('');
      setTplNotice('Template saved and synced across all studio devices');
    } catch (err: any) {
      setTplNotice(err?.message || 'Failed to save template');
    } finally {
      setSavingTpl(false);
    }
  };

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
        return buildWeddingAbsoluteUrl(wedding?.subdomainSlug || 'ananyakabir', 'g/demo');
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
      data-tahoe-tooltip-scope="true"
      className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans select-none"
    >
      <TahoeDelegatedTooltips />

      <header className="px-3 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 shrink-0">
        <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
          Wedding WhatsApp Templates
        </h1>
        <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
          Author, preview, and launch Meta-ready wedding invitations, Gate 1 alerts, and room reveals
        </p>
      </header>

      <div
        id="wedding-os-workspace"
        className="@container flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4"
      >
        <SalonKpiStrip visible columns={4}>
          <SalonKpiCard
            label="Meta Approved"
            value={approvedCount}
            subtext={`${templates.length} wedding templates synced`}
            tone="teal"
            microVisual={
              <MicroGradientRing
                pct={templates.length > 0 ? Math.round((approvedCount / templates.length) * 100) : 100}
                tone="teal"
                sizePx={36}
              />
            }
          />
          <SalonKpiCard
            label="Category Mix"
            value={`${utilityCount} / ${marketingCount}`}
            subtext="Utility (₹0.13) vs Invite (₹0.88)"
            tone="blue"
            bottomVisual={
              <MicroProportionalTrack
                segments={[
                  { label: 'Utility', pct: utilityCount || 1, tone: 'blue' },
                  { label: 'Invite', pct: marketingCount || 1, tone: 'purple' },
                ]}
              />
            }
          />
          <SalonKpiCard
            label="Custom Drafts"
            value={customCount}
            subtext="Studio customized message copy"
            tone="purple"
          />
          <SalonKpiCard
            label="Active Sender"
            value={senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName}
            subtext={senderCfg.phoneNumber}
            tone="amber"
          />
        </SalonKpiStrip>

        <div className="flex-1 min-h-0 min-w-0 flex items-stretch overflow-hidden">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          width={252}
        >
          <div className="p-3.5 space-y-3">
            <div className="flex items-center justify-between px-1">
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">Filters</span>
              {activeFiltersCount > 0 && (
                <button
                  type="button"
                  onClick={() => {
                    setCategory('ALL');
                    setStatusFilter('ALL');
                    setSortBy('featured');
                    setSearch('');
                  }}
                  className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                >
                  Reset
                </button>
              )}
            </div>

            <SalonFilterDisclosureSection
              title="Template Category"
              isOpen={catOpen}
              onToggle={() => setCatOpen((v) => !v)}
              summary={category === 'ALL' ? 'All Categories' : category}
            >
              {[
                { value: 'ALL', label: 'All Categories', count: templates.length },
                {
                  value: 'UTILITY',
                  label: 'Hospitality Utility',
                  count: templates.filter((t) => t.category === 'UTILITY').length,
                },
                {
                  value: 'MARKETING',
                  label: 'Invites & Memories',
                  count: templates.filter((t) => t.category === 'MARKETING').length,
                },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => {
                    setCategory(opt.value as any);
                    setPage(1);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    category === opt.value
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                </button>
              ))}
            </SalonFilterDisclosureSection>

            <SalonFilterDisclosureSection
              title="Approval Status"
              isOpen={statusOpen}
              onToggle={() => setStatusOpen((v) => !v)}
              summary={statusFilter === 'ALL' ? 'All' : statusFilter}
            >
              {['ALL', 'APPROVED', 'DRAFT'].map((st) => (
                <button
                  key={st}
                  type="button"
                  onClick={() => {
                    setStatusFilter(st as any);
                    setPage(1);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs capitalize transition cursor-pointer ${
                    statusFilter === st
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>{st === 'ALL' ? 'All Statuses' : st.toLowerCase()}</span>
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
                  onClick={() => setSortBy(opt.value as any)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    sortBy === opt.value
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>{opt.label}</span>
                </button>
              ))}
            </SalonFilterDisclosureSection>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-3 overflow-hidden">
          <SalonToolbarBar workspaceId="wedding-os-workspace">
            <div className="flex items-center gap-2 min-w-0">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFiltersCount}
                />
              )}
              <SalonSegmentedControl
                layoutId="wedding-templates-cat"
                ariaLabel="Filter templates"
                compact={filterController.isToolbarCompact}
                equalWidth={false}
                value={category}
                onChange={(v) => {
                  setCategory(v as any);
                  setPage(1);
                }}
                options={[
                  { value: 'ALL', label: 'All' },
                  { value: 'UTILITY', label: 'Hospitality' },
                  { value: 'MARKETING', label: 'Invites' },
                ]}
              />
            </div>

            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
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
                compact={filterController.isToolbarCompact}
              />
              <SalonToolbarOverflowMenu
                viewToggle={{
                  layoutId: 'wedding-templates-layout',
                  ariaLabel: 'Templates layout',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as 'grid' | 'table'),
                  options: [
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Grid View', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ],
                }}
                items={[]}
              />
              {!isCreateOpen && (
                <SalonToolbarPrimaryButton
                  label="Create Template"
                  mobileLabel="Create"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => {
                    setSelectedTemplate(null);
                    setIsCreateOpen(true);
                  }}
                />
              )}
            </div>
          </SalonToolbarBar>

          {viewMode === 'table' ? (
            <div className="flex-1 min-h-0 salon-tahoe-table-shell overflow-auto scrollbar-none">
              <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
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
                      Vars &amp; Est. Fee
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
                    const estFee = estimateWeddingTemplateFee(tpl.category);
                    return (
                      <tr
                        key={tpl.id}
                        onClick={() => {
                          setIsCreateOpen(false);
                          setSelectedTemplate(tpl);
                        }}
                        className={`cursor-pointer transition ${
                          isSelected
                            ? 'bg-teal-50/60 dark:bg-teal-500/10'
                            : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="py-2.5 px-3 align-middle text-left">
                          <div className="flex items-center gap-2.5 min-w-0">
                            <div
                              className={`w-7 h-7 rounded-[7px] shrink-0 flex items-center justify-center ${
                                tpl.category === 'UTILITY'
                                  ? 'bg-blue-500/12 text-blue-700 dark:text-blue-300'
                                  : 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                              }`}
                            >
                              {tpl.category === 'UTILITY' ? (
                                <FileText className="w-3.5 h-3.5" />
                              ) : (
                                <Sparkles className="w-3.5 h-3.5" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                                {tpl.title}
                              </p>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                                {tpl.name}
                              </p>
                            </div>
                          </div>
                        </td>
                        <td className="hidden @[700px]:table-cell py-2.5 px-3 align-middle text-center capitalize text-slate-700 dark:text-zinc-300">
                          {tpl.category === 'UTILITY' ? 'Utility' : 'Invite'}
                        </td>
                        <td className="hidden @[860px]:table-cell py-2.5 px-3 align-middle text-center uppercase text-[11px] font-semibold tabular-nums text-slate-600 dark:text-zinc-300">
                          {tpl.language}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-center">
                          <span className="text-xs font-semibold text-teal-700 dark:text-teal-300 capitalize">
                            {tpl.status.toLowerCase()}
                          </span>
                        </td>
                        <td className="hidden @[980px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums text-slate-600 dark:text-zinc-300">
                          {vars.length} vars · Est. {estFee}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-center">
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                setIsCreateOpen(false);
                                setSelectedTemplate(tpl);
                              }}
                              aria-label={`Inspect ${tpl.title}`}
                              data-tahoe-tooltip="Preview & Simulator"
                              className="relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                            >
                              <ListChecks className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDuplicateTemplate(tpl);
                              }}
                              aria-label={`Duplicate ${tpl.title}`}
                              data-tahoe-tooltip="Duplicate Template"
                              className="relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                            >
                              <Copy className="w-3.5 h-3.5" />
                            </button>
                            {tpl.isCustom && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handleDeleteTemplate(tpl.id);
                                }}
                                aria-label={`Delete ${tpl.title}`}
                                data-tahoe-tooltip="Delete Custom Template"
                                className="relative w-7 h-7 rounded-lg border border-rose-200/80 dark:border-rose-500/20 bg-white dark:bg-white/[0.05] hover:bg-rose-50 dark:hover:bg-rose-500/10 inline-flex items-center justify-center text-rose-600 dark:text-rose-400 cursor-pointer"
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
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-2">
              <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-3">
                {pagedTemplates.map((tpl) => {
                  const isSelected = selectedTemplate?.id === tpl.id;
                  const vars = extractTemplateVars(tpl.body);
                  const estFee = estimateWeddingTemplateFee(tpl.category);
                  return (
                    <div
                      key={tpl.id}
                      onClick={() => {
                        setIsCreateOpen(false);
                        setSelectedTemplate(tpl);
                      }}
                      className={`h-full salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3 cursor-pointer ${
                        isSelected ? 'ring-1 ring-[#0f766e]/45 dark:ring-teal-400/45' : ''
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2.5">
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div
                              className={`w-9 h-9 rounded-[9px] shrink-0 flex items-center justify-center ${
                                tpl.category === 'UTILITY'
                                  ? 'bg-blue-500/12 text-blue-700 dark:text-blue-300'
                                  : 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                              }`}
                            >
                              {tpl.category === 'UTILITY' ? (
                                <FileText className="w-4 h-4" />
                              ) : (
                                <Sparkles className="w-4 h-4" />
                              )}
                            </div>
                            <div className="min-w-0">
                              <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                                {tpl.title}
                              </h3>
                              <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                                {tpl.name} · {tpl.language.toUpperCase()}
                              </p>
                            </div>
                          </div>
                          <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 capitalize shrink-0">
                            {tpl.category === 'UTILITY' ? 'Utility' : 'Invite'}
                          </span>
                        </div>

                        <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1.5">
                          <p className="text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                            Sender:{' '}
                            {senderCfg.mode === 'platform_shared'
                              ? 'Wedding Invite'
                              : senderCfg.brandName}
                          </p>
                          <p className="text-xs text-slate-700 dark:text-zinc-300 leading-relaxed max-h-14 overflow-y-auto scrollbar-none whitespace-normal break-words">
                            {highlightTemplateTokens(tpl.body)}
                          </p>
                        </div>
                      </div>

                      <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] space-y-2">
                        <div className="flex items-center justify-between text-[11px] tabular-nums text-slate-500 dark:text-zinc-400">
                          <span>{vars.length} vars · Est. {estFee}</span>
                          <span className="font-semibold text-slate-700 dark:text-zinc-300 capitalize">
                            {tpl.status.toLowerCase()}
                          </span>
                        </div>
                        <div className="flex items-center gap-1.5">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              setIsCreateOpen(false);
                              setSelectedTemplate(tpl);
                            }}
                            className="flex-1 h-8 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
                          >
                            <ListChecks className="w-3.5 h-3.5" />
                            <span>Preview</span>
                          </button>
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              handleDuplicateTemplate(tpl);
                            }}
                            aria-label={`Duplicate ${tpl.title}`}
                            data-tahoe-tooltip="Duplicate Template"
                            className="w-8 h-8 rounded-xl salon-tahoe-control-pill text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center shrink-0 cursor-pointer"
                          >
                            <Copy className="w-3.5 h-3.5" />
                          </button>
                          {tpl.isCustom && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handleDeleteTemplate(tpl.id);
                              }}
                              aria-label={`Delete ${tpl.title}`}
                              data-tahoe-tooltip="Delete Template"
                              className="w-8 h-8 rounded-xl border border-rose-200/80 dark:border-rose-500/25 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center shrink-0 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              if (onSelectForBroadcast) onSelectForBroadcast(tpl.body);
                              else onNavigateWeddingSubTab('wedding_comms');
                            }}
                            className="flex-1 h-8 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center justify-center gap-1 cursor-pointer"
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
            </div>
          )}
        </div>

        {/* Right Split Inspector: Preview Phone OR Create Template */}
        <SalonSplitInspector
          isOpen={inspectorOpen}
          panelKey={isCreateOpen ? 'create-wedding-tpl' : selectedTemplate?.id || null}
          onClose={() => {
            setIsCreateOpen(false);
            setSelectedTemplate(null);
          }}
          surface="slate"
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Template details and preview"
        >
          {isCreateOpen ? (
            <form onSubmit={handleSaveCustomTemplate} className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Create Wedding Template
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Supports family tokens like {'{{salutation}}'} &amp; {'{{portal_link}}'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Template Title
                </span>
                <input
                  type="text"
                  required
                  value={newTitle}
                  onChange={(e) => setNewTitle(e.target.value)}
                  placeholder="Mehendi Dress Code Reminder"
                  className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white"
                />
              </label>

              <div className="grid grid-cols-2 gap-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Template ID
                  </span>
                  <input
                    type="text"
                    value={newCodeName}
                    onChange={(e) => setNewCodeName(e.target.value)}
                    placeholder="mehendi_dress_v1"
                    className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Category
                  </span>
                  <SalonSelect
                    value={newCategory}
                    onChange={(e) => setNewCategory(e.target.value as any)}
                    className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-xs"
                  >
                    <option value="UTILITY">Hospitality Utility</option>
                    <option value="MARKETING">Invite &amp; Memories</option>
                  </SalonSelect>
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Message Copy
                </span>
                <textarea
                  rows={5}
                  required
                  value={newBody}
                  onChange={(e) => setNewBody(e.target.value)}
                  className="w-full rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 p-3 text-xs text-slate-900 dark:text-white"
                />
              </label>

              <div className="mt-auto pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsCreateOpen(false)}
                  className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={savingTpl}
                  className="h-8 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  {savingTpl ? 'Saving...' : 'Save Template'}
                </button>
              </div>
              {tplNotice && (
                <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">{tplNotice}</p>
              )}
            </form>
          ) : (
            selectedTemplate && (
              <div className="p-4 flex flex-col gap-3.5 h-full overflow-y-auto scrollbar-none">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                      {selectedTemplate.title}
                    </h3>
                    <p className="text-[11px] font-mono text-slate-500 dark:text-zinc-400">
                      {selectedTemplate.name}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setSelectedTemplate(null)}
                    className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                  </button>
                </div>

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
                      <div className="text-xs font-semibold truncate">
                        {senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName}
                      </div>
                      <div className="text-[10px] text-white/75 tabular-nums">
                        {senderCfg.phoneNumber}
                      </div>
                    </div>
                  </div>
                  <div className="p-3 flex-1">
                    <div className="rounded-xl rounded-tl-sm bg-white dark:bg-[#202c33] text-slate-900 dark:text-zinc-100 p-3 text-xs leading-relaxed shadow-2xs break-words">
                      {renderSampleText(selectedTemplate.body)}
                    </div>
                  </div>
                </IPhone18ProFrame>

                {/* Interactive Variable Simulator matching Salon TemplatesView */}
                {extractTemplateVars(selectedTemplate.body).length > 0 && (
                  <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-2">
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
                            className="w-full h-8 rounded-lg bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-2.5 text-xs text-slate-900 dark:text-white"
                          />
                        </label>
                      ))}
                    </div>
                  </div>
                )}

                <div className="mt-auto pt-3 flex items-center gap-2">
                  <button
                    type="button"
                    onClick={() => {
                      navigator.clipboard?.writeText(selectedTemplate.body);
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
                    <span>{copiedId === selectedTemplate.id ? 'Copied' : 'Copy Copy'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => {
                      const rendered = renderSampleText(selectedTemplate.body);
                      if (onSelectForBroadcast) onSelectForBroadcast(rendered);
                      else onNavigateWeddingSubTab('wedding_comms');
                    }}
                    className="flex-1 h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>Open in Broadcast Studio</span>
                  </button>
                </div>
              </div>
            )
          )}
        </SalonSplitInspector>
        </div>
      </div>
    </div>
  );
}

/* ==========================================================================
   2. ISOLATED WEDDING CONNECTORS VIEW (Matches ConnectorsView.tsx 1:1 + Dual Senders)
   ========================================================================== */

type ConnectorPanelKey = 'our_number' | 'own_number' | 'ics_feed' | 'vault' | 'zero_audio' | null;

export function WeddingConnectorsView({
  onNavigateWeddingSubTab,
}: {
  isDarkMode?: boolean;
  onNavigateWeddingSubTab: (subTab: string) => void;
}) {
  const { wedding, wabaConfig: senderCfg, reload, silentReload, loading } = useActiveWeddingBundle();
  const [category, setCategory] = useState<'all' | 'senders' | 'sync' | 'security'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activePanel, setActivePanel] = useState<ConnectorPanelKey>(null);

  const [brandName, setBrandName] = useState('Ananya Weds Kabir');
  const [ownPhone, setOwnPhone] = useState('+91 90123 45678');
  const [phoneNumberId, setPhoneNumberId] = useState('');
  const [wabaId, setWabaId] = useState('');
  const [accessTokenInput, setAccessTokenInput] = useState('');
  const [coEx, setCoEx] = useState(true);
  const [savingSender, setSavingSender] = useState(false);
  const [savedNotice, setSavedNotice] = useState<string | null>(null);

  useEffect(() => {
    if (senderCfg.mode === 'agency_waba') {
      if (senderCfg.brandName && senderCfg.brandName !== 'Wedding Invite') {
        setBrandName(senderCfg.brandName);
      }
      if (senderCfg.phoneNumber) setOwnPhone(senderCfg.phoneNumber);
    } else if (wedding?.coupleNames) {
      setBrandName(`${wedding.coupleNames.partner1} Weds ${wedding.coupleNames.partner2}`);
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
  ]);

  const selectSharedNumber = async () => {
    setSavingSender(true);
    setSavedNotice(null);
    try {
      await weddingApiFetch('/planner/waba-config', {
        method: 'PATCH',
        body: JSON.stringify({ mode: 'platform_shared' }),
      });
      await silentReload();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(WEDDING_SENDER_EVENT));
      setSavedNotice('Switched to Shared Platform Number ("Wedding Invite") — synced across all devices');
    } catch (err: any) {
      setSavedNotice(err?.message || 'Unable to switch sender number');
    } finally {
      setSavingSender(false);
    }
  };

  const activateOwnNumber = async (e: React.FormEvent) => {
    e.preventDefault();
    setSavingSender(true);
    setSavedNotice(null);
    try {
      const payload: Record<string, unknown> = {
        mode: 'agency_waba',
        brandName: brandName.trim() || 'Wedding Studio',
        displayPhoneNumber: ownPhone.trim() || '+91 90123 45678',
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
      await silentReload();
      if (typeof window !== 'undefined') window.dispatchEvent(new Event(WEDDING_SENDER_EVENT));
      setSavedNotice(
        `Saved Own WABA Number ("${payload.brandName}" · ${payload.displayPhoneNumber}) to MongoDB`
      );
    } catch (err: any) {
      setSavedNotice(err?.message || 'Failed to save WABA configuration');
    } finally {
      setSavingSender(false);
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
        detail: 'Wedding Invite · +91 98765 43210',
        specs: ['Included on all plans', 'Zero setup wait'],
        icon: <Zap className="w-5 h-5 text-rose-700 dark:text-rose-300" />,
        iconBg: 'bg-rose-500/10',
      },
      {
        id: 'own_number' as const,
        category: 'senders' as const,
        name: 'Your Own Number (Couple Brand)',
        statusLabel: senderCfg.mode === 'agency_waba' ? 'Active Sender' : 'Ready to Link',
        isActiveSender: senderCfg.mode === 'agency_waba',
        tagline: 'Display couple initials/photo in guest chat lists with hand-reply CoEx team support',
        detail: `${brandName} · ${ownPhone}`,
        specs: [
          senderCfg.hasAccessToken ? `Token ${senderCfg.accessTokenMask || 'Linked'}` : 'Meta Token Optional in Demo',
          coEx ? 'CoEx Echo Sync On' : 'Cloud API Only',
        ],
        icon: <Phone className="w-5 h-5 text-teal-700 dark:text-teal-300" />,
        iconBg: 'bg-teal-500/12',
      },
      {
        id: 'ics_feed' as const,
        category: 'sync' as const,
        name: 'Apple & Google Calendar (.ics)',
        statusLabel: 'Connected',
        isActiveSender: true,
        tagline: 'Live subscription calendar pushing timing updates and venue switches to guest phones',
        detail: `${typeof window !== 'undefined' ? window.location.host : 'weds.tharo.tech'}${
          typeof window !== 'undefined' && (window.location.host.startsWith('weds.') ? '' : '/weds')
        }/${wedding?.subdomainSlug || 'ananyakabir'}/calendar.ics`,
        specs: ['Dynamic Delay Sync', 'Gate 1 Filtered'],
        icon: <CalendarDays className="w-5 h-5 text-sky-700 dark:text-sky-300" />,
        iconBg: 'bg-sky-500/12',
      },
      {
        id: 'vault' as const,
        category: 'security' as const,
        name: 'Private ID & Media Vault',
        statusLabel: 'Policy Active',
        isActiveSender: true,
        tagline: 'Signed S3/R2 document lane enforcing 10-day automatic Aadhaar/ticket purge post-wedding',
        detail: `${wedding?.idRetentionDays || 10}d ID Purge · ${wedding?.galleryRetentionDays || 45}d Gallery`,
        specs: ['DPDP Retention', 'Zero Admin Exports'],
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
        icon: <MicOff className="w-5 h-5 text-purple-700 dark:text-purple-300" />,
        iconBg: 'bg-purple-500/12',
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
    wedding,
  ]);

  return (
    <div
      data-tahoe-tooltip-scope="true"
      className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
    >
      <TahoeDelegatedTooltips />

      <header className="px-3 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-2.5 shrink-0">
        <div className="min-w-0 py-0.5">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
            Wedding Senders &amp; Connectors
          </h1>
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
            Configure Our Number (&ldquo;Wedding Invite&rdquo;) vs Your Own Number, calendar feeds, and privacy vaults
          </p>
        </div>
        <button
          type="button"
          onClick={() => onNavigateWeddingSubTab('wedding_comms')}
          className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start md:self-auto shrink-0"
        >
          <Send className="w-3.5 h-3.5" />
          <span>Open Broadcast Studio</span>
        </button>
      </header>

      <div
        id="wedding-os-workspace"
        className="@container flex-1 min-h-0 flex items-stretch overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4"
      >
        <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden gap-3">
          <SalonToolbarBar workspaceId="wedding-os-workspace" className="shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <SalonSegmentedControl
                layoutId="wedding-connectors-cat"
                ariaLabel="Filter wedding connectors"
                equalWidth={false}
                value={category}
                onChange={(v) => setCategory(v as any)}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'senders', label: 'WhatsApp Senders' },
                  { value: 'sync', label: 'Guest Sync' },
                  { value: 'security', label: 'Privacy Vault' },
                ]}
              />
            </div>

            <div className="flex items-center gap-1.5 min-w-0 ml-auto">
              <SalonToolbarSearch
                value={searchQuery}
                onChange={setSearchQuery}
                placeholder="Search connectors"
                className="w-40 sm:w-56 min-w-0"
              />
              <SalonToolbarIconButton
                icon={<RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />}
                label="Refresh connector status"
                title="Refresh connector status"
                onClick={() => void reload()}
              />
            </div>
          </SalonToolbarBar>

          {savedNotice && (
            <div className="shrink-0 rounded-xl bg-white/95 dark:bg-white/[0.06] border border-teal-500/30 px-3.5 py-2 text-xs font-medium text-teal-800 dark:text-teal-200 flex items-center justify-between gap-2">
              <span>{savedNotice}</span>
              <button type="button" onClick={() => setSavedNotice(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          <div className="@container flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none pb-2">
            <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-3">
              {connectorCards.map((c) => {
                const isSelected = activePanel === c.id;
                return (
                  <article
                    key={c.id}
                    className={`salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3 min-w-0 ${
                      isSelected ? 'ring-1 ring-[#0f766e]/45 dark:ring-teal-400/45' : ''
                    }`}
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

                      <div className="salon-tahoe-inset-well rounded-xl px-2.5 py-1.5 text-[11px] font-mono text-slate-700 dark:text-zinc-300 truncate tabular-nums">
                        {c.detail}
                      </div>

                      <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                        {c.specs.join(' · ')}
                      </div>
                    </div>

                    <div className="mt-auto pt-3 border-t border-slate-200/70 dark:border-white/[0.08] grid grid-cols-2 gap-2">
                      <button
                        type="button"
                        onClick={() => setActivePanel(c.id)}
                        className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
                          isSelected
                            ? 'bg-teal-700 text-white'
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
                          className="h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-zinc-200 cursor-pointer disabled:opacity-50"
                        >
                          {senderCfg.mode === 'platform_shared' ? 'Active' : 'Use Shared'}
                        </button>
                      ) : c.id === 'own_number' ? (
                        <button
                          type="button"
                          onClick={() => setActivePanel('own_number')}
                          className="h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-zinc-200 cursor-pointer"
                        >
                          {senderCfg.mode === 'agency_waba' ? 'Active' : 'Setup Brand'}
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() =>
                            onNavigateWeddingSubTab(
                              c.id === 'ics_feed' ? 'live_control' : c.id === 'vault' ? 'retention' : 'triage'
                            )
                          }
                          className="h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1 border border-slate-200/80 dark:border-white/10 bg-white/80 dark:bg-white/[0.04] text-slate-700 dark:text-zinc-200 cursor-pointer"
                        >
                          <span>Open Module</span>
                        </button>
                      )}
                    </div>
                  </article>
                );
              })}
            </div>
          </div>
        </div>

        {/* Non-Blocking Right Split Inspector: Live Sender Chat-List / Tap Mockup & Brand Setup */}
        <SalonSplitInspector
          isOpen={activePanel !== null}
          panelKey={activePanel}
          onClose={() => setActivePanel(null)}
          surface="slate"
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
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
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
                  <div className="text-[11px] text-zinc-400 tabular-nums">+91 98765 43210</div>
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
            <form onSubmit={activateOwnNumber} className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Your Own Number (Couple Brand)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Saved securely to MongoDB for Cloud API &amp; CoEx phone sync
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setActivePanel(null)}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <div className="rounded-xl bg-[#111b21] text-white p-3.5 text-center space-y-1">
                <div className="w-10 h-10 rounded-full bg-teal-800/70 border border-white/15 flex items-center justify-center mx-auto text-xs font-semibold">
                  {(brandName || 'AK').slice(0, 2).toUpperCase()}
                </div>
                <div className="text-sm font-semibold">{brandName}</div>
                <div className="text-[11px] text-zinc-400 tabular-nums">{ownPhone}</div>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Display Brand Name
                </span>
                <input
                  type="text"
                  required
                  value={brandName}
                  onChange={(e) => setBrandName(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  WhatsApp Business Phone
                </span>
                <input
                  type="tel"
                  required
                  value={ownPhone}
                  onChange={(e) => setOwnPhone(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-xs tabular-nums text-slate-900 dark:text-white"
                />
              </label>

              <div className="grid grid-cols-2 gap-2">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Phone Number ID
                  </span>
                  <input
                    type="text"
                    value={phoneNumberId}
                    onChange={(e) => setPhoneNumberId(e.target.value)}
                    placeholder="1098..."
                    className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Meta WABA ID
                  </span>
                  <input
                    type="text"
                    value={wabaId}
                    onChange={(e) => setWabaId(e.target.value)}
                    placeholder="2147..."
                    className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-xs font-mono text-slate-900 dark:text-white"
                  />
                </label>
              </div>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Meta Permanent Access Token
                </span>
                <input
                  type="password"
                  value={accessTokenInput}
                  onChange={(e) => setAccessTokenInput(e.target.value)}
                  placeholder={
                    senderCfg.hasAccessToken
                      ? `Token saved (${senderCfg.accessTokenMask || '••••'}) — leave blank to keep`
                      : 'Paste Meta Graph System User token'
                  }
                  className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-xs font-mono text-slate-900 dark:text-white"
                />
              </label>

              <button
                type="button"
                onClick={() => setCoEx((v) => !v)}
                className={`w-full h-9 px-3 rounded-xl border text-xs font-semibold flex items-center justify-between cursor-pointer ${
                  coEx
                    ? 'border-teal-500/40 bg-teal-500/10 text-teal-800 dark:text-teal-200'
                    : 'border-slate-200/80 dark:border-white/10 bg-white/70 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-300'
                }`}
              >
                <span>Sync mobile WhatsApp replies (CoEx Echo)</span>
                <span>{coEx ? 'On' : 'Off'}</span>
              </button>

              {savedNotice && (
                <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">{savedNotice}</p>
              )}

              <button
                type="submit"
                disabled={savingSender}
                className="mt-auto w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {savingSender
                  ? 'Saving...'
                  : senderCfg.mode === 'agency_waba'
                  ? 'Update Branded Number'
                  : 'Activate Your Own Number'}
              </button>
            </form>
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
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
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
                        setSavedNotice('Copied live Calendar (.ics) feed URL');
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
  const { wedding, wabaConfig, silentReload } = useActiveWeddingBundle();
  const rsvpCfg = wedding?.rsvpConfig || {};
  const prepEnabled = rsvpCfg.prepReminderEnabled !== false;
  const prepLeadMins = Number(rsvpCfg.prepReminderLeadMinutes ?? 120);
  const gate3Enabled = rsvpCfg.gate3TravelFilterEnabled !== false;
  const transitMins = Number(rsvpCfg.transitBufferMinutes ?? 45);
  const idRetDays = Number(wedding?.idRetentionDays ?? 10);
  const galleryRetDays = Number(wedding?.galleryRetentionDays ?? 45);

  const rules = useMemo<WeddingAutomationRule[]>(
    () => [
      {
        id: 'auto_prep',
        title: 'Gate 0–3 Ceremony Prep & Arrival Reminders',
        category: 'rsvp',
        triggerLabel: 'Before Ceremony Start',
        gateLabel: gate3Enabled ? `Gate 3 Transit + Check-In Guard` : 'Gate 1 & 2 Only',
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
        targetTab: 'wedding_comms',
        enabled: true,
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
        title: 'Room Reveal Lock Guard',
        category: 'logistics',
        triggerLabel: 'Auto-Suggest Suites',
        gateLabel: 'Hold Draft Privacy Lock',
        actionLabel: 'Publish on Planner Trigger',
        timingValue: 'Instant Lock Hold',
        desc: 'Hides hotel suite numbers from guests and host exports until explicitly lifted in Rooms studio.',
        targetTab: 'rooms',
        enabled: true,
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
    [prepEnabled, prepLeadMins, gate3Enabled, transitMins, idRetDays, galleryRetDays, wabaConfig]
  );

  const [catFilter, setCatFilter] = useState<'all' | 'rsvp' | 'logistics' | 'privacy'>('all');
  const [stateFilter, setStateFilter] = useState<'all' | 'enabled' | 'paused'>('all');
  const [search, setSearch] = useState('');
  const [selectedRuleId, setSelectedRuleId] = useState<string | null>(null);
  const [leadInput, setLeadInput] = useState(String(prepLeadMins));
  const [transitInput, setTransitInput] = useState(String(transitMins));
  const [savingAuto, setSavingAuto] = useState(false);
  const [testNotice, setTestNotice] = useState<string | null>(null);

  useEffect(() => {
    setLeadInput(String(prepLeadMins));
  }, [prepLeadMins]);

  useEffect(() => {
    setTransitInput(String(transitMins));
  }, [transitMins]);

  const selectedRule = useMemo(
    () => rules.find((r) => r.id === selectedRuleId) || null,
    [rules, selectedRuleId]
  );

  const filterController = useSalonFilterController(
    'tharo_wedding_auto_library_open',
    true,
    Boolean(selectedRule),
    'wedding-os-workspace'
  );

  const persistRsvpConfigPatch = async (patch: Record<string, unknown>, label: string) => {
    if (!wedding?._id) return;
    setSavingAuto(true);
    setTestNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/invite-config`, {
        method: 'PATCH',
        body: JSON.stringify({ rsvpConfig: patch }),
      });
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/reminders/sync`, {
        method: 'POST',
      });
      await silentReload();
      setTestNotice(`${label} — saved to MongoDB & reminder queue re-synced`);
    } catch (err: any) {
      setTestNotice(err?.message || 'Unable to update automation configuration');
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
    if (rule.id === 'auto_pickup') {
      await persistRsvpConfigPatch(
        { gate3TravelFilterEnabled: !rule.enabled },
        !rule.enabled ? 'Gate 3 Travel Guard Enabled' : 'Gate 3 Travel Guard Paused'
      );
      return;
    }
    onNavigateWeddingSubTab(rule.targetTab);
  };

  const runLiveReminderSyncCheck = async () => {
    if (!wedding?._id) return;
    setSavingAuto(true);
    setTestNotice(null);
    try {
      const [syncRes, logRes] = await Promise.all([
        weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/reminders/sync`, {
          method: 'POST',
        }),
        weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/reminders/log`),
      ]);
      const jobsCount = Array.isArray(logRes?.jobs) ? logRes.jobs.length : 0;
      const queuedCount = syncRes?.queuedCount ?? 0;
      setTestNotice(`Reminder engine synced: ${queuedCount} active updates · ${jobsCount} total tracked jobs in DB`);
    } catch (err: any) {
      setTestNotice(err?.message || 'Unable to inspect reminder log');
    } finally {
      setSavingAuto(false);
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
      className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
    >
      <TahoeDelegatedTooltips />

      <header className="px-3 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
            Wedding Automation Studio
          </h1>
          <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5">
            Visual trigger-to-action hospitality flows isolated exclusively to Event Planner OS
          </p>
        </div>
        <button
          type="button"
          disabled={savingAuto}
          onClick={() => void runLiveReminderSyncCheck()}
          className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer self-start md:self-auto disabled:opacity-50"
        >
          <Play className="w-3.5 h-3.5" />
          <span>{savingAuto ? 'Syncing...' : 'Sync & Verify Queue'}</span>
        </button>
      </header>

      <div
        id="wedding-os-workspace"
        className="@container flex-1 min-h-0 flex items-stretch overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4"
      >
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          width={252}
        >
          <div className="p-3.5 space-y-3">
            <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100 px-1 block">
              Playbook Library
            </span>
            <SalonFilterDisclosureSection
              title="Workflow Category"
              isOpen={true}
              onToggle={() => {}}
              summary={catFilter === 'all' ? 'All' : catFilter}
            >
              {[
                { value: 'all', label: 'All Workflows', count: rules.length },
                { value: 'rsvp', label: 'Guest RSVP Nudge', count: rules.filter((r) => r.category === 'rsvp').length },
                { value: 'logistics', label: 'Hospitality & Rooms', count: rules.filter((r) => r.category === 'logistics').length },
                { value: 'privacy', label: 'DPDP & Vault', count: rules.filter((r) => r.category === 'privacy').length },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setCatFilter(opt.value as any)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    catFilter === opt.value
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>{opt.label}</span>
                  <span className="text-[11px] tabular-nums opacity-75">{opt.count}</span>
                </button>
              ))}
            </SalonFilterDisclosureSection>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="flex-1 min-w-0 flex flex-col min-h-0 gap-3 overflow-hidden">
          <SalonKpiStrip visible columns={4}>
            <SalonKpiCard label="Active Rules" value={rules.filter((r) => r.enabled).length} subtext="Wedding triggers" tone="teal" />
            <SalonKpiCard label="Privacy Guardrails" value="3 Gates" subtext="Haldi, Reveal Lock, E-Sign" tone="purple" />
            <SalonKpiCard label="Voice Handling" value="Zero-Audio" subtext="Open in WhatsApp only" tone="amber" />
            <SalonKpiCard label="Retention Vault" value={`${idRetDays}d / ${galleryRetDays}d`} subtext="ID purge & photo archive" tone="blue" />
          </SalonKpiStrip>

          <SalonToolbarBar workspaceId="wedding-os-workspace">
            <div className="flex items-center gap-2 min-w-0">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  onClick={filterController.toggleFilters}
                  activeCount={catFilter !== 'all' ? 1 : 0}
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

          {testNotice && (
            <div className="shrink-0 rounded-xl bg-white/95 dark:bg-white/[0.06] border border-teal-500/30 px-3.5 py-2 text-xs font-medium text-teal-800 dark:text-teal-200 flex items-center justify-between gap-2">
              <span>{testNotice}</span>
              <button type="button" onClick={() => setTestNotice(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {/* Dotted Visual Pipeline Canvas (Responsive Vertical Stack on Mobile -> Horizontal Steps on Tablet/Desktop) */}
          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none rounded-2xl border border-slate-200/80 dark:border-white/[0.08] bg-white/65 dark:bg-[#111217]/75 bg-[radial-gradient(#cbd5e1_1px,transparent_1px)] dark:bg-[radial-gradient(rgba(255,255,255,0.08)_1px,transparent_1px)] [background-size:18px_18px] p-3 sm:p-4 space-y-3">
            {filteredRules.map((r) => {
              const isSelected = selectedRuleId === r.id;
              return (
                <article
                  key={r.id}
                  onClick={() => setSelectedRuleId(r.id)}
                  className={`rounded-2xl salon-tahoe-grid-card p-4 space-y-3 cursor-pointer ${
                    isSelected
                      ? 'ring-1 ring-[#0f766e]/45 dark:ring-teal-400/45'
                      : ''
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
                      <button
                        type="button"
                        disabled={savingAuto}
                        onClick={(e) => {
                          e.stopPropagation();
                          void toggleRuleEnabled(r);
                        }}
                        className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold cursor-pointer disabled:opacity-50 ${
                          r.enabled
                            ? 'bg-teal-700/12 dark:bg-teal-400/15 text-teal-800 dark:text-teal-200'
                            : 'bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400'
                        }`}
                      >
                        {r.enabled ? 'Active' : 'Paused'}
                      </button>
                    </div>
                  </div>

                  {/* Responsive Node Pipeline: Stacked on Phone -> Horizontal on md+ */}
                  <div className="flex flex-col md:flex-row md:items-center gap-2">
                    <div className="flex-1 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] px-3 py-2 text-xs">
                      <span className="text-[10.5px] font-semibold text-slate-400 block">Trigger</span>
                      <span className="font-semibold text-slate-800 dark:text-zinc-100">{r.triggerLabel}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 hidden md:block shrink-0" />
                    <div className="flex-1 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] px-3 py-2 text-xs">
                      <span className="text-[10.5px] font-semibold text-slate-400 block">Guardrail</span>
                      <span className="font-semibold text-slate-800 dark:text-zinc-100">{r.gateLabel}</span>
                    </div>
                    <ArrowRight className="w-4 h-4 text-slate-400 hidden md:block shrink-0" />
                    <div className="flex-1 rounded-xl bg-teal-50/70 dark:bg-teal-500/10 border border-teal-500/20 px-3 py-2 text-xs">
                      <span className="text-[10.5px] font-semibold text-teal-700 dark:text-teal-300 block">Action</span>
                      <span className="font-semibold text-slate-900 dark:text-white">{r.actionLabel}</span>
                    </div>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 text-xs">
                    <p className="text-slate-500 dark:text-zinc-400">{r.desc}</p>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        setSelectedRuleId(r.id);
                      }}
                      className="h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 shrink-0 cursor-pointer"
                    >
                      <ListChecks className="w-3 h-3" />
                      <span>Configure</span>
                    </button>
                  </div>
                </article>
              );
            })}
          </div>
        </div>

        {/* Right Split Inspector: Rule Timing & Module Jump */}
        <SalonSplitInspector
          isOpen={selectedRule !== null}
          panelKey={selectedRule?.id || null}
          onClose={() => setSelectedRuleId(null)}
          surface="slate"
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Workflow step configuration"
        >
          {selectedRule && (
            <div className="p-4 flex flex-col gap-3.5 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {selectedRule.title}
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {selectedRule.enabled ? 'Enabled in Wedding Studio' : 'Paused'}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setSelectedRuleId(null)}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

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
                      className="w-full h-9 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 text-xs tabular-nums text-slate-900 dark:text-white"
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
                    {savingAuto ? 'Saving...' : 'Save Timing to DB'}
                  </button>
                </div>
              ) : (
                <div className="rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 px-3 py-2 text-xs text-slate-700 dark:text-zinc-200 tabular-nums">
                  {selectedRule.timingValue}
                </div>
              )}

              <p className="text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">{selectedRule.desc}</p>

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
            </div>
          )}
        </SalonSplitInspector>
      </div>
    </div>
  );
}

/* ==========================================================================
   4. ISOLATED WEDDING SUGGESTIONS HUB (Matches SuggestionsView.tsx 1:1)
   ========================================================================== */

export function WeddingSuggestionsView({
  onNavigateWeddingSubTab,
  onNavigateTab,
}: {
  isDarkMode?: boolean;
  onNavigateWeddingSubTab: (subTab: string) => void;
  onNavigateTab: (tab: string) => void;
}) {
  const { wedding, households, rooms, triage, wabaConfig: senderCfg, loading, reload } = useActiveWeddingBundle();
  const draftRooms = rooms.filter((r) => r.visibility === 'draft_assigned').length;
  const audioPending = (triage?.audioReplies || []).filter((x: any) => x.hasUnreviewedReply).length;
  const pendingRsvp = households.filter((h) => h.rsvpStatus === 'pending').length;

  const readinessItems = [
    {
      id: 'wedding',
      label: 'Wedding Active',
      isReady: Boolean(wedding?._id),
      detail: wedding?.title || 'Demo Studio',
      onClick: () => onNavigateWeddingSubTab('weddings'),
    },
    {
      id: 'sender',
      label: 'WhatsApp Sender',
      isReady: true,
      detail: senderCfg.mode === 'platform_shared' ? 'Wedding Invite' : senderCfg.brandName,
      onClick: () => onNavigateTab('connectors'),
    },
    {
      id: 'households',
      label: 'Households Imported',
      isReady: households.length > 0,
      detail: `${households.length} families loaded`,
      onClick: () => onNavigateWeddingSubTab('households'),
    },
    {
      id: 'rooms',
      label: 'Reveal Lock Status',
      isReady: draftRooms === 0,
      detail: draftRooms > 0 ? `${draftRooms} suites locked` : 'All published',
      onClick: () => onNavigateWeddingSubTab('rooms'),
    },
    {
      id: 'triage',
      label: 'Reply Triage',
      isReady: audioPending === 0,
      detail: audioPending > 0 ? `${audioPending} audio waiting` : 'Queue clear',
      onClick: () => onNavigateWeddingSubTab('triage'),
    },
  ];

  const readyCount = readinessItems.filter((x) => x.isReady).length;

  const suggestions = [
    {
      title: `Review ${audioPending || 2} Inbound WhatsApp Voice & Text Replies`,
      detail: 'Open safely in WhatsApp without server audio downloads and apply official RSVP in 1 click',
      cta: 'Open Reply Triage',
      onClick: () => onNavigateWeddingSubTab('triage'),
    },
    {
      title: `Lift Reveal Lock on ${draftRooms || 6} Draft Resort Suites`,
      detail: 'Once families complete flight check-in, publish assigned suites to Guest Portals',
      cta: 'Open Rooms Studio',
      onClick: () => onNavigateWeddingSubTab('rooms'),
    },
    {
      title: `Nudge ${pendingRsvp || 8} Undecided Households`,
      detail: 'Launch a targeted segment in Broadcast Studio using Our Number or Your Own Number',
      cta: 'Open Broadcast Studio',
      onClick: () => onNavigateTab('broadcast'),
    },
    {
      title: 'Configure Our Number vs Your Own Number',
      detail: 'Switch anytime between instant Wedding Invite dispatch and couple-branded WhatsApp Business',
      cta: 'Open Wedding Connectors',
      onClick: () => onNavigateTab('connectors'),
    },
  ];

  const playbooks = [
    {
      title: 'Instant Dispatch Mode',
      desc: 'Start sending invites today using Our Number (Wedding Invite) without waiting for Meta approval',
      onClick: () => onNavigateTab('connectors'),
    },
    {
      title: 'Multi-Generation CSV Staging',
      desc: 'Stage spreadsheets with Jain/Veg meal preferences and auto-generate Family Invite Codes',
      onClick: () => onNavigateWeddingSubTab('households'),
    },
    {
      title: 'Zero-Signal Crew Passes',
      desc: 'Issue 72-hour offline PIN passes for airport & basement reception runners',
      onClick: () => onNavigateWeddingSubTab('pickups'),
    },
  ];

  return (
    <div
      data-tahoe-tooltip-scope="true"
      className="flex-1 flex flex-col h-full salon-tahoe-canvas overflow-y-auto px-4 sm:px-8 pt-6 pb-24 lg:pb-10 space-y-7 select-none font-sans"
    >
      <TahoeDelegatedTooltips />

      <header className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-9 h-9 rounded-[10px] bg-teal-700 text-white flex items-center justify-center shrink-0">
            <Compass className="w-4 h-4" />
          </div>
          <div>
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight">
              Suggested Next Steps
            </h1>
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400">
              Live wedding hospitality readiness for {wedding?.title || 'Ananya & Kabir Wedding Studio'}
            </p>
          </div>
        </div>

        <button
          type="button"
          onClick={() => void reload()}
          disabled={loading}
          className="h-9 px-3.5 rounded-xl text-xs font-semibold inline-flex items-center gap-1.5 salon-tahoe-control-pill text-slate-700 dark:text-zinc-200 cursor-pointer self-start lg:self-auto"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Refresh</span>
        </button>
      </header>

      {/* 1. Workspace Readiness 5-Card Grid (Matches SuggestionsView 1:1) */}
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
              onClick={check.onClick}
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
              <span className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                {check.detail}
              </span>
            </button>
          ))}
        </div>
      </section>

      {/* 2. Recommended Next Actions */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Recommended Next Actions</h2>
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {suggestions.map((s) => (
            <article
              key={s.title}
              className="rounded-2xl salon-tahoe-grid-card p-4 flex flex-col justify-between gap-3"
            >
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{s.title}</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400">{s.detail}</p>
              </div>
              <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07]">
                <button
                  type="button"
                  onClick={s.onClick}
                  className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                >
                  <span>{s.cta}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </div>
            </article>
          ))}
        </div>
      </section>

      {/* 3. Quick Playbooks */}
      <section className="space-y-3">
        <h2 className="text-sm font-semibold text-slate-900 dark:text-white">Wedding Quick Playbooks</h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-3">
          {playbooks.map((pb) => (
            <button
              key={pb.title}
              type="button"
              onClick={pb.onClick}
              className="text-left rounded-2xl salon-tahoe-grid-card p-4 flex flex-col justify-between gap-2 cursor-pointer"
            >
              <div className="space-y-1">
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">{pb.title}</h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">{pb.desc}</p>
              </div>
              <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-1 pt-1">
                Open playbook <ArrowRight className="w-3 h-3" />
              </span>
            </button>
          ))}
        </div>
      </section>
    </div>
  );
}
