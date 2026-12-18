'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Check, ChevronDown, ChevronUp, LayoutGrid, List, ListChecks, PanelLeftClose, Pencil, Plus, Trash2, Users, X } from 'lucide-react';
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
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonDatePicker } from '@/components/salon/shared/SalonDatePicker';
import { SalonTimePicker } from '@/components/salon/shared/SalonTimePicker';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { CeremonyAttireSwatches } from '../themes/sharedPrimitives';
import {
  type DressColorSwatchItem,
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
  WeddingDressSwatchesEditor,
  WeddingTahoeToggle,
} from './WeddingFormControls';

interface WeddingCeremoniesViewProps {
  wedding: any;
  ceremonies: any[];
  households?: any[];
  catering: any;
  showKpiWidgets: boolean;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void> | void;
}

function toDatetimeLocalValue(raw?: string | Date): string {
  if (!raw) return '';
  const d = new Date(raw);
  if (Number.isNaN(d.getTime())) return '';
  const off = d.getTimezoneOffset();
  return new Date(d.getTime() - off * 60000).toISOString().slice(0, 16);
}

export function WeddingCeremoniesView({
  wedding,
  ceremonies,
  households = [],
  catering,
  showKpiWidgets,
  isReadOnly = false,
  onRefresh,
}: WeddingCeremoniesViewProps) {
  const [search, setSearch] = useState('');
  const [privacyFilter, setPrivacyFilter] = useState<'all' | 'public' | 'private'>('all');
  const [phaseFilter, setPhaseFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'chronological' | 'title' | 'attendance'>('chronological');
  const [viewMode, setViewMode] = useState<'table' | 'grid'>('table');
  const [currentPage, setCurrentPage] = useState(1);
  const [privacyOpen, setPrivacyOpen] = useState(true);
  const [phaseOpen, setPhaseOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(true);

  const [drawerMode, setDrawerMode] = useState<'view' | 'create' | 'edit' | null>(null);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [showBackupVenue, setShowBackupVenue] = useState(false);
  const [deleteTarget, setDeleteTarget] = useState<{
    id: string;
    title: string;
    anchorEl: HTMLElement;
    confirmedGuestCount?: number;
    photoCount?: number;
    loadingImpact?: boolean;
  } | null>(null);
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  // Ceremony form fields
  const [title, setTitle] = useState('');
  const [phaseKey, setPhaseKey] = useState('haldi');
  const [venueMode, setVenueMode] = useState<'in_property' | 'external_map'>('in_property');
  const [venueName, setVenueName] = useState('');
  const [wayfindingNote, setWayfindingNote] = useState('');
  const [backupVenueName, setBackupVenueName] = useState('');
  const [dressCode, setDressCode] = useState('Marigold Yellows & Ivory');
  const [dressColorSwatches, setDressColorSwatches] = useState<DressColorSwatchItem[]>([]);
  const [isPrivate, setIsPrivate] = useState(false);
  const [isSolemnRitual, setIsSolemnRitual] = useState(false);
  const [programNotes, setProgramNotes] = useState('');
  const [startTimeInput, setStartTimeInput] = useState('');
  const [endTimeInput, setEndTimeInput] = useState('');
  const [venueMapUrl, setVenueMapUrl] = useState('');
  const [pureVegOnly, setPureVegOnly] = useState(false);
  const [barDisabled, setBarDisabled] = useState(false);
  const [skipRsvp, setSkipRsvp] = useState(false);
  const [strictStartTime, setStrictStartTime] = useState(false);
  const [customPrepLeadMinutes, setCustomPrepLeadMinutes] = useState('');
  const [invitedHouseholdIds, setInvitedHouseholdIds] = useState<string[]>([]);
  const [contingencies, setContingencies] = useState<
    Array<{
      planId: string;
      label: string;
      category?: string;
      venueName?: string;
      venueMapUrl?: string;
      delayMinutes?: number;
      guestNoticeTemplate?: string;
    }>
  >([]);
  const [contingencySuggestions, setContingencySuggestions] = useState<any[]>([]);
  const [deleteCeremonyAnchor, setDeleteCeremonyAnchor] = useState<HTMLElement | null>(null);

  useEffect(() => {
    let active = true;
    weddingApiFetch<{ contingencyPresets?: any[] }>('/planner/rsvp-suggestions')
      .then((res) => {
        if (active && Array.isArray(res.contingencyPresets)) {
          setContingencySuggestions(res.contingencyPresets);
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, []);

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = ceremonies.filter((c) => {
      if (privacyFilter === 'private' && !c.isPrivate) return false;
      if (privacyFilter === 'public' && c.isPrivate) return false;
      if (phaseFilter !== 'all' && String(c.phaseKey || 'custom') !== phaseFilter) return false;
      if (!q) return true;
      return (
        String(c.title || '').toLowerCase().includes(q) ||
        String(c.venueName || '').toLowerCase().includes(q) ||
        String(c.dressCode || '').toLowerCase().includes(q)
      );
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'title') return String(a.title || '').localeCompare(String(b.title || ''));
      if (sortBy === 'attendance') {
        const ha = (catering?.perCeremony || []).find((pc: any) => String(pc.ceremonyId) === String(a._id));
        const hb = (catering?.perCeremony || []).find((pc: any) => String(pc.ceremonyId) === String(b._id));
        return (hb?.attendingCount ?? hb?.confirmedPax ?? 0) - (ha?.attendingCount ?? ha?.confirmedPax ?? 0);
      }
      return new Date(a.startTime || 0).getTime() - new Date(b.startTime || 0).getTime();
    });
  }, [ceremonies, search, privacyFilter, phaseFilter, sortBy, catering]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, privacyFilter, phaseFilter, sortBy]);

  useEffect(() => {
    const applySearchSelection = (detail?: { type?: string; id?: string; query?: string }) => {
      if (!detail || detail.type !== 'ceremony') return;
      const match = ceremonies.find((c) => String(c._id) === String(detail.id));
      if (match) {
        openEdit(match);
      } else if (detail.query) {
        setSearch(detail.query);
      }
    };
    const handler = (e: Event) => {
      applySearchSelection((e as CustomEvent<any>).detail);
    };
    try {
      const pendingRaw = window.sessionStorage.getItem('tharo_wedding_search_target');
      if (pendingRaw) {
        const parsed = JSON.parse(pendingRaw);
        if (parsed?.type === 'ceremony') {
          applySearchSelection(parsed);
          window.sessionStorage.removeItem('tharo_wedding_search_target');
        }
      }
    } catch {}
    window.addEventListener('tharo:wedding-search-select', handler);
    return () => window.removeEventListener('tharo:wedding-search-select', handler);
  }, [ceremonies]);

  const openView = (ceremony: any) => {
    setEditingId(String(ceremony._id));
    setDrawerMode('view');
  };

  const requestDeleteCeremony = async (ceremony: any, anchorEl: HTMLElement) => {
    const cid = String(ceremony._id);
    setDeleteTarget({
      id: cid,
      title: String(ceremony.title || 'this ceremony'),
      anchorEl,
      loadingImpact: true,
    });
    try {
      const impact = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/${encodeURIComponent(cid)}/delete-impact`
      );
      setDeleteTarget((prev) =>
        prev && prev.id === cid
          ? {
              ...prev,
              confirmedGuestCount: Number(impact?.confirmedGuestCount || 0),
              photoCount: Number(impact?.photoCount || 0),
              loadingImpact: false,
            }
          : prev
      );
    } catch {
      setDeleteTarget((prev) => (prev && prev.id === cid ? { ...prev, loadingImpact: false } : prev));
    }
  };

  const openCreate = () => {
    setEditingId(null);
    setTitle('');
    setPhaseKey('mehendi');
    setVenueMode('in_property');
    setVenueName('');
    setWayfindingNote('');
    setBackupVenueName('');
    setShowBackupVenue(false);
    setDressCode('Marigold Yellows & Ivory');
    setDressColorSwatches([
      { label: 'Emerald', hex: '#0F766E' },
      { label: 'Gold', hex: '#B45309' },
    ]);
    setIsPrivate(false);
    setIsSolemnRitual(false);
    setProgramNotes('');
    setStartTimeInput(toDatetimeLocalValue(wedding.startDate));
    setEndTimeInput(
      toDatetimeLocalValue(new Date(new Date(wedding.startDate).getTime() + 4 * 3600 * 1000))
    );
    setVenueMapUrl('');
    setPureVegOnly(false);
    setBarDisabled(false);
    setSkipRsvp(false);
    setStrictStartTime(false);
    setCustomPrepLeadMinutes('');
    setInvitedHouseholdIds([]);
    setContingencies([]);
    setDrawerMode('create');
  };

  const openEdit = (ceremony: any) => {
    const cid = String(ceremony._id);
    setEditingId(cid);
    setTitle(ceremony.title || '');
    setPhaseKey(ceremony.phaseKey || 'custom');
    setVenueMode(ceremony.venueMode === 'external_map' ? 'external_map' : 'in_property');
    setVenueName(ceremony.venueName || '');
    setWayfindingNote(ceremony.wayfindingNote || '');
    setBackupVenueName(ceremony.backupVenueName || '');
    setShowBackupVenue(Boolean(ceremony.backupVenueName));
    setDressCode(ceremony.dressCode || '');
    setDressColorSwatches(
      Array.isArray(ceremony.dressColorSwatches)
        ? ceremony.dressColorSwatches
            .filter((s: any) => s && s.hex)
            .map((s: any, idx: number) => ({
              label: String(s.label || `Shade ${idx + 1}`),
              hex: String(s.hex),
            }))
        : []
    );
    setIsPrivate(Boolean(ceremony.isPrivate));
    setIsSolemnRitual(Boolean(ceremony.isSolemnRitual));
    setProgramNotes(ceremony.programNotes || '');
    setStartTimeInput(toDatetimeLocalValue(ceremony.startTime));
    setEndTimeInput(toDatetimeLocalValue(ceremony.endTime));
    setVenueMapUrl(ceremony.venueMapUrl || '');
    setPureVegOnly(Boolean(ceremony.rsvpOverrides?.pureVegOnly));
    setBarDisabled(Boolean(ceremony.rsvpOverrides?.barDisabled));
    setSkipRsvp(Boolean(ceremony.rsvpOverrides?.skipRsvp));
    setStrictStartTime(Boolean(ceremony.strictStartTime));
    setCustomPrepLeadMinutes(
      ceremony.customPrepLeadMinutes !== undefined && ceremony.customPrepLeadMinutes !== null
        ? String(ceremony.customPrepLeadMinutes)
        : ''
    );
    setContingencies(Array.isArray(ceremony.contingencies) ? ceremony.contingencies : []);
    setInvitedHouseholdIds(
      households
        .filter((h) =>
          (h.members || []).some((m: any) =>
            (m.invitedCeremonyIds || []).some((id: any) => String(id) === cid)
          )
        )
        .map((h) => String(h._id))
    );
    setDrawerMode('edit');
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!title.trim()) {
      setNotice('Please enter a ceremony title.');
      return;
    }
    setBusy(true);
    setNotice(null);
    try {
      const parsedLead =
        customPrepLeadMinutes.trim() && Number.isFinite(Number(customPrepLeadMinutes))
          ? Math.max(15, Math.min(360, Number(customPrepLeadMinutes)))
          : null;
      const payload = {
        title: title.trim(),
        phaseKey,
        startTime: startTimeInput ? new Date(startTimeInput).toISOString() : undefined,
        endTime: endTimeInput ? new Date(endTimeInput).toISOString() : undefined,
        venueMode,
        venueName: venueName.trim(),
        wayfindingNote: wayfindingNote.trim() || undefined,
        backupVenueName: backupVenueName.trim() || undefined,
        venueMapUrl: venueMode === 'external_map' ? venueMapUrl.trim() || undefined : '',
        dressCode: dressCode.trim(),
        dressColorSwatches,
        isPrivate,
        isSolemnRitual,
        strictStartTime,
        customPrepLeadMinutes: parsedLead,
        programNotes: programNotes.trim() || undefined,
        rsvpOverrides: { pureVegOnly, barDisabled, skipRsvp },
        contingencies,
      };

      if (drawerMode === 'create') {
        await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies`, {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        setNotice(`Added ceremony "${title.trim()}"`);
      } else if (drawerMode === 'edit' && editingId) {
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/${encodeURIComponent(editingId)}`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              ...payload,
              ...(households.length > 0 ? { invitedHouseholdIds } : {}),
            }),
          }
        );
        setNotice(`Updated ceremony "${title.trim()}" — synced live to guest timetables`);
      }
      setDrawerMode(null);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Unable to save ceremony');
    } finally {
      setBusy(false);
    }
  };

  const privateCount = ceremonies.filter((c) => c.isPrivate).length;
  const solemnCount = ceremonies.filter((c) => c.isSolemnRitual).length;

  const filterController = useSalonFilterController(
    'tharo_wedding_ceremonies_filters_open',
    true,
    drawerMode !== null,
    'wedding-os-workspace'
  );

  const pageSize = useSalonDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: drawerMode !== null,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 62,
    gridCardHeight: 215,
    maxGridCols: 3,
    containerRef: listContainerRef,
  });

  const { pagedItems: pagedCeremonies, safePage } = useMemo(
    () => paginateSalonItems(filtered, currentPage, pageSize),
    [filtered, currentPage, pageSize]
  );

  const activeFiltersCount =
    (privacyFilter !== 'all' ? 1 : 0) +
    (phaseFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'chronological' ? 1 : 0);

  const resetAllFilters = () => {
    setPrivacyFilter('all');
    setPhaseFilter('all');
    setSortBy('chronological');
    setSearch('');
  };

  const ceremonyFormBlocks: SalonPagedFormBlock[] = [
    {
      id: 'ceremony-basics',
      pageGroup: 0,
      content: (
        <div className="space-y-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Ceremony Title</span>
            <input
              type="text"
              required
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Sunset Mehendi & Folk Hi-Tea"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Ceremony Type
            </span>
            <SalonSelect
              value={phaseKey}
              onChange={(e) => setPhaseKey(e.target.value)}
              className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
            >
              <option value="haldi">Haldi / Pithi</option>
              <option value="mehendi">Mehendi</option>
              <option value="sangeet">Sangeet / Cocktail</option>
              <option value="pheras">Pheras / Vows / Nikah</option>
              <option value="reception">Reception Gala</option>
              <option value="custom">Custom Celebration</option>
            </SalonSelect>
          </div>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">Start Date &amp; Time</span>
              <div className="grid grid-cols-2 gap-1.5">
                <SalonDatePicker
                  value={startTimeInput.slice(0, 10)}
                  onChange={(e) => {
                    const t = startTimeInput.slice(11, 16) || '16:00';
                    setStartTimeInput(`${e.target.value}T${t}`);
                  }}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-xs tabular-nums"
                />
                <SalonTimePicker
                  value={startTimeInput.slice(11, 16) || '16:00'}
                  onChange={(val) => {
                    const d = startTimeInput.slice(0, 10) || new Date().toISOString().slice(0, 10);
                    setStartTimeInput(`${d}T${val}`);
                  }}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-xs tabular-nums"
                />
              </div>
            </div>
            <div className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">End Date &amp; Time</span>
              <div className="grid grid-cols-2 gap-1.5">
                <SalonDatePicker
                  value={endTimeInput.slice(0, 10)}
                  onChange={(e) => {
                    const t = endTimeInput.slice(11, 16) || '20:00';
                    setEndTimeInput(`${e.target.value}T${t}`);
                  }}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-xs tabular-nums"
                />
                <SalonTimePicker
                  value={endTimeInput.slice(11, 16) || '20:00'}
                  onChange={(val) => {
                    const d =
                      endTimeInput.slice(0, 10) ||
                      startTimeInput.slice(0, 10) ||
                      new Date().toISOString().slice(0, 10);
                    setEndTimeInput(`${d}T${val}`);
                  }}
                  className="h-9 w-full rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-xs tabular-nums"
                />
              </div>
            </div>
          </div>
        </div>
      ),
    },
    {
      id: 'ceremony-venue-mode',
      pageGroup: 0,
      content: (
        <div className="space-y-2.5">
          <div className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">Venue Location Mode</span>
            <SalonSegmentedControl
              layoutId="ceremony-venue-mode"
              ariaLabel="Ceremony venue mode"
              value={venueMode}
              onChange={(v) => setVenueMode(v as 'in_property' | 'external_map')}
              options={[
                { value: 'in_property', label: 'In-Property Hall / Lawn' },
                { value: 'external_map', label: 'External Venue (Map)' },
              ]}
            />
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              {venueMode === 'in_property' ? 'Hall, Courtyard or Lawn Name' : 'External Venue Name'}
            </span>
            <input
              type="text"
              required
              value={venueName}
              onChange={(e) => setVenueName(e.target.value)}
              placeholder={
                venueMode === 'in_property'
                  ? 'e.g. Lily Pond Courtyard, Heritage Wing'
                  : 'e.g. City Palace Zenana Mahal, Udaipur'
              }
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          {venueMode === 'in_property' ? (
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                Floor, Wing &amp; Lift Wayfinding
              </span>
              <input
                type="text"
                value={wayfindingNote}
                onChange={(e) => setWayfindingNote(e.target.value)}
                placeholder="e.g. Take South Lift to Poolside Level, turn right past Lobby"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          ) : (
            <label className="flex flex-col gap-1">
              <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
                External Google Maps Link
              </span>
              <input
                type="url"
                value={venueMapUrl}
                onChange={(e) => setVenueMapUrl(e.target.value)}
                placeholder="https://maps.google.com/..."
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          )}
          <div className="rounded-xl bg-white/75 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 overflow-hidden">
            <button
              type="button"
              onClick={() => setShowBackupVenue((v) => !v)}
              className="w-full px-3 py-2 flex items-center justify-between text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
            >
              <span>Optional Backup / Rain Venue {backupVenueName ? `(${backupVenueName})` : ''}</span>
              {showBackupVenue ? <ChevronUp className="w-3.5 h-3.5" /> : <ChevronDown className="w-3.5 h-3.5" />}
            </button>
            {showBackupVenue && (
              <div className="px-3 pb-3 pt-1 border-t border-slate-200/60 dark:border-white/[0.06]">
                <input
                  type="text"
                  value={backupVenueName}
                  onChange={(e) => setBackupVenueName(e.target.value)}
                  placeholder="Leave blank if not needed (e.g. Crystal AC Ballroom)"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
              </div>
            )}
          </div>
        </div>
      ),
    },
    {
      id: 'ceremony-attire-notes',
      pageGroup: 1,
      strictPageBreak: true,
      content: (
        <div className="space-y-2.5">
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Dress Code Name
            </span>
            <input
              type="text"
              value={dressCode}
              onChange={(e) => setDressCode(e.target.value)}
              placeholder="Marigold Yellows & Ivory"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <div className="space-y-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Dress Code Color Swatches (Shown on Guest Schedule &amp; Home)
            </span>
            <WeddingDressSwatchesEditor
              swatches={dressColorSwatches}
              onChange={setDressColorSwatches}
            />
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11.5px] font-semibold text-slate-700 dark:text-zinc-300">
              Program Highlights &amp; Notes
            </span>
            <textarea
              rows={2}
              value={programNotes}
              onChange={(e) => setProgramNotes(e.target.value)}
              placeholder="Live folk music, bridal entry at 7:30 PM, chilled thandai bar"
              className={WEDDING_SLATE_TEXTAREA_CLASS}
            />
          </label>
        </div>
      ),
    },
    {
      id: 'ceremony-rules',
      pageGroup: 2,
      strictPageBreak: true,
      content: (
        <div className="space-y-2">
          <WeddingTahoeToggle
            compact
            checked={isPrivate}
            onChange={setIsPrivate}
            label="Selected Families Only"
            description="Hidden from uninvited families across schedule and calendar"
          />
          <WeddingTahoeToggle
            compact
            checked={isSolemnRitual}
            onChange={setIsSolemnRitual}
            label="Pause Games During Ceremony"
            description="Auto-locks live guest games during sacred pheras or prayers"
          />
          <WeddingTahoeToggle
            compact
            checked={strictStartTime}
            onChange={setStrictStartTime}
            label="Strict Start Time (Muhurat / Baraat)"
            description="Require guest arrival before start time in travel filters"
          />
          <div className="rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
              Custom Reminder Lead (mins)
            </span>
            <input
              type="number"
              min={15}
              max={360}
              value={customPrepLeadMinutes}
              onChange={(e) => setCustomPrepLeadMinutes(e.target.value)}
              placeholder="Inherit"
              className="w-24 h-8 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs tabular-nums text-slate-900 dark:text-white"
            />
          </div>
          <WeddingTahoeToggle
            compact
            checked={pureVegOnly}
            onChange={setPureVegOnly}
            label="Pure Veg Only"
            description="Limits meal counts to Veg / Jain for this event"
          />
          <WeddingTahoeToggle
            compact
            checked={barDisabled}
            onChange={setBarDisabled}
            label="Dry Ceremony"
            description="Hides bar & cocktail tags on this ceremony"
          />
          <WeddingTahoeToggle
            compact
            checked={skipRsvp}
            onChange={setSkipRsvp}
            label="Informational Only (Skip RSVP)"
            description="Displays timing without per-person RSVP toggle"
          />
        </div>
      ),
    },
    ...(drawerMode === 'edit' && households.length > 0
      ? [
          {
            id: 'ceremony-invited-households',
            pageGroup: 3,
            strictPageBreak: true,
            content: (
              <div className="salon-tahoe-inset-well rounded-xl p-2.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                    Invited Households ({invitedHouseholdIds.length}/{households.length})
                  </span>
                  <div className="flex items-center gap-2 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                    <button
                      type="button"
                      onClick={() => setInvitedHouseholdIds(households.map((h) => String(h._id)))}
                      className="hover:underline cursor-pointer"
                    >
                      Select All
                    </button>
                    <button
                      type="button"
                      onClick={() => setInvitedHouseholdIds([])}
                      className="hover:underline cursor-pointer"
                    >
                      Clear
                    </button>
                  </div>
                </div>
                <div className="max-h-56 overflow-y-auto space-y-1 scrollbar-none">
                  {households.map((hh) => {
                    const id = String(hh._id);
                    const checked = invitedHouseholdIds.includes(id);
                    return (
                      <button
                        key={id}
                        type="button"
                        onClick={() =>
                          setInvitedHouseholdIds((prev) =>
                            checked ? prev.filter((x) => x !== id) : [...prev, id]
                          )
                        }
                        className={`w-full px-2.5 py-1.5 rounded-lg border text-left flex items-center justify-between gap-2 text-[11px] cursor-pointer transition ${
                          checked
                            ? 'bg-teal-50/85 dark:bg-teal-950/35 border-teal-500/40 text-slate-900 dark:text-white'
                            : 'bg-white/80 dark:bg-white/[0.04] border-slate-200/75 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                        }`}
                      >
                        <span className="inline-flex items-center gap-2 min-w-0">
                          <span
                            className={`w-4 h-4 rounded-md inline-flex items-center justify-center shrink-0 ${
                              checked
                                ? 'bg-teal-700 text-white'
                                : 'border border-slate-300 dark:border-white/20 bg-white dark:bg-transparent'
                            }`}
                          >
                            {checked && <Check className="w-3 h-3" />}
                          </span>
                          <span className="truncate font-medium">{hh.householdName}</span>
                        </span>
                        <span className="text-[10px] text-slate-500 capitalize shrink-0">{hh.side}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            ),
          },
        ]
      : []),
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:overflow-hidden">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Total Ceremonies"
          value={ceremonies.length}
          subtext={`${ceremonies.length - privateCount} public · ${privateCount} private`}
          tone="teal"
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { label: 'Public', pct: Math.max(0, ceremonies.length - privateCount) || 1, tone: 'teal' },
                { label: 'Private', pct: privateCount, tone: 'purple' },
              ]}
            />
          }
        />
        <SalonKpiCard
          label="Gate 1 Private Events"
          value={privateCount}
          subtext="Visible only to invited families"
          tone="purple"
          microVisual={
            <MicroGradientRing
              pct={ceremonies.length > 0 ? Math.round((privateCount / ceremonies.length) * 100) : 0}
              tone="purple"
              sizePx={36}
            />
          }
        />
        <SalonKpiCard
          label="Solemn Rituals"
          value={solemnCount}
          subtext="Auto-locks interactive games"
          tone="amber"
        />
        <SalonKpiCard
          label="Confirmed Plates"
          value={catering?.totalAttendingPax ?? catering?.totalConfirmedPax ?? 0}
          subtext={
            Object.keys(catering?.dietaryTotals || {}).length > 0
              ? Object.entries(catering.dietaryTotals)
                  .slice(0, 3)
                  .map(([k, v]) => `${k}: ${v}`)
                  .join(' · ')
              : 'Synced dynamically from RSVP'
          }
          tone="blue"
          bottomVisual={
            <MicroProportionalTrack
              segments={
                Object.keys(catering?.dietaryTotals || {}).length > 0
                  ? Object.entries(catering.dietaryTotals)
                      .slice(0, 4)
                      .map(([k, v], i) => ({
                        label: k,
                        pct: Number(v) || 0,
                        tone: (['teal', 'amber', 'blue', 'purple'] as const)[i % 4],
                      }))
                  : [{ label: 'Awaiting RSVP', pct: 1, tone: 'blue' }]
              }
            />
          }
        />
      </SalonKpiStrip>

      <div className="flex-1 min-h-0 flex items-stretch lg:overflow-hidden">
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
                {activeFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={resetAllFilters}
                    className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
                {filterController.mode === 'docked' && (
                  <button
                    type="button"
                    onClick={filterController.toggleFilters}
                    aria-label="Hide filters"
                    data-tahoe-tooltip="Hide Filters"
                    className="w-7 h-7 rounded-lg text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
                  >
                    <PanelLeftClose className="w-3.5 h-3.5" />
                  </button>
                )}
                {filterController.mode === 'mobile' && (
                  <button
                    type="button"
                    onClick={filterController.closeOverlay}
                    aria-label="Close filters"
                    data-tahoe-tooltip="Close Filters"
                    className="w-7 h-7 rounded-lg text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-black/[0.05] dark:hover:bg-white/[0.08] inline-flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            </div>

            <SalonFilterDisclosureSection
              title="Privacy & Access"
              isOpen={privacyOpen}
              onToggle={() => setPrivacyOpen((v) => !v)}
              summary={
                privacyFilter === 'all'
                  ? 'All Events'
                  : privacyFilter === 'public'
                  ? 'All Guests'
                  : 'Selected Families'
              }
            >
              {(
                [
                  { value: 'all', label: 'All Events' },
                  { value: 'public', label: 'All Guests' },
                  { value: 'private', label: 'Selected Families' },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setPrivacyFilter(opt.value)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    privacyFilter === opt.value
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>{opt.label}</span>
                </button>
              ))}
            </SalonFilterDisclosureSection>

            <SalonFilterDisclosureSection
              title="Sort By"
              isOpen={sortOpen}
              onToggle={() => setSortOpen((v) => !v)}
              summary={sortBy === 'chronological' ? 'Start Time' : sortBy}
            >
              {[
                { value: 'chronological', label: 'Start Time' },
                { value: 'title', label: 'Ceremony Name' },
                { value: 'attendance', label: 'Confirmed Headcount' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSortBy(opt.value as 'chronological' | 'title' | 'attendance')}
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

        <div className="@container flex-1 min-w-0 min-h-0 flex flex-col gap-3 lg:overflow-hidden">
          <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={860}>
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFiltersCount}
                />
              )}
              <SalonSegmentedControl
                layoutId="wedding-ceremonies-privacy"
                ariaLabel="Filter ceremonies by privacy"
                equalWidth={false}
                value={privacyFilter}
                onChange={(v) => setPrivacyFilter(v as 'all' | 'public' | 'private')}
                options={[
                  { value: 'all', label: 'All Events' },
                  { value: 'public', label: 'All Guests' },
                  { value: 'private', label: 'Selected Families' },
                ]}
              />
            </div>
            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                placeholder="Search ceremony, venue, dress code"
                compact={filterController.isSearchCompact}
              />
              <SalonListPagination
                totalItems={filtered.length}
                currentPage={safePage}
                pageSize={pageSize}
                onPageChange={setCurrentPage}
                compact={filterController.isToolbarCompact}
              />
              <SalonToolbarOverflowMenu
                viewToggle={{
                  layoutId: 'wedding-ceremonies-view',
                  ariaLabel: 'Ceremonies layout',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as 'table' | 'grid'),
                  options: [
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ],
                }}
                items={[]}
              />
              {!isReadOnly && drawerMode !== 'create' && (
                <SalonToolbarPrimaryButton
                  label="Add Ceremony"
                  icon={<Plus className="w-3.5 h-3.5" />}
                  onClick={() => openCreate()}
                />
              )}
            </div>
          </SalonToolbarBar>

          {notice && (
            <div className="rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2 shrink-0">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {viewMode === 'table' ? (
            <div ref={listContainerRef} className="@container flex-1 min-h-0 overflow-x-auto lg:overflow-auto salon-tahoe-table-shell scrollbar-none">
              <table data-tahoe-grid-table="true" className="w-full border-collapse text-xs">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Ceremony &amp; Schedule
                    </th>
                    <th className="hidden @[740px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Venue &amp; Backup
                    </th>
                    <th className="hidden @[920px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Attire &amp; Palette Swatches
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Access / State
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagedCeremonies.map((c) => {
                    const headcount = (catering?.perCeremony || []).find(
                      (pc: any) => String(pc.ceremonyId) === String(c._id)
                    );
                    const isSelected = (drawerMode === 'view' || drawerMode === 'edit') && String(c._id) === editingId;
                    return (
                      <tr
                        key={String(c._id)}
                        onClick={() => openView(c)}
                        className={`cursor-pointer transition ${
                          isSelected
                            ? 'bg-teal-50/60 dark:bg-teal-500/10'
                            : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="py-3 px-3 align-middle text-left">
                          <p className="font-semibold text-slate-950 dark:text-white whitespace-normal break-words">
                            {c.title}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                            {new Date(c.startTime).toLocaleString('en-IN', {
                              day: 'numeric',
                              month: 'short',
                              hour: 'numeric',
                              minute: '2-digit',
                              hour12: true,
                            })}
                            {headcount ? ` · ${headcount.attendingCount ?? headcount.confirmedPax ?? 0} confirmed` : ''}
                          </p>
                          <div className="@[740px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            Venue: {c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName}
                          </div>
                          <div className="@[920px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                            Dress Code: {c.dressCode || 'Festive Traditional'}
                          </div>
                        </td>
                        <td className="hidden @[740px]:table-cell py-3 px-3 align-middle text-center">
                          <p className="font-medium text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                            {c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 max-h-10 overflow-y-auto scrollbar-none">
                            {c.venueMode === 'external_map'
                              ? 'External Venue · Maps Pin'
                              : c.wayfindingNote || 'In-Property Hall / Lawn'}
                          </p>
                          {c.backupVenueName && (
                            <p className="text-[10.5px] text-slate-400 dark:text-zinc-500">
                              Backup: {c.backupVenueName}
                            </p>
                          )}
                        </td>
                        <td className="hidden @[920px]:table-cell py-3 px-3 align-middle text-center">
                          <p className="text-slate-800 dark:text-zinc-200 font-medium">
                            {c.dressCode || 'Festive Traditional'}
                          </p>
                          {Array.isArray(c.dressColorSwatches) && c.dressColorSwatches.length > 0 ? (
                            <div className="flex items-center justify-center gap-1 mt-1">
                              {c.dressColorSwatches.slice(0, 5).map((sw: any, sIdx: number) => (
                                <span
                                  key={`${sw.hex}-${sIdx}`}
                                  data-tahoe-tooltip={sw.label || sw.hex}
                                  className="w-3.5 h-3.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: sw.hex }}
                                />
                              ))}
                            </div>
                          ) : (
                            <div className="flex justify-center">
                              <CeremonyAttireSwatches dressCode={c.dressCode} phaseKey={c.phaseKey} />
                            </div>
                          )}
                        </td>
                        <td className="py-3 px-3 align-middle text-center">
                          <p className="font-semibold text-slate-800 dark:text-zinc-200">
                            {c.isPrivate ? 'Selected Families' : 'All Guests'}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize">
                            {c.state}
                            {c.isSolemnRitual ? ' · Games Paused' : ''}
                          </p>
                        </td>
                        <td className="py-3 px-3 align-middle text-center">
                          <div className="inline-flex items-center justify-center gap-1">
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openView(c);
                              }}
                              data-tahoe-tooltip="View Ceremony"
                              aria-label={`View ${c.title}`}
                              className="relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1a1e28] hover:bg-slate-50 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                            >
                              <ListChecks className="w-3.5 h-3.5" />
                            </button>
                            {!isReadOnly && (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  void requestDeleteCeremony(c, e.currentTarget);
                                }}
                                data-tahoe-tooltip="Delete Ceremony"
                                aria-label={`Delete ${c.title}`}
                                className="w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1a1e28] hover:bg-rose-50 dark:hover:bg-rose-500/15 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                              >
                                <Trash2 className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </div>
                        </td>
                      </tr>
                    );
                  })}
                  {pagedCeremonies.length === 0 && (
                    <tr>
                      <td colSpan={5} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                        No ceremonies match the current filters
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div ref={listContainerRef} className="@container flex-1 min-h-0 lg:overflow-y-auto scrollbar-none pb-24 lg:pb-2">
              <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-3 pb-2">
                {pagedCeremonies.map((c) => {
                  const headcount = (catering?.perCeremony || []).find(
                    (pc: any) => String(pc.ceremonyId) === String(c._id)
                  );
                  const isSelected = (drawerMode === 'view' || drawerMode === 'edit') && String(c._id) === editingId;
                  return (
                    <div
                      key={String(c._id)}
                      onClick={() => openView(c)}
                      className={`h-full flex flex-col justify-between salon-tahoe-grid-card rounded-2xl p-4 cursor-pointer ${
                        isSelected
                          ? 'ring-1 ring-[#0f766e]/45 dark:ring-teal-400/45'
                          : ''
                      }`}
                    >
                      <div className="space-y-2">
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <h3 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                              {c.title}
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                              {new Date(c.startTime).toLocaleString('en-IN', {
                                day: 'numeric',
                                month: 'short',
                                hour: 'numeric',
                                minute: '2-digit',
                                hour12: true,
                              })}
                            </p>
                          </div>
                          <span className="text-[11px] font-semibold capitalize text-teal-700 dark:text-teal-300 shrink-0">
                            {c.state}
                          </span>
                        </div>
                        <p className="text-xs text-slate-600 dark:text-zinc-300 whitespace-normal break-words">
                          {c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName}
                        </p>
                        <div className="pt-0.5">
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 mb-1">
                            {c.dressCode || 'Festive Traditional'}
                          </p>
                          {Array.isArray(c.dressColorSwatches) && c.dressColorSwatches.length > 0 ? (
                            <div className="flex items-center gap-1">
                              {c.dressColorSwatches.slice(0, 5).map((sw: any, sIdx: number) => (
                                <span
                                  key={`${sw.hex}-${sIdx}`}
                                  data-tahoe-tooltip={sw.label || sw.hex}
                                  className="w-3.5 h-3.5 rounded-full border border-black/15"
                                  style={{ backgroundColor: sw.hex }}
                                />
                              ))}
                            </div>
                          ) : (
                            <CeremonyAttireSwatches dressCode={c.dressCode} phaseKey={c.phaseKey} />
                          )}
                        </div>
                      </div>

                      <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {c.isPrivate ? 'Selected Families' : 'All Guests'}
                          {headcount ? ` · ${headcount.attendingCount ?? headcount.confirmedPax ?? 0} confirmed` : ''}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {!isReadOnly && (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                void requestDeleteCeremony(c, e.currentTarget);
                              }}
                              aria-label={`Delete ${c.title}`}
                              data-tahoe-tooltip="Delete Ceremony"
                              className="w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1a1e28] hover:bg-rose-50 dark:hover:bg-rose-500/15 inline-flex items-center justify-center text-slate-400 hover:text-rose-600 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openView(c);
                            }}
                            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#1a1e28] hover:bg-slate-50 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                          >
                            <ListChecks className="w-3.5 h-3.5" />
                            <span>View</span>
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

        <SalonSplitInspector
          isOpen={drawerMode !== null}
          panelKey={`${drawerMode}-${editingId || 'new'}`}
          onClose={() => setDrawerMode(null)}
          surface="slate"
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Ceremony Inspector"
        >
          {drawerMode === 'view' ? (() => {
            const viewCer = ceremonies.find((x) => String(x._id) === editingId);
            if (!viewCer) return null;
            const cid = String(viewCer._id);
            const headcount = (catering?.perCeremony || []).find((pc: any) => String(pc.ceremonyId) === cid);
            const invitedFams = households.filter((h) =>
              (h.members || []).some((m: any) =>
                (m.invitedCeremonyIds || []).some((id: any) => String(id) === cid)
              )
            );
            const invitedMembersCount = invitedFams.reduce((acc, h) => acc + (h.members?.length || 1), 0);
            const matchingTiers = (wedding?.inviteTiers || []).filter((t: any) =>
              (t.ceremonyIds || []).some((id: any) => String(id) === cid)
            );
            return (
              <div className="flex flex-col flex-1 min-h-0">
                <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-sm font-semibold text-slate-950 dark:text-white whitespace-normal break-words">
                      {viewCer.title}
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                      {new Date(viewCer.startTime).toLocaleString('en-IN', {
                        weekday: 'short',
                        day: 'numeric',
                        month: 'short',
                        hour: 'numeric',
                        minute: '2-digit',
                        hour12: true,
                      })}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setDrawerMode(null)}
                    aria-label="Close"
                    data-tahoe-tooltip="Close"
                    className="w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none px-4 py-2 space-y-3 text-xs">
                  <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 space-y-1.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                      Venue &amp; Directions
                    </span>
                    <div className="font-semibold text-slate-900 dark:text-white">{viewCer.venueName}</div>
                    {viewCer.wayfindingNote && (
                      <div className="text-[11px] text-slate-600 dark:text-zinc-300">{viewCer.wayfindingNote}</div>
                    )}
                    {viewCer.backupVenueName && (
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Backup Venue: {viewCer.backupVenueName}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 space-y-1.5">
                    <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                      Dress Code &amp; Palette
                    </span>
                    <div className="font-semibold text-slate-900 dark:text-white">
                      {viewCer.dressCode || 'Festive Traditional'}
                    </div>
                    {Array.isArray(viewCer.dressColorSwatches) && viewCer.dressColorSwatches.length > 0 && (
                      <div className="flex flex-wrap gap-1.5 pt-1">
                        {viewCer.dressColorSwatches.map((sw: any, idx: number) => (
                          <span
                            key={`${sw.hex}-${idx}`}
                            className="inline-flex items-center gap-1.5 px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-[11px] font-medium text-slate-700 dark:text-zinc-200"
                          >
                            <span className="w-2.5 h-2.5 rounded-full border border-black/15" style={{ backgroundColor: sw.hex }} />
                            <span>{sw.label || sw.hex}</span>
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                    <div className="flex items-center justify-between">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400 inline-flex items-center gap-1">
                        <Users className="w-3 h-3" />
                        Invited Guests &amp; Tiers
                      </span>
                      <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 tabular-nums">
                        {headcount ? `${headcount.attendingCount ?? headcount.confirmedPax ?? 0} confirmed` : '0 confirmed'}
                      </span>
                    </div>
                    <div className="text-slate-700 dark:text-zinc-200 tabular-nums">
                      <strong>{invitedFams.length}</strong> invited families ({invitedMembersCount} guests) ·{' '}
                      {viewCer.isPrivate ? 'Selected Families Only' : 'All Guests'}
                    </div>
                    {matchingTiers.length > 0 && (
                      <div className="flex flex-wrap gap-1">
                        {matchingTiers.map((t: any) => (
                          <span
                            key={t.tierId}
                            className="px-2 py-0.5 rounded-md bg-teal-500/12 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold"
                          >
                            {t.label}
                          </span>
                        ))}
                      </div>
                    )}
                  </div>

                  {viewCer.programNotes && (
                    <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 space-y-1">
                      <span className="text-[10.5px] font-semibold uppercase tracking-wide text-slate-400">
                        Program Notes
                      </span>
                      <p className="text-[11.5px] text-slate-700 dark:text-zinc-300 whitespace-normal break-words">
                        {viewCer.programNotes}
                      </p>
                    </div>
                  )}
                </div>

                {!isReadOnly && (
                  <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={(e) => void requestDeleteCeremony(viewCer, e.currentTarget)}
                      className="h-8 px-3 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => openEdit(viewCer)}
                      className="h-8 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                    >
                      <Pencil className="w-3.5 h-3.5" />
                      <span>Edit Ceremony</span>
                    </button>
                  </div>
                )}
              </div>
            );
          })() : (
          <div className="flex flex-col flex-1 min-h-0">
            <div className="px-4 pt-4 pb-2 flex items-center justify-between gap-2 shrink-0">
              <div className="min-w-0">
                <h3 className="text-sm font-semibold text-slate-950 dark:text-white">
                  {drawerMode === 'create' ? 'Add Ceremony' : 'Edit Ceremony'}
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Changes ripple live to invited guest timetables
                </p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                {drawerMode === 'edit' && editingId && (
                  <button
                    type="button"
                    disabled={busy}
                    onClick={(e) => {
                      const target = ceremonies.find((x) => String(x._id) === editingId);
                      if (target) void requestDeleteCeremony(target, e.currentTarget);
                    }}
                    aria-label="Delete ceremony"
                    data-tahoe-tooltip="Delete Ceremony"
                    className="h-7 px-2 rounded-lg border border-rose-200 dark:border-rose-500/30 bg-rose-50/80 dark:bg-rose-950/35 text-rose-700 dark:text-rose-300 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Delete</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setDrawerMode(null)}
                  aria-label="Close"
                  data-tahoe-tooltip="Close"
                  className="w-7 h-7 rounded-lg hover:bg-slate-900/5 dark:hover:bg-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400 cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <SalonPagedForm
              resetKey={`${drawerMode}-${editingId || 'new'}`}
              blocks={ceremonyFormBlocks}
              onSubmit={handleSave}
              onCancel={() => setDrawerMode(null)}
              cancelLabel="Cancel"
              submitLabel={drawerMode === 'create' ? 'Create Ceremony' : 'Save Changes'}
              submittingLabel="Saving..."
              isSubmitting={busy}
              submitDisabled={!title.trim()}
              bodyClassName="px-4 py-2"
              footerClassName="!bg-transparent !border-t-0 px-4 py-3"
            />
          </div>
          )}
        </SalonSplitInspector>
        <TahoeConfirmPopover
          open={Boolean(deleteTarget)}
          anchorEl={deleteTarget?.anchorEl}
          title={`Delete "${deleteTarget?.title || 'Ceremony'}"?`}
          description={
            deleteTarget?.loadingImpact
              ? 'Checking confirmed RSVPs and linked Moments photos…'
              : `${deleteTarget?.confirmedGuestCount || 0} confirmed guests and ${deleteTarget?.photoCount || 0} photos are linked to this ceremony. Queued reminders will be cancelled and photos will move to the General Gallery.`
          }
          confirmLabel="Delete Ceremony"
          tone="danger"
          isBusy={busy}
          onConfirm={async () => {
            if (!deleteTarget?.id) return;
            setBusy(true);
            try {
              await weddingApiFetch(
                `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/${encodeURIComponent(deleteTarget.id)}`,
                { method: 'DELETE' }
              );
              setDeleteTarget(null);
              if (editingId === deleteTarget.id) setDrawerMode(null);
              setNotice(`Deleted ceremony "${deleteTarget.title}".`);
              await onRefresh();
            } catch (err: any) {
              setNotice(err?.message || 'Unable to delete ceremony');
            } finally {
              setBusy(false);
            }
          }}
          onCancel={() => setDeleteTarget(null)}
        />
      </div>
    </div>
  );
}
