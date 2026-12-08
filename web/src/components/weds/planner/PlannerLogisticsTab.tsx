'use client';

import React, { useEffect, useMemo, useState } from 'react';
import {
  BedDouble,
  Lock,
  Unlock,
  Wand2,
  ArrowLeftRight,
  Car,
  KeyRound,
  Copy,
  Check,
  Plus,
  X,
  List,
  LayoutGrid,
  ListChecks,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref } from '@/weds/lib/routing';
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

interface PlannerLogisticsTabProps {
  mode: 'rooms' | 'pickups';
  wedding: any;
  host: string;
  rooms: any[];
  households: any[];
  batches: any[];
  crewPasses: any[];
  showKpiWidgets?: boolean;
  onRefresh: () => Promise<void> | void;
}

export function PlannerLogisticsTab({
  mode,
  wedding,
  host,
  rooms,
  households,
  batches,
  crewPasses,
  showKpiWidgets = true,
  onRefresh,
}: PlannerLogisticsTabProps) {
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [swapSelection, setSwapSelection] = useState<string[]>([]);
  const [isAddRoomBlockOpen, setIsAddRoomBlockOpen] = useState(false);
  const [isIssueCrewOpen, setIsIssueCrewOpen] = useState(false);

  // Room Filter Drawer, Search, View Mode & Dynamic Pagination
  const [roomSearch, setRoomSearch] = useState('');
  const [pickupSearch, setPickupSearch] = useState('');

  useEffect(() => {
    const applySearchSelection = (detail?: { type?: string; id?: string; query?: string }) => {
      if (!detail || detail.type !== 'room') return;
      if (detail.query) setRoomSearch(detail.query);
    };
    const handler = (e: Event) => applySearchSelection((e as CustomEvent<any>).detail);
    try {
      const pendingRaw = window.sessionStorage.getItem('tharo_wedding_search_target');
      if (pendingRaw) {
        const parsed = JSON.parse(pendingRaw);
        if (parsed?.type === 'room') {
          applySearchSelection(parsed);
          window.sessionStorage.removeItem('tharo_wedding_search_target');
        }
      }
    } catch {}
    window.addEventListener('tharo:wedding-search-select', handler);
    return () => window.removeEventListener('tharo:wedding-search-select', handler);
  }, []);
  const [roomStatusFilter, setRoomStatusFilter] = useState<'all' | 'draft' | 'published' | 'open'>('all');
  const [roomWingFilter, setRoomWingFilter] = useState<'all' | 'bride' | 'groom' | 'vip'>('all');
  const [roomViewMode, setRoomViewMode] = useState<'table' | 'grid'>('grid');
  const [roomPage, setRoomPage] = useState(1);
  const [roomStatusOpen, setRoomStatusOpen] = useState(true);
  const [roomWingOpen, setRoomWingOpen] = useState(true);

  const roomFilterController = useSalonFilterController(
    'tharo_wedding_rooms_filters_open',
    true,
    isAddRoomBlockOpen,
    'wedding-os-workspace'
  );

  // Bulk room generator state
  const [hotelName, setHotelName] = useState('Grand Palace Resort');
  const [roomFloor, setRoomFloor] = useState(1);
  const [roomCount, setRoomCount] = useState(5);
  const [roomWing, setRoomWing] = useState<'bride' | 'groom' | 'vip'>('bride');

  // Crew pass generator state
  const [crewRole, setCrewRole] = useState<'airport_desk' | 'hotel_desk' | 'bts_uploader' | 'family_helper'>('airport_desk');
  const [crewLabel, setCrewLabel] = useState('Airport Runner Desk');
  const [crewPin, setCrewPin] = useState('1234');
  const [crewPhone, setCrewPhone] = useState('');
  const [lastIssuedPass, setLastIssuedPass] = useState<{ passToken: string; pin: string; label: string } | null>(null);
  const [copiedUrl, setCopiedUrl] = useState<string | null>(null);

  const hhMap = useMemo(() => {
    const m = new Map<string, any>();
    for (const h of households) m.set(String(h._id), h);
    return m;
  }, [households]);

  const filteredRooms = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return rooms.filter((r) => {
      if (roomStatusFilter === 'draft' && r.visibility !== 'draft_assigned') return false;
      if (roomStatusFilter === 'published' && r.visibility !== 'published' && r.visibility !== 'checked_in') {
        return false;
      }
      if (roomStatusFilter === 'open' && Boolean(r.assignedHouseholdId)) return false;
      if (roomWingFilter !== 'all' && r.wing !== roomWingFilter) return false;
      if (!q) return true;
      const hh = r.assignedHouseholdId ? hhMap.get(String(r.assignedHouseholdId)) : null;
      return (
        String(r.roomNumber || '').toLowerCase().includes(q) ||
        String(r.hotelName || '').toLowerCase().includes(q) ||
        String(hh?.householdName || '').toLowerCase().includes(q)
      );
    });
  }, [rooms, roomSearch, roomStatusFilter, roomWingFilter, hhMap]);

  useEffect(() => {
    setRoomPage(1);
  }, [roomSearch, roomStatusFilter, roomWingFilter]);

  const roomPageSize = useSalonDynamicPageSize({
    viewMode: roomViewMode,
    isFilterRailDocked: roomFilterController.isInlineDocked,
    isRightInspectorOpen: isAddRoomBlockOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 56,
    gridCardHeight: 185,
    maxGridCols: 3,
  });

  const { pagedItems: pagedRooms, safePage: safeRoomPage } = useMemo(
    () => paginateSalonItems(filteredRooms, roomPage, roomPageSize),
    [filteredRooms, roomPage, roomPageSize]
  );

  const roomActiveFiltersCount =
    (roomStatusFilter !== 'all' ? 1 : 0) + (roomWingFilter !== 'all' ? 1 : 0);

  const handleBulkRooms = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/bulk`, {
        method: 'POST',
        body: JSON.stringify({
          blocks: [
            {
              hotelName: hotelName.trim() || 'Wedding Resort',
              wing: roomWing,
              floor: Number(roomFloor),
              startNumber: Number(roomFloor) * 100 + 1,
              count: Number(roomCount),
              roomType: roomWing === 'vip' ? 'suite' : 'deluxe',
              capacity: roomWing === 'vip' ? 4 : 3,
              isAccessible: Number(roomFloor) === 1,
            },
          ],
        }),
      });
      setNotice(`Generated ${roomCount} rooms on Floor ${roomFloor}`);
      setIsAddRoomBlockOpen(false);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Bulk room creation failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoSuggest = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/auto-suggest`,
        { method: 'POST' }
      );
      setNotice(
        `Auto-suggested ${out.assignedCount ?? 0} draft room assignments (Reveal Lock keeps them hidden until published)`
      );
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Auto-suggest failed');
    } finally {
      setBusy(false);
    }
  };

  const handlePublishRooms = async (roomIds?: string[]) => {
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/publish`,
        {
          method: 'POST',
          body: JSON.stringify(roomIds ? { roomIds } : {}),
        }
      );
      setNotice(`Published ${out.publishedCount ?? 0} rooms — Reveal Lock lifted for assigned guests`);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Room publish failed');
    } finally {
      setBusy(false);
    }
  };

  const handleSwapRooms = async () => {
    if (swapSelection.length !== 2) return;
    setBusy(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/rooms/swap`, {
        method: 'POST',
        body: JSON.stringify({ roomIdA: swapSelection[0], roomIdB: swapSelection[1] }),
      });
      setSwapSelection([]);
      setNotice('Rooms swapped atomically');
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Room swap failed');
    } finally {
      setBusy(false);
    }
  };

  const handleAutoClusterPickups = async () => {
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pickups/auto-cluster`,
        {
          method: 'POST',
          body: JSON.stringify({ windowMinutes: 45 }),
        }
      );
      setNotice(`Auto-clustered ${out.createdBatches?.length ?? out.batchesCreated ?? 0} airport and rail pickup batches`);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Pickup clustering failed');
    } finally {
      setBusy(false);
    }
  };

  const handleCreateCrewPass = async (e: React.FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/crew-passes`,
        {
          method: 'POST',
          body: JSON.stringify({
            role: crewRole,
            label: crewLabel.trim() || 'Ground Crew Desk',
            pin: crewPin.trim() || '1234',
            pinRequired: true,
            phone: crewPhone.trim() || undefined,
          }),
        }
      );
      const token = out.pass?.passToken || out.passToken;
      if (token) {
        setLastIssuedPass({
          passToken: token,
          pin: out.plainPin || crewPin || '1234',
          label: out.pass?.label || crewLabel,
        });
      }
      setNotice('72-Hour Offline Crew Pass issued');
      setIsIssueCrewOpen(false);
      await onRefresh();
    } catch (err: any) {
      setNotice(err?.message || 'Could not issue crew pass');
    } finally {
      setBusy(false);
    }
  };

  const copyCrewUrl = async (passToken: string) => {
    const path = buildWeddingHref(host, wedding.subdomainSlug, `crew/${encodeURIComponent(passToken)}`);
    const full = typeof window !== 'undefined' ? `${window.location.origin}${path}` : path;
    try {
      await navigator.clipboard.writeText(full);
      setCopiedUrl(passToken);
      setTimeout(() => setCopiedUrl(null), 1800);
    } catch {
      // ignore
    }
  };

  if (mode === 'rooms') {
    const draftCount = rooms.filter((r) => r.visibility === 'draft_assigned').length;
    const publishedCount = rooms.filter((r) => r.visibility === 'published' || r.visibility === 'checked_in').length;
    const availableCount = rooms.filter((r) => !r.assignedHouseholdId).length;

    return (
      <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
        <SalonKpiStrip visible={showKpiWidgets} columns={4}>
          <SalonKpiCard
            label="Total Inventory"
            value={rooms.length}
            subtext={`${availableCount} unassigned rooms`}
            tone="teal"
            bottomVisual={
              <MicroProportionalTrack
                segments={[
                  { label: 'Published', pct: publishedCount || 0, tone: 'teal' },
                  { label: 'Draft Lock', pct: draftCount || 0, tone: 'amber' },
                  { label: 'Open', pct: availableCount || 1, tone: 'blue' },
                ]}
              />
            }
          />
          <SalonKpiCard
            label="Hidden Drafts"
            value={draftCount}
            subtext="Protected by Reveal Lock"
            tone={draftCount > 0 ? 'amber' : 'neutral'}
          />
          <SalonKpiCard
            label="Revealed to Guests"
            value={publishedCount}
            subtext="Visible in guest portals"
            tone="blue"
            microVisual={
              <MicroGradientRing
                pct={rooms.length > 0 ? Math.round((publishedCount / rooms.length) * 100) : 0}
                tone="teal"
                sizePx={36}
              />
            }
          />
          <SalonKpiCard
            label="Swap Selection"
            value={`${swapSelection.length}/2`}
            subtext="Click any 2 rooms to swap"
            tone="purple"
          />
        </SalonKpiStrip>

        <div className="flex-1 min-h-0 flex items-stretch overflow-hidden">
          <SalonAdaptiveFilterDrawer
            mode={roomFilterController.mode}
            isDockedOpen={roomFilterController.isDockedOpen}
            isOverlayOpen={roomFilterController.isOverlayOpen}
            onCloseOverlay={roomFilterController.closeOverlay}
            width={252}
          >
            <div className="p-3.5 space-y-3">
              <div className="flex items-center justify-between gap-2 px-1">
                <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">Filters</span>
                {roomActiveFiltersCount > 0 && (
                  <button
                    type="button"
                    onClick={() => {
                      setRoomStatusFilter('all');
                      setRoomWingFilter('all');
                      setRoomSearch('');
                    }}
                    className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                  >
                    Reset
                  </button>
                )}
              </div>

              <SalonFilterDisclosureSection
                title="Reveal Lock Status"
                isOpen={roomStatusOpen}
                onToggle={() => setRoomStatusOpen((v) => !v)}
                summary={roomStatusFilter === 'all' ? 'All Rooms' : roomStatusFilter}
              >
                {[
                  { value: 'all', label: 'All Rooms', count: rooms.length },
                  { value: 'draft', label: 'Reveal-Locked Drafts', count: draftCount },
                  { value: 'published', label: 'Published to Guests', count: publishedCount },
                  { value: 'open', label: 'Unassigned', count: availableCount },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRoomStatusFilter(opt.value as any)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                      roomStatusFilter === opt.value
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
                title="Hotel Wing"
                isOpen={roomWingOpen}
                onToggle={() => setRoomWingOpen((v) => !v)}
                summary={roomWingFilter === 'all' ? 'All Wings' : `${roomWingFilter} wing`}
              >
                {[
                  { value: 'all', label: 'All Wings' },
                  { value: 'bride', label: 'Bride Wing' },
                  { value: 'groom', label: 'Groom Wing' },
                  { value: 'vip', label: 'VIP Wing' },
                ].map((opt) => (
                  <button
                    key={opt.value}
                    type="button"
                    onClick={() => setRoomWingFilter(opt.value as any)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                      roomWingFilter === opt.value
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
                {!roomFilterController.isInlineDocked && (
                  <SalonFiltersToggleButton
                    isOpen={roomFilterController.mode !== 'docked' && roomFilterController.isOverlayOpen}
                    onClick={roomFilterController.toggleFilters}
                    activeCount={roomActiveFiltersCount}
                  />
                )}
                <SalonSegmentedControl
                  layoutId="wedding-rooms-status"
                  ariaLabel="Filter rooms by reveal lock"
                  compact={roomFilterController.isToolbarCompact}
                  equalWidth={false}
                  value={roomStatusFilter}
                  onChange={(v) => setRoomStatusFilter(v as any)}
                  options={[
                    { value: 'all', label: 'All' },
                    { value: 'draft', label: 'Locked' },
                    { value: 'published', label: 'Published' },
                    { value: 'open', label: 'Open' },
                  ]}
                />
              </div>

              <div className="flex items-center gap-1.5 min-w-0 shrink-0">
                <SalonToolbarSearch
                  value={roomSearch}
                  onChange={setRoomSearch}
                  placeholder="Search room, wing, family"
                  compact={roomFilterController.isSearchCompact}
                />
                <SalonListPagination
                  totalItems={filteredRooms.length}
                  currentPage={safeRoomPage}
                  pageSize={roomPageSize}
                  onPageChange={setRoomPage}
                  compact={roomFilterController.isToolbarCompact}
                />
                <SalonToolbarOverflowMenu
                  viewToggle={{
                    layoutId: 'wedding-rooms-view',
                    ariaLabel: 'Rooms layout',
                    value: roomViewMode,
                    onChange: (next) => setRoomViewMode(next as 'table' | 'grid'),
                    options: [
                      { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                      { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                    ],
                  }}
                  items={[
                    {
                      id: 'auto-suggest-rooms',
                      label: 'Auto-Suggest Rooms',
                      title: 'Auto-assign unassigned confirmed families',
                      icon: <Wand2 className="w-3.5 h-3.5 shrink-0" />,
                      disabled: busy,
                      onClick: handleAutoSuggest,
                    },
                    {
                      id: 'publish-draft-rooms',
                      label: `Publish Drafts (${draftCount})`,
                      title: 'Lift Reveal Lock on all draft assignments',
                      icon: <Unlock className="w-3.5 h-3.5 shrink-0" />,
                      disabled: busy || draftCount === 0,
                      onClick: () => handlePublishRooms(),
                    },
                    {
                      id: 'swap-rooms',
                      label: `Swap Selected (${swapSelection.length}/2)`,
                      title: 'Atomically swap 2 selected rooms',
                      icon: <ArrowLeftRight className="w-3.5 h-3.5 shrink-0" />,
                      disabled: busy || swapSelection.length !== 2,
                      onClick: handleSwapRooms,
                    },
                  ]}
                />
                {!isAddRoomBlockOpen && (
                  <SalonToolbarPrimaryButton
                    label="Add Room Block"
                    icon={<Plus className="w-3.5 h-3.5" />}
                    onClick={() => setIsAddRoomBlockOpen(true)}
                  />
                )}
              </div>
            </SalonToolbarBar>

            {swapSelection.length > 0 && (
              <div className="shrink-0 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-3.5 py-2 text-xs font-medium text-slate-800 dark:text-zinc-200 flex items-center justify-between gap-2">
                <span>
                  {swapSelection.length === 1
                    ? 'Select 1 more room to perform an atomic room swap'
                    : '2 rooms selected — ready to swap atomically'}
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  {swapSelection.length === 2 && (
                    <button
                      type="button"
                      disabled={busy}
                      onClick={handleSwapRooms}
                      className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <ArrowLeftRight className="w-3 h-3" />
                      <span>Swap Now</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setSwapSelection([])}
                    className="text-[11px] font-semibold text-slate-500 hover:text-slate-900 dark:hover:text-white cursor-pointer"
                  >
                    Clear
                  </button>
                </div>
              </div>
            )}

            {notice && (
              <div className="shrink-0 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2">
                <span>{notice}</span>
                <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
                  <X className="w-3.5 h-3.5" />
                </button>
              </div>
            )}

            {roomViewMode === 'table' ? (
              <div className="flex-1 min-h-0 salon-tahoe-table-shell overflow-auto scrollbar-none">
                <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                  <thead className="sticky top-0 z-10">
                    <tr>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                        Room &amp; Wing
                      </th>
                      <th className="hidden @[720px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                        Assigned Family
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                        Reveal Status
                      </th>
                      <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                        Action
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {pagedRooms.map((room) => {
                      const hh = room.assignedHouseholdId ? hhMap.get(String(room.assignedHouseholdId)) : null;
                      const isSelected = swapSelection.includes(String(room._id));
                      const isDraft = room.visibility === 'draft_assigned';
                      const isPublished = room.visibility === 'published' || room.visibility === 'checked_in';
                      return (
                        <tr
                          key={String(room._id)}
                          onClick={() =>
                            setSwapSelection((prev) =>
                              prev.includes(String(room._id))
                                ? prev.filter((id) => id !== String(room._id))
                                : [...prev.slice(-1), String(room._id)]
                            )
                          }
                          className={`cursor-pointer transition ${
                            isSelected
                              ? 'bg-teal-50/60 dark:bg-teal-500/10'
                              : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]'
                          }`}
                        >
                          <td className="py-2.5 px-3 align-middle text-left">
                            <p className="font-semibold text-slate-900 dark:text-white tabular-nums">
                              Room {room.roomNumber} · {room.hotelName}
                            </p>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize">
                              Floor {room.floor} · {room.wing} wing · {room.roomType}
                            </p>
                            <div className="@[720px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                              Family: {hh ? hh.householdName : 'Unassigned'}
                            </div>
                          </td>
                          <td className="hidden @[720px]:table-cell py-2.5 px-3 align-middle text-center font-medium text-slate-800 dark:text-zinc-200">
                            {hh ? hh.householdName : 'Unassigned'}
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center">
                            <span
                              className={`text-xs font-semibold ${
                                isPublished
                                  ? 'text-teal-700 dark:text-teal-300'
                                  : isDraft
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-slate-500 dark:text-zinc-400'
                              }`}
                            >
                              {isDraft
                                ? 'Hidden Draft'
                                : room.visibility === 'checked_in'
                                ? 'Checked In'
                                : room.visibility === 'published'
                                ? 'Published'
                                : 'Available'}
                            </span>
                          </td>
                          <td className="py-2.5 px-3 align-middle text-center">
                            {isDraft ? (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  handlePublishRooms([String(room._id)]);
                                }}
                                className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer"
                              >
                                Publish
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  setSwapSelection((prev) =>
                                    prev.includes(String(room._id))
                                      ? prev.filter((id) => id !== String(room._id))
                                      : [...prev.slice(-1), String(room._id)]
                                  );
                                }}
                                data-tahoe-tooltip="Select for Swap"
                                aria-label={`Select Room ${room.roomNumber}`}
                                className="relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 cursor-pointer"
                              >
                                <ListChecks className="w-3.5 h-3.5" />
                              </button>
                            )}
                          </td>
                        </tr>
                      );
                    })}
                  </tbody>
                </table>
              </div>
            ) : (
              /* Visual Room Card Grid */
              <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-2">
                <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-3">
                  {pagedRooms.map((room) => {
                    const hh = room.assignedHouseholdId ? hhMap.get(String(room.assignedHouseholdId)) : null;
                    const isSelected = swapSelection.includes(String(room._id));
                    const isDraft = room.visibility === 'draft_assigned';
                    const isPublished = room.visibility === 'published' || room.visibility === 'checked_in';

                    return (
                      <div
                        key={String(room._id)}
                        onClick={() =>
                          setSwapSelection((prev) =>
                            prev.includes(String(room._id))
                              ? prev.filter((id) => id !== String(room._id))
                              : [...prev.slice(-1), String(room._id)]
                          )
                        }
                        className={`h-full salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-2 cursor-pointer ${
                          isSelected
                            ? 'ring-1 ring-[#0f766e]/45 dark:ring-teal-400/45'
                            : ''
                        }`}
                      >
                        <div className="space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-1.5">
                              <BedDouble className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                              <span className="text-sm font-semibold text-slate-900 dark:text-white tabular-nums">
                                Room {room.roomNumber}
                              </span>
                            </div>
                            <span
                              className={`inline-flex items-center gap-1 text-[11px] font-semibold ${
                                isPublished
                                  ? 'text-teal-700 dark:text-teal-300'
                                  : isDraft
                                  ? 'text-amber-700 dark:text-amber-300'
                                  : 'text-slate-500 dark:text-zinc-400'
                              }`}
                            >
                              {isDraft && <Lock className="w-3 h-3" />}
                              {room.visibility === 'draft_assigned'
                                ? 'Hidden Draft'
                                : room.visibility === 'checked_in'
                                ? 'Checked In'
                                : room.visibility === 'published'
                                ? 'Published'
                                : 'Available'}
                            </span>
                          </div>

                          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                            {room.hotelName} · Floor {room.floor} · {room.wing} wing ({room.roomType})
                          </p>

                          {room.hostPreferenceNote && (
                            <p className="text-[11px] text-amber-900 dark:text-amber-200 bg-amber-50/90 dark:bg-amber-500/10 rounded-lg px-2 py-1">
                              Host note: {room.hostPreferenceNote}
                            </p>
                          )}
                        </div>

                        <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                          <span className="text-xs font-medium text-slate-800 dark:text-zinc-200 whitespace-normal break-words">
                            {hh ? hh.householdName : 'Unassigned'}
                          </span>
                          {isDraft ? (
                            <button
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                handlePublishRooms([String(room._id)]);
                              }}
                              className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer shrink-0"
                            >
                              Publish
                            </button>
                          ) : (
                            <span className="text-[11px] text-slate-400 dark:text-zinc-500 shrink-0">
                              {isSelected ? 'Selected' : 'Tap to swap'}
                            </span>
                          )}
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          <SalonSplitInspector
            isOpen={isAddRoomBlockOpen}
            panelKey="add-room-block"
            onClose={() => setIsAddRoomBlockOpen(false)}
            surface="slate"
            size="standard"
            workspaceId="wedding-os-workspace"
            ariaLabel="Generate room block"
          >
            <form onSubmit={handleBulkRooms} className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Bulk Room Block Generator
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Add numbered hotel inventory rooms by floor and wedding wing
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => setIsAddRoomBlockOpen(false)}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <div className="space-y-2.5">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Hotel Name</span>
                  <input
                    type="text"
                    required
                    value={hotelName}
                    onChange={(e) => setHotelName(e.target.value)}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white"
                  />
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Wing</span>
                  <SalonSelect
                    value={roomWing}
                    onChange={(e) => setRoomWing(e.target.value as any)}
                    className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white"
                  >
                    <option value="bride">Bride Wing</option>
                    <option value="groom">Groom Wing</option>
                    <option value="vip">VIP Wing</option>
                  </SalonSelect>
                </label>

                <div className="grid grid-cols-2 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Floor</span>
                    <input
                      type="number"
                      min={1}
                      max={20}
                      value={roomFloor}
                      onChange={(e) => setRoomFloor(Number(e.target.value))}
                      className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Room Count</span>
                    <input
                      type="number"
                      min={1}
                      max={40}
                      value={roomCount}
                      onChange={(e) => setRoomCount(Number(e.target.value))}
                      className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs tabular-nums text-slate-900 dark:text-white"
                    />
                  </label>
                </div>
              </div>

              <div className="mt-auto pt-3 flex items-center justify-end gap-2">
                <button
                  type="button"
                  onClick={() => setIsAddRoomBlockOpen(false)}
                  className="h-8 px-3 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-white/[0.06] text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={busy}
                  className="h-8 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                >
                  Generate Block
                </button>
              </div>
            </form>
          </SalonSplitInspector>
        </div>
      </div>
    );
  }

  // Pickups & 72h Crew Passes Mode
  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Pickup Batches"
          value={batches.length}
          subtext="30–45 minute flight and rail clusters"
          tone="teal"
        />
        <SalonKpiCard
          label="Active Crew Passes"
          value={crewPasses.length}
          subtext="72-hour expiring offline PWA tokens"
          tone="blue"
        />
        <SalonKpiCard
          label="Offline Desk Mode"
          value="IndexedDB"
          subtext="Works in basement and airport zones"
          tone="purple"
        />
        <SalonKpiCard
          label="Assigned Stops"
          value={batches.reduce((acc, b) => acc + (b.memberStops?.length || 0), 0)}
          subtext="Scheduled guest arrivals"
          tone="amber"
        />
      </SalonKpiStrip>

      <div className="flex-1 min-h-0 flex items-stretch overflow-hidden">
        <div className="flex-1 min-w-0 min-h-0 flex flex-col gap-3 overflow-hidden">
          <SalonToolbarBar workspaceId="wedding-os-workspace">
            <div className="flex items-center gap-2 min-w-0">
              <button
                type="button"
                disabled={busy}
                onClick={handleAutoClusterPickups}
                className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <Car className="w-3.5 h-3.5" />
                <span>Auto-Cluster Arrivals</span>
              </button>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <SalonToolbarSearch
                value={pickupSearch}
                onChange={setPickupSearch}
                placeholder="Search batches, driver, guest, pass"
              />
              {!isIssueCrewOpen && (
                <SalonToolbarPrimaryButton
                  label="Issue 72h Crew Pass"
                  icon={<KeyRound className="w-3.5 h-3.5" />}
                  onClick={() => setIsIssueCrewOpen(true)}
                />
              )}
            </div>
          </SalonToolbarBar>

          {notice && (
            <div className="shrink-0 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2">
              <span>{notice}</span>
              <button type="button" onClick={() => setNotice(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {lastIssuedPass && (
            <div className="shrink-0 rounded-2xl bg-white/95 dark:bg-[#14151a] border border-teal-500/30 p-3 text-xs flex flex-wrap items-center justify-between gap-2">
              <p className="font-semibold text-slate-900 dark:text-white">
                Issued Pass: {lastIssuedPass.label} (PIN: <span className="font-mono text-teal-700 dark:text-teal-300">{lastIssuedPass.pin}</span>)
              </p>
              <div className="flex items-center gap-2">
                <a
                  href={buildWeddingHref(host, wedding.subdomainSlug, `crew/${encodeURIComponent(lastIssuedPass.passToken)}`)}
                  target="_blank"
                  rel="noreferrer"
                  className="text-teal-700 dark:text-teal-300 underline font-semibold"
                >
                  Open Crew PWA
                </a>
                <button
                  type="button"
                  onClick={() => copyCrewUrl(lastIssuedPass.passToken)}
                  className="h-7 px-2.5 rounded-lg bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/15 font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1 cursor-pointer"
                >
                  {copiedUrl === lastIssuedPass.passToken ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                  Copy Link
                </button>
              </div>
            </div>
          )}

          <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none pb-2">
            <div className="grid grid-cols-1 @[760px]:grid-cols-2 gap-3 items-start">
              {/* Pickup Batches */}
              <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Car className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    Airport &amp; Rail Pickup Batches ({batches.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    Shared car clusters grouped across 30–45 minute arrival windows
                  </p>
                </div>

                <div className="space-y-2">
                  {batches
                    .filter((b) => {
                      const q = pickupSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        String(b.batchLabel || '').toLowerCase().includes(q) ||
                        String(b.driverName || '').toLowerCase().includes(q) ||
                        String(b.vehiclePlate || '').toLowerCase().includes(q) ||
                        String(b.vehicleLabel || '').toLowerCase().includes(q) ||
                        String(b.pickupGate || '').toLowerCase().includes(q) ||
                        (b.memberStops || []).some(
                          (s: any) =>
                            String(s.memberName || '').toLowerCase().includes(q) ||
                            String(s.householdName || '').toLowerCase().includes(q)
                        )
                      );
                    })
                    .map((b) => (
                    <div
                      key={String(b._id)}
                      className="salon-tahoe-inset-well rounded-xl p-3 space-y-1.5"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <p className="text-xs font-semibold text-slate-900 dark:text-white">{b.batchLabel}</p>
                        <span className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 capitalize">
                          {b.status}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-600 dark:text-zinc-300 tabular-nums">
                        Driver: {b.driverName || 'TBA'} ({b.vehiclePlate || b.vehicleLabel}) · Gate: {b.pickupGate || 'Main Arrival'}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Stops: {(b.memberStops || []).map((s: any) => s.memberName || s.householdName).join(', ') || '—'}
                      </p>
                    </div>
                  ))}
                  {batches.length === 0 && (
                    <p className="text-xs text-slate-500 dark:text-zinc-400 py-8 text-center">
                      No pickup batches yet — click Auto-Cluster Arrivals once guests submit flight or rail details
                    </p>
                  )}
                </div>
              </section>

              {/* Issued 72h Crew Passes */}
              <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <KeyRound className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    Issued 72-Hour Offline Crew Passes ({crewPasses.length})
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400">
                    PIN-protected mobile runner passes synced for low-network venues
                  </p>
                </div>

                <div className="space-y-2">
                  {crewPasses
                    .filter((p) => {
                      const q = pickupSearch.trim().toLowerCase();
                      if (!q) return true;
                      return (
                        String(p.label || '').toLowerCase().includes(q) ||
                        String(p.role || '').toLowerCase().includes(q)
                      );
                    })
                    .map((p) => (
                    <div
                      key={String(p._id)}
                      className="rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/70 dark:bg-white/[0.03] p-3 flex flex-wrap items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <p className="font-semibold text-slate-900 dark:text-white">{p.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize tabular-nums">
                          {String(p.role || '').replace('_', ' ')} · Expires{' '}
                          {new Date(p.expiresAt).toLocaleDateString('en-IN', { day: 'numeric', month: 'short' })}
                        </p>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <button
                          type="button"
                          onClick={() => copyCrewUrl(p.passToken)}
                          className="h-7 px-2.5 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                        >
                          {copiedUrl === p.passToken ? <Check className="w-3 h-3 text-teal-600" /> : <Copy className="w-3 h-3" />}
                          Copy URL
                        </button>
                        <a
                          href={buildWeddingHref(host, wedding.subdomainSlug, `crew/${encodeURIComponent(p.passToken)}`)}
                          target="_blank"
                          rel="noreferrer"
                          className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold inline-flex items-center"
                        >
                          Open
                        </a>
                      </div>
                    </div>
                  ))}
                  {crewPasses.length === 0 && (
                    <p className="text-xs text-slate-500 dark:text-zinc-400 py-8 text-center">
                      No active crew passes issued yet
                    </p>
                  )}
                </div>
              </section>
            </div>
          </div>
        </div>

        <SalonSplitInspector
          isOpen={isIssueCrewOpen}
          panelKey="issue-crew-pass"
          onClose={() => setIsIssueCrewOpen(false)}
          surface="slate"
          size="standard"
          workspaceId="wedding-os-workspace"
          ariaLabel="Issue 72-hour crew pass"
        >
          <form onSubmit={handleCreateCrewPass} className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                  Issue 72h Offline Crew Pass
                </h3>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                  PIN-locked ground crew link auto-expiring after 72 hours
                </p>
              </div>
              <button
                type="button"
                onClick={() => setIsIssueCrewOpen(false)}
                className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
              >
                <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
              </button>
            </div>

            <div className="space-y-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Desk Role</span>
                <SalonSelect
                  value={crewRole}
                  onChange={(e) => setCrewRole(e.target.value as any)}
                  className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white"
                >
                  <option value="airport_desk">Airport Desk Runner</option>
                  <option value="hotel_desk">Hotel Check-In &amp; Hamper Desk</option>
                  <option value="bts_uploader">Official BTS Content Creator</option>
                  <option value="family_helper">Family Helper</option>
                </SalonSelect>
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Desk / Person Label</span>
                <input
                  type="text"
                  required
                  value={crewLabel}
                  onChange={(e) => setCrewLabel(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">4-Digit Offline PIN</span>
                <input
                  type="text"
                  maxLength={6}
                  value={crewPin}
                  onChange={(e) => setCrewPin(e.target.value.replace(/\D/g, ''))}
                  className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs font-mono text-slate-900 dark:text-white"
                />
              </label>

              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Phone (Optional OTP Login)</span>
                <input
                  type="tel"
                  value={crewPhone}
                  onChange={(e) => setCrewPhone(e.target.value)}
                  placeholder="+919800000001"
                  className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/90 dark:border-white/10 px-3 text-xs tabular-nums text-slate-900 dark:text-white"
                />
              </label>
            </div>

            <div className="mt-auto pt-3 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={() => setIsIssueCrewOpen(false)}
                className="h-8 px-3 rounded-xl border border-slate-200/90 dark:border-white/10 bg-white/80 dark:bg-white/[0.06] text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={busy}
                className="h-8 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Generate 72h Link
              </button>
            </div>
          </form>
        </SalonSplitInspector>
      </div>
    </div>
  );
}
