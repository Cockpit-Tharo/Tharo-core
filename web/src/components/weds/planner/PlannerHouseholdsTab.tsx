'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Upload,
  Download,
  Copy,
  RefreshCw,
  X,
  UserPlus,
  ExternalLink,
  Check,
  Users,
  ListChecks,
  List,
  LayoutGrid,
  Link2Off,
  Lock,
  Unlock,
  ShieldCheck,
  PanelLeftClose,
  Pencil,
  BellOff,
  FileUp,
  Plus,
  Trash2,
  Paperclip,
  MessageSquare,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { buildWeddingHref, copyTextSafe } from '@/weds/lib/routing';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { MicroGradientRing, MicroProportionalTrack } from '@/components/widgets/SalonBentoCharts';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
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
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';

type GuestOriginKey = 'local' | 'outstation' | 'nri';

function formatGuestOriginLabel(origin?: string): string {
  if (origin === 'local') return 'Local';
  if (origin === 'nri') return 'NRI';
  return 'Outstation';
}

interface PlannerHouseholdsTabProps {
  wedding: any;
  host: string;
  households: any[];
  ceremonies?: any[];
  guestRequests?: any[];
  showKpiWidgets?: boolean;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void> | void;
}

type DrawerPanel = 'inspector' | 'importer' | 'invite_host' | 'add_household' | 'host_requests' | null;

