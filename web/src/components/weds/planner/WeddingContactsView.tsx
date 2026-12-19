'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Check,
  FileSpreadsheet,
  Loader2,
  PanelLeftClose,
  Plus,
  Send,
  Trash2,
  Upload,
  UserPlus,
  Users,
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { MicroGradientRing, MicroProportionalTrack } from '@/components/widgets/SalonBentoCharts';
import {
  paginateSalonItems,
  SalonAdaptiveFilterDrawer,
  SalonFilterDisclosureSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';

interface WeddingContactsViewProps {
  activeWedding: any | null;
  showKpiWidgets: boolean;
  onPromotedToWedding?: () => Promise<void> | void;
  onNavigateHouseholds?: () => void;
}

type ContactDrawerMode = 'import' | 'promote' | 'add' | null;

const WAVE_OPTIONS = [
  { value: '', label: 'No Wave Tag' },
  { value: 'wave_1_vip', label: 'Wave 1 · Close Family & VIP' },
  { value: 'wave_2_outstation', label: 'Wave 2 · Outstation & NRI' },
  { value: 'wave_3_local', label: 'Wave 3 · Local Reception' },
];

export function WeddingContactsView({
  activeWedding,
  showKpiWidgets,
  onPromotedToWedding,
  onNavigateHouseholds,
}: WeddingContactsViewProps) {
  const [contacts, setContacts] = useState<any[]>([]);
  const [sourceFiles, setSourceFiles] = useState<string[]>([]);
  const [familyTags, setFamilyTags] = useState<string[]>([]);
  const [customTagsList, setCustomTagsList] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState<'all' | 'unpromoted' | 'promoted'>('all');
  const [sourceFilter, setSourceFilter] = useState('all');
  const [tagFilter, setTagFilter] = useState('all');
  const [subTagFilter, setSubTagFilter] = useState('all');
  const [sortBy, setSortBy] = useState<'az' | 'newest'>('az');
  const [sourceOpen, setSourceOpen] = useState(true);
  const [tagOpen, setTagOpen] = useState(false);
  const [subTagOpen, setSubTagOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(true);

  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [drawerMode, setDrawerMode] = useState<ContactDrawerMode>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; name: string; anchorEl: HTMLElement } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  // Import staging state (.vcf / Google CSV / Excel)
  const [stagedImport, setStagedImport] = useState<any | null>(null);
  const [importDefaultSide, setImportDefaultSide] = useState<'bride' | 'groom' | 'both' | 'vip'>('bride');
  const [importDefaultOrigin, setImportDefaultOrigin] = useState<'local' | 'outstation' | 'nri'>('outstation');
  const [importFamilyTag, setImportFamilyTag] = useState('');

  // Promote drawer state
  const [promoteTierId, setPromoteTierId] = useState('');
  const [promoteWave, setPromoteWave] = useState('wave_1_vip');
  const [promoteSideOverride, setPromoteSideOverride] = useState<string>('');
  const [promoteOriginOverride, setPromoteOriginOverride] = useState<string>('');
  const [groupSharedPhones, setGroupSharedPhones] = useState(true);

  // Manual Add Contact state
  const [addName, setAddName] = useState('');
  const [addPhone, setAddPhone] = useState('');
  const [addEmail, setAddEmail] = useState('');
  const [addSide, setAddSide] = useState<'bride' | 'groom' | 'both' | 'vip'>('bride');
  const [addOrigin, setAddOrigin] = useState<'local' | 'outstation' | 'nri'>('outstation');
  const [addTag, setAddTag] = useState('');

  const activeWeddingId = activeWedding?._id ? String(activeWedding._id) : '';

  const loadContacts = useCallback(async () => {
    setLoading(true);
    try {
      const qs = new URLSearchParams();
      if (search.trim()) qs.set('q', search.trim());
      if (sourceFilter !== 'all') qs.set('sourceFile', sourceFilter);
      if (tagFilter !== 'all') qs.set('familyTag', tagFilter);
      if (subTagFilter !== 'all') qs.set('customTag', subTagFilter);
      if (activeWeddingId) {
        qs.set('weddingId', activeWeddingId);
        if (statusFilter !== 'all') qs.set('status', statusFilter);
      }
      qs.set('sort', sortBy);
      const res = await weddingApiFetch(`/planner/contacts?${qs.toString()}`);
      setContacts(Array.isArray(res?.contacts) ? res.contacts : []);
      setSourceFiles(Array.isArray(res?.sourceFiles) ? res.sourceFiles : []);
      setFamilyTags(Array.isArray(res?.familyTags) ? res.familyTags : []);
      setCustomTagsList(Array.isArray(res?.customTags) ? res.customTags : []);
    } catch (err: any) {
      setNotice(err?.message || 'Unable to load Agency Contacts.');
    } finally {
      setLoading(false);
    }
  }, [search, sourceFilter, tagFilter, subTagFilter, activeWeddingId, statusFilter, sortBy]);

  useEffect(() => {
    void loadContacts();
  }, [loadContacts]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, statusFilter, sourceFilter, tagFilter, subTagFilter, sortBy]);

  const filterController = useSalonFilterController(
    'tharo_wedding_contacts_filters_open',
    true,
    drawerMode !== null,
    'wedding-os-workspace'
  );

  const pageSize = useSalonDynamicPageSize({
    viewMode: 'table',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: drawerMode !== null,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 54,
    containerRef: listContainerRef,
  });

  const { pagedItems, safePage } = useMemo(
    () => paginateSalonItems(contacts, currentPage, pageSize),
    [contacts, currentPage, pageSize]
  );

  const isAlreadyInActiveWedding = (c: any) =>
    Boolean(activeWeddingId && (c.linkedWeddingIds || []).map(String).includes(activeWeddingId));

  const readyCount = useMemo(
    () => contacts.filter((c) => !isAlreadyInActiveWedding(c)).length,
    [contacts, activeWeddingId]
  );
  const invitedCount = contacts.length - readyCount;

  const toggleSelect = (id: string) => {
    setSelectedIds((prev) => (prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]));
  };

  const selectAllReady = () => {
    const readyIds = contacts.filter((c) => !isAlreadyInActiveWedding(c)).map((c) => String(c._id));
    setSelectedIds(readyIds);
  };

  const handleStageFile = async (file: File) => {
    setBusy(true);
    setNotice(null);
    try {
      const form = new FormData();
      form.append('file', file);
      if (activeWeddingId) form.append('weddingId', activeWeddingId);
      form.append('defaultSide', importDefaultSide);
      form.append('defaultOrigin', importDefaultOrigin);
      if (importFamilyTag.trim()) form.append('defaultFamilyTag', importFamilyTag.trim());
      const res = await weddingApiFetch('/planner/contacts/import/stage', {
        method: 'POST',
        body: form,
      });
      setStagedImport(res);
    } catch (err: any) {
      setNotice(err?.message || 'Unable to parse contact file.');
    } finally {
      setBusy(false);
    }
  };

  const handleCommitImport = async () => {
    if (!stagedImport?.rows) return;
    const validRows = stagedImport.rows.filter((r: any) => r.valid && r.phoneE164);
    if (validRows.length === 0) {
      setNotice('No valid mobile numbers found in this file.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch('/planner/contacts/import/commit', {
        method: 'POST',
        body: JSON.stringify({
          sourceFile: stagedImport.sourceFile,
          sourceType: stagedImport.sourceType,
          isDemo: Boolean(activeWedding?.isDemo),
          rows: validRows,
        }),
      });
      setNotice(
        `Saved ${res.created || 0} new contacts (${res.updated || 0} updated) from ${stagedImport.sourceFile}. Select contacts below to promote into Households.`
      );
      setStagedImport(null);
      setDrawerMode(null);
      await loadContacts();
    } catch (err: any) {
      setNotice(err?.message || 'Failed to save contacts.');
    } finally {
      setBusy(false);
    }
  };

  const handlePromoteSelected = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeWeddingId) {
      setNotice('Select an active wedding on Dashboard first before promoting contacts.');
      return;
    }
    if (selectedIds.length === 0) {
      setNotice('Select at least one contact to promote.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(activeWeddingId)}/contacts/promote`,
        {
          method: 'POST',
          body: JSON.stringify({
            contactIds: selectedIds,
            inviteTierId: promoteTierId || undefined,
            inviteWave: promoteWave || undefined,
            sideOverride: promoteSideOverride || undefined,
            originOverride: promoteOriginOverride || undefined,
            groupSharedPhones,
          }),
        }
      );
      setNotice(
        `Promoted into ${activeWedding.title}: ${res.createdHouseholds || 0} new households (${res.createdMembers || 0} guests, ${res.mergedIntoExisting || 0} merged).`
      );
      setSelectedIds([]);
      setDrawerMode(null);
      await Promise.all([loadContacts(), onPromotedToWedding ? onPromotedToWedding() : Promise.resolve()]);
    } catch (err: any) {
      setNotice(err?.message || 'Unable to promote contacts into Households.');
    } finally {
      setBusy(false);
    }
  };

  const handleAddSingleContact = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!addName.trim() || !addPhone.trim()) {
      setNotice('Enter contact full name and mobile number.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch('/planner/contacts', {
        method: 'POST',
        body: JSON.stringify({
          fullName: addName.trim(),
          phone: addPhone.trim(),
          email: addEmail.trim() || undefined,
          defaultSide: addSide,
          defaultOrigin: addOrigin,
          familyTag: addTag.trim() || undefined,
          isDemo: Boolean(activeWedding?.isDemo),
        }),
      });
      setAddName('');
      setAddPhone('');
      setAddEmail('');
      setAddTag('');
      setDrawerMode(null);
      setNotice('Contact saved to Agency Phonebook.');
      await loadContacts();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to add contact.');
    } finally {
      setBusy(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deleteTarget) return;
    setBusy(true);
    try {
      await weddingApiFetch(`/planner/contacts/${encodeURIComponent(deleteTarget.id)}`, {
        method: 'DELETE',
      });
      setSelectedIds((prev) => prev.filter((id) => id !== deleteTarget.id));
      setDeleteTarget(null);
      await loadContacts();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to delete contact.');
    } finally {
      setBusy(false);
    }
  };

  const promoteBlocks: SalonPagedFormBlock[] = [
    {
      id: 'promote-settings',
      pageGroup: 0,
      content: (
        <div className="space-y-3">
          <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 text-xs text-slate-700 dark:text-zinc-200">
            Promoting <strong className="tabular-nums">{selectedIds.length}</strong> contacts into{' '}
            <strong>{activeWedding?.title || 'Active Wedding'}</strong>.
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
              Assign Invite Tier (Ceremonies &amp; Seat Cap)
            </span>
            <SalonSelect
              aria-label="Invite Tier"
              value={promoteTierId}
              onChange={(e) => setPromoteTierId(e.target.value)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
            >
              <option value="">All Ceremonies (Default Sahparivar)</option>
              {(activeWedding?.inviteTiers || []).map((t: any) => (
                <option key={t.tierId} value={t.tierId}>
                  {t.label}
                </option>
              ))}
            </SalonSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
              WhatsApp Dispatch Wave
            </span>
            <SalonSelect
              aria-label="WhatsApp Dispatch Wave"
              value={promoteWave}
              onChange={(e) => setPromoteWave(e.target.value)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
            >
              {WAVE_OPTIONS.map((w) => (
                <option key={w.value} value={w.value}>
                  {w.label}
                </option>
              ))}
            </SalonSelect>
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                Side Override
              </span>
              <SalonSelect
                aria-label="Side Override"
                value={promoteSideOverride}
                onChange={(e) => setPromoteSideOverride(e.target.value)}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                <option value="">Keep Contact Default</option>
                <option value="bride">Bride Side</option>
                <option value="groom">Groom Side</option>
                <option value="both">Both Families</option>
                <option value="vip">VIP</option>
              </SalonSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                Guest Geography
              </span>
              <SalonSelect
                aria-label="Origin Override"
                value={promoteOriginOverride}
                onChange={(e) => setPromoteOriginOverride(e.target.value)}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                <option value="">Keep Contact Default</option>
                <option value="outstation">Outstation</option>
                <option value="nri">NRI / International</option>
                <option value="local">Local / City</option>
              </SalonSelect>
            </label>
          </div>
          <WeddingTahoeToggle
            compact
            checked={groupSharedPhones}
            onChange={setGroupSharedPhones}
            label="Group shared mobile numbers into 1 Household"
            description="Recommended for Indian families sharing one parent's WhatsApp number"
          />
        </div>
      ),
    },
  ];

  const addContactBlocks: SalonPagedFormBlock[] = [
    {
      id: 'add-single-contact',
      pageGroup: 0,
      content: (
        <div className="space-y-3">
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Full Name</span>
            <input
              type="text"
              required
              value={addName}
              onChange={(e) => setAddName(e.target.value)}
              placeholder="e.g. Rajesh Verma"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">WhatsApp Mobile</span>
            <input
              type="tel"
              required
              value={addPhone}
              onChange={(e) => setAddPhone(e.target.value)}
              placeholder="+91 98201 11222"
              className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
            />
          </label>
          <div className="grid grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Family Side</span>
              <SalonSelect
                value={addSide}
                onChange={(e) => setAddSide(e.target.value as any)}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                <option value="bride">Bride Side</option>
                <option value="groom">Groom Side</option>
                <option value="both">Both</option>
                <option value="vip">VIP</option>
              </SalonSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Origin Tier</span>
              <SalonSelect
                value={addOrigin}
                onChange={(e) => setAddOrigin(e.target.value as any)}
                className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                <option value="outstation">Outstation</option>
                <option value="nri">NRI</option>
                <option value="local">Local</option>
              </SalonSelect>
            </label>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Family Tag (Optional)</span>
            <input
              type="text"
              value={addTag}
              onChange={(e) => setAddTag(e.target.value)}
              placeholder="e.g. Mama Side, Jaipur Office, College Friends"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Email (Optional)</span>
            <input
              type="email"
              value={addEmail}
              onChange={(e) => setAddEmail(e.target.value)}
              placeholder="guest@example.com"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
        </div>
      ),
    },
  ];

  const activeFilterCount =
    (sourceFilter !== 'all' ? 1 : 0) +
    (tagFilter !== 'all' ? 1 : 0) +
    (subTagFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'az' ? 1 : 0);

  return (
    <div className="flex-1 min-h-0 flex flex-col gap-3 overflow-hidden">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label={activeWedding?.isDemo ? 'Demo Phonebook' : 'Agency Phonebook'}
          value={contacts.length}
          subtext={activeWedding?.isDemo ? 'Isolated sample contacts (hidden on real weddings)' : 'Normalized E.164 contacts'}
          tone="teal"
          microVisual={<MicroGradientRing pct={contacts.length > 0 ? 100 : 0} tone="teal" sizePx={36} />}
        />
        <SalonKpiCard
          label="Ready to Promote"
          value={readyCount}
          subtext={activeWedding ? `Not yet in ${activeWedding.title}` : 'Select an active wedding'}
          tone="amber"
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                {
                  label: 'Ready',
                  pct: contacts.length > 0 ? Math.round((readyCount / contacts.length) * 100) : 0,
                  tone: 'amber',
                },
                {
                  label: 'Invited',
                  pct: contacts.length > 0 ? Math.round((invitedCount / contacts.length) * 100) : 0,
                  tone: 'teal',
                },
              ]}
            />
          }
        />
        <SalonKpiCard
          label="Already in Wedding"
          value={invitedCount}
          subtext="Linked to active Households"
          tone="blue"
          microVisual={
            <MicroGradientRing
              pct={contacts.length > 0 ? Math.round((invitedCount / contacts.length) * 100) : 0}
              tone="blue"
              sizePx={36}
            />
          }
        />
        <SalonKpiCard
          label="Imported Lists"
          value={sourceFiles.length}
          subtext=".vcf, Google CSV & Excel files"
          tone="purple"
        />
      </SalonKpiStrip>

      {notice && (
        <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0">
          <span>{notice}</span>
          <div className="flex items-center gap-2 shrink-0">
            {onNavigateHouseholds && (
              <button
                type="button"
                onClick={onNavigateHouseholds}
                className="text-[11px] font-semibold underline cursor-pointer"
              >
                Open Households →
              </button>
            )}
            <button type="button" onClick={() => setNotice(null)} className="cursor-pointer opacity-70 hover:opacity-100">
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      <div className="relative flex-1 min-h-0 flex overflow-hidden">
        <SalonAdaptiveFilterDrawer
          mode={filterController.mode}
          isDockedOpen={filterController.isDockedOpen}
          isOverlayOpen={filterController.isOverlayOpen}
          onCloseOverlay={filterController.closeOverlay}
          width={252}
        >
          <div className="p-3.5 space-y-3">
            <div className="flex items-center justify-between gap-2 px-1">
              <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">Filters</span>
              <div className="flex items-center gap-1.5">
                {activeFilterCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setSourceFilter('all');
                      setTagFilter('all');
                      setSubTagFilter('all');
                      setSortBy('az');
                    }}
                    className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {filterController.mode === 'docked' && (
                  <button
                    type="button"
                    onClick={filterController.toggleFilters}
                    aria-label="Hide contacts filters"
                    data-tahoe-tooltip="Hide Filters"
                    className="w-7 h-7 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  </button>
                )}
                {filterController.mode === 'mobile' && (
                  <button
                    type="button"
                    onClick={filterController.closeOverlay}
                    aria-label="Close contacts filters"
                    data-tahoe-tooltip="Close Filters"
                    className="w-7 h-7 rounded-lg hover:bg-black/5 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

          <SalonFilterDisclosureSection
            title="Source File"
            isOpen={sourceOpen}
            onToggle={() => setSourceOpen((v) => !v)}
          >
            <SalonSelect
              aria-label="Filter by Source File"
              value={sourceFilter}
              onChange={(e) => setSourceFilter(e.target.value)}
              className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
            >
              <option value="all">All Imported Lists</option>
              {sourceFiles.map((f) => (
                <option key={f} value={f}>
                  {f}
                </option>
              ))}
            </SalonSelect>
          </SalonFilterDisclosureSection>

          <SalonFilterDisclosureSection
            title="Family Tag"
            isOpen={tagOpen}
            onToggle={() => setTagOpen((v) => !v)}
          >
            <SalonSelect
              aria-label="Filter by Family Tag"
              value={tagFilter}
              onChange={(e) => setTagFilter(e.target.value)}
              className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
            >
              <option value="all">All Family Tags</option>
              {familyTags.map((t) => (
                <option key={t} value={t}>
                  {t}
                </option>
              ))}
            </SalonSelect>
          </SalonFilterDisclosureSection>

          {customTagsList.length > 0 && (
            <SalonFilterDisclosureSection
              title="Sub-Tags"
              isOpen={subTagOpen}
              onToggle={() => setSubTagOpen((v) => !v)}
            >
              <SalonSelect
                aria-label="Filter by Sub-Tag"
                value={subTagFilter}
                onChange={(e) => setSubTagFilter(e.target.value)}
                className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
              >
                <option value="all">All Sub-Tags</option>
                {customTagsList.map((t) => (
                  <option key={t} value={t}>
                    {t}
                  </option>
                ))}
              </SalonSelect>
            </SalonFilterDisclosureSection>
          )}

          <SalonFilterDisclosureSection
            title="Sort"
            isOpen={sortOpen}
            onToggle={() => setSortOpen((v) => !v)}
          >
            <SalonSelect
              aria-label="Sort contacts"
              value={sortBy}
              onChange={(e) => setSortBy(e.target.value as 'az' | 'newest')}
              className="w-full h-8 rounded-lg bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
            >
              <option value="az">Name (A → Z)</option>
              <option value="newest">Recently Imported</option>
            </SalonSelect>
          </SalonFilterDisclosureSection>
          </div>
        </SalonAdaptiveFilterDrawer>

        <div className="@container flex-1 min-w-0 min-h-0 flex flex-col gap-3 lg:overflow-hidden">
          <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={920}>
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFilterCount}
                />
              )}
              <SalonSegmentedControl
                layoutId="wedding-contacts-status-filter"
                ariaLabel="Contact invitation status"
                equalWidth={false}
                value={statusFilter}
                onChange={(v) => setStatusFilter(v as any)}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'unpromoted', label: 'Ready' },
                  { value: 'promoted', label: 'In Wedding' },
                ]}
              />
              {readyCount > 0 && (
                <button
                  type="button"
                  onClick={selectedIds.length > 0 ? () => setSelectedIds([]) : selectAllReady}
                  className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer shrink-0"
                >
                  {selectedIds.length > 0 ? `Clear (${selectedIds.length})` : `Select Ready (${readyCount})`}
                </button>
              )}
            </div>
            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                placeholder="Search contacts, phone, or tag"
                compact={filterController.isSearchCompact}
              />
              <SalonListPagination
                totalItems={contacts.length}
                currentPage={safePage}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                compact={filterController.isToolbarCompact}
              />
              <button
                type="button"
                onClick={() => {
                  setStagedImport(null);
                  setDrawerMode('import');
                }}
                className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Upload className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span className="hidden sm:inline">Import .vcf / CSV</span>
              </button>
              {selectedIds.length > 0 && activeWedding ? (
                <SalonToolbarPrimaryButton
                  label={`Promote (${selectedIds.length})`}
                  icon={<Send className="w-3.5 h-3.5" />}
                  onClick={() => setDrawerMode('promote')}
                />
              ) : (
                <SalonToolbarPrimaryButton
                  label="Add Contact"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => setDrawerMode('add')}
                />
              )}
            </div>
          </SalonToolbarBar>

          <div
            ref={listContainerRef}
            className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-24 lg:pb-2"
          >
            {loading ? (
              <div className="salon-tahoe-grid-card rounded-2xl p-8 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
                <Loader2 className="w-4 h-4 animate-spin text-teal-600" />
                <span>Loading Agency Contacts</span>
              </div>
            ) : contacts.length === 0 ? (
              <div className="salon-tahoe-grid-card rounded-2xl p-8 text-center space-y-3 max-w-xl mx-auto mt-4">
                <div className="w-11 h-11 rounded-2xl bg-teal-500/12 text-teal-700 dark:text-teal-300 inline-flex items-center justify-center mx-auto">
                  <Users className="w-5 h-5" />
                </div>
                <div className="space-y-1">
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Import Family Phonebooks Without Cluttering Guest Lists
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 leading-relaxed">
                    Upload iPhone/Android <strong className="font-mono">.vcf</strong> exports, Google Contacts CSVs, or Excel sheets. We normalize numbers, group shared-phone family members cleanly, and let you promote selected contacts into any wedding in 1 click.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      setStagedImport(null);
                      setDrawerMode('import');
                    }}
                    className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Upload className="w-3.5 h-3.5" />
                    <span>Import .vcf / Google CSV / Excel</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setDrawerMode('add')}
                    className="h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <UserPlus className="w-3.5 h-3.5" />
                    <span>Add Single Contact</span>
                  </button>
                </div>
              </div>
            ) : (
              <div className="@container salon-tahoe-table-shell overflow-x-auto scrollbar-none">
                <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                  <thead>
                    <tr className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                      <th className="w-10 py-2.5 px-3 text-center">Sel</th>
                      <th className="py-2.5 px-3 text-center">Contact Name</th>
                      <th className="py-2.5 px-3 text-center hidden @[480px]:table-cell">Mobile (E.164)</th>
                      <th className="py-2.5 px-3 text-center hidden @[660px]:table-cell">Side / Origin</th>
                      <th className="py-2.5 px-3 text-center hidden @[840px]:table-cell">Tag / Source</th>
                      <th className="py-2.5 px-3 text-center">Wedding Status</th>
                      <th className="w-16 py-2.5 px-3 text-center">Action</th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedItems.map((c) => {
                      const cid = String(c._id);
                      const checked = selectedIds.includes(cid);
                      const linked = isAlreadyInActiveWedding(c);
                      return (
                        <tr
                          key={cid}
                          className="hover:bg-slate-50/75 dark:hover:bg-white/[0.03] transition-colors"
                        >
                          <td className="py-2.5 px-3 text-center align-middle">
                            <button
                              type="button"
                              role="checkbox"
                              aria-checked={checked}
                              aria-label={`Select ${c.fullName}`}
                              onClick={() => toggleSelect(cid)}
                              className={`w-4.5 h-4.5 rounded-md border inline-flex items-center justify-center cursor-pointer transition ${
                                checked
                                  ? 'bg-teal-700 border-teal-700 text-white'
                                  : 'bg-white dark:bg-[#1a1e28] border-slate-300 dark:border-white/20'
                              }`}
                            >
                              {checked && <Check className="w-3 h-3" />}
                            </button>
                          </td>
                          <td className="py-2.5 px-3 text-left align-middle">
                            <div className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                              {c.fullName}
                            </div>
                            {c.email && (
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 break-all">{c.email}</div>
                            )}
                            <div className="@[480px]:hidden text-[11px] font-mono tabular-nums text-slate-600 dark:text-zinc-300 mt-0.5">
                              Mobile: {c.phoneE164}
                            </div>
                            <div className="@[660px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 capitalize mt-0.5">
                              Side: {c.defaultSide || 'bride'} · {c.defaultOrigin || 'outstation'}
                            </div>
                            {c.familyTag && (
                              <div className="@[840px]:hidden text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                Tag: {c.familyTag}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle hidden @[480px]:table-cell font-mono tabular-nums text-slate-700 dark:text-zinc-200">
                            {c.phoneE164}
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle hidden @[660px]:table-cell capitalize text-slate-700 dark:text-zinc-300">
                            {c.defaultSide || 'bride'} · {c.defaultOrigin || 'outstation'}
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle hidden @[840px]:table-cell">
                            <div className="text-slate-700 dark:text-zinc-300">
                              {c.familyTag || '—'}
                              {c.sourceType === 'household_sync' && (
                                <span className="ml-1.5 px-1.5 py-0.5 rounded bg-teal-500/12 text-teal-700 dark:text-teal-300 text-[9.5px] font-semibold">
                                  Synced
                                </span>
                              )}
                            </div>
                            {Array.isArray(c.customTags) && c.customTags.length > 0 && (
                              <div className="flex flex-wrap justify-center gap-1 mt-0.5">
                                {c.customTags.slice(0, 2).map((t: string) => (
                                  <span
                                    key={t}
                                    className="px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[9.5px] text-slate-600 dark:text-zinc-300"
                                  >
                                    {t}
                                  </span>
                                ))}
                              </div>
                            )}
                            {c.sourceFile && (
                              <div className="text-[10.5px] text-slate-400 dark:text-zinc-500 truncate max-w-[160px] mx-auto">
                                {c.sourceFile}
                              </div>
                            )}
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle">
                            <span
                              className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${
                                linked
                                  ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-zinc-300'
                              }`}
                            >
                              {linked ? 'In Wedding' : 'Ready'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 text-center align-middle">
                            <button
                              type="button"
                              aria-label={`Delete ${c.fullName}`}
                              data-tahoe-tooltip="Delete contact"
                              onClick={(e) =>
                                setDeleteTarget({ id: cid, name: c.fullName, anchorEl: e.currentTarget })
                              }
                              className="w-7 h-7 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-500/15 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>

        {/* Right Split Inspector: Import / Promote / Add */}
        <SalonSplitInspector
          isOpen={drawerMode !== null}
          onClose={() => setDrawerMode(null)}
          surface="slate"
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Contacts Inspector"
          panelKey={drawerMode || 'closed'}
        >
          <div className="flex flex-col flex-1 min-h-0">
            <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                  {drawerMode === 'import'
                    ? 'Import Phonebook (.vcf / CSV / Excel)'
                    : drawerMode === 'promote'
                    ? 'Promote to Active Wedding'
                    : 'Add Agency Contact'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  {drawerMode === 'import'
                    ? 'iPhone, Android vCard, Google Contacts CSV, or Excel'
                    : drawerMode === 'promote'
                    ? activeWedding?.title || 'Wedding Households'
                    : 'Reusable across all weddings in your agency'}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setDrawerMode(null)}
                aria-label="Close contacts drawer"
                data-tahoe-tooltip="Close"
                className="w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer shrink-0"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

          {drawerMode === 'import' && (
            <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-2 space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Default Side</span>
                  <SalonSelect
                    value={importDefaultSide}
                    onChange={(e) => setImportDefaultSide(e.target.value as any)}
                    className="h-8 w-full rounded-lg bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
                  >
                    <option value="bride">Bride Side</option>
                    <option value="groom">Groom Side</option>
                    <option value="both">Both</option>
                    <option value="vip">VIP</option>
                  </SalonSelect>
                </label>
                <label className="flex flex-col gap-1">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Default Origin</span>
                  <SalonSelect
                    value={importDefaultOrigin}
                    onChange={(e) => setImportDefaultOrigin(e.target.value as any)}
                    className="h-8 w-full rounded-lg bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
                  >
                    <option value="outstation">Outstation</option>
                    <option value="nri">NRI</option>
                    <option value="local">Local</option>
                  </SalonSelect>
                </label>
              </div>
              <label className="flex flex-col gap-1">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                  Family Group Tag (Optional)
                </span>
                <input
                  type="text"
                  value={importFamilyTag}
                  onChange={(e) => setImportFamilyTag(e.target.value)}
                  placeholder="e.g. Mama Side, Mumbai Friends"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </label>

              <label className="block rounded-2xl border-2 border-dashed border-slate-300/90 dark:border-white/15 bg-white/75 dark:bg-[#1a1e28] p-5 text-center cursor-pointer hover:border-teal-500 transition">
                <FileSpreadsheet className="w-6 h-6 text-teal-600 dark:text-teal-400 mx-auto mb-1.5" />
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Choose `.vcf`, `.csv`, or `.xlsx` File
                </p>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                  Auto-detects iPhone/Android vCards &amp; Google Contacts headers
                </p>
                <input
                  type="file"
                  accept=".vcf,.vcard,.csv,.xlsx,.xls"
                  className="hidden"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) void handleStageFile(f);
                    e.currentTarget.value = '';
                  }}
                />
              </label>

              {busy && (
                <div className="flex items-center justify-center gap-2 py-2 text-xs text-slate-500">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                  <span>Parsing &amp; deduplicating contacts…</span>
                </div>
              )}

              {stagedImport && (
                <div className="rounded-xl bg-white/90 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                  <div className="flex items-center justify-between text-xs font-semibold text-slate-900 dark:text-white">
                    <span className="truncate">{stagedImport.sourceFile}</span>
                    <span className="text-teal-700 dark:text-teal-300 tabular-nums shrink-0">
                      {stagedImport.validRows}/{stagedImport.totalRows} valid
                    </span>
                  </div>
                  <div className="grid grid-cols-2 gap-1.5 text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                    <div>Est. Households: <strong>{stagedImport.uniqueHouseholdsEstimate}</strong></div>
                    <div>Shared-Phone Groups: <strong>{stagedImport.sharedPhoneGroups}</strong></div>
                    <div>Existing Duplicates: <strong>{stagedImport.duplicateInContactsCount}</strong></div>
                    <div>Invalid Numbers: <strong>{stagedImport.invalidRows}</strong></div>
                  </div>
                  <button
                    type="button"
                    disabled={busy || stagedImport.validRows === 0}
                    onClick={() => void handleCommitImport()}
                    className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Save {stagedImport.validRows} Contacts to Phonebook
                  </button>
                </div>
              )}
            </div>
          )}

          {drawerMode === 'promote' && (
            <SalonPagedForm
              resetKey={`promote-${selectedIds.length}`}
              blocks={promoteBlocks}
              onSubmit={handlePromoteSelected}
              onCancel={() => setDrawerMode(null)}
              submitLabel={busy ? 'Promoting...' : `Promote ${selectedIds.length} Contacts`}
              isSubmitting={busy}
              bodyClassName="px-4 py-2"
              footerClassName="!bg-transparent !border-t-0 px-4 py-3"
            />
          )}

          {drawerMode === 'add' && (
            <SalonPagedForm
              resetKey={`add-contact-${drawerMode}`}
              blocks={addContactBlocks}
              onSubmit={handleAddSingleContact}
              onCancel={() => setDrawerMode(null)}
              submitLabel={busy ? 'Saving...' : 'Save Contact'}
              isSubmitting={busy}
              bodyClassName="px-4 py-2"
              footerClassName="!bg-transparent !border-t-0 px-4 py-3"
            />
          )}
          </div>
        </SalonSplitInspector>
      </div>

      <TahoeConfirmPopover
        open={Boolean(deleteTarget)}
        title={`Delete ${deleteTarget?.name || 'Contact'}?`}
        description="Removes this contact from your Agency Phonebook. Existing wedding Households are not affected."
        confirmLabel="Delete Contact"
        tone="danger"
        isBusy={busy}
        anchorEl={deleteTarget?.anchorEl}
        onConfirm={() => void handleConfirmDelete()}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
}