export function PlannerHouseholdsTab({
  wedding,
  host,
  households,
  ceremonies = [],
  guestRequests = [],
  showKpiWidgets = true,
  isReadOnly = false,
  onRefresh,
}: PlannerHouseholdsTabProps) {
  const [search, setSearch] = useState('');
  const [rsvpFilter, setRsvpFilter] = useState<string>('all');
  const [sideFilter, setSideFilter] = useState<string>('all');
  const [originFilter, setOriginFilter] = useState<'all' | GuestOriginKey>('all');
  const [waveFilter, setWaveFilter] = useState<string>('all');
  const [tierFilter, setTierFilter] = useState<string>('all');
  const [subTagFilter, setSubTagFilter] = useState<string>('all');
  const [sortBy, setSortBy] = useState<'newest' | 'name' | 'members' | 'rooms'>('name');
  const [inspectorEditMode, setInspectorEditMode] = useState(false);
  const [viewMode, setViewMode] = useState<'table' | 'grid'>(() =>
    typeof window !== 'undefined' && window.innerWidth < 768 ? 'grid' : 'table'
  );
  const [deleteConfirmTarget, setDeleteConfirmTarget] = useState<{
    householdId: string;
    householdName: string;
    anchorEl: HTMLElement;
  } | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const listContainerRef = useRef<HTMLDivElement | null>(null);

  // Disclosure sections inside Left Filter Drawer (#1 & Sort open by default)
  const [sideOpen, setSideOpen] = useState(true);
  const [originOpen, setOriginOpen] = useState(false);
  const [rsvpDrawerOpen, setRsvpDrawerOpen] = useState(false);
  const [tierOpen, setTierOpen] = useState(false);
  const [subTagOpen, setSubTagOpen] = useState(false);
  const [waveOpen, setWaveOpen] = useState(false);
  const [sortOpen, setSortOpen] = useState(true);

  const [selectedId, setSelectedId] = useState<string | null>(null);
  const [activeDrawer, setActiveDrawer] = useState<DrawerPanel>(null);
  const [copiedCode, setCopiedCode] = useState<string | null>(null);
  const [actionBusy, setActionBusy] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  // CSV / XLSX Staging Import state
  const [stagedImport, setStagedImport] = useState<any | null>(null);
  const [importing, setImporting] = useState(false);

  // Invite Host inline form
  const [hostName, setHostName] = useState('');
  const [hostPhone, setHostPhone] = useState('');
  const [hostEmail, setHostEmail] = useState('');
  const [hostSide, setHostSide] = useState<'bride' | 'groom' | 'both'>('both');

  // Manual Add Household inline form (SalonPagedForm)
  const [newHhName, setNewHhName] = useState('');
  const [newHhPrimaryMember, setNewHhPrimaryMember] = useState('');
  const [newHhSalutation, setNewHhSalutation] = useState('Shri & Smt.');
  const [newHhPhone, setNewHhPhone] = useState('');
  const [newHhSide, setNewHhSide] = useState<'bride' | 'groom' | 'both' | 'vip'>('bride');
  const [newHhSubTags, setNewHhSubTags] = useState('');
  const [newHhOrigin, setNewHhOrigin] = useState<GuestOriginKey>('outstation');
  const [newHhEarlyArrival, setNewHhEarlyArrival] = useState(false);
  const [newHhLateCheckout, setNewHhLateCheckout] = useState(false);
  const [newHhTierId, setNewHhTierId] = useState<string>('');
  const [newHhCeremonyIds, setNewHhCeremonyIds] = useState<string[]>([]);
  const [newHhScope, setNewHhScope] = useState<'individual' | 'couple' | 'sahparivar' | 'named_only'>('sahparivar');
  const [newHhSeatCap, setNewHhSeatCap] = useState<number>(6);
  const [newHhExtraMembers, setNewHhExtraMembers] = useState<
    Array<{ fullName: string; phoneE164: string; age: string; ageGroup: 'adult' | 'child' | 'elder'; whatsappRecipient: boolean }>
  >([]);

  // Inspector inline member add & ticket upload states
  const [addMemberOpen, setAddMemberOpen] = useState(false);
  const [addMemberName, setAddMemberName] = useState('');
  const [addMemberPhone, setAddMemberPhone] = useState('');
  const [addMemberAge, setAddMemberAge] = useState('');
  const [addMemberAgeGroup, setAddMemberAgeGroup] = useState<'adult' | 'child' | 'elder'>('adult');
  const [addMemberWa, setAddMemberWa] = useState(false);
  const [addMemberDiet, setAddMemberDiet] = useState('Vegetarian');
  const [editSubTagsDraft, setEditSubTagsDraft] = useState('');
  const [ticketDirection, setTicketDirection] = useState<'arrival' | 'departure' | 'round_trip'>('arrival');
  const [ticketMemberIds, setTicketMemberIds] = useState<string[]>([]);
  const [ticketUploading, setTicketUploading] = useState(false);
  const [idUploadingMemberId, setIdUploadingMemberId] = useState<string | null>(null);

  const [requestTierById, setRequestTierById] = useState<Record<string, string>>({});
  const [requestNoteById, setRequestNoteById] = useState<Record<string, string>>({});

  const availableSubTags = useMemo(() => {
    const set = new Set<string>();
    for (const h of households) {
      for (const t of h.customTags || []) {
        const clean = String(t || '').trim();
        if (clean) set.add(clean);
      }
    }
    return Array.from(set).sort((a, b) => a.localeCompare(b));
  }, [households]);

  useEffect(() => {
    if (activeDrawer === 'add_household' && newHhCeremonyIds.length === 0 && ceremonies.length > 0) {
      setNewHhCeremonyIds(ceremonies.map((c: any) => String(c._id)));
    }
  }, [activeDrawer, ceremonies, newHhCeremonyIds.length]);

  const pendingHostRequests = useMemo(
    () => guestRequests.filter((r) => r.status === 'pending_review'),
    [guestRequests]
  );

  const filtered = useMemo(() => {
    const q = search.trim().toLowerCase();
    const list = households.filter((h) => {
      if (rsvpFilter !== 'all' && h.rsvpStatus !== rsvpFilter) return false;
      if (sideFilter !== 'all' && h.side !== sideFilter) return false;
      if (originFilter !== 'all' && (h.guestOrigin || 'outstation') !== originFilter) return false;
      if (waveFilter !== 'all' && String(h.inviteWave || '') !== waveFilter) return false;
      if (tierFilter !== 'all' && String(h.vipTier || '').toLowerCase() !== tierFilter) return false;
      if (
        subTagFilter !== 'all' &&
        !(Array.isArray(h.customTags) && h.customTags.some((t: any) => String(t).toLowerCase() === subTagFilter.toLowerCase()))
      ) {
        return false;
      }
      if (!q) return true;
      const inName = String(h.householdName || '').toLowerCase().includes(q);
      const inPhone = String(h.primaryPhoneE164 || '').toLowerCase().includes(q);
      const inCode = String(h.familyInviteCode || '').toLowerCase().includes(q);
      const inTags = (h.customTags || []).some((t: any) => String(t).toLowerCase().includes(q));
      const inMembers = (h.members || []).some((m: any) =>
        String(m.fullName || '').toLowerCase().includes(q)
      );
      return inName || inPhone || inCode || inMembers || inTags;
    });
    return [...list].sort((a, b) => {
      if (sortBy === 'newest') {
        return new Date(b.createdAt || 0).getTime() - new Date(a.createdAt || 0).getTime();
      }
      if (sortBy === 'members') return (b.members?.length || 0) - (a.members?.length || 0);
      if (sortBy === 'rooms') return (b.roomIds?.length || 0) - (a.roomIds?.length || 0);
      return String(a.householdName || '').localeCompare(String(b.householdName || ''));
    });
  }, [households, search, rsvpFilter, sideFilter, originFilter, waveFilter, tierFilter, subTagFilter, sortBy]);

  useEffect(() => {
    setCurrentPage(1);
  }, [search, rsvpFilter, sideFilter, originFilter, waveFilter, tierFilter, subTagFilter, sortBy]);

  useEffect(() => {
    const applySearchSelection = (detail?: { type?: string; id?: string; query?: string }) => {
      if (!detail || detail.type !== 'household' || !detail.id) return;
      const found = households.find((h) => String(h._id) === String(detail.id));
      if (found) {
        setSelectedId(String(found._id));
        setInspectorEditMode(false);
        setActiveDrawer('inspector');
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
        if (parsed?.type === 'household') {
          applySearchSelection(parsed);
          window.sessionStorage.removeItem('tharo_wedding_search_target');
        }
      }
    } catch {}
    window.addEventListener('tharo:wedding-search-select', handler);
    return () => window.removeEventListener('tharo:wedding-search-select', handler);
  }, [households]);

  const selectedHousehold = useMemo(
    () => households.find((h) => String(h._id) === selectedId) || null,
    [households, selectedId]
  );

  const metrics = useMemo(() => {
    const confirmed = households.filter((h) => h.rsvpStatus === 'confirmed').length;
    const pending = households.filter((h) => h.rsvpStatus === 'pending' || h.rsvpStatus === 'partial').length;
    const totalMembers = households.reduce((acc, h) => acc + (h.members?.length || 0), 0);
    const totalRooms = households.reduce((acc, h) => acc + (h.roomIds?.length || 0), 0);
    return { confirmed, pending, totalMembers, totalRooms };
  }, [households]);

  const openInspector = (id: string) => {
    setSelectedId(id);
    setActiveDrawer('inspector');
  };

  const closeDrawer = () => {
    setActiveDrawer(null);
    setSelectedId(null);
  };

  const copyText = async (text: string) => {
    if (await copyTextSafe(text)) {
      setCopiedCode(text);
      setTimeout(() => setCopiedCode(null), 1800);
    }
  };

  const handleResetInviteCode = async (householdId: string) => {
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/invite-code/reset`,
        { method: 'POST' }
      );
      setStatusMsg('Family invite code regenerated');
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Failed to reset invite code');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUpdateCap = async (householdId: string, nextCap: number) => {
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}/invite-code/cap`,
        {
          method: 'PATCH',
          body: JSON.stringify({ maxMembersCap: nextCap }),
        }
      );
      setStatusMsg(`Family member cap updated to ${nextCap}`);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Failed to update cap');
    } finally {
      setActionBusy(false);
    }
  };

  const handleStageFile = async (file: File) => {
    setImporting(true);
    setStatusMsg(null);
    try {
      const form = new FormData();
      form.append('file', file);
      const res = await fetch(
        `/api/wedding/planner/weddings/${encodeURIComponent(wedding._id)}/households/import/stage`,
        {
          method: 'POST',
          credentials: 'include',
          body: form,
        }
      );
      const data = await res.json();
      if (!res.ok) throw new Error(data?.error || 'Staging failed');
      setStagedImport(data);
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not parse spreadsheet');
    } finally {
      setImporting(false);
    }
  };

  const handleCommitImport = async () => {
    if (!stagedImport?.rows?.length) return;
    setImporting(true);
    try {
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/import/commit`,
        {
          method: 'POST',
          body: JSON.stringify({ rows: stagedImport.rows }),
        }
      );
      setStatusMsg(`Imported ${out.createdHouseholds || 0} households (${out.totalMembers || 0} members)`);
      setStagedImport(null);
      setActiveDrawer(null);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Commit failed');
    } finally {
      setImporting(false);
    }
  };

  const handleInviteHost = async (e: React.FormEvent) => {
    e.preventDefault();
    setActionBusy(true);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/hosts/invite`, {
        method: 'POST',
        body: JSON.stringify({
          name: hostName.trim() || 'Family Host',
          phone: hostPhone.trim() || undefined,
          email: hostEmail.trim() || undefined,
          hostSide,
        }),
      });
      setStatusMsg(`Invited Host "${hostName || 'Family Host'}" — OTP login enabled on the wedding link`);
      setHostName('');
      setHostPhone('');
      setHostEmail('');
      setHostSide('both');
      setActiveDrawer(null);
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not invite host');
    } finally {
      setActionBusy(false);
    }
  };

  const handleReviewGuestRequest = async (requestId: string, decision: 'approve' | 'decline') => {
    setActionBusy(true);
    setStatusMsg(null);
    try {
      const selectedTierId =
        requestTierById[requestId] || (wedding.inviteTiers?.[0]?.tierId ?? undefined);
      const out = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/guest-requests/${encodeURIComponent(requestId)}/review`,
        {
          method: 'POST',
          body: JSON.stringify({
            decision,
            ...(decision === 'approve' && selectedTierId ? { inviteTierId: selectedTierId } : {}),
            ...(requestNoteById[requestId]?.trim()
              ? { plannerNote: requestNoteById[requestId].trim() }
              : {}),
          }),
        }
      );
      setStatusMsg(
        decision === 'approve'
          ? `Approved "${out.household?.householdName || 'guest'}" and added to Household list.`
          : 'Declined host guest suggestion.'
      );
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not review guest suggestion');
    } finally {
      setActionBusy(false);
    }
  };

  const handlePatchHousehold = async (householdId: string, patch: Record<string, any>, msg?: string) => {
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(householdId)}`,
        {
          method: 'PATCH',
          body: JSON.stringify(patch),
        }
      );
      if (msg) setStatusMsg(msg);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not update household');
    } finally {
      setActionBusy(false);
    }
  };

  const [unlinkConfirmTarget, setUnlinkConfirmTarget] = useState<{
    householdId: string;
    memberId: string;
    memberName: string;
    anchorEl: HTMLElement | null;
  } | null>(null);

  const handleConfirmUnlinkMember = async () => {
    if (!unlinkConfirmTarget) return;
    setActionBusy(true);
    try {
      const out = await weddingApiFetch<{ revokedSessions?: number }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          unlinkConfirmTarget.householdId
        )}/members/${encodeURIComponent(unlinkConfirmTarget.memberId)}/unlink`,
        { method: 'POST' }
      );
      setStatusMsg(
        `Unlinked phone for ${unlinkConfirmTarget.memberName} (${out.revokedSessions || 0} session(s) revoked)`
      );
      setUnlinkConfirmTarget(null);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not unlink member phone');
    } finally {
      setActionBusy(false);
    }
  };

  const handleToggleFamilyLinkLock = async (householdId: string, nextLocked: boolean) => {
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          householdId
        )}/family-link-lock`,
        {
          method: 'PATCH',
          body: JSON.stringify({ locked: nextLocked }),
        }
      );
      setStatusMsg(nextLocked ? 'Locked family invite link' : 'Unlocked family invite link');
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not update family link lock');
    } finally {
      setActionBusy(false);
    }
  };

  const handleCreateManualHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    const cleanFamily = newHhName.trim();
    const cleanPrimary = newHhPrimaryMember.trim();
    if ((!cleanFamily && !cleanPrimary) || !newHhPhone.trim()) return;
    setActionBusy(true);
    try {
      const isSolo = !cleanFamily && Boolean(cleanPrimary);
      const customTags = newHhSubTags
        .split(/[,;|]/)
        .map((t) => t.trim())
        .filter(Boolean);
      const membersPayload = [
        {
          fullName: cleanPrimary || cleanFamily,
          phoneE164: newHhPhone.trim(),
          whatsappRecipient: true,
          ageGroup: 'adult',
        },
        ...newHhExtraMembers
          .filter((m) => m.fullName.trim())
          .map((m) => ({
            fullName: m.fullName.trim(),
            phoneE164: m.phoneE164.trim() || undefined,
            whatsappRecipient: Boolean(m.phoneE164.trim() && m.whatsappRecipient),
            age: m.age ? Number(m.age) : undefined,
            ageGroup: m.ageGroup,
          })),
      ];
      const created = await weddingApiFetch<{ household?: { _id?: string } }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households`,
        {
          method: 'POST',
          body: JSON.stringify({
            householdName: cleanFamily || cleanPrimary,
            isIndividualGuest: isSolo,
            salutation: newHhSalutation.trim() || (isSolo ? 'Dear' : 'Shri & Smt.'),
            primaryPhoneE164: newHhPhone.trim(),
            side: newHhSide,
            customTags,
            guestOrigin: newHhOrigin,
            earlyArrivalRequested: newHhOrigin !== 'local' && newHhEarlyArrival,
            lateCheckoutRequested: newHhOrigin !== 'local' && newHhLateCheckout,
            inviteTierId: newHhTierId || undefined,
            invitedCeremonyIds: newHhCeremonyIds.length > 0 ? newHhCeremonyIds : undefined,
            inviteScope: isSolo ? 'individual' : newHhScope,
            invitedSeatCap: isSolo ? 1 : Math.max(membersPayload.length, newHhSeatCap),
            members: membersPayload,
          }),
        }
      );
      setStatusMsg(
        isSolo
          ? `Added individual guest "${cleanPrimary}" (synced to Contacts)`
          : `Added household "${cleanFamily}" (${membersPayload.length} member${membersPayload.length === 1 ? '' : 's'})`
      );
      setNewHhName('');
      setNewHhPrimaryMember('');
      setNewHhPhone('');
      setNewHhSubTags('');
      setNewHhExtraMembers([]);
      setNewHhOrigin('outstation');
      setNewHhEarlyArrival(false);
      setNewHhLateCheckout(false);
      setSortBy('newest');
      await onRefresh();
      if (created?.household?._id) {
        setSelectedId(String(created.household._id));
        setActiveDrawer('inspector');
      } else {
        setActiveDrawer(null);
      }
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not create household');
    } finally {
      setActionBusy(false);
    }
  };

  useEffect(() => {
    if (selectedHousehold) {
      setEditSubTagsDraft((selectedHousehold.customTags || []).join(', '));
      setTicketMemberIds((selectedHousehold.members || []).map((m: any) => String(m._id)));
      setAddMemberOpen(false);
    }
  }, [selectedHousehold?._id]);

  const handleAddMemberToHousehold = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedHousehold || !addMemberName.trim()) return;
    await handlePatchHousehold(
      String(selectedHousehold._id),
      {
        members: [
          {
            fullName: addMemberName.trim(),
            phoneE164: addMemberPhone.trim() || undefined,
            whatsappRecipient: Boolean(addMemberPhone.trim() && addMemberWa),
            age: addMemberAge ? Number(addMemberAge) : undefined,
            ageGroup: addMemberAgeGroup,
            dietaryTags: [addMemberDiet || 'Vegetarian'],
          },
        ],
      },
      `Added ${addMemberName.trim()} to ${selectedHousehold.householdName}`
    );
    setAddMemberName('');
    setAddMemberPhone('');
    setAddMemberAge('');
    setAddMemberWa(false);
    setAddMemberOpen(false);
  };

  const handleUploadTicketFile = async (file: File) => {
    if (!selectedHousehold) return;
    setTicketUploading(true);
    try {
      const signed = await weddingApiFetch<{ storageKey: string; uploadUrl: string }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          selectedHousehold._id
        )}/media-upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: 'travel_ticket',
            fileName: file.name,
            mimeType: file.type || 'application/pdf',
            fileSizeBytes: file.size,
          }),
        }
      );
      const putRes = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'application/pdf' },
        body: file,
      });
      if (!putRes.ok) throw new Error('Ticket file upload failed');
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          selectedHousehold._id
        )}/tickets`,
        {
          method: 'POST',
          body: JSON.stringify({
            fileKey: signed.storageKey,
            fileName: file.name,
            mimeType: file.type || 'application/pdf',
            direction: ticketDirection,
            appliesToMemberIds: ticketMemberIds,
          }),
        }
      );
      setStatusMsg(`Attached ticket "${file.name}"`);
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not upload ticket file');
    } finally {
      setTicketUploading(false);
    }
  };

  const handleOpenTicketFile = async (ticketId: string) => {
    if (!selectedHousehold) return;
    try {
      const res = await weddingApiFetch<{ signedUrl: string }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          selectedHousehold._id
        )}/tickets/${encodeURIComponent(ticketId)}/view`
      );
      if (res?.signedUrl) window.open(res.signedUrl, '_blank', 'noopener,noreferrer');
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not open ticket');
    }
  };

  const handleDeleteTicketFile = async (ticketId: string) => {
    if (!selectedHousehold) return;
    setActionBusy(true);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          selectedHousehold._id
        )}/tickets/${encodeURIComponent(ticketId)}`,
        { method: 'DELETE' }
      );
      setStatusMsg('Removed travel ticket');
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not remove ticket');
    } finally {
      setActionBusy(false);
    }
  };

  const handleUploadMemberIdProof = async (memberId: string, file: File) => {
    if (!selectedHousehold) return;
    setIdUploadingMemberId(memberId);
    try {
      const signed = await weddingApiFetch<{ storageKey: string; uploadUrl: string }>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          selectedHousehold._id
        )}/media-upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: 'id_doc',
            fileName: file.name,
            mimeType: file.type || 'image/jpeg',
            fileSizeBytes: file.size,
          }),
        }
      );
      const putRes = await fetch(signed.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': file.type || 'image/jpeg' },
        body: file,
      });
      if (!putRes.ok) throw new Error('Guest ID Proof upload failed');
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
          selectedHousehold._id
        )}/members/${encodeURIComponent(memberId)}/id-doc`,
        {
          method: 'POST',
          body: JSON.stringify({
            idDocKey: signed.storageKey,
            idDocumentType: 'aadhaar_masked',
          }),
        }
      );
      setStatusMsg('Saved Guest ID Proof');
      await onRefresh();
    } catch (err: any) {
      setStatusMsg(err?.message || 'Could not upload Guest ID Proof');
    } finally {
      setIdUploadingMemberId(null);
    }
  };

  const inspectorOpen =
    activeDrawer === 'importer' ||
    activeDrawer === 'invite_host' ||
    activeDrawer === 'add_household' ||
    activeDrawer === 'host_requests' ||
    (activeDrawer === 'inspector' && Boolean(selectedHousehold));

  const filterController = useSalonFilterController(
    'tharo_wedding_households_filters_open',
    true,
    inspectorOpen,
    'wedding-os-workspace'
  );

  const pageSize = useSalonDynamicPageSize({
    viewMode,
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: inspectorOpen,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 58,
    gridCardHeight: 200,
    maxGridCols: 3,
    containerRef: listContainerRef,
  });

  const { pagedItems: pagedHouseholds, safePage } = useMemo(
    () => paginateSalonItems(filtered, currentPage, pageSize),
    [filtered, currentPage, pageSize]
  );

  const activeFiltersCount =
    (rsvpFilter !== 'all' ? 1 : 0) +
    (sideFilter !== 'all' ? 1 : 0) +
    (originFilter !== 'all' ? 1 : 0) +
    (waveFilter !== 'all' ? 1 : 0) +
    (tierFilter !== 'all' ? 1 : 0) +
    (subTagFilter !== 'all' ? 1 : 0) +
    (sortBy !== 'name' ? 1 : 0);

  const resetAllFilters = () => {
    setRsvpFilter('all');
    setSideFilter('all');
    setOriginFilter('all');
    setWaveFilter('all');
    setTierFilter('all');
    setSubTagFilter('all');
    setSortBy('name');
    setSearch('');
  };

  const addHouseholdBlocks: SalonPagedFormBlock[] = [
    {
      id: 'hh-identity',
      pageGroup: 0,
      content: (
        <div className="space-y-2.5">
          <div className="grid grid-cols-3 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Salutation</span>
              <input
                type="text"
                value={newHhSalutation}
                onChange={(e) => setNewHhSalutation(e.target.value)}
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <label className="col-span-2 block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Family / Head Name (Optional)
              </span>
              <input
                type="text"
                value={newHhName}
                onChange={(e) => setNewHhName(e.target.value)}
                placeholder="Vikrant Lalani & Family (blank = solo guest)"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Primary Member Name
              </span>
              <input
                type="text"
                value={newHhPrimaryMember}
                onChange={(e) => setNewHhPrimaryMember(e.target.value)}
                placeholder="Vikrant Lalani"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                WhatsApp Number
              </span>
              <input
                type="tel"
                required
                value={newHhPhone}
                onChange={(e) => setNewHhPhone(e.target.value)}
                placeholder="+91 98200 12345"
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
            </label>
          </div>

          <div className="grid grid-cols-2 gap-2">
            <div className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Side</span>
              <SalonSelect
                aria-label="Household Side"
                value={newHhSide}
                onChange={(e) => setNewHhSide(e.target.value as any)}
                className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                <option value="bride">Bride Side</option>
                <option value="groom">Groom Side</option>
                <option value="both">Both / Common</option>
                <option value="vip">VIP Circle</option>
              </SalonSelect>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Sub-Tags (Optional)
              </span>
              <input
                type="text"
                value={newHhSubTags}
                onChange={(e) => setNewHhSubTags(e.target.value)}
                placeholder="Mama Side, College Friends"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>

          <div className="space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
              Guest Geography Tier
            </span>
            <SalonSegmentedControl
              layoutId="new-hh-origin"
              ariaLabel="Guest geography tier"
              value={newHhOrigin}
              onChange={(v) => setNewHhOrigin(v as GuestOriginKey)}
              options={[
                { value: 'local', label: 'Local' },
                { value: 'outstation', label: 'Outstation' },
                { value: 'nri', label: 'NRI / Int’l' },
              ]}
            />
          </div>
        </div>
      ),
    },
    {
      id: 'hh-members-ceremonies',
      pageGroup: 1,
      strictPageBreak: true,
      content: (
        <div className="space-y-2.5">
          <div className="rounded-xl bg-white/80 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 p-2.5 space-y-2">
            <div className="flex items-center justify-between gap-2">
              <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                Additional Family Members ({newHhExtraMembers.length})
              </span>
              <button
                type="button"
                onClick={() =>
                  setNewHhExtraMembers((prev) => [
                    ...prev,
                    { fullName: '', phoneE164: '', age: '', ageGroup: 'adult', whatsappRecipient: false },
                  ])
                }
                className="h-6 px-2 rounded-lg bg-teal-700 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                <Plus className="w-3 h-3" />
                Add Member
              </button>
            </div>
            {newHhExtraMembers.length === 0 ? (
              <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                Add spouse, children, or elders now (phone optional) or let the Family Head name them later.
              </p>
            ) : (
              <div className="space-y-1.5 max-h-36 overflow-y-auto scrollbar-none">
                {newHhExtraMembers.map((m, idx) => (
                  <div key={idx} className="grid grid-cols-12 gap-1.5 items-center">
                    <input
                      type="text"
                      placeholder="Full name"
                      value={m.fullName}
                      onChange={(e) =>
                        setNewHhExtraMembers((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, fullName: e.target.value } : item))
                        )
                      }
                      className="col-span-5 h-7 rounded-lg bg-white dark:bg-[#14171f] border border-slate-200/80 dark:border-white/10 px-2 text-[11px]"
                    />
                    <input
                      type="tel"
                      placeholder="Phone (opt)"
                      value={m.phoneE164}
                      onChange={(e) =>
                        setNewHhExtraMembers((prev) =>
                          prev.map((item, i) => (i === idx ? { ...item, phoneE164: e.target.value } : item))
                        )
                      }
                      className="col-span-4 h-7 rounded-lg bg-white dark:bg-[#14171f] border border-slate-200/80 dark:border-white/10 px-2 text-[11px] tabular-nums"
                    />
                    <label className="col-span-2 inline-flex items-center gap-1 text-[10px] text-slate-600 dark:text-zinc-300 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={m.whatsappRecipient}
                        disabled={!m.phoneE164.trim()}
                        onChange={(e) =>
                          setNewHhExtraMembers((prev) =>
                            prev.map((item, i) =>
                              i === idx ? { ...item, whatsappRecipient: e.target.checked } : item
                            )
                          )
                        }
                      />
                      WA
                    </label>
                    <button
                      type="button"
                      onClick={() => setNewHhExtraMembers((prev) => prev.filter((_, i) => i !== idx))}
                      className="col-span-1 text-rose-500 hover:text-rose-700 cursor-pointer"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {(wedding?.inviteTiers || []).length > 0 && (
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                Invite Tier Shortcut
              </span>
              <SalonSelect
                aria-label="Invite Tier Preset"
                value={newHhTierId}
                onChange={(e) => {
                  const tid = e.target.value;
                  setNewHhTierId(tid);
                  const found = (wedding?.inviteTiers || []).find((t: any) => t.tierId === tid);
                  if (found) {
                    setNewHhScope(found.defaultInviteScope || 'sahparivar');
                    setNewHhSeatCap(found.defaultSeatCap || 4);
                    if (Array.isArray(found.ceremonyIds) && found.ceremonyIds.length > 0) {
                      setNewHhCeremonyIds(found.ceremonyIds.map(String));
                    }
                  }
                }}
                className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                <option value="">Custom Ceremony Selection</option>
                {(wedding?.inviteTiers || []).map((t: any) => (
                  <option key={t.tierId} value={t.tierId}>
                    {t.label}
                  </option>
                ))}
              </SalonSelect>
            </div>
          )}

          {ceremonies.length > 0 && (
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                Invited Ceremonies ({newHhCeremonyIds.length}/{ceremonies.length})
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ceremonies.map((c: any) => {
                  const cid = String(c._id);
                  const checked = newHhCeremonyIds.includes(cid);
                  return (
                    <button
                      key={cid}
                      type="button"
                      onClick={() => {
                        setNewHhTierId('');
                        setNewHhCeremonyIds((prev) =>
                          prev.includes(cid) ? prev.filter((id) => id !== cid) : [...prev, cid]
                        );
                      }}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer inline-flex items-center gap-1 ${
                        checked
                          ? 'bg-teal-700 text-white border-teal-700'
                          : 'bg-white/80 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 border-slate-200/80 dark:border-white/10'
                      }`}
                    >
                      {checked && <Check className="w-3 h-3" />}
                      <span>{c.title}</span>
                    </button>
                  );
                })}
              </div>
            </div>
          )}

          <div className="grid grid-cols-2 gap-2">
            <div className="space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                Invite Scope
              </span>
              <SalonSelect
                aria-label="Invite Scope"
                value={newHhScope}
                onChange={(e) => {
                  const sc = e.target.value as any;
                  setNewHhScope(sc);
                  if (sc === 'individual') setNewHhSeatCap(1);
                  else if (sc === 'couple') setNewHhSeatCap(2);
                }}
                className="w-full h-9 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
              >
                <option value="sahparivar">Sahparivar (Family)</option>
                <option value="couple">Couple (2)</option>
                <option value="individual">Individual (1)</option>
                <option value="named_only">Named Only</option>
              </SalonSelect>
            </div>
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Invited Seat Cap
              </span>
              <input
                type="number"
                min={1}
                max={30}
                disabled={newHhScope === 'individual' || newHhScope === 'couple'}
                value={newHhScope === 'individual' ? 1 : newHhScope === 'couple' ? 2 : newHhSeatCap}
                onChange={(e) => setNewHhSeatCap(Math.max(1, Number(e.target.value) || 4))}
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums disabled:opacity-60`}
              />
            </label>
          </div>

          {newHhOrigin !== 'local' && (
            <div className="space-y-2 pt-1">
              <WeddingTahoeToggle
                compact
                checked={newHhEarlyArrival}
                onChange={setNewHhEarlyArrival}
                label="Early Arrival Room Needed"
                description="Flags family for manual early-check-in room assignment (never auto-assigned)"
              />
              <WeddingTahoeToggle
                compact
                checked={newHhLateCheckout}
                onChange={setNewHhLateCheckout}
                label="Late Check-Out Requested"
                description="Marks room coordination desk for extended departure hold"
              />
            </div>
          )}
        </div>
      ),
    },
  ];

  return (
    <div className="flex-1 min-h-0 flex flex-col lg:overflow-hidden">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Total Households"
          value={households.length}
          subtext={`${metrics.totalMembers} registered members`}
          tone="teal"
          bottomVisual={
            <MicroProportionalTrack
              segments={[
                { label: 'Confirmed', pct: metrics.confirmed || 1, tone: 'teal' },
                { label: 'Pending', pct: metrics.pending || 0, tone: 'amber' },
              ]}
            />
          }
        />
        <SalonKpiCard
          label="Confirmed RSVP"
          value={metrics.confirmed}
          subtext={
            households.length > 0
              ? `${Math.round((metrics.confirmed / households.length) * 100)}% confirmed`
              : 'No families yet'
          }
          tone="blue"
          microVisual={
            <MicroGradientRing
              pct={households.length > 0 ? Math.round((metrics.confirmed / households.length) * 100) : 0}
              tone="teal"
              sizePx={36}
            />
          }
        />
        <SalonKpiCard
          label="Pending & Partial"
          value={metrics.pending}
          subtext="Eligible for WhatsApp follow-up"
          tone="amber"
          microVisual={
            <MicroGradientRing
              pct={households.length > 0 ? Math.round((metrics.pending / households.length) * 100) : 0}
              tone="amber"
              sizePx={36}
            />
          }
        />
        <SalonKpiCard
          label="Invite Tiers Active"
          value={(wedding?.inviteTiers || []).length || 4}
          subtext={wedding?.rsvpConfig?.allowMomentsViewerSharing ? 'Moments Viewer On' : 'Managed in Setup → Details'}
          tone="purple"
        />
      </SalonKpiStrip>

      {/* Quick Guest Geography Filter Bar (All | NRI | Outstation | Local) + Add Household */}
      <div className="shrink-0 pb-2.5 flex flex-wrap items-center justify-between gap-2">
        <SalonSegmentedControl
          layoutId="wedding-households-origin-bar"
          ariaLabel="Filter households by geography"
          equalWidth={false}
          value={originFilter}
          onChange={(next) => setOriginFilter(next as 'all' | GuestOriginKey)}
          options={[
            { value: 'all', label: `All (${households.length})` },
            { value: 'nri', label: `NRI (${households.filter((h) => h.guestOrigin === 'nri').length})` },
            {
              value: 'outstation',
              label: `Outstation (${households.filter((h) => (h.guestOrigin || 'outstation') === 'outstation').length})`,
            },
            { value: 'local', label: `Local (${households.filter((h) => h.guestOrigin === 'local').length})` },
          ]}
        />
        {!isReadOnly && activeDrawer !== 'add_household' && (
          <button
            type="button"
            onClick={() => setActiveDrawer('add_household')}
            className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>Add Household</span>
          </button>
        )}
      </div>

      <div className="flex-1 min-h-0 flex items-stretch overflow-hidden">
        {/* Adaptive Left Filter Drawer (Matches SalonClientsView 1:1) */}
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
              title="Wedding Side"
              isOpen={sideOpen}
              onToggle={() => setSideOpen((v) => !v)}
              summary={sideFilter === 'all' ? 'All Sides' : sideFilter}
            >
              {[
                { value: 'all', label: 'All Sides', count: households.length },
                { value: 'bride', label: 'Bride Side', count: households.filter((h) => h.side === 'bride').length },
                { value: 'groom', label: 'Groom Side', count: households.filter((h) => h.side === 'groom').length },
                { value: 'both', label: 'Both / Common', count: households.filter((h) => h.side === 'both').length },
                { value: 'vip', label: 'VIP Guests', count: households.filter((h) => h.side === 'vip').length },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSideFilter(opt.value)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    sideFilter === opt.value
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
              title="Guest Geography"
              isOpen={originOpen}
              onToggle={() => setOriginOpen((v) => !v)}
              summary={originFilter === 'all' ? 'All Origins' : formatGuestOriginLabel(originFilter)}
            >
              {[
                { value: 'all', label: 'All Guests', count: households.length },
                {
                  value: 'local',
                  label: 'Local City',
                  count: households.filter((h) => h.guestOrigin === 'local').length,
                },
                {
                  value: 'outstation',
                  label: 'Outstation',
                  count: households.filter((h) => (h.guestOrigin || 'outstation') === 'outstation').length,
                },
                {
                  value: 'nri',
                  label: 'NRI / Int’l',
                  count: households.filter((h) => h.guestOrigin === 'nri').length,
                },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setOriginFilter(opt.value as 'all' | GuestOriginKey)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    originFilter === opt.value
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
              title="RSVP Status"
              isOpen={rsvpDrawerOpen}
              onToggle={() => setRsvpDrawerOpen((v) => !v)}
              summary={rsvpFilter === 'all' ? 'All' : rsvpFilter}
            >
              {['all', 'confirmed', 'maybe', 'partial', 'pending', 'declined'].map((val) => (
                <button
                  key={val}
                  type="button"
                  onClick={() => setRsvpFilter(val)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs capitalize transition cursor-pointer ${
                    rsvpFilter === val
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>{val === 'all' ? 'All Statuses' : val}</span>
                </button>
              ))}
            </SalonFilterDisclosureSection>

            <SalonFilterDisclosureSection
              title="Hospitality Tier"
              isOpen={tierOpen}
              onToggle={() => setTierOpen((v) => !v)}
              summary={tierFilter === 'all' ? 'All Tiers' : tierFilter.toUpperCase()}
            >
              {[
                { value: 'all', label: 'All Tiers' },
                { value: 'vvip', label: 'VVIP' },
                { value: 'vip', label: 'VIP' },
                { value: 'standard', label: 'Standard' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setTierFilter(opt.value)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    tierFilter === opt.value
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
              summary={
                sortBy === 'newest'
                  ? 'Newest'
                  : sortBy === 'name'
                  ? 'Name A–Z'
                  : sortBy === 'members'
                  ? 'Members'
                  : 'Rooms'
              }
            >
              {[
                { value: 'newest', label: 'Newest Added' },
                { value: 'name', label: 'Family Name (A–Z)' },
                { value: 'members', label: 'Most Members' },
                { value: 'rooms', label: 'Most Rooms Assigned' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setSortBy(opt.value as 'newest' | 'name' | 'members' | 'rooms')}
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

            {availableSubTags.length > 0 && (
              <SalonFilterDisclosureSection
                title="Family Sub-Tag"
                isOpen={subTagOpen}
                onToggle={() => setSubTagOpen((v) => !v)}
                summary={subTagFilter === 'all' ? 'All Tags' : subTagFilter}
              >
                <button
                  type="button"
                  onClick={() => setSubTagFilter('all')}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    subTagFilter === 'all'
                      ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                      : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                  }`}
                >
                  <span>All Sub-Tags</span>
                </button>
                {availableSubTags.map((tag) => (
                  <button
                    key={tag}
                    type="button"
                    onClick={() => setSubTagFilter(tag)}
                    className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                      subTagFilter === tag
                        ? 'bg-white/95 dark:bg-white/[0.1] font-semibold text-teal-700 dark:text-teal-300 shadow-2xs'
                        : 'text-slate-600 dark:text-zinc-300 hover:bg-white/60 dark:hover:bg-white/[0.05]'
                    }`}
                  >
                    <span className="truncate">{tag}</span>
                  </button>
                ))}
              </SalonFilterDisclosureSection>
            )}

            <SalonFilterDisclosureSection
              title="Dispatch Wave"
              isOpen={waveOpen}
              onToggle={() => setWaveOpen((v) => !v)}
              summary={waveFilter === 'all' ? 'All Waves' : waveFilter.replace(/_/g, ' ')}
            >
              {[
                { value: 'all', label: 'All Waves' },
                { value: 'wave_1_vip', label: 'Wave 1 · Close Family' },
                { value: 'wave_2_outstation', label: 'Wave 2 · Outstation' },
                { value: 'wave_3_local', label: 'Wave 3 · Local' },
              ].map((opt) => (
                <button
                  key={opt.value}
                  type="button"
                  onClick={() => setWaveFilter(opt.value)}
                  className={`w-full flex items-center justify-between px-2.5 py-1.5 rounded-lg text-xs transition cursor-pointer ${
                    waveFilter === opt.value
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

        {/* Center Operational Workspace Column */}
        <div className="@container flex-1 min-w-0 min-h-0 flex flex-col gap-3 lg:overflow-hidden">
          <SalonToolbarBar workspaceId="wedding-os-workspace" compactThreshold={940}>
            <div className="flex items-center gap-2 min-w-0 shrink-0">
              {!filterController.isInlineDocked && (
                <SalonFiltersToggleButton
                  isOpen={filterController.mode !== 'docked' && filterController.isOverlayOpen}
                  onClick={filterController.toggleFilters}
                  activeCount={activeFiltersCount}
                />
              )}
              <SalonSegmentedControl
                layoutId="wedding-households-rsvp"
                ariaLabel="Filter households by RSVP"
                equalWidth={false}
                value={rsvpFilter}
                onChange={setRsvpFilter}
                options={[
                  { value: 'all', label: 'All' },
                  { value: 'confirmed', label: 'Confirmed' },
                  { value: 'maybe', label: 'Maybe' },
                  { value: 'partial', label: 'Partial' },
                  { value: 'pending', label: 'Pending' },
                  { value: 'declined', label: 'Declined' },
                ]}
              />
            </div>

            <div className="flex items-center gap-1.5 min-w-0 shrink-0">
              <SalonToolbarSearch
                value={search}
                onChange={setSearch}
                placeholder="Search family, member, code"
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
                  layoutId: 'wedding-households-view',
                  ariaLabel: 'Households layout',
                  value: viewMode,
                  onChange: (next) => setViewMode(next as 'table' | 'grid'),
                  options: [
                    { value: 'table', label: 'Table View', icon: <List className="w-3.5 h-3.5 shrink-0" /> },
                    { value: 'grid', label: 'Card Grid', icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" /> },
                  ],
                }}
                items={[
                  {
                    id: 'invite-host',
                    label: 'Invite Host',
                    title: 'Invite Family Host to Portal',
                    icon: <UserPlus className="w-3.5 h-3.5 shrink-0" />,
                    isActive: activeDrawer === 'invite_host',
                    onClick: () =>
                      setActiveDrawer((prev) => (prev === 'invite_host' ? null : 'invite_host')),
                  },
                  {
                    id: 'download-sample-sheet',
                    label: 'Download Sample Sheet',
                    title: 'Download Households & Guests Excel template before importing',
                    icon: <Download className="w-3.5 h-3.5 shrink-0" />,
                    onClick: () => {
                      window.open(
                        `/api/wedding/planner/weddings/${encodeURIComponent(wedding._id)}/households/sample-template?format=xlsx`,
                        '_blank'
                      );
                    },
                  },
                  {
                    id: 'export-caterer',
                    label: 'Export Caterer XLSX',
                    title: 'Download Caterer XLSX (Zero Private ID)',
                    icon: <Download className="w-3.5 h-3.5 shrink-0" />,
                    onClick: () => {
                      window.open(
                        `/api/wedding/planner/weddings/${encodeURIComponent(wedding._id)}/exports/caterer?format=xlsx`,
                        '_blank'
                      );
                    },
                  },
                ]}
              />
              {pendingHostRequests.length > 0 && activeDrawer !== 'host_requests' && (
                <button
                  type="button"
                  onClick={() => setActiveDrawer('host_requests')}
                  className="h-8 px-3 rounded-xl bg-amber-500/15 border border-amber-500/35 text-xs font-semibold text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5 cursor-pointer whitespace-nowrap tabular-nums"
                >
                  <UserPlus className="w-3.5 h-3.5" />
                  <span>Host Requests ({pendingHostRequests.length})</span>
                </button>
              )}
              {!isReadOnly && activeDrawer !== 'importer' && (
                <SalonToolbarPrimaryButton
                  label="Import CSV/XLSX"
                  icon={<Upload className="w-3.5 h-3.5" />}
                  onClick={() => setActiveDrawer('importer')}
                />
              )}
            </div>
          </SalonToolbarBar>

          {statusMsg && (
            <div className="shrink-0 rounded-xl bg-amber-50/90 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/25 px-3.5 py-2 text-xs font-medium text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2">
              <span>{statusMsg}</span>
              <button type="button" onClick={() => setStatusMsg(null)} className="cursor-pointer">
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
          )}

          {viewMode === 'table' ? (
            <div ref={listContainerRef} className="@container flex-1 min-h-0 salon-tahoe-table-shell overflow-x-auto lg:overflow-auto scrollbar-none">
              <table data-tahoe-grid-table="true" className="w-full text-xs border-collapse">
                <thead className="sticky top-0 z-10">
                  <tr>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Household &amp; Members
                    </th>
                    <th className="hidden @[720px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Side / Tier
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      RSVP
                    </th>
                    <th className="hidden @[900px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Family Invite Code
                    </th>
                    <th className="hidden @[620px]:table-cell py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Rooms
                    </th>
                    <th className="py-2.5 px-3 text-center align-middle whitespace-nowrap text-[11px] font-semibold">
                      Action
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {pagedHouseholds.map((hh) => {
                    const isSelected = activeDrawer === 'inspector' && String(hh._id) === selectedId;
                    return (
                      <tr
                        key={String(hh._id)}
                        onClick={() => openInspector(String(hh._id))}
                        className={`cursor-pointer transition ${
                          isSelected
                            ? 'bg-teal-50/60 dark:bg-teal-500/10'
                            : 'hover:bg-slate-50/80 dark:hover:bg-white/[0.03]'
                        }`}
                      >
                        <td className="py-2.5 px-3 align-middle text-left">
                          <div className="flex flex-wrap items-center gap-1.5">
                            <p className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                              {hh.salutation} {hh.householdName}
                            </p>
                            <span
                              className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                                hh.guestOrigin === 'nri'
                                  ? 'bg-indigo-500/12 text-indigo-700 dark:text-indigo-300'
                                  : hh.guestOrigin === 'local'
                                  ? 'bg-slate-200/80 dark:bg-white/10 text-slate-600 dark:text-zinc-300'
                                  : 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                              }`}
                            >
                              {formatGuestOriginLabel(hh.guestOrigin)}
                            </span>
                            {hh.earlyArrivalRequested && (
                              <span className="px-1.5 py-0.5 rounded-md text-[10px] font-semibold bg-amber-500/15 text-amber-800 dark:text-amber-300">
                                Early Check-In
                              </span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                            {(hh.members || []).length} member{(hh.members || []).length === 1 ? '' : 's'} · {hh.primaryPhoneE164}
                            {Array.isArray(hh.customTags) && hh.customTags.length > 0
                              ? ` · ${hh.customTags.slice(0, 2).join(', ')}`
                              : ''}
                          </p>
                          <div className="@[720px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 capitalize">
                            Side: {hh.side} · {String(hh.vipTier || 'standard').toUpperCase()}
                          </div>
                          <div className="@[900px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 font-mono mt-0.5">
                            Invite Code: {hh.familyInviteCode || '—'}
                          </div>
                          <div className="@[620px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                            Rooms: {(hh.roomIds || []).length}
                          </div>
                        </td>
                        <td className="hidden @[720px]:table-cell py-2.5 px-3 align-middle text-center capitalize text-slate-700 dark:text-zinc-300">
                          {hh.side} · <span className="uppercase font-semibold">{hh.vipTier}</span>
                        </td>
                        <td className="py-2.5 px-3 align-middle text-center">
                          <span
                            className={`text-xs font-semibold capitalize ${
                              hh.rsvpStatus === 'confirmed'
                                ? 'text-teal-700 dark:text-teal-300'
                                : hh.rsvpStatus === 'declined'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {hh.rsvpStatus}
                          </span>
                        </td>
                        <td className="hidden @[900px]:table-cell py-2.5 px-3 align-middle text-center font-mono text-[11px] font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                          {hh.familyInviteCode || '—'}
                        </td>
                        <td className="hidden @[620px]:table-cell py-2.5 px-3 align-middle text-center tabular-nums font-semibold text-slate-700 dark:text-zinc-200">
                          {(hh.roomIds || []).length}
                        </td>
                        <td className="py-2.5 px-3 align-middle text-center">
                          <button
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openInspector(String(hh._id));
                            }}
                            aria-label={`Inspect ${hh.householdName}`}
                            data-tahoe-tooltip="Inspect & Manage"
                            className="relative w-7 h-7 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/10 inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 transition cursor-pointer after:content-[''] after:absolute after:-inset-2 md:after:hidden"
                          >
                            <ListChecks className="w-3.5 h-3.5" />
                          </button>
                        </td>
                      </tr>
                    );
                  })}
                  {pagedHouseholds.length === 0 && (
                    <tr>
                      <td colSpan={6} className="py-10 text-center text-slate-500 dark:text-zinc-400">
                        No households match the current filters
                      </td>
                    </tr>
                  )}
                </tbody>
              </table>
            </div>
          ) : (
            <div ref={listContainerRef} className="@container flex-1 min-h-0 lg:overflow-y-auto scrollbar-none pb-24 lg:pb-2">
              <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-3 pb-2">
                {pagedHouseholds.map((hh) => {
                  const isSelected = activeDrawer === 'inspector' && String(hh._id) === selectedId;
                  return (
                    <div
                      key={String(hh._id)}
                      onClick={() => openInspector(String(hh._id))}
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
                              {hh.salutation} {hh.householdName}
                            </h3>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                              {hh.primaryPhoneE164} · <span className="capitalize">{hh.side}</span> · {formatGuestOriginLabel(hh.guestOrigin)}
                            </p>
                          </div>
                          <span
                            className={`text-[11px] font-semibold capitalize shrink-0 ${
                              hh.rsvpStatus === 'confirmed'
                                ? 'text-teal-700 dark:text-teal-300'
                                : hh.rsvpStatus === 'declined'
                                ? 'text-rose-600 dark:text-rose-400'
                                : 'text-amber-700 dark:text-amber-300'
                            }`}
                          >
                            {hh.rsvpStatus}
                          </span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 pt-1 text-[11px]">
                          <div className="salon-tahoe-inset-well rounded-xl px-2.5 py-1.5">
                            <span className="text-slate-400 dark:text-zinc-500 block">Members / Tier</span>
                            <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums">
                              {(hh.members || []).length} · {String(hh.vipTier || 'std').toUpperCase()}
                            </span>
                          </div>
                          <div className="salon-tahoe-inset-well rounded-xl px-2.5 py-1.5">
                            <span className="text-slate-400 dark:text-zinc-500 block">Invite Code</span>
                            <span className="font-mono font-semibold text-slate-800 dark:text-zinc-200">
                              {hh.familyInviteCode || '—'}
                            </span>
                          </div>
                        </div>
                      </div>

                      <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs">
                        <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                          {(hh.roomIds || []).length} rooms allotted
                        </span>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openInspector(String(hh._id));
                          }}
                          className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-white/[0.05] hover:bg-slate-50 dark:hover:bg-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                        >
                          <ListChecks className="w-3.5 h-3.5" />
                          <span>Action</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
                {pagedHouseholds.length === 0 && (
                  <div className="col-span-full py-12 text-center text-xs text-slate-500 dark:text-zinc-400 salon-tahoe-grid-card rounded-2xl">
                    No households match the current filters
                  </div>
                )}
              </div>
            </div>
          )}
        </div>

        {/* Non-Blocking Right Split Inspector (Slate Operational Drawer) */}
        <SalonSplitInspector
          isOpen={inspectorOpen}
          panelKey={activeDrawer === 'inspector' ? `hh-${selectedId}` : activeDrawer}
          onClose={closeDrawer}
          surface="slate"
          size="wide"
          workspaceId="wedding-os-workspace"
          ariaLabel="Household operations drawer"
        >
          {activeDrawer === 'host_requests' && (
            <div className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Host Guest Suggestions ({guestRequests.length})
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Assign an Invite Tier and approve to create the household, or decline with a note
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close drawer"
                  onClick={closeDrawer}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              {guestRequests.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400 py-8 text-center">
                  No host guest suggestions yet.
                </p>
              ) : (
                <div className="space-y-2.5">
                  {guestRequests.map((reqItem: any) => {
                    const rid = String(reqItem._id);
                    const isPending = reqItem.status === 'pending_review';
                    const tiers: any[] = wedding.inviteTiers || [];
                    return (
                      <div
                        key={rid}
                        className="rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 p-3 space-y-2"
                      >
                        <div className="flex items-start justify-between gap-2">
                          <div>
                            <div className="flex items-center gap-1.5 flex-wrap">
                              <p className="text-xs font-semibold text-slate-900 dark:text-white">
                                {reqItem.householdName}
                              </p>
                              <span
                                className={`px-1.5 py-0.5 rounded-md text-[10px] font-semibold ${
                                  reqItem.requestType === 'extra_seat'
                                    ? 'bg-sky-500/12 text-sky-700 dark:text-sky-300'
                                    : 'bg-teal-500/12 text-teal-700 dark:text-teal-300'
                                }`}
                              >
                                {reqItem.requestType === 'extra_seat' ? 'Extra Seat (+1)' : 'New Family'}
                              </span>
                            </div>
                            <p className="text-[11px] text-slate-500 dark:text-zinc-400 capitalize tabular-nums">
                              {reqItem.side} · {reqItem.estimatedSeats} seats · {reqItem.primaryPhoneE164}
                            </p>
                          </div>
                          <span
                            className={`rounded-full px-2 py-0.5 text-[10px] font-semibold capitalize ${
                              reqItem.status === 'approved'
                                ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                : reqItem.status === 'declined'
                                ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                            }`}
                          >
                            {String(reqItem.status || '').replace('_', ' ')}
                          </span>
                        </div>
                        {reqItem.notes && (
                          <p className="text-[11px] text-slate-600 dark:text-zinc-300 italic">
                            Host note: &ldquo;{reqItem.notes}&rdquo;
                          </p>
                        )}
                        {isPending && (
                          <div className="space-y-2 pt-1 border-t border-slate-200/70 dark:border-white/10">
                            {tiers.length > 0 && (
                              <SalonSelect
                                value={requestTierById[rid] || tiers[0].tierId}
                                onChange={(e) =>
                                  setRequestTierById((prev) => ({ ...prev, [rid]: e.target.value }))
                                }
                                className="w-full h-8 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
                              >
                                {tiers.map((t: any) => (
                                  <option key={t.tierId} value={t.tierId}>
                                    {t.label} ({t.defaultSeatCap} seats)
                                  </option>
                                ))}
                              </SalonSelect>
                            )}
                            <input
                              type="text"
                              value={requestNoteById[rid] || ''}
                              onChange={(e) =>
                                setRequestNoteById((prev) => ({ ...prev, [rid]: e.target.value }))
                              }
                              placeholder="Optional note back to Host..."
                              className="w-full h-8 rounded-lg bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                            />
                            <div className="flex gap-2">
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => handleReviewGuestRequest(rid, 'approve')}
                                className="flex-1 h-8 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                              >
                                {reqItem.requestType === 'extra_seat'
                                  ? `Approve +${reqItem.estimatedSeats || 1} Seats`
                                  : 'Approve & Invite'}
                              </button>
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => handleReviewGuestRequest(rid, 'decline')}
                                className="h-8 px-3 rounded-lg border border-rose-200 dark:border-rose-500/30 text-rose-700 dark:text-rose-300 text-xs font-semibold cursor-pointer disabled:opacity-50"
                              >
                                Decline
                              </button>
                            </div>
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}

          {activeDrawer === 'add_household' && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Add Invited Household
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Set geography tier, Invite Tier &amp; seat cap across zero-scroll steps
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close drawer"
                  data-tahoe-tooltip="Close"
                  onClick={closeDrawer}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <SalonPagedForm
                resetKey={`add-hh-${activeDrawer}`}
                blocks={addHouseholdBlocks}
                onSubmit={handleCreateManualHousehold}
                onCancel={closeDrawer}
                cancelLabel="Cancel"
                submitLabel="Create Household"
                submittingLabel="Saving..."
                isSubmitting={actionBusy}
                submitDisabled={(!newHhName.trim() && !newHhPrimaryMember.trim()) || !newHhPhone.trim()}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
            </div>
          )}

          {activeDrawer === 'invite_host' && (
            <div className="flex flex-col flex-1 min-h-0">
              <div className="px-4 pt-4 pb-2 flex items-start justify-between gap-2 shrink-0">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Invite Family Host
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Grant OTP access to the Host Lounge for Bride or Groom parents
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close drawer"
                  onClick={closeDrawer}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>
              <SalonPagedForm
                resetKey={`invite-host-${activeDrawer}`}
                blocks={[
                  {
                    id: 'invite-host-fields',
                    pageGroup: 0,
                    content: (
                      <div className="space-y-2.5">
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Host Name</span>
                          <input
                            type="text"
                            required
                            value={hostName}
                            onChange={(e) => setHostName(e.target.value)}
                            placeholder="e.g. Sharma Parents"
                            className={WEDDING_SLATE_INPUT_CLASS}
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Phone (+91)</span>
                          <input
                            type="tel"
                            value={hostPhone}
                            onChange={(e) => setHostPhone(e.target.value)}
                            placeholder="+919820000001"
                            className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                          />
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Family Side</span>
                          <SalonSelect
                            aria-label="Host Family Side"
                            value={hostSide}
                            onChange={(e) => setHostSide(e.target.value as 'bride' | 'groom' | 'both')}
                            className="h-9 w-full rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 px-2.5 text-xs"
                          >
                            <option value="both">Both Families</option>
                            <option value="bride">Bride Side</option>
                            <option value="groom">Groom Side</option>
                          </SalonSelect>
                        </label>
                        <label className="block space-y-1">
                          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">Email (Optional)</span>
                          <input
                            type="email"
                            value={hostEmail}
                            onChange={(e) => setHostEmail(e.target.value)}
                            placeholder="parents@family.com"
                            className={WEDDING_SLATE_INPUT_CLASS}
                          />
                        </label>
                      </div>
                    ),
                  },
                ]}
                onSubmit={handleInviteHost}
                onCancel={closeDrawer}
                cancelLabel="Cancel"
                submitLabel="Send Host Access"
                submittingLabel="Sending..."
                isSubmitting={actionBusy}
                submitDisabled={!hostName.trim() || (!hostPhone.trim() && !hostEmail.trim())}
                bodyClassName="px-4 py-2"
                footerClassName="!bg-transparent !border-t-0 px-4 py-3"
              />
            </div>
          )}

          {activeDrawer === 'importer' && (
            <div className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Export Template &amp; Import Households
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Optional Family / Head Name (blank = solo guest), Member Name, Mobile, Send WhatsApp, Side, Sub-Tag &amp; Tier
                  </p>
                </div>
                <button
                  type="button"
                  aria-label="Close drawer"
                  onClick={closeDrawer}
                  className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer"
                >
                  <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                </button>
              </div>

              <div className="rounded-xl bg-teal-50/75 dark:bg-teal-950/25 border border-teal-200/80 dark:border-teal-500/25 p-3 space-y-2">
                <p className="text-xs font-semibold text-teal-950 dark:text-teal-100">
                  Step 1 · Download Sample Sheet First
                </p>
                <p className="text-[11px] text-teal-900/80 dark:text-teal-200/80 leading-snug">
                  Use distinct Family / Head Names (e.g. &ldquo;Vikrant Lalani &amp; Family&rdquo; vs &ldquo;Manoj Lalani &amp; Family&rdquo;). Leave Family Name blank for individual guests.
                </p>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      window.open(
                        `/api/wedding/planner/weddings/${encodeURIComponent(wedding._id)}/households/sample-template?format=xlsx`,
                        '_blank'
                      )
                    }
                    className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Sample Excel (.xlsx)</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      window.open(
                        `/api/wedding/planner/weddings/${encodeURIComponent(wedding._id)}/households/sample-template?format=csv`,
                        '_blank'
                      )
                    }
                    className="h-8 px-3 rounded-xl border border-teal-300 dark:border-teal-500/40 bg-white/90 dark:bg-white/[0.06] text-teal-900 dark:text-teal-200 text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer"
                  >
                    <Download className="w-3.5 h-3.5" />
                    <span>Sample CSV</span>
                  </button>
                </div>
              </div>

              <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 p-3 space-y-2.5">
                <p className="text-xs font-semibold text-slate-900 dark:text-white">
                  Step 2 · Upload Completed Sheet
                </p>
                <input
                  type="file"
                  accept=".csv,.xlsx"
                  onChange={(e) => {
                    const f = e.target.files?.[0];
                    if (f) handleStageFile(f);
                  }}
                  className="block w-full text-xs text-slate-700 dark:text-zinc-300 file:mr-3 file:h-8 file:px-3 file:rounded-xl file:border-0 file:bg-slate-900 dark:file:bg-white file:text-white dark:file:text-slate-950 file:text-xs file:font-semibold"
                />
                {importing && (
                  <p className="text-[11px] text-teal-700 dark:text-teal-400">Parsing spreadsheet rows...</p>
                )}
              </div>

              {stagedImport && (
                <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 p-3 space-y-2.5">
                  <div className="text-xs font-semibold text-slate-900 dark:text-white tabular-nums">
                    Staged {stagedImport.summary?.validRows || stagedImport.rows?.length || 0} valid rows ·{' '}
                    {stagedImport.summary?.errorRows || 0} errors
                  </div>
                  <button
                    type="button"
                    disabled={importing}
                    onClick={handleCommitImport}
                    className="w-full h-8 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    {importing ? 'Importing...' : 'Commit Households'}
                  </button>
                </div>
              )}
            </div>
          )}

          {activeDrawer === 'inspector' && selectedHousehold && (
            <div className="p-4 flex flex-col gap-3 h-full overflow-y-auto scrollbar-none">
              <div className="flex items-start justify-between gap-2">
                <div className="min-w-0">
                  <h4 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                    {selectedHousehold.salutation} {selectedHousehold.householdName}
                  </h4>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    {selectedHousehold.primaryPhoneE164} · {selectedHousehold.side} side
                  </p>
                </div>
                <div className="flex items-center gap-1 shrink-0">
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => setInspectorEditMode((v) => !v)}
                      className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                        inspectorEditMode
                          ? 'bg-teal-700 text-white'
                          : 'salon-tahoe-control-pill text-slate-700 dark:text-zinc-200'
                      }`}
                    >
                      <Pencil className="w-3 h-3" />
                      <span>{inspectorEditMode ? 'Done' : 'Edit'}</span>
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => {
                      setInspectorEditMode(false);
                      closeDrawer();
                    }}
                    aria-label="Close household inspector"
                    data-tahoe-tooltip="Close"
                    className="w-7 h-7 rounded-lg hover:bg-slate-200/70 dark:hover:bg-white/10 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4 text-slate-600 dark:text-zinc-300" />
                  </button>
                </div>
              </div>

              {/* Read-Only Summary Card (Invite Tracking, Wave, Stay/Pickup Queue & WhatsApp Mute) */}
              <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 space-y-2 text-[11px]">
                <div className="flex flex-wrap items-center justify-between gap-1.5">
                  <span className="font-semibold text-slate-700 dark:text-zinc-200">
                    Invite &amp; Operations Status
                  </span>
                  <span className="px-2 py-0.5 rounded-md bg-teal-500/12 text-teal-700 dark:text-teal-300 font-semibold capitalize">
                    {selectedHousehold.inviteStatus || 'pending'}
                    {selectedHousehold.inviteLinkClicks ? ` · ${selectedHousehold.inviteLinkClicks} opens` : ''}
                  </span>
                </div>
                <div className="grid grid-cols-2 gap-1.5 text-slate-600 dark:text-zinc-300">
                  <div>
                    Origin: <strong className="text-slate-900 dark:text-white">{formatGuestOriginLabel(selectedHousehold.guestOrigin)}</strong>
                  </div>
                  <div>
                    Wave:{' '}
                    <strong className="text-slate-900 dark:text-white capitalize">
                      {selectedHousehold.inviteWave ? String(selectedHousehold.inviteWave).replace(/_/g, ' ') : 'Unassigned'}
                    </strong>
                  </div>
                  <div>
                    Hotel Room:{' '}
                    <strong className="text-slate-900 dark:text-white capitalize">
                      {selectedHousehold.needsRoom === 'yes'
                        ? 'Needs Room'
                        : selectedHousehold.needsRoom === 'own_stay'
                        ? 'Own Stay'
                        : selectedHousehold.needsRoom === 'not_needed'
                        ? 'Not Needed'
                        : 'Pending RSVP'}
                    </strong>
                  </div>
                  <div>
                    Pickup:{' '}
                    <strong className="text-slate-900 dark:text-white capitalize">
                      {selectedHousehold.needsPickup === 'yes'
                        ? 'Needs Pickup'
                        : selectedHousehold.needsPickup === 'self_arranged'
                        ? 'Self-Arranged'
                        : selectedHousehold.needsPickup === 'not_needed'
                        ? 'Not Needed'
                        : 'Pending RSVP'}
                    </strong>
                  </div>
                </div>
                {selectedHousehold.whatsappOptOut && (
                  <div className="rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-amber-200/80 dark:border-amber-500/30 px-2.5 py-1.5 text-amber-900 dark:text-amber-200 inline-flex items-center gap-1.5 w-full">
                    <BellOff className="w-3.5 h-3.5 shrink-0" />
                    <span>WhatsApp automated reminders &amp; blasts are muted for this family.</span>
                  </div>
                )}
              </div>

              {inspectorEditMode && (
                <>
                  {/* Wave, WhatsApp Mute & Stay/Pickup Overrides */}
                  <div className="rounded-xl bg-white/85 dark:bg-[#1a1e28] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 block">
                      Dispatch Wave, Stay/Pickup &amp; WhatsApp Mute
                    </span>
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                      <SalonSelect
                        aria-label="Dispatch Wave"
                        value={selectedHousehold.inviteWave || ''}
                        onChange={(e) =>
                          void handlePatchHousehold(
                            String(selectedHousehold._id),
                            { inviteWave: e.target.value },
                            'Updated household dispatch wave'
                          )
                        }
                        className="h-8 rounded-lg bg-slate-50 dark:bg-[#14171f] border border-slate-200/80 dark:border-white/10 px-2 text-[11px]"
                      >
                        <option value="">No Wave</option>
                        <option value="wave_1_vip">Wave 1 · VIP</option>
                        <option value="wave_2_outstation">Wave 2 · Outstation</option>
                        <option value="wave_3_local">Wave 3 · Local</option>
                      </SalonSelect>
                      <SalonSelect
                        aria-label="Room Need"
                        value={selectedHousehold.needsRoom || 'unknown'}
                        onChange={(e) =>
                          void handlePatchHousehold(
                            String(selectedHousehold._id),
                            { needsRoom: e.target.value },
                            'Updated hotel room requirement'
                          )
                        }
                        className="h-8 rounded-lg bg-slate-50 dark:bg-[#14171f] border border-slate-200/80 dark:border-white/10 px-2 text-[11px]"
                      >
                        <option value="unknown">Room: Pending</option>
                        <option value="yes">Needs Room</option>
                        <option value="own_stay">Own Stay</option>
                        <option value="not_needed">Not Needed</option>
                      </SalonSelect>
                      <SalonSelect
                        aria-label="Pickup Need"
                        value={selectedHousehold.needsPickup || 'unknown'}
                        onChange={(e) =>
                          void handlePatchHousehold(
                            String(selectedHousehold._id),
                            { needsPickup: e.target.value },
                            'Updated pickup requirement'
                          )
                        }
                        className="h-8 rounded-lg bg-slate-50 dark:bg-[#14171f] border border-slate-200/80 dark:border-white/10 px-2 text-[11px]"
                      >
                        <option value="unknown">Pickup: Pending</option>
                        <option value="yes">Needs Pickup</option>
                        <option value="self_arranged">Self-Arranged</option>
                        <option value="not_needed">Not Needed</option>
                      </SalonSelect>
                    </div>
                    <WeddingTahoeToggle
                      compact
                      checked={Boolean(selectedHousehold.whatsappOptOut)}
                      onChange={(checked) =>
                        void handlePatchHousehold(
                          String(selectedHousehold._id),
                          { whatsappOptOut: checked },
                          checked ? 'Muted automated WhatsApp updates for this family' : 'Re-enabled WhatsApp updates'
                        )
                      }
                      label="Mute Automated WhatsApp Reminders (Do Not Disturb)"
                    />
                  </div>

                  {/* Guest Geography Tier & Early/Late Stay Flags */}
              <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 block">
                  Guest Geography &amp; Stay Flags
                </span>
                <SalonSegmentedControl
                  layoutId={`inspector-origin-${selectedHousehold._id}`}
                  ariaLabel="Update guest geography tier"
                  value={(selectedHousehold.guestOrigin || 'outstation') as GuestOriginKey}
                  onChange={(nextOrigin) =>
                    void handlePatchHousehold(
                      String(selectedHousehold._id),
                      { guestOrigin: nextOrigin },
                      `Updated guest geography to ${formatGuestOriginLabel(nextOrigin)}`
                    )
                  }
                  options={[
                    { value: 'local', label: 'Local' },
                    { value: 'outstation', label: 'Outstation' },
                    { value: 'nri', label: 'NRI / Int’l' },
                  ]}
                />
                {(selectedHousehold.guestOrigin || 'outstation') !== 'local' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                    <WeddingTahoeToggle
                      compact
                      checked={Boolean(selectedHousehold.earlyArrivalRequested)}
                      onChange={(checked) =>
                        void handlePatchHousehold(
                          String(selectedHousehold._id),
                          { earlyArrivalRequested: checked },
                          checked ? 'Marked Early Arrival Requested (manual room assign)' : 'Cleared Early Arrival flag'
                        )
                      }
                      label="Early Arrival"
                    />
                    <WeddingTahoeToggle
                      compact
                      checked={Boolean(selectedHousehold.lateCheckoutRequested)}
                      onChange={(checked) =>
                        void handlePatchHousehold(
                          String(selectedHousehold._id),
                          { lateCheckoutRequested: checked },
                          checked ? 'Marked Late Check-Out Requested' : 'Cleared Late Check-Out flag'
                        )
                      }
                      label="Late Check-Out"
                    />
                  </div>
                )}
              </div>

              {/* Invite Tier, Scope & Strict Seat Cap Override */}
              <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 block">
                  Invitation Tier &amp; Scope
                </span>
                <div className="grid grid-cols-2 gap-2">
                  <SalonSelect
                    aria-label="Household Invite Tier"
                    value={selectedHousehold.inviteTierId || ''}
                    onChange={(e) =>
                      void handlePatchHousehold(
                        String(selectedHousehold._id),
                        { inviteTierId: e.target.value || '' },
                        'Updated household Invite Tier & ceremony access'
                      )
                    }
                    className="w-full h-8 rounded-lg bg-slate-50 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-[11px] font-semibold"
                  >
                    <option value="">Custom Ceremonies</option>
                    {(wedding?.inviteTiers || []).map((t: any) => (
                      <option key={t.tierId} value={t.tierId}>
                        {t.label}
                      </option>
                    ))}
                  </SalonSelect>
                  <SalonSelect
                    aria-label="Household Invite Scope"
                    value={selectedHousehold.inviteScope || 'sahparivar'}
                    onChange={(e) =>
                      void handlePatchHousehold(
                        String(selectedHousehold._id),
                        { inviteScope: e.target.value },
                        'Updated household Invite Scope & strict seat cap'
                      )
                    }
                    className="w-full h-8 rounded-lg bg-slate-50 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 px-2 text-[11px] font-semibold"
                  >
                    <option value="sahparivar">Sahparivar (Family)</option>
                    <option value="couple">Couple (2 Seats)</option>
                    <option value="individual">Individual (1 Seat)</option>
                    <option value="named_only">Named Only</option>
                  </SalonSelect>
                </div>
                {ceremonies.length > 0 && (
                  <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-white/[0.08]">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                      Invited Ceremonies (Tick exact functions)
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      {ceremonies.map((c: any) => {
                        const cid = String(c._id);
                        const currentIds: string[] = (
                          selectedHousehold.members?.[0]?.invitedCeremonyIds || []
                        ).map(String);
                        const isInvited = currentIds.includes(cid);
                        return (
                          <button
                            key={cid}
                            type="button"
                            disabled={actionBusy}
                            onClick={() => {
                              const nextIds = isInvited
                                ? currentIds.filter((id) => id !== cid)
                                : [...currentIds, cid];
                              void handlePatchHousehold(
                                String(selectedHousehold._id),
                                { inviteTierId: '', invitedCeremonyIds: nextIds },
                                `Updated ceremonies for ${selectedHousehold.householdName}`
                              );
                            }}
                            className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer inline-flex items-center gap-1 ${
                              isInvited
                                ? 'bg-teal-700 text-white border-teal-700'
                                : 'bg-slate-50 dark:bg-white/[0.05] text-slate-600 dark:text-zinc-300 border-slate-200/80 dark:border-white/10'
                            }`}
                          >
                            {isInvited && <Check className="w-3 h-3" />}
                            <span>{c.title}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Sub-Tags Editor (Mama Side, Papa Side, College Friends) */}
                <div className="space-y-1.5 pt-2 border-t border-slate-200/60 dark:border-white/[0.08]">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 block">
                    Family Sub-Tags (e.g. Mama Side, College Friends)
                  </span>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={editSubTagsDraft}
                      onChange={(e) => setEditSubTagsDraft(e.target.value)}
                      placeholder="Mama Side, Close Friends"
                      className="flex-1 h-8 rounded-lg bg-slate-50 dark:bg-[#14171f] border border-slate-200/80 dark:border-white/10 px-2.5 text-[11px] text-slate-900 dark:text-white"
                    />
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => {
                        const tags = editSubTagsDraft
                          .split(/[,;|]/)
                          .map((t) => t.trim())
                          .filter(Boolean);
                        void handlePatchHousehold(
                          String(selectedHousehold._id),
                          { customTags: tags },
                          'Updated family sub-tags & synced Contacts'
                        );
                      }}
                      className="h-8 px-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[11px] font-semibold cursor-pointer shrink-0"
                    >
                      Save
                    </button>
                  </div>
                </div>

                {wedding?.rsvpConfig?.allowMomentsViewerSharing && selectedHousehold.momentsViewerCode && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] text-[11px]">
                    <span className="text-slate-500 dark:text-zinc-400">0-Seat Moments Code</span>
                    <div className="flex items-center gap-1.5">
                      <code className="font-mono font-semibold text-teal-700 dark:text-teal-300">
                        {selectedHousehold.momentsViewerCode}
                      </code>
                      <button
                        type="button"
                        onClick={() => copyText(selectedHousehold.momentsViewerCode)}
                        className="px-2 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-[10px] font-semibold cursor-pointer"
                      >
                        {copiedCode === selectedHousehold.momentsViewerCode ? 'Copied' : 'Copy'}
                      </button>
                    </div>
                  </div>
                )}
              </div>

              {/* Family Invite Code Management */}
                </>
              )}
              <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Family Invite Code
                  </span>
                  <span className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 tabular-nums">
                    {(selectedHousehold.members || []).length} / {selectedHousehold.maxMembersCap || 6} cap
                  </span>
                </div>
                <div className="flex items-center justify-between gap-2">
                  <code className="text-xs font-mono font-bold text-slate-900 dark:text-white bg-slate-100 dark:bg-white/10 px-2.5 py-1 rounded-lg">
                    {selectedHousehold.familyInviteCode || 'NOT SET'}
                  </code>
                  <div className="flex items-center gap-1">
                    {selectedHousehold.familyInviteCode && (
                      <button
                        type="button"
                        onClick={() => copyText(selectedHousehold.familyInviteCode)}
                        className="h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                      >
                        {copiedCode === selectedHousehold.familyInviteCode ? (
                          <Check className="w-3 h-3 text-emerald-600" />
                        ) : (
                          <Copy className="w-3 h-3" />
                        )}
                        Copy
                      </button>
                    )}
                    <button
                      type="button"
                      disabled={actionBusy}
                      onClick={() => handleResetInviteCode(String(selectedHousehold._id))}
                      className="h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
                    >
                      <RefreshCw className="w-3 h-3" />
                      Reset
                    </button>
                  </div>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">Shared Family Link</span>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={() =>
                      handleToggleFamilyLinkLock(
                        String(selectedHousehold._id),
                        !Boolean(selectedHousehold.familyLinkLocked)
                      )
                    }
                    className={`h-7 px-2.5 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer ${
                      selectedHousehold.familyLinkLocked
                        ? 'bg-amber-100 dark:bg-amber-500/20 text-amber-800 dark:text-amber-300'
                        : 'border border-slate-200/85 dark:border-white/10 bg-white dark:bg-white/[0.06] text-slate-700 dark:text-zinc-200'
                    }`}
                  >
                    {selectedHousehold.familyLinkLocked ? (
                      <>
                        <Lock className="w-3 h-3" />
                        <span>Locked (Unlock)</span>
                      </>
                    ) : (
                      <>
                        <Unlock className="w-3 h-3" />
                        <span>Open (Lock Link)</span>
                      </>
                    )}
                  </button>
                </div>
                <div className="flex items-center justify-between pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08]">
                  <span className="text-[11px] text-slate-500 dark:text-zinc-400">Max Household Cap</span>
                  <div className="flex items-center gap-1">
                    {[4, 6, 10, 15].map((cap) => (
                      <button
                        key={cap}
                        type="button"
                        disabled={actionBusy}
                        onClick={() => handleUpdateCap(String(selectedHousehold._id), cap)}
                        className={`px-2 py-0.5 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer ${
                          (selectedHousehold.maxMembersCap || 6) === cap
                            ? 'bg-teal-700 text-white'
                            : 'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200'
                        }`}
                      >
                        {cap}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {/* Manual Household RSVP & Billable WhatsApp Recipients (Max 8) */}
              {(() => {
                const membersArr = selectedHousehold.members || [];
                const uniquePhones = new Set<string>();
                let selectedWaCount = 0;
                const selectedPhones = new Set<string>();
                for (let idx = 0; idx < membersArr.length; idx++) {
                  const m = membersArr[idx];
                  const isHead = m.isPrimary === true || idx === 0;
                  const ph = String(m.phoneE164 || (isHead ? selectedHousehold.primaryPhoneE164 || '' : '')).trim();
                  if (!ph) continue;
                  uniquePhones.add(ph);
                  const active = selectedHousehold.notifyAllMemberPhones
                    ? true
                    : m.whatsappRecipient === true || (m.whatsappRecipient === undefined && isHead);
                  if (active && !selectedPhones.has(ph) && selectedPhones.size < 8) {
                    selectedPhones.add(ph);
                    selectedWaCount += 1;
                  }
                }
                const allPhonesBillable = Math.min(8, Math.max(uniquePhones.size, selectedHousehold.primaryPhoneE164 ? 1 : 0));
                const activeBillable = Math.max(1, selectedWaCount);
                return (
                  <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                        Manual RSVP Override
                      </span>
                      <span className="text-[10.5px] font-semibold capitalize text-teal-700 dark:text-teal-300">
                        {selectedHousehold.rsvpStatus || 'pending'}
                      </span>
                    </div>
                    {!isReadOnly && (
                      <div className="grid grid-cols-4 gap-1">
                        {(
                          [
                            { value: 'confirmed', label: 'Going' },
                            { value: 'maybe', label: 'Maybe' },
                            { value: 'pending', label: 'Pending' },
                            { value: 'declined', label: 'Declined' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.value}
                            type="button"
                            disabled={actionBusy}
                            onClick={() =>
                              void handlePatchHousehold(
                                String(selectedHousehold._id),
                                { rsvpStatus: opt.value },
                                `Marked ${selectedHousehold.householdName} as ${opt.label}`
                              )
                            }
                            className={`h-7 rounded-lg text-[10.5px] font-semibold cursor-pointer transition ${
                              selectedHousehold.rsvpStatus === opt.value
                                ? 'bg-teal-700 text-white'
                                : 'bg-slate-100 dark:bg-white/[0.07] text-slate-700 dark:text-zinc-200 hover:bg-slate-200/80 dark:hover:bg-white/[0.12]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    )}

                    <div className="pt-2 border-t border-slate-200/60 dark:border-white/[0.08] space-y-1.5">
                      <div className="flex items-center justify-between gap-2">
                        <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1">
                          <MessageSquare className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>WhatsApp Recipients</span>
                        </span>
                        <span className="px-2 py-0.5 rounded-md bg-teal-500/12 text-teal-800 dark:text-teal-300 text-[10.5px] font-semibold tabular-nums">
                          {activeBillable} {activeBillable === 1 ? 'phone' : 'phones'}
                        </span>
                      </div>
                      {!isReadOnly && (
                        <WeddingTahoeToggle
                          compact
                          checked={Boolean(selectedHousehold.notifyAllMemberPhones)}
                          onChange={(checked) =>
                            void handlePatchHousehold(
                              String(selectedHousehold._id),
                              { notifyAllMemberPhones: checked },
                              checked
                                ? `Enabled WhatsApp for all ${allPhonesBillable} phone(s) in family`
                                : 'Switched back to selected WhatsApp recipients'
                            )
                          }
                          label={`Notify all members with phone (max 8) · ${allPhonesBillable} ${
                            allPhonesBillable === 1 ? 'phone' : 'phones'
                          }`}
                          description="Sends individual messages (no WhatsApp group) to chosen phones and syncs them into Contacts"
                        />
                      )}
                    </div>
                  </div>
                );
              })()}

              {/* Family Members Group List */}
              <div className="space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <p className="text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5">
                    <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    Family Members ({(selectedHousehold.members || []).length})
                  </p>
                  {!isReadOnly && (
                    <button
                      type="button"
                      onClick={() => setAddMemberOpen((v) => !v)}
                      className="h-6 px-2 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer"
                    >
                      <Plus className="w-3 h-3" />
                      <span>{addMemberOpen ? 'Close' : 'Add Member'}</span>
                    </button>
                  )}
                </div>

                {addMemberOpen && !isReadOnly && (
                  <form
                    onSubmit={handleAddMemberToHousehold}
                    className="rounded-xl bg-white/90 dark:bg-[#1a1e28] border border-teal-500/30 p-2.5 space-y-2"
                  >
                    <div className="grid grid-cols-3 gap-1.5">
                      <input
                        type="text"
                        required
                        placeholder="Member full name"
                        value={addMemberName}
                        onChange={(e) => setAddMemberName(e.target.value)}
                        className="col-span-2 h-8 rounded-lg bg-slate-50 dark:bg-[#14171f] border border-slate-200/80 dark:border-white/10 px-2 text-[11px]"
                      />
                      <input
                        type="number"
                        min={0}
                        max={120}
                        placeholder="Age"
                        value={addMemberAge}
                        onChange={(e) => setAddMemberAge(e.target.value)}
                        className="h-8 rounded-lg bg-slate-50 dark:bg-[#14171f] border border-slate-200/80 dark:border-white/10 px-2 text-[11px] tabular-nums"
                      />
                    </div>
                    <div className="grid grid-cols-2 gap-1.5">
                      <input
                        type="tel"
                        placeholder="Phone (optional)"
                        value={addMemberPhone}
                        onChange={(e) => setAddMemberPhone(e.target.value)}
                        className="h-8 rounded-lg bg-slate-50 dark:bg-[#14171f] border border-slate-200/80 dark:border-white/10 px-2 text-[11px] tabular-nums"
                      />
                      <SalonSelect
                        aria-label="Member Age Group"
                        value={addMemberAgeGroup}
                        onChange={(e) => setAddMemberAgeGroup(e.target.value as any)}
                        className="h-8 rounded-lg bg-slate-50 dark:bg-[#14171f] border border-slate-200/80 dark:border-white/10 px-2 text-[11px]"
                      >
                        <option value="adult">Adult</option>
                        <option value="child">Child</option>
                        <option value="elder">Elder</option>
                      </SalonSelect>
                    </div>
                    <div className="flex items-center justify-between gap-2">
                      <label className="inline-flex items-center gap-1.5 text-[11px] text-slate-600 dark:text-zinc-300 cursor-pointer">
                        <input
                          type="checkbox"
                          checked={addMemberWa}
                          disabled={!addMemberPhone.trim()}
                          onChange={(e) => setAddMemberWa(e.target.checked)}
                        />
                        <span>Send WhatsApp &amp; sync to Contacts</span>
                      </label>
                      <button
                        type="submit"
                        disabled={actionBusy || !addMemberName.trim()}
                        className="h-7 px-3 rounded-lg bg-teal-700 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                      >
                        Add
                      </button>
                    </div>
                  </form>
                )}

                <div className="space-y-1.5">
                  {(selectedHousehold.members || []).map((m: any, mIdx: number) => {
                    const anyExplicitPrimary = (selectedHousehold.members || []).some(
                      (x: any) => x.isPrimary === true
                    );
                    const isPrimary = m.isPrimary === true || (!anyExplicitPrimary && mIdx === 0);
                    const hasOwnPhone = Boolean(
                      m.phoneE164 &&
                        (isPrimary ||
                          m.phoneE164 !== selectedHousehold.primaryPhoneE164 ||
                          Boolean(m.claimedAt))
                    );
                    const hasIdDoc = Boolean(m.idDocKey || m.hasIdDoc);
                    const memberRsvps = Array.isArray(m.ceremonyRsvps) ? m.ceremonyRsvps : [];
                    const currentMemberRsvp: 'attending' | 'maybe' | 'declined' | 'pending' =
                      memberRsvps.some((r: any) => r.status === 'attending')
                        ? 'attending'
                        : memberRsvps.some((r: any) => r.status === 'maybe')
                        ? 'maybe'
                        : memberRsvps.length > 0 && memberRsvps.every((r: any) => r.status === 'declined')
                        ? 'declined'
                        : 'pending';
                    const isWaRecipient = Boolean(
                      selectedHousehold.notifyAllMemberPhones
                        ? m.phoneE164 || isPrimary
                        : m.whatsappRecipient ?? isPrimary
                    );
                    const memberTickets = (selectedHousehold.ticketAttachments || []).filter((t: any) =>
                      (t.appliesToMemberIds || []).map(String).includes(String(m._id))
                    );
                    return (
                      <div
                        key={String(m._id || m.fullName)}
                        className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-2.5 text-xs space-y-1.5"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words">
                            {m.fullName}
                            {m.age !== undefined ? (
                              <span className="ml-1 font-normal text-slate-500 dark:text-zinc-400 tabular-nums">
                                ({m.age} yrs)
                              </span>
                            ) : null}
                          </span>
                          <div className="flex items-center gap-1 shrink-0">
                            <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300">
                              {m.ageGroup || 'adult'}
                            </span>
                            {!isReadOnly && !isPrimary && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                title="Remove member"
                                onClick={() =>
                                  void handlePatchHousehold(
                                    String(selectedHousehold._id),
                                    { members: [{ _id: m._id, _delete: true }] },
                                    `Removed ${m.fullName}`
                                  )
                                }
                                className="w-5 h-5 rounded hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>

                        <div className="flex flex-wrap items-center justify-between gap-1.5 text-[11px]">
                          <span
                            className={
                              isPrimary
                                ? 'font-semibold text-teal-700 dark:text-teal-300'
                                : hasOwnPhone
                                ? 'font-medium text-emerald-700 dark:text-emerald-300 tabular-nums'
                                : 'text-slate-500 dark:text-zinc-400'
                            }
                          >
                            {isPrimary
                              ? `Family Head · ${m.phoneE164 || selectedHousehold.primaryPhoneE164}`
                              : hasOwnPhone
                              ? m.phoneE164
                              : 'No personal phone'}
                          </span>
                          <div className="flex items-center gap-1.5">
                            {!isReadOnly && (m.phoneE164 || isPrimary) && !selectedHousehold.notifyAllMemberPhones && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() =>
                                  void handlePatchHousehold(
                                    String(selectedHousehold._id),
                                    { members: [{ _id: m._id, whatsappRecipient: !isWaRecipient }] },
                                    !isWaRecipient
                                      ? `Enabled WhatsApp for ${m.fullName}`
                                      : `Disabled WhatsApp for ${m.fullName}`
                                  )
                                }
                                className={`h-5 px-1.5 rounded text-[10px] font-semibold cursor-pointer ${
                                  isWaRecipient
                                    ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                                    : 'bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400'
                                }`}
                              >
                                {isWaRecipient ? 'WA ✓' : 'WA Off'}
                              </button>
                            )}
                            {hasIdDoc ? (
                              <span className="inline-flex items-center gap-0.5 text-[10.5px] font-semibold text-teal-700 dark:text-teal-300">
                                <ShieldCheck className="w-3 h-3" />
                                Guest ID Proof
                              </span>
                            ) : !isReadOnly ? (
                              <label className="h-5 px-1.5 rounded bg-slate-100 dark:bg-white/10 text-[10px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer">
                                <FileUp className="w-2.5 h-2.5" />
                                <span>{idUploadingMemberId === String(m._id) ? 'Uploading...' : 'Guest ID Proof'}</span>
                                <input
                                  type="file"
                                  accept="image/*,application/pdf"
                                  className="sr-only"
                                  onChange={(e) => {
                                    const f = e.target.files?.[0];
                                    e.target.value = '';
                                    if (f) void handleUploadMemberIdProof(String(m._id), f);
                                  }}
                                />
                              </label>
                            ) : null}
                            {!isPrimary && hasOwnPhone && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={(e) =>
                                  setUnlinkConfirmTarget({
                                    householdId: String(selectedHousehold._id),
                                    memberId: String(m._id),
                                    memberName: m.fullName,
                                    anchorEl: e.currentTarget,
                                  })
                                }
                                className="h-5 px-1.5 rounded border border-rose-200 dark:border-rose-500/30 text-[10px] font-semibold text-rose-700 dark:text-rose-300 inline-flex items-center gap-0.5 cursor-pointer"
                              >
                                <Link2Off className="w-2.5 h-2.5" />
                                <span>Unlink</span>
                              </button>
                            )}
                          </div>
                        </div>

                        {/* Per-Member Manual RSVP Toggle */}
                        {!isReadOnly && (
                          <div className="flex items-center gap-1 pt-0.5">
                            {(
                              [
                                { value: 'attending', label: 'Going' },
                                { value: 'maybe', label: 'Maybe' },
                                { value: 'pending', label: 'Pending' },
                                { value: 'declined', label: 'No' },
                              ] as const
                            ).map((st) => (
                              <button
                                key={st.value}
                                type="button"
                                disabled={actionBusy}
                                onClick={() =>
                                  void handlePatchHousehold(
                                    String(selectedHousehold._id),
                                    { members: [{ _id: m._id, rsvpStatus: st.value }] },
                                    `Marked ${m.fullName} as ${st.label}`
                                  )
                                }
                                className={`h-5 px-2 rounded text-[10px] font-semibold cursor-pointer ${
                                  currentMemberRsvp === st.value
                                    ? 'bg-teal-700 text-white'
                                    : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300'
                                }`}
                              >
                                {st.label}
                              </button>
                            ))}
                          </div>
                        )}

                        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                          Diet: {(m.dietaryTags || ['Vegetarian']).join(', ')}
                          {memberTickets.length > 0
                            ? ` · ${memberTickets.length} ticket${memberTickets.length === 1 ? '' : 's'}`
                            : ''}
                          {m.joinSource === 'invite_code'
                            ? ' · Joined via Family Code'
                            : m.joinSource === 'slot_claim'
                            ? ' · Claimed via Shared Link'
                            : ''}
                        </p>
                        {(m.travelLegs || []).length > 0 && (
                          <p className="text-[11px] text-teal-700 dark:text-teal-300 tabular-nums">
                            Arrival: {m.travelLegs[0].carrierCode || m.travelLegs[0].mode} (
                            {m.travelLegs[0].pickupStatus || 'pending'})
                          </p>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Flight & Train Ticket Attachments (1 Shared Family PDF or Separate Per-Member PDFs) */}
              <div className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5">
                    <Paperclip className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>Travel Tickets ({(selectedHousehold.ticketAttachments || []).length})</span>
                  </span>
                </div>

                {(selectedHousehold.ticketAttachments || []).length > 0 && (
                  <div className="space-y-1.5">
                    {(selectedHousehold.ticketAttachments || []).map((t: any) => {
                      const coveredNames = (selectedHousehold.members || [])
                        .filter((m: any) => (t.appliesToMemberIds || []).map(String).includes(String(m._id)))
                        .map((m: any) => m.fullName);
                      return (
                        <div
                          key={String(t._id)}
                          className="rounded-lg bg-slate-50 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 px-2.5 py-1.5 flex items-center justify-between gap-2 text-[11px]"
                        >
                          <div className="min-w-0">
                            <p className="font-semibold text-slate-800 dark:text-zinc-100 truncate">
                              {t.fileName}
                            </p>
                            <p className="text-[10px] text-slate-500 dark:text-zinc-400 capitalize">
                              {String(t.direction || 'arrival').replace('_', ' ')} ·{' '}
                              {coveredNames.length === (selectedHousehold.members || []).length
                                ? 'Whole Family'
                                : coveredNames.join(', ') || 'Family'}
                            </p>
                          </div>
                          <div className="flex items-center gap-1 shrink-0">
                            <button
                              type="button"
                              onClick={() => void handleOpenTicketFile(String(t._id))}
                              className="h-6 px-2 rounded bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-[10px] font-semibold text-teal-700 dark:text-teal-300 cursor-pointer"
                            >
                              View
                            </button>
                            {!isReadOnly && (
                              <button
                                type="button"
                                disabled={actionBusy}
                                onClick={() => void handleDeleteTicketFile(String(t._id))}
                                className="w-6 h-6 rounded hover:bg-rose-100 dark:hover:bg-rose-500/20 text-rose-600 dark:text-rose-400 inline-flex items-center justify-center cursor-pointer"
                              >
                                <Trash2 className="w-3 h-3" />
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {!isReadOnly && (
                  <div className="space-y-1.5 pt-1 border-t border-slate-200/60 dark:border-white/[0.08]">
                    <div className="flex flex-wrap items-center gap-1">
                      {(
                        [
                          { value: 'arrival', label: 'Arrival' },
                          { value: 'departure', label: 'Departure' },
                          { value: 'round_trip', label: 'Round Trip' },
                        ] as const
                      ).map((dir) => (
                        <button
                          key={dir.value}
                          type="button"
                          onClick={() => setTicketDirection(dir.value)}
                          className={`h-6 px-2 rounded-md text-[10px] font-semibold cursor-pointer ${
                            ticketDirection === dir.value
                              ? 'bg-teal-700 text-white'
                              : 'bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300'
                          }`}
                        >
                          {dir.label}
                        </button>
                      ))}
                    </div>
                    <div className="flex flex-wrap gap-1">
                      {(selectedHousehold.members || []).map((m: any) => {
                        const mid = String(m._id);
                        const active = ticketMemberIds.includes(mid);
                        return (
                          <button
                            key={mid}
                            type="button"
                            onClick={() =>
                              setTicketMemberIds((prev) =>
                                prev.includes(mid) ? prev.filter((x) => x !== mid) : [...prev, mid]
                              )
                            }
                            className={`h-6 px-2 rounded-md text-[10px] font-semibold border cursor-pointer ${
                              active
                                ? 'bg-teal-500/15 border-teal-500/40 text-teal-800 dark:text-teal-200'
                                : 'bg-white dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-500 dark:text-zinc-400'
                            }`}
                          >
                            {active ? '✓ ' : ''}
                            {m.fullName}
                          </button>
                        );
                      })}
                    </div>
                    <label className="w-full h-8 rounded-lg border border-dashed border-teal-500/45 bg-teal-50/50 dark:bg-teal-950/20 text-teal-800 dark:text-teal-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer">
                      <FileUp className="w-3.5 h-3.5" />
                      <span>{ticketUploading ? 'Uploading Ticket...' : 'Upload Ticket PDF / Photo'}</span>
                      <input
                        type="file"
                        accept="application/pdf,image/*"
                        disabled={ticketUploading}
                        className="sr-only"
                        onChange={(e) => {
                          const f = e.target.files?.[0];
                          e.target.value = '';
                          if (f) void handleUploadTicketFile(f);
                        }}
                      />
                    </label>
                  </div>
                )}
              </div>

              {/* Direct Guest Portal Link */}
              {selectedHousehold.accessToken && (
                <div className="mt-auto space-y-1.5">
                  <a
                    href={buildWeddingHref(
                      host,
                      wedding.subdomainSlug,
                      `g/${encodeURIComponent(selectedHousehold.accessToken)}`
                    )}
                    target="_blank"
                    rel="noreferrer"
                    className="w-full h-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition"
                  >
                    <ExternalLink className="w-3.5 h-3.5" />
                    Preview Household Guest Link
                  </a>
                  <button
                    type="button"
                    disabled={actionBusy}
                    onClick={(e) =>
                      setDeleteConfirmTarget({
                        householdId: String(selectedHousehold._id),
                        householdName: String(selectedHousehold.householdName || 'this household'),
                        anchorEl: e.currentTarget,
                      })
                    }
                    className="w-full h-8 rounded-xl border border-rose-200 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100/80 dark:hover:bg-rose-950/45 text-rose-700 dark:text-rose-300 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    Remove Household from Guest List
                  </button>
                  {wedding.isDemo && (
                    <p className="text-[10.5px] leading-snug text-slate-500 dark:text-zinc-400">
                      Demo Sandbox preview works inside this Planner session. Create a Live Wedding (+ New Wedding) to test public Incognito &amp; mobile OTP links.
                    </p>
                  )}
                </div>
              )}
            </div>
          )}
        </SalonSplitInspector>
      </div>

      <TahoeConfirmPopover
        open={Boolean(deleteConfirmTarget)}
        anchorEl={deleteConfirmTarget?.anchorEl || null}
        title="Remove Household"
        description={
          deleteConfirmTarget
            ? `Permanently remove "${deleteConfirmTarget.householdName}" from this wedding? Any assigned hotel rooms will become available again and active guest sessions will be signed out.`
            : ''
        }
        confirmLabel="Remove Household"
        tone="danger"
        isBusy={actionBusy}
        onConfirm={async () => {
          if (!deleteConfirmTarget) return;
          setActionBusy(true);
          try {
            await weddingApiFetch(
              `/planner/weddings/${encodeURIComponent(wedding._id)}/households/${encodeURIComponent(
                deleteConfirmTarget.householdId
              )}`,
              { method: 'DELETE' }
            );
            setStatusMsg(`Removed "${deleteConfirmTarget.householdName}" from guest list.`);
            setDeleteConfirmTarget(null);
            closeDrawer();
            await onRefresh();
          } catch (err: any) {
            setStatusMsg(err?.message || 'Unable to remove household');
          } finally {
            setActionBusy(false);
          }
        }}
        onCancel={() => setDeleteConfirmTarget(null)}
      />

      <TahoeConfirmPopover
        open={Boolean(unlinkConfirmTarget)}
        anchorEl={unlinkConfirmTarget?.anchorEl || null}
        title="Unlink Member Phone"
        description={
          unlinkConfirmTarget
            ? `Unlink ${unlinkConfirmTarget.memberName}'s phone number and immediately sign out their active guest session(s)? Their slot will become available to claim again.`
            : ''
        }
        confirmLabel="Unlink Phone"
        tone="danger"
        isBusy={actionBusy}
        onConfirm={handleConfirmUnlinkMember}
        onCancel={() => setUnlinkConfirmTarget(null)}
      />
    </div>
  );
}
