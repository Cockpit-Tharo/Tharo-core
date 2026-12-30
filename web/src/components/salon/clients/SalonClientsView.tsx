'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import { RoleGuard } from '@/components/auth/RoleGuard';
import { SalonSelect } from '../shared/SalonSelect';
import {
  buildSalonCacheKey,
  getSalonCached,
  invalidateSalonCache,
  setSalonCached,
} from '../shared/salonDataCache';
import {
  SALON_BENTO_STATUS_SURFACES,
  SALON_STATUS_BADGE_BASE,
} from '../shared/SalonStatusTheme';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonConfirmDialog } from '../shared/SalonConfirmPopover';
import { SalonPhoneInline, SalonEmailInline, formatSalonPhone } from '../shared/salonPhone';
import { SalonDrilldownPayload } from '../shared/salonDrilldown';
import { SalonDrilldownFilterPill } from '../shared/SalonDrilldownFilterPill';
import { TAHOE_GLASS_MENU_SURFACE } from '@/components/shared/ToolbarCompactContext';
import {
  SALON_MOBILE_CARD_GRID_CLASS,
  SALON_STANDARD_GRID_BREAKPOINTS,
  SALON_STANDARD_GRID_COLS_CLASS,
  SalonAdaptiveFilterDrawer,
  SalonEmptyState,
  SalonFilterDisclosureSection,
  SalonFilterSortSection,
  SalonFiltersToggleButton,
  SalonListPagination,
  SalonToolbarBar,
  SalonToolbarOverflowMenu,
  SalonToolbarPrimaryButton,
  SalonToolbarSearch,
  paginateSalonItems,
  useSalonDynamicPageSize,
  useSalonFilterController,
} from '../shared/SalonToolbarPrimitives';
import {
  SalonAtlasFilterSection,
  SalonSemanticAtlas,
  SalonZoomCanvas,
  appendAtlasViewOption,
  useSalonAnchorPage,
  useSalonAtlasReturnPulse,
  useSalonGridZoomGesture,
  useSalonScrollSelectedIntoView,
} from '../shared/SalonSemanticAtlas';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { SalonSegmentedControl } from '../shared/SalonSegmentedControl';
import { SalonMobileListContainer, SalonMobileListRow } from '../shared/SalonMobileListRow';
import {
  SALON_MINT_BOOK_BTN_CLASS,
  SALON_TABLE_ACTION_GROUP_CLASS,
  SALON_TRANSLUCENT_ACTION_BTN_CLASS,
  SalonInspectorKvRow,
  SalonInspectorOverviewCard,
  SalonViewActionButton,
  getSalonTableIconBtnClass,
} from '../shared/SalonInspectorPrimitives';
import { SalonKpiCard, SalonKpiStrip } from '../shared/SalonKpiStrip';
import {
  MicroCapsuleBars,
  MicroGradientRing,
  MicroProportionalTrack,
  MicroStepDots
} from '@/components/widgets/SalonBentoCharts';
import { SalonPagedForm } from '../shared/SalonPagedForm';
import { AnimatePresence, motion, MotionConfig } from 'framer-motion';
import { Tenant } from '@/types';
import { SalonClient, SalonClientGalleryItem, SalonClientTreatment, SalonStaff } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { sanitizeHref } from '@/lib/sanitizeUrl';
import { SALON_STYLISTS } from '@/components/salon/schedule/SalonScheduleView';
import {
  AlertCircle,
  ArrowDown,
  ArrowLeft,
  ArrowUp,
  ArrowUpDown,
  CalendarPlus,
  Camera,
  CheckCircle2,
  ChevronLeft,
  ChevronRight,
  Edit2,
  History,
  Image as ImageIcon,
  LayoutGrid,
  List,
  MessageSquare,
  MoreVertical,
  PanelLeftClose,
  Plus,
  RotateCw,
  ShieldAlert,
  Sparkles,
  Trash2,
  Upload,
  Users,
  Wallet,
  X,
} from 'lucide-react';

interface SalonClientsViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  showKpiWidgets?: boolean;
  onNavigateToChats?: (phone?: string, clientName?: string) => void;
  onNavigateToSchedule?: (client?: { id?: string; name: string; phone: string }) => void;
  drilldown?: SalonDrilldownPayload<'clients'> | null;
  onConsumeDrilldown?: () => void;
  onBack?: () => void;
}

type ViewMode = 'grid' | 'list' | 'atlas';
type PanelMode = 'details' | 'form' | null;
type SortField = 'lastVisit' | 'totalSpent' | 'totalVisits' | 'loyaltyPoints' | 'name' | 'alerts';
type SortDirection = 'asc' | 'desc';

const SEGMENT_FILTERS: Array<'All' | SalonClient['segment']> = [
  'All',
  'VIP',
  'Regular',
  'At-Risk',
  'New',
  'Inactive',
];

const SORT_OPTIONS: Array<{ value: SortField; label: string }> = [
  { value: 'lastVisit', label: 'Recent Visit' },
  { value: 'totalSpent', label: 'Lifetime Spend' },
  { value: 'totalVisits', label: 'Total Visits' },
  { value: 'loyaltyPoints', label: 'Loyalty Points' },
  { value: 'name', label: 'Name' },
  { value: 'alerts', label: 'Allergy Alerts First' },
];

function getTodayIsoLocal(): string {
  const now = new Date();
  return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, '0')}-${String(
    now.getDate()
  ).padStart(2, '0')}`;
}

function parseIsoDob(dob?: string): { year: number; month: number; day: number } | null {
  if (!dob) return null;
  const trimmed = dob.trim();
  const match = /^(\d{4})-(\d{2})-(\d{2})/.exec(trimmed);
  if (!match) return null;
  const year = Number(match[1]);
  const month = Number(match[2]);
  const day = Number(match[3]);
  if (!year || month < 1 || month > 12 || day < 1 || day > 31) return null;
  return { year, month, day };
}

function calculateAgeFromDob(dob?: string | null): number | null {
  if (!dob) return null;
  const parsed = parseIsoDob(dob);
  if (!parsed) return null;
  const today = new Date();
  let age = today.getFullYear() - parsed.year;
  const mDiff = today.getMonth() + 1 - parsed.month;
  if (mDiff < 0 || (mDiff === 0 && today.getDate() < parsed.day)) {
    age -= 1;
  }
  if (age < 0 || age > 130) return null;
  return age;
}

function formatDobDisplay(dob?: string): string {
  const parsed = parseIsoDob(dob);
  if (!parsed) return '—';
  return `${parsed.day}/${parsed.month}/${parsed.year}`;
}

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

function formatClientGenderLabel(gender?: SalonClient['gender']): string | null {
  if (gender === 'female') return 'Female';
  if (gender === 'male') return 'Male';
  if (gender === 'other') return 'Other';
  return null;
}

function getActiveClientPackageCount(client: SalonClient): number {
  return (client.packages || []).filter((p) => p.isActive && p.remainingSessions > 0).length;
}

const CLIENT_DRAWER_CARD_CLS =
  'rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3.5';

function getClientTierNameClass(tier?: SalonClient['membershipTier']): string | null {
  if (tier === 'Gold') {
    return 'inline-block px-1.5 py-0.5 rounded-md bg-[linear-gradient(110deg,#f5df7b_0%,#fbf0a8_32%,#dfb142_68%,#f2d06b_100%)] text-[#1f1909] shadow-[inset_0_1px_0_rgba(255,255,255,0.72)] dark:bg-[linear-gradient(110deg,#edd15d_0%,#f8e38a_35%,#c9982c_70%,#e6bf4d_100%)] dark:text-[#171204]';
  }
  if (tier === 'Silver') {
    return 'inline-block px-1.5 py-0.5 rounded-md bg-[linear-gradient(90deg,#c5cbd3_0%,#f1f4f7_30%,#9ea6b2_56%,#eaeef2_82%,#bfc6cf_100%)] text-slate-900 shadow-[inset_0_1px_0_rgba(255,255,255,0.78)] dark:bg-[linear-gradient(90deg,#9da5b1_0%,#e2e6ec_30%,#7d8591_56%,#cfd5de_82%,#9da5b1_100%)] dark:text-slate-950';
  }
  if (tier === 'Platinum') {
    return 'inline-block px-1.5 py-0.5 rounded-md bg-[linear-gradient(110deg,#1e293b_0%,#475569_36%,#0f172a_70%,#334155_100%)] text-white shadow-[inset_0_1px_0_rgba(255,255,255,0.28)] dark:bg-[linear-gradient(110deg,#334155_0%,#64748b_36%,#1e293b_70%,#475569_100%)] dark:text-white dark:ring-1 dark:ring-white/25';
  }
  return null;
}

function renderClientTierName(
  client: SalonClient,
  variant: 'card' | 'table' | 'drawer' = 'card'
): React.ReactNode {
  const tierCls = getClientTierNameClass(client.membershipTier);
  const baseTextCls =
    variant === 'drawer'
      ? 'text-[15px] font-bold tracking-tight leading-snug'
      : variant === 'table'
      ? 'text-[12.5px] font-semibold leading-snug'
      : 'text-[13px] font-semibold leading-snug';
  const titleAttr =
    client.membershipTier && client.membershipTier !== 'None'
      ? `${client.membershipTier} Membership Tier`
      : undefined;

  if (!tierCls) {
    return (
      <span className={`${baseTextCls} text-slate-900 dark:text-white whitespace-normal break-words`}>
        {client.name}
      </span>
    );
  }

  return (
    <span
      title={titleAttr}
      className={`${baseTextCls} ${tierCls} whitespace-normal break-words align-baseline`}
    >
      {client.name}
    </span>
  );
}

function renderClientAllergyAlert(
  client: SalonClient,
  variant: 'card' | 'table' = 'card'
): React.ReactNode {
  const alertText = client.patchTestAlert?.trim();
  if (!alertText) return null;

  if (variant === 'table') {
    return (
      <div
        title={alertText}
        className="inline-flex items-start gap-1 text-[10.5px] text-amber-800 dark:text-amber-300 font-medium whitespace-normal break-words leading-snug text-left"
      >
        <ShieldAlert className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
        <span>{alertText}</span>
      </div>
    );
  }

  return (
    <div
      className="pl-2 border-l-2 border-amber-500/85 text-[10.5px] text-slate-700 dark:text-zinc-300 flex items-start gap-1.5 whitespace-normal break-words leading-snug mt-0.5"
      title={alertText}
    >
      <ShieldAlert className="w-3 h-3 text-amber-600 dark:text-amber-400 shrink-0 mt-0.5" />
      <span className="whitespace-normal break-words">
        <span className="font-semibold text-slate-800 dark:text-zinc-200">Allergy: </span>
        {alertText}
      </span>
    </div>
  );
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
  showKpiWidgets = true,
  onNavigateToChats,
  onNavigateToSchedule,
  drilldown,
  onConsumeDrilldown,
  onBack,
}) => {
  const tenantCacheId = tenant?.id || tenant?.slug;
  const clientsCacheKey = buildSalonCacheKey(tenantCacheId, '/api/salon/clients');
  const [clients, setClients] = useState<SalonClient[]>(() =>
    getSalonCached<SalonClient[]>(clientsCacheKey) || []
  );
  const [activeDrilldownLabel, setActiveDrilldownLabel] = useState<string | null>(null);
  const [selectedSegment, setSelectedSegment] = useState<string>('All');
  const [currentPage, setCurrentPage] = useState<number>(1);
  const [searchQuery, setSearchQuery] = useState<string>('');
  const [debouncedSearchQuery, setDebouncedSearchQuery] = useState<string>('');
  const [viewMode, setViewMode] = useState<ViewMode>('list');

  useEffect(() => {
    const delay = searchQuery.trim() === '' ? 0 : 180;
    const timer = window.setTimeout(() => {
      setDebouncedSearchQuery(searchQuery.trim() === '' ? '' : searchQuery);
    }, delay);
    return () => window.clearTimeout(timer);
  }, [searchQuery]);
  const [sortField, setSortField] = useState<SortField>('lastVisit');
  const [sortDirection, setSortDirection] = useState<SortDirection>('desc');
  const [isLoading, setIsLoading] = useState<boolean>(false);
  const [isSaving, setIsSaving] = useState<boolean>(false);

  // Unified single inspector / sheet state (never stacked)
  const [panelMode, setPanelMode] = useState<PanelMode>(null);
  const [detailsPage, setDetailsPage] = useState<'overview' | 'history' | 'gallery'>('overview');
  const [selectedClient, setSelectedClient] = useState<SalonClient | null>(null);
  const [editingClient, setEditingClient] = useState<SalonClient | null>(null);
  const [deleteConfirmClient, setDeleteConfirmClient] = useState<SalonClient | null>(null);
  const [deleteConfirmAnchorRect, setDeleteConfirmAnchorRect] = useState<DOMRect | null>(null);
  const [isHeaderMenuOpen, setIsHeaderMenuOpen] = useState<boolean>(false);
  const [headerMenuCoords, setHeaderMenuCoords] = useState<{ top: number; left: number; isDark: boolean } | null>(null);
  const headerMenuBtnRef = useRef<HTMLButtonElement | null>(null);
  const headerMenuPopoverRef = useRef<HTMLDivElement | null>(null);

  // Read-only paginated Treatment History state
  const [clientHistoryItems, setClientHistoryItems] = useState<SalonClientTreatment[]>([]);
  const [isLoadingHistory, setIsLoadingHistory] = useState<boolean>(false);
  const [historyPage, setHistoryPage] = useState<number>(1);
  const [historyPageSize, setHistoryPageSize] = useState<number>(4);
  const historyBodyRef = useRef<HTMLDivElement | null>(null);

  // Client 360 Photo Vault (GET/POST /api/salon/clients/:id/gallery) state
  const [galleryItems, setGalleryItems] = useState<SalonClientGalleryItem[]>([]);
  const [isLoadingGallery, setIsLoadingGallery] = useState<boolean>(false);
  const [isUploadingPhoto, setIsUploadingPhoto] = useState<boolean>(false);
  const [galleryFilter, setGalleryFilter] = useState<'all' | 'before' | 'after' | 'reference'>('all');
  const [photoFile, setPhotoFile] = useState<File | null>(null);
  const [photoCategory, setPhotoCategory] = useState<'before' | 'after' | 'reference' | 'other'>('after');
  const [photoCaption, setPhotoCaption] = useState<string>('');
  const [galleryError, setGalleryError] = useState<string | null>(null);
  const [lightboxPhoto, setLightboxPhoto] = useState<SalonClientGalleryItem | null>(null);
  const galleryFileInputRef = useRef<HTMLInputElement | null>(null);

  // Inline Wallet Top-Up / Deduct state (POST /api/salon/clients/:id/wallet-adjust)
  const [walletAdjustOpen, setWalletAdjustOpen] = useState<boolean>(false);
  const [walletAdjustType, setWalletAdjustType] = useState<'credit' | 'debit'>('credit');
  const [walletAdjustAmount, setWalletAdjustAmount] = useState<string>('500');
  const [walletAdjustReason, setWalletAdjustReason] = useState<string>('');
  const [isAdjustingWallet, setIsAdjustingWallet] = useState<boolean>(false);
  const [walletAdjustError, setWalletAdjustError] = useState<string | null>(null);

  const [formError, setFormError] = useState<string>('');
  const [liveStylists, setLiveStylists] = useState<string[]>(() => SALON_STYLISTS.map((s) => s.name));
  const [toastMessage, setToastMessage] = useState<{ text: string; isError?: boolean } | null>(null);
  const toastTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const todayIso = useMemo(() => getTodayIsoLocal(), []);

  // Client Add / Edit form state (every field bound cleanly to UI)
  const [formData, setFormData] = useState({
    name: '',
    phone: '',
    email: '',
    gender: 'female' as 'female' | 'male' | 'other',
    dateOfBirth: '',
    anniversaryDate: '',
    referralSource: '',
    segment: 'New' as SalonClient['segment'],
    membershipTier: 'None' as SalonClient['membershipTier'],
    preferredStylist: '',
    colorFormulaNotes: '',
    patchTestAlert: '',
    generalNotes: '',
    tagsInput: '',
  });

  const showToast = (message: string, isError = false) => {
    setToastMessage({ text: message, isError });
    if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    toastTimerRef.current = setTimeout(() => setToastMessage(null), 3200);
  };

  const fetchClients = useCallback(async () => {
    const key = buildSalonCacheKey(tenant?.id || tenant?.slug, '/api/salon/clients');
    const cachedNow = getSalonCached<SalonClient[]>(key);
    if (!cachedNow || cachedNow.length === 0) {
      setIsLoading(true);
    }
    try {
      const res = await apiClient<{ clients: SalonClient[] }>('/api/salon/clients');
      if (res && Array.isArray(res.clients)) {
        setSalonCached(key, res.clients);
        setClients(res.clients);
        setSelectedClient((prev) =>
          prev ? res.clients.find((c) => c._id === prev._id) || prev : null
        );
      }
    } catch (err: unknown) {
      showToast(err instanceof Error ? err.message : 'Could not load client directory', true);
    } finally {
      setIsLoading(false);
    }
  }, [tenant?.id, tenant?.slug]);

  useEffect(() => {
    const loadCatalog = async () => {
      try {
        const stfRes = await apiClient<{ staff?: SalonStaff[] }>('/api/salon/staff');
        if (stfRes?.staff?.length) {
          setSalonCached(buildSalonCacheKey(tenant?.id || tenant?.slug, '/api/salon/staff'), stfRes.staff);
          setLiveStylists(stfRes.staff.filter((st) => st.isActive !== false).map((st) => st.name));
        }
      } catch {
        // Retain current stylist catalog if staff endpoint is temporarily unavailable
      }
    };
    const bootTimer = window.setTimeout(() => {
      void fetchClients();
      void loadCatalog();
    }, 0);
    const onUpdated = () => {
      invalidateSalonCache('/api/salon/clients');
      void fetchClients();
      void loadCatalog();
    };
    window.addEventListener('salon-data-updated', onUpdated);
    return () => {
      window.clearTimeout(bootTimer);
      window.removeEventListener('salon-data-updated', onUpdated);
      if (toastTimerRef.current) clearTimeout(toastTimerRef.current);
    };
  }, [fetchClients]);

  const loadClientHistory = useCallback(async (client: SalonClient) => {
    setClientHistoryItems(client.treatmentHistory || []);
    setHistoryPage(1);
    if (!client._id || client._id.startsWith('cli-')) {
      setIsLoadingHistory(false);
      return;
    }
    setIsLoadingHistory(true);
    try {
      const res = await apiClient<{ success?: boolean; history?: SalonClientTreatment[] }>(
        `/api/salon/clients/${client._id}/history`
      );
      if (res && Array.isArray(res.history)) {
        setClientHistoryItems(res.history);
      }
    } catch {
      // Retain client.treatmentHistory fallback gracefully
    } finally {
      setIsLoadingHistory(false);
    }
  }, []);

  const loadClientGallery = useCallback(async (client: SalonClient) => {
    setGalleryItems([]);
    setGalleryError(null);
    if (!client._id || client._id.startsWith('cli-')) {
      setIsLoadingGallery(false);
      return;
    }
    setIsLoadingGallery(true);
    try {
      const res = await apiClient<{ success?: boolean; items?: SalonClientGalleryItem[] }>(
        `/api/salon/clients/${client._id}/gallery`
      );
      if (res && Array.isArray(res.items)) {
        setGalleryItems(res.items);
      }
    } catch (err: unknown) {
      setGalleryError(err instanceof Error ? err.message : 'Unable to load client gallery.');
    } finally {
      setIsLoadingGallery(false);
    }
  }, []);

  const handleUploadGalleryPhoto = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedClient || !photoFile) {
      setGalleryError('Choose an image file to upload to the vault.');
      return;
    }
    setIsUploadingPhoto(true);
    setGalleryError(null);
    try {
      const body = new FormData();
      body.append('file', photoFile);
      body.append('category', photoCategory);
      if (photoCaption.trim()) body.append('caption', photoCaption.trim());
      const res = await apiClient<{
        success?: boolean;
        item?: SalonClientGalleryItem;
        error?: string;
      }>(`/api/salon/clients/${selectedClient._id}/gallery`, {
        method: 'POST',
        body,
      });
      if (!res?.success || !res.item) {
        throw new Error(res?.error || 'Photo upload failed.');
      }
      setGalleryItems((prev) => [res.item!, ...prev]);
      setPhotoFile(null);
      setPhotoCaption('');
      if (galleryFileInputRef.current) galleryFileInputRef.current.value = '';
      showToast('Photo saved to Client 360 Vault');
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to upload photo.';
      setGalleryError(msg);
      showToast(msg, true);
    } finally {
      setIsUploadingPhoto(false);
    }
  };

  const handleSubmitWalletAdjust = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!selectedClient) return;
    const amt = Math.round(Number(walletAdjustAmount || 0) * 100) / 100;
    if (!Number.isFinite(amt) || amt <= 0) {
      setWalletAdjustError('Enter a valid amount greater than ₹0.');
      return;
    }
    const currentBal = Number(selectedClient.walletBalance || 0);
    if (walletAdjustType === 'debit' && amt > currentBal) {
      setWalletAdjustError(`Insufficient wallet balance (₹${currentBal.toLocaleString('en-IN')} available).`);
      return;
    }
    setIsAdjustingWallet(true);
    setWalletAdjustError(null);
    try {
      const res = await apiClient<{
        success?: boolean;
        walletBalance?: number;
        client?: SalonClient;
        error?: string;
      }>(`/api/salon/clients/${selectedClient._id}/wallet-adjust`, {
        method: 'POST',
        body: JSON.stringify({
          amount: amt,
          type: walletAdjustType,
          reason: walletAdjustReason.trim() || undefined,
        }),
      });
      if (!res?.success) {
        throw new Error(res?.error || 'Wallet adjustment failed.');
      }
      const nextBalance =
        typeof res.walletBalance === 'number'
          ? res.walletBalance
          : walletAdjustType === 'credit'
          ? currentBal + amt
          : Math.max(0, currentBal - amt);
      const updatedClient: SalonClient = res.client
        ? { ...selectedClient, ...res.client, walletBalance: nextBalance }
        : { ...selectedClient, walletBalance: nextBalance };
      setSelectedClient(updatedClient);
      setClients((prev) => prev.map((c) => (c._id === selectedClient._id ? updatedClient : c)));
      setWalletAdjustOpen(false);
      setWalletAdjustReason('');
      showToast(
        `${walletAdjustType === 'credit' ? 'Credited' : 'Deducted'} ₹${amt.toLocaleString('en-IN')} · New balance ₹${nextBalance.toLocaleString('en-IN')}`
      );
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to adjust wallet.';
      setWalletAdjustError(msg);
      showToast(msg, true);
    } finally {
      setIsAdjustingWallet(false);
    }
  };

  // Dynamically size Treatment History pagination to the drawer body height so full-height view needs zero scroll
  useEffect(() => {
    if (panelMode !== 'details' || detailsPage !== 'history') return;
    const recomputeHistoryCapacity = () => {
      const body = historyBodyRef.current;
      const bodyH = body?.clientHeight || 380;
      const cardPitch = 82;
      const nextCount = Math.max(2, Math.min(8, Math.floor((bodyH + 8) / cardPitch)));
      setHistoryPageSize(nextCount);
    };
    const rafId = window.requestAnimationFrame(recomputeHistoryCapacity);
    const ro =
      typeof ResizeObserver !== 'undefined' && historyBodyRef.current
        ? new ResizeObserver(recomputeHistoryCapacity)
        : null;
    if (ro && historyBodyRef.current) ro.observe(historyBodyRef.current);
    window.addEventListener('resize', recomputeHistoryCapacity);
    return () => {
      window.cancelAnimationFrame(rafId);
      ro?.disconnect();
      window.removeEventListener('resize', recomputeHistoryCapacity);
    };
  }, [panelMode, detailsPage, showKpiWidgets]);

  // Dismiss header actions menu on outside click / Escape / scroll
  useEffect(() => {
    if (!isHeaderMenuOpen) return;
    const handlePointerDown = (e: MouseEvent) => {
      const target = e.target as Node | null;
      if (
        headerMenuBtnRef.current?.contains(target) ||
        headerMenuPopoverRef.current?.contains(target)
      ) {
        return;
      }
      setIsHeaderMenuOpen(false);
    };
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsHeaderMenuOpen(false);
      }
    };
    const handleScroll = () => setIsHeaderMenuOpen(false);
    document.addEventListener('mousedown', handlePointerDown, true);
    window.addEventListener('keydown', handleKey, true);
    window.addEventListener('scroll', handleScroll, true);
    return () => {
      document.removeEventListener('mousedown', handlePointerDown, true);
      window.removeEventListener('keydown', handleKey, true);
      window.removeEventListener('scroll', handleScroll, true);
    };
  }, [isHeaderMenuOpen]);

  const toggleHeaderMenu = () => {
    if (isHeaderMenuOpen) {
      setIsHeaderMenuOpen(false);
      return;
    }
    const btn = headerMenuBtnRef.current;
    if (!btn) return;
    const rect = btn.getBoundingClientRect();
    const menuW = 196;
    const left = Math.max(12, Math.min(rect.left, window.innerWidth - menuW - 12));
    const top = Math.min(rect.bottom + 6, window.innerHeight - 140);
    const isDark =
      Boolean(btn.closest('.dark')) || document.documentElement.classList.contains('dark');
    setHeaderMenuCoords({ top, left, isDark });
    setIsHeaderMenuOpen(true);
  };

  const closeInspector = () => {
    setPanelMode(null);
    setDetailsPage('overview');
    setIsHeaderMenuOpen(false);
    setDeleteConfirmClient(null);
    setDeleteConfirmAnchorRect(null);
    setWalletAdjustOpen(false);
    setWalletAdjustError(null);
    setGalleryError(null);
    setLightboxPhoto(null);
    setFormError('');
  };

  // Close active panel on Escape
  useEffect(() => {
    if (!panelMode) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key !== 'Escape') return;
      if (lightboxPhoto) {
        setLightboxPhoto(null);
      } else if (deleteConfirmClient) {
        setDeleteConfirmClient(null);
      } else if (isHeaderMenuOpen) {
        setIsHeaderMenuOpen(false);
      } else if (panelMode === 'details' && (detailsPage === 'history' || detailsPage === 'gallery')) {
        setDetailsPage('overview');
      } else {
        closeInspector();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [panelMode, detailsPage, deleteConfirmClient, isHeaderMenuOpen, lightboxPhoto]);

  const deferredHistoryTimerRef = useRef<number | null>(null);

  useEffect(() => {
    return () => {
      if (deferredHistoryTimerRef.current !== null) {
        window.clearTimeout(deferredHistoryTimerRef.current);
      }
    };
  }, []);

  useEffect(() => {
    if (panelMode === 'details' && detailsPage === 'gallery' && selectedClient) {
      void loadClientGallery(selectedClient);
    }
  }, [panelMode, detailsPage, selectedClient, loadClientGallery]);

  const handleSelectClient = (client: SalonClient) => {
    // Toggle closed when re-clicking the currently inspected client in details mode
    if (panelMode === 'details' && selectedClient?._id === client._id) {
      closeInspector();
      return;
    }
    if (deferredHistoryTimerRef.current !== null) {
      window.clearTimeout(deferredHistoryTimerRef.current);
    }
    setSelectedClient(client);
    setEditingClient(null);
    setDetailsPage('overview');
    setIsHeaderMenuOpen(false);
    setDeleteConfirmClient(null);
    setDeleteConfirmAnchorRect(null);
    setWalletAdjustOpen(false);
    setWalletAdjustError(null);
    setGalleryFilter('all');
    setGalleryItems([]);
    setPhotoFile(null);
    setPhotoCaption('');
    setGalleryError(null);
    setFormError('');
    setClientHistoryItems(client.treatmentHistory || []);
    setHistoryPage(1);
    setPanelMode('details');
    // Defer remote history fetch until the 180ms mobile drawer slide finishes cleanly
    deferredHistoryTimerRef.current = window.setTimeout(() => {
      deferredHistoryTimerRef.current = null;
      void loadClientHistory(client);
    }, 220);
  };

  const handleSelectClientRef = useRef(handleSelectClient);
  const consumeDrilldownRef = useRef(onConsumeDrilldown);

  useEffect(() => {
    handleSelectClientRef.current = handleSelectClient;
    consumeDrilldownRef.current = onConsumeDrilldown;
  });

  useEffect(() => {
    if (!drilldown) return;
    const timer = window.setTimeout(() => {
      if (drilldown.segment) {
        setSelectedSegment(drilldown.segment);
        setCurrentPage(1);
      }
      setActiveDrilldownLabel(drilldown.label || null);
      if (drilldown.openDossier && clients.length > 0) {
        const cleanNameHint = (drilldown.label || '').replace(/^At-Risk\s*·\s*/i, '').trim().toLowerCase();
        const target =
          (drilldown.clientId ? clients.find((c) => c._id === drilldown.clientId) : undefined) ||
          (cleanNameHint ? clients.find((c) => c.name.toLowerCase() === cleanNameHint) : undefined);
        if (target && !(panelMode === 'details' && selectedClient?._id === target._id)) {
          handleSelectClientRef.current(target);
        }
      }
      consumeDrilldownRef.current?.();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [drilldown, clients, panelMode, selectedClient?._id]);

  const handleOpenAdd = () => {
    if (panelMode === 'form' && !editingClient) {
      closeInspector();
      return;
    }
    setEditingClient(null);
    setIsHeaderMenuOpen(false);
    setDeleteConfirmClient(null);
    setDeleteConfirmAnchorRect(null);
    setFormError('');
    setFormData({
      name: '',
      phone: '',
      email: '',
      gender: 'female',
      dateOfBirth: '',
      anniversaryDate: '',
      referralSource: '',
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
    setIsHeaderMenuOpen(false);
    setDeleteConfirmClient(null);
    setDeleteConfirmAnchorRect(null);
    setFormError('');
    const strippedPhone = (client.phone || '')
      .trim()
      .replace(/^\+91[\s-]*/, '')
      .replace(/^91(?=\d{10}$)/, '');
    setFormData({
      name: client.name,
      phone: strippedPhone,
      email: client.email || '',
      gender: client.gender || 'female',
      dateOfBirth: client.dateOfBirth || '',
      anniversaryDate: client.anniversaryDate || '',
      referralSource: client.referralSource || '',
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
    const rawPhone = formData.phone.trim();
    const cleanDob = formData.dateOfBirth.trim();
    const cleanAnniversary = formData.anniversaryDate.trim();
    if (!cleanName) {
      setFormError('Client name is required');
      return;
    }
    if (rawPhone.replace(/\D/g, '').length < 7) {
      setFormError('Enter a valid phone number');
      return;
    }
    const strippedPhone = rawPhone
      .replace(/^\+91[\s-]*/, '')
      .replace(/^91(?=\d{10}$)/, '');
    const cleanPhone = rawPhone.startsWith('+') ? rawPhone : `+91 ${strippedPhone}`;
    if (cleanDob && !/^\d{4}-\d{2}-\d{2}$/.test(cleanDob)) {
      setFormError('Enter a valid date of birth (YYYY-MM-DD)');
      return;
    }
    if (cleanAnniversary && !/^\d{4}-\d{2}-\d{2}$/.test(cleanAnniversary)) {
      setFormError('Enter a valid anniversary date (YYYY-MM-DD)');
      return;
    }

    setFormError('');
    setIsSaving(true);

    const parsedTags = formData.tagsInput
      .split(',')
      .map((t) => t.trim().replace(/^#/, ''))
      .filter(Boolean);

    const trimmedOptional: Record<
      'email' | 'dateOfBirth' | 'anniversaryDate' | 'referralSource' | 'preferredStylist' | 'colorFormulaNotes' | 'patchTestAlert' | 'generalNotes',
      string
    > = {
      email: formData.email.trim(),
      dateOfBirth: cleanDob,
      anniversaryDate: cleanAnniversary,
      referralSource: formData.referralSource.trim(),
      preferredStylist: formData.preferredStylist.trim(),
      colorFormulaNotes: formData.colorFormulaNotes.trim(),
      patchTestAlert: formData.patchTestAlert.trim(),
      generalNotes: formData.generalNotes.trim(),
    };

    const clearFields = editingClient
      ? (Object.keys(trimmedOptional) as Array<keyof typeof trimmedOptional>).filter(
          (field) => Boolean(String(editingClient[field] || '').trim()) && trimmedOptional[field] === ''
        )
      : [];

    const payload: Partial<SalonClient> = {
      name: cleanName,
      phone: cleanPhone,
      email: trimmedOptional.email || undefined,
      gender: formData.gender,
      ...(trimmedOptional.dateOfBirth ? { dateOfBirth: trimmedOptional.dateOfBirth } : {}),
      ...(trimmedOptional.anniversaryDate ? { anniversaryDate: trimmedOptional.anniversaryDate } : {}),
      ...(trimmedOptional.referralSource ? { referralSource: trimmedOptional.referralSource } : {}),
      segment: formData.segment,
      membershipTier: formData.membershipTier,
      preferredStylist: trimmedOptional.preferredStylist || undefined,
      colorFormulaNotes: trimmedOptional.colorFormulaNotes || undefined,
      patchTestAlert: trimmedOptional.patchTestAlert || undefined,
      generalNotes: trimmedOptional.generalNotes || undefined,
      tags: parsedTags,
    };

    try {
      if (editingClient) {
        const updateBody: Record<string, unknown> = {
          ...payload,
          ...(clearFields.length > 0 ? { clearFields } : {}),
        };
        for (const field of clearFields) {
          updateBody[field] = null;
        }
        const res = await apiClient<{ client?: SalonClient }>(
          `/api/salon/clients/${editingClient._id}`,
          {
            method: 'PUT',
            body: JSON.stringify(updateBody),
          }
        );
        const optimisticCleared: Partial<SalonClient> = {};
        for (const field of clearFields) {
          optimisticCleared[field] = undefined;
        }
        const merged: SalonClient = res?.client
          ? { ...editingClient, ...payload, ...optimisticCleared, ...res.client }
          : {
              ...editingClient,
              ...payload,
              ...optimisticCleared,
              updatedAt: new Date().toISOString(),
            };
        setClients((prev) => prev.map((c) => (c._id === editingClient._id ? merged : c)));
        setSelectedClient(merged);
        setEditingClient(null);
        setPanelMode('details');
        showToast(`${cleanName} updated`);
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      } else {
        const res = await apiClient<{ client?: SalonClient }>('/api/salon/clients', {
          method: 'POST',
          body: JSON.stringify(payload),
        });
        if (!res?.client) {
          throw new Error('Server did not return a saved client record.');
        }
        const created = res.client;
        setClients((prev) => [created, ...prev]);
        setSelectedClient(created);
        setPanelMode('details');
        showToast(`${cleanName} added to CRM`);
        window.dispatchEvent(new CustomEvent('salon-data-updated'));
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to save client profile.';
      setFormError(msg);
      showToast(msg, true);
    } finally {
      setIsSaving(false);
    }
  };

  const handleConfirmDeleteClient = async (client: SalonClient) => {
    const prevClients = clients;
    setClients((prev) => prev.filter((c) => c._id !== client._id));
    setSelectedClient(null);
    setEditingClient(null);
    setDeleteConfirmClient(null);
    setIsHeaderMenuOpen(false);
    setDetailsPage('overview');
    setPanelMode(null);

    try {
      await apiClient(`/api/salon/clients/${client._id}`, {
        method: 'DELETE',
      });
      showToast(`${client.name} removed`);
      window.dispatchEvent(new CustomEvent('salon-data-updated'));
    } catch (err: unknown) {
      setClients(prevClients);
      showToast(err instanceof Error ? err.message : `Could not delete ${client.name}`, true);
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

  const handleSelectDrawerSort = (field: SortField) => {
    handleSortColumn(field);
  };

  // Real computed metrics across all clients
  const summaryStats = useMemo(() => {
    const totalClients = clients.length;
    const totalVisitsAll = clients.reduce((sum, c) => sum + (c.totalVisits || 0), 0);
    const totalRevenueAll = clients.reduce((sum, c) => sum + (c.totalSpent || 0), 0);
    const repeatCount = clients.filter((c) => (c.totalVisits || 0) >= 2).length;
    const oneVisitCount = clients.filter((c) => (c.totalVisits || 0) === 1).length;
    const repeatRatePct = totalClients > 0 ? Math.round((repeatCount / totalClients) * 100) : 0;

    const vipClients = clients.filter(
      (c) => c.segment === 'VIP' || c.membershipTier === 'Platinum' || c.membershipTier === 'Gold'
    );
    const vipAndTierCount = vipClients.length;
    const vipSpend = vipClients.reduce((sum, c) => sum + (c.totalSpent || 0), 0);
    const vipSpendSharePct = totalRevenueAll > 0 ? Math.round((vipSpend / totalRevenueAll) * 100) : 0;

    const atRiskClients = clients.filter(
      (c) => c.segment === 'At-Risk' || c.segment === 'Inactive'
    );
    const followUpDueCount = atRiskClients.length;
    const atRiskSpend = atRiskClients.reduce((sum, c) => sum + (c.totalSpent || 0), 0);

    const allergyFlagCount = clients.filter((c) => Boolean(c.patchTestAlert?.trim())).length;
    const totalWalletCredits = clients.reduce((sum, c) => sum + (c.walletBalance || 0), 0);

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
      repeatCount,
      oneVisitCount,
      repeatRatePct,
      vipAndTierCount,
      vipSpend,
      vipSpendSharePct,
      followUpDueCount,
      atRiskSpend,
      allergyFlagCount,
      totalWalletCredits,
      activePackagePasses,
      remainingPackageSessions,
    };
  }, [clients]);

  // Filter + sort clients (debounced search + memoized)
  const visibleClients = useMemo(() => {
    const query = debouncedSearchQuery.trim().toLowerCase();
    const filtered = clients.filter((c) => {
      const matchesSegment =
        selectedSegment === 'All' || c.segment === selectedSegment;

      if (!matchesSegment) return false;
      if (!query) return true;

      return (
        c.name.toLowerCase().includes(query) ||
        c.phone.toLowerCase().includes(query) ||
        (c.email && c.email.toLowerCase().includes(query)) ||
        (c.preferredStylist && c.preferredStylist.toLowerCase().includes(query)) ||
        (c.colorFormulaNotes && c.colorFormulaNotes.toLowerCase().includes(query)) ||
        (c.patchTestAlert && c.patchTestAlert.toLowerCase().includes(query)) ||
        (c.generalNotes && c.generalNotes.toLowerCase().includes(query)) ||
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
  }, [clients, selectedSegment, debouncedSearchQuery, sortField, sortDirection]);

  useEffect(() => {
    const timer = window.setTimeout(() => setCurrentPage(1), 0);
    return () => window.clearTimeout(timer);
  }, [debouncedSearchQuery, selectedSegment, sortField, sortDirection]);

  const segmentCounts = useMemo(() => {
    const counts: Record<string, number> = {
      All: clients.length,
      VIP: 0,
      Regular: 0,
      'At-Risk': 0,
      New: 0,
      Inactive: 0,
    };
    for (const c of clients) {
      if (c.segment) {
        counts[c.segment] = (counts[c.segment] || 0) + 1;
      }
    }
    return counts;
  }, [clients]);

  const clientFormBlocks = useMemo(
    () => [
      {
        id: 'client-name',
        content: (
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
              className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
            />
          </div>
        ),
      },
      {
        id: 'client-contact',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                WhatsApp Phone *
              </label>
              <div className="flex items-stretch w-full min-h-[44px] md:min-h-[34px] rounded-xl bg-white/82 focus-within:bg-white dark:bg-white/[0.06] dark:focus-within:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 focus-within:border-slate-400 overflow-hidden transition-colors">
                <span
                  aria-hidden="true"
                  className="select-none pointer-events-none shrink-0 inline-flex items-center px-2.5 text-base md:text-xs font-semibold text-slate-600 dark:text-zinc-300 bg-slate-100/80 dark:bg-white/[0.06] border-r border-slate-200/80 dark:border-white/10 tabular-nums"
                >
                  +91
                </span>
                <input
                  type="tel"
                  inputMode="tel"
                  autoComplete="tel"
                  required
                  data-salon-phone="true"
                  placeholder="98201 11223"
                  value={formData.phone}
                  onChange={(e) => {
                    const cleaned = e.target.value
                      .replace(/^\+91[\s-]*/, '')
                      .replace(/^91(?=\d{10}$)/, '');
                    setFormData((p) => ({ ...p, phone: cleaned }));
                  }}
                  className="flex-1 min-w-0 px-3 py-1.5 text-base md:text-xs bg-transparent text-slate-900 dark:text-white tabular-nums focus:outline-none"
                />
              </div>
            </div>
            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Email Address
              </label>
              <input
                type="email"
                placeholder="client@example.com"
                value={formData.email}
                onChange={(e) => setFormData((p) => ({ ...p, email: e.target.value }))}
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'client-segment-tier',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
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
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              >
                <option value="New">New</option>
                <option value="Regular">Regular</option>
                <option value="VIP">VIP</option>
                <option value="At-Risk">Follow-Up Due (At-Risk)</option>
                <option value="Inactive">Inactive</option>
              </SalonSelect>
            </div>

            <div className="min-w-0">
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
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              >
                <option value="None">None</option>
                <option value="Silver">Silver</option>
                <option value="Gold">Gold</option>
                <option value="Platinum">Platinum</option>
              </SalonSelect>
            </div>
          </div>
        ),
      },
      {
        id: 'client-gender-dob',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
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
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              >
                <option value="female">Female</option>
                <option value="male">Male</option>
                <option value="other">Other</option>
              </SalonSelect>
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Date of Birth (Optional)
              </label>
              <SalonDatePicker
                value={formData.dateOfBirth}
                onChange={(e) => setFormData((p) => ({ ...p, dateOfBirth: e.target.value }))}
                min="1920-01-01"
                max={todayIso}
                aria-label="Date of Birth"
                placeholder="dd-mm-yyyy"
                className="w-full min-h-[44px] md:min-h-[34px] px-2.5 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'client-anniversary-referral',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Anniversary Date (Optional)
              </label>
              <SalonDatePicker
                value={formData.anniversaryDate}
                onChange={(e) => setFormData((p) => ({ ...p, anniversaryDate: e.target.value }))}
                min="1950-01-01"
                max={todayIso}
                aria-label="Anniversary Date"
                placeholder="dd-mm-yyyy"
                className="w-full min-h-[44px] md:min-h-[34px] px-2.5 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              />
            </div>

            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Referral Source (Optional)
              </label>
              <SalonSelect
                aria-label="Referral Source"
                value={formData.referralSource}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, referralSource: e.target.value }))
                }
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              >
                <option value="">Not specified</option>
                <option value="Walk-in">Walk-in</option>
                <option value="Instagram">Instagram</option>
                <option value="Google Search">Google Search</option>
                <option value="Client Referral">Client Referral</option>
                <option value="WhatsApp">WhatsApp</option>
                <option value="Bridal / Event">Bridal / Event</option>
              </SalonSelect>
            </div>
          </div>
        ),
      },
      {
        id: 'client-stylist-keywords',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
            <div className="min-w-0">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Preferred Stylist
              </label>
              <SalonSelect
                searchable
                searchPlaceholder="No Preference — type stylist name"
                value={formData.preferredStylist}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, preferredStylist: e.target.value }))
                }
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              >
                <option value="">No Preference</option>
                {liveStylists.map((stylistName) => (
                  <option key={stylistName} value={stylistName}>
                    {stylistName}
                  </option>
                ))}
              </SalonSelect>
            </div>

            <div className="flex flex-col justify-end min-w-0">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Profile Keywords
              </label>
              <input
                type="text"
                placeholder="e.g. Keratin Care, VIP"
                value={formData.tagsInput}
                onChange={(e) => setFormData((p) => ({ ...p, tagsInput: e.target.value }))}
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'client-allergy-formula',
        content: (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 items-end">
            <div className="flex flex-col justify-end min-w-0">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Allergy Alert
              </label>
              <input
                type="text"
                placeholder="e.g. Sensitive to ammonia"
                value={formData.patchTestAlert}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, patchTestAlert: e.target.value }))
                }
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              />
            </div>

            <div className="flex flex-col justify-end min-w-0">
              <label className="block text-xs font-medium text-slate-700 dark:text-zinc-300 mb-1">
                Color Formula Notes
              </label>
              <input
                type="text"
                placeholder="e.g. Majirel 7.1 + 20 Vol"
                value={formData.colorFormulaNotes}
                onChange={(e) =>
                  setFormData((p) => ({ ...p, colorFormulaNotes: e.target.value }))
                }
                className="w-full min-h-[44px] md:min-h-[34px] px-3 py-1.5 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400"
              />
            </div>
          </div>
        ),
      },
      {
        id: 'client-general-notes',
        content: (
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
              className="w-full px-3 py-2 text-base md:text-xs rounded-xl bg-white/82 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:border-slate-400 resize-none"
            />
          </div>
        ),
      },
    ],
    [formData, liveStylists, todayIso]
  );

  const isAnyPanelOpen = panelMode !== null;
  const [isSegmentDisclosureOpen, setIsSegmentDisclosureOpen] = useState<boolean>(true);
  const [isSortDisclosureOpen, setIsSortDisclosureOpen] = useState<boolean>(true);
  const [highlightedClientId, triggerClientPulse] = useSalonAtlasReturnPulse();
  const clientsCanvasRef = useRef<HTMLDivElement>(null);
  const filterController = useSalonFilterController(
    'tharo_salon_clients_rail_open',
    false,
    isAnyPanelOpen
  );
  useSalonGridZoomGesture({
    containerRef: clientsCanvasRef,
    isGrid: viewMode === 'grid',
    isAtlas: viewMode === 'atlas',
    onZoomOut: () => setViewMode('atlas'),
    onZoomIn: () => setViewMode('grid'),
  });
  const dynamicPageSize = useSalonDynamicPageSize({
    layoutKey: 'clients',
    viewMode: viewMode === 'list' ? 'table' : 'grid',
    isFilterRailDocked: filterController.isInlineDocked,
    isRightInspectorOpen: filterController.isRightDocked,
    hasKpiRow: showKpiWidgets,
    tableRowHeight: 58,
    gridCardHeight: 204,
    mobileCardHeight: 118,
    rowFillTolerance: 0.75,
    tableFillTolerance: 0.85,
    maxGridCols: 4,
    containerRef: clientsCanvasRef,
    gridBreakpoints: SALON_STANDARD_GRID_BREAKPOINTS,
    deterministicTransition: true,
    rightInspectorSize: 'standard',
  });
  useSalonAnchorPage({
    items: visibleClients,
    getItemId: (c) => c._id,
    activeId: panelMode !== null ? selectedClient?._id : null,
    pageSize: dynamicPageSize,
    currentPage,
    onPageChange: setCurrentPage,
    isActive: viewMode !== 'atlas',
  });
  useSalonScrollSelectedIntoView(
    clientsCanvasRef,
    selectedClient?._id && panelMode !== null ? selectedClient._id : null,
    viewMode === 'grid'
  );

  const { pagedItems: pagedClients, safePage: safeClientPage } = paginateSalonItems(
    visibleClients,
    currentPage,
    dynamicPageSize
  );

  const activeClientFilterCount =
    (selectedSegment !== 'All' ? 1 : 0) +
    (sortField !== 'lastVisit' || sortDirection !== 'desc' ? 1 : 0);

  const handleCloseClientDrawer = () => {
    if (filterController.mode === 'docked') {
      filterController.toggleFilters();
    } else {
      filterController.closeOverlay();
    }
  };

  const handleResetClientFilters = () => {
    setSelectedSegment('All');
    setSortField('lastVisit');
    setSortDirection('desc');
    setSearchQuery('');
    setActiveDrilldownLabel(null);
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) {
      return <ArrowUpDown className="w-3 h-3 text-slate-400 dark:text-zinc-500" />;
    }
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3 h-3 opacity-100" />
    ) : (
      <ArrowDown className="w-3 h-3 opacity-100" />
    );
  };

  /** Equal-width curved action buttons for Client Grid and Mobile Cards. */
  const renderClientCardFooterActions = (
    client: SalonClient,
    variant: 'grid' | 'mobile'
  ) => {
    const actionCount =
      (onNavigateToSchedule ? 1 : 0) + (onNavigateToChats ? 1 : 0);
    if (actionCount === 0) return null;

    const bookBtnClass =
      variant === 'grid'
        ? `tahoe-touch-target relative min-h-[38px] md:min-h-0 md:h-[30px] px-2 rounded-lg text-[11px] md:text-[10.5px] font-semibold inline-flex items-center justify-center whitespace-nowrap cursor-pointer ${SALON_MINT_BOOK_BTN_CLASS}`
        : `tahoe-touch-target relative min-h-[38px] md:min-h-[34px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center whitespace-nowrap cursor-pointer ${SALON_MINT_BOOK_BTN_CLASS}`;
    const btnClass =
      variant === 'grid'
        ? `tahoe-touch-target relative min-h-[38px] md:min-h-0 md:h-[30px] px-2 rounded-lg text-[11px] md:text-[10.5px] font-semibold inline-flex items-center justify-center whitespace-nowrap cursor-pointer ${SALON_TRANSLUCENT_ACTION_BTN_CLASS}`
        : `tahoe-touch-target relative min-h-[38px] md:min-h-[40px] lg:min-h-[34px] px-2 rounded-lg text-[11px] font-semibold inline-flex items-center justify-center whitespace-nowrap cursor-pointer ${SALON_TRANSLUCENT_ACTION_BTN_CLASS}`;

    return (
      <div
        className={`pt-2 md:pt-2.5 border-t ${
          variant === 'grid'
            ? 'border-slate-100 dark:border-white/[0.06]'
            : 'border-slate-100/80 dark:border-white/[0.06]'
        } grid ${actionCount === 2 ? 'grid-cols-2' : 'grid-cols-1'} gap-2 md:gap-2.5`}
        onClick={(e) => e.stopPropagation()}
      >
        {onNavigateToSchedule && (
          <button
            type="button"
            onClick={() =>
              onNavigateToSchedule({
                id: client._id,
                name: client.name,
                phone: client.phone,
              })
            }
            title={`Book visit for ${client.name}`}
            aria-label={`Book visit for ${client.name}`}
            className={bookBtnClass}
          >
            Book
          </button>
        )}
        {onNavigateToChats && (
          <button
            type="button"
            onClick={() => onNavigateToChats(client.phone, client.name)}
            title="WhatsApp Chat"
            aria-label={`Chat with ${client.name}`}
            className={btnClass}
          >
            Chat
          </button>
        )}
      </div>
    );
  };

  const atlasClientItems = useMemo(
    () =>
      visibleClients.map((client, index) => {
        const statusSurface =
          client.segment === 'VIP'
            ? SALON_BENTO_STATUS_SURFACES.sage
            : client.segment === 'At-Risk'
            ? SALON_BENTO_STATUS_SURFACES.cancelled
            : client.segment === 'Inactive'
            ? SALON_BENTO_STATUS_SURFACES.pastelYellow
            : SALON_BENTO_STATUS_SURFACES.slate;
        return {
          id: client._id,
          index,
          title: client.name,
          titleClassName: getClientTierNameClass(client.membershipTier) ?? undefined,
          titleTooltip:
            client.membershipTier && client.membershipTier !== 'None'
              ? `${client.membershipTier} Membership Tier`
              : undefined,
          subtitle: [formatSalonPhone(client.phone, ''), client.preferredStylist]
            .filter(Boolean)
            .join(' · '),
          metric: `₹${Math.round(client.totalSpent || 0).toLocaleString('en-IN')}`,
          statusLabel: getSegmentDisplayLabel(client.segment),
          statusBadgeClass: `${SALON_STATUS_BADGE_BASE} ${statusSurface}`,
          secondaryBadge: `${client.totalVisits || 0} ${
            (client.totalVisits || 0) === 1 ? 'visit' : 'visits'
          }`,
          secondaryBadgeClass: `${SALON_STATUS_BADGE_BASE} ${SALON_BENTO_STATUS_SURFACES.slate}`,
          statusTone: (
            client.segment === 'VIP'
              ? 'teal'
              : client.segment === 'At-Risk'
              ? 'rose'
              : client.segment === 'Inactive'
              ? 'amber'
              : 'neutral'
          ) as 'teal' | 'rose' | 'amber' | 'neutral',
          domainGroup: getSegmentDisplayLabel(client.segment),
          dateValue: client.lastVisit || client.createdAt,
          isSelected: selectedClient?._id === client._id && panelMode !== null,
        };
      }),
    [visibleClients, selectedClient?._id, panelMode]
  );

  // Single unified inspector / sheet body renderer
  const renderInspectorContent = () => {
    if (panelMode === 'form') {
      return (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              {editingClient && (
                <button
                  type="button"
                  onClick={() => {
                    setEditingClient(null);
                    setPanelMode('details');
                  }}
                  title="Back to profile"
                  className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center -ml-1.5 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                >
                  <ArrowLeft className="w-4 h-4" />
                </button>
              )}
              <div className="min-w-0">
                <h2 className="text-sm font-semibold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                  {editingClient ? 'Edit Client Profile' : 'New Client Profile'}
                </h2>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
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
              className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 flex items-center justify-center rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <SalonPagedForm
            blocks={clientFormBlocks}
            resetKey={`client-${editingClient?._id || 'new'}`}
            onSubmit={handleSaveClient}
            onCancel={() => {
              if (editingClient) {
                setEditingClient(null);
                setPanelMode('details');
              } else {
                closeInspector();
              }
            }}
            topBanner={
              formError ? (
                <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 font-medium shadow-[0_1px_2px_rgba(15,23,42,0.03)]">
                  {formError}
                </div>
              ) : undefined
            }
            submitLabel={editingClient ? 'Save Changes' : 'Create Client'}
            submittingLabel="Saving..."
            isSubmitting={isSaving}
            footerClassName="!bg-transparent !border-t-0"
          />
        </div>
      );
    }

    if (panelMode === 'details' && selectedClient) {
      const activePackages = (selectedClient.packages || []).filter(
        (p) => p.isActive && p.remainingSessions > 0
      );
      const clientAge = calculateAgeFromDob(selectedClient.dateOfBirth);
      const totalHistory = clientHistoryItems.length;
      const totalHistoryPages = Math.max(1, Math.ceil(totalHistory / historyPageSize));
      const safeHistoryPage = Math.min(historyPage, totalHistoryPages);
      const startIdx = (safeHistoryPage - 1) * historyPageSize;
      const endIdx = Math.min(startIdx + historyPageSize, totalHistory);
      const pagedHistory = clientHistoryItems.slice(startIdx, endIdx);

      return (
        <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
          {/* Unified Details Header: Tier Gradient Name + Segment + ⋮ Menu + Close X */}
          <div className="shrink-0 px-4 pt-3 pb-1.5 flex items-center justify-between gap-2">
            <div className="min-w-0 flex-1 flex items-center gap-1.5 flex-wrap">
              <h2 className="min-w-0">{renderClientTierName(selectedClient, 'drawer')}</h2>
              <span
                className={`text-[11px] font-semibold shrink-0 ${getSegmentTextClass(
                  selectedClient.segment
                )}`}
              >
                {getSegmentDisplayLabel(selectedClient.segment)}
              </span>
              <button
                ref={headerMenuBtnRef}
                type="button"
                onClick={toggleHeaderMenu}
                aria-label="Client actions"
                aria-haspopup="menu"
                aria-expanded={isHeaderMenuOpen}
                className="tahoe-touch-target relative w-7 h-7 rounded-lg flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-white/70 dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
              >
                <MoreVertical className="w-3.5 h-3.5" />
              </button>
            </div>

            <button
              type="button"
              onClick={closeInspector}
              aria-label="Close dossier"
              className="tahoe-touch-target relative w-9 h-9 md:w-8 md:h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-slate-700 hover:bg-white/70 dark:text-zinc-400 dark:hover:text-zinc-200 dark:hover:bg-white/10 transition shrink-0 cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* 3-Tab Curved Rectangular Segmented Control (Overview | History | Gallery & Formulas) */}
          <div className="px-4 pb-2 shrink-0">
            <SalonSegmentedControl<'overview' | 'history' | 'gallery'>
              layoutId={`client-details-tabs-${selectedClient._id}`}
              ariaLabel="Client dossier sections"
              compact={false}
              shape="rect"
              equalWidth={false}
              className="w-full overflow-x-auto overscroll-x-contain scrollbar-none"
              buttonClassName="flex-1 min-w-fit px-2 text-[11px] min-h-[38px] sm:min-h-0 whitespace-nowrap"
              value={detailsPage}
              onChange={(nextPage) => {
                if (nextPage === 'history') setHistoryPage(1);
                if (nextPage === 'gallery') void loadClientGallery(selectedClient);
                setDetailsPage(nextPage);
              }}
              options={[
                { value: 'overview', label: 'Overview' },
                { value: 'history', label: `History (${totalHistory})` },
                { value: 'gallery', label: 'Gallery & Formulas' },
              ]}
            />
          </div>

          <motion.div
            key={detailsPage}
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: 0.12, ease: [0.22, 1, 0.36, 1] }}
            className="flex-1 min-h-0 flex flex-col overflow-hidden"
          >
            {detailsPage === 'history' ? (
              <>
                {/* Read-Only Paginated Treatment History Feed */}
                <div
                  ref={historyBodyRef}
                  className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 py-1"
                >
                  {isLoadingHistory && totalHistory === 0 ? (
                    <div className={`${CLIENT_DRAWER_CARD_CLS} text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-2`}>
                      <RotateCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                      <span>Loading visit history…</span>
                    </div>
                  ) : totalHistory === 0 ? (
                    <div className={`${CLIENT_DRAWER_CARD_CLS} space-y-1.5`}>
                      <div className="flex items-center gap-2 text-xs font-semibold text-slate-800 dark:text-zinc-200">
                        <History className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-500 shrink-0" />
                        <span>No past visits recorded yet</span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                        Completed appointments and paid salon invoices appear here automatically.
                      </p>
                    </div>
                  ) : (
                    <div className="space-y-2 pb-2">
                      {pagedHistory.map((item, index) => (
                        <div
                          key={`${item.date}-${item.serviceName}-${startIdx + index}`}
                          className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 px-3 py-2.5 space-y-1"
                        >
                          <div className="flex items-start justify-between gap-2 text-xs">
                            <span className="font-semibold text-slate-900 dark:text-white whitespace-normal break-words min-w-0">
                              {item.serviceName}
                            </span>
                            <span className="font-semibold text-slate-800 dark:text-zinc-200 tabular-nums shrink-0">
                              ₹{Math.round(item.price || 0).toLocaleString('en-IN')}
                            </span>
                          </div>
                          <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-zinc-400">
                            <span className="whitespace-normal break-words">
                              {item.stylistName || 'Salon Team'}
                            </span>
                            <span className="tabular-nums shrink-0">
                              {formatShortDate(item.date)}
                            </span>
                          </div>
                          {item.colorFormula && (
                            <div className="text-[11px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words">
                              <span className="font-medium text-slate-700 dark:text-zinc-200">
                                Formula:{' '}
                              </span>
                              {item.colorFormula}
                            </div>
                          )}
                          {item.notes && (
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                              {item.notes}
                            </div>
                          )}
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                {totalHistory > 0 && (
                  <div className="shrink-0 px-4 pt-2 pb-3 flex items-center justify-end gap-2 bg-transparent">
                    <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      <span>
                        {startIdx + 1}–{endIdx} of {totalHistory}
                      </span>
                      {totalHistoryPages > 1 && (
                        <div className="inline-flex items-center gap-1">
                          <button
                            type="button"
                            disabled={safeHistoryPage <= 1}
                            onClick={() => setHistoryPage((p) => Math.max(1, p - 1))}
                            aria-label="Previous history page"
                            className="w-7 h-7 rounded-lg border border-slate-200/85 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                          >
                            <ChevronLeft className="w-3.5 h-3.5" />
                          </button>
                          <button
                            type="button"
                            disabled={safeHistoryPage >= totalHistoryPages}
                            onClick={() =>
                              setHistoryPage((p) => Math.min(totalHistoryPages, p + 1))
                            }
                            aria-label="Next history page"
                            className="w-7 h-7 rounded-lg border border-slate-200/85 dark:border-white/15 bg-white/80 dark:bg-white/[0.06] flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-white dark:hover:bg-white/10 disabled:opacity-40 disabled:cursor-not-allowed transition cursor-pointer"
                          >
                            <ChevronRight className="w-3.5 h-3.5" />
                          </button>
                        </div>
                      )}
                    </div>
                  </div>
                )}
              </>
            ) : detailsPage === 'gallery' ? (
              <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pt-1 pb-4 space-y-2.5">
                {/* Color Formula & Safety Alert Summary */}
                <div className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                      <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                      <span>Formula Notes &amp; Alerts</span>
                    </div>
                    <button
                      type="button"
                      onClick={() => handleOpenEdit(selectedClient)}
                      className="text-[11px] font-semibold text-teal-700 dark:text-teal-300 hover:underline cursor-pointer"
                    >
                      Edit Formula
                    </button>
                  </div>
                  <p className="text-xs text-slate-700 dark:text-zinc-200 whitespace-normal break-words leading-relaxed">
                    {selectedClient.colorFormulaNotes?.trim() ||
                      'No color or treatment formula saved yet.'}
                  </p>
                  {selectedClient.patchTestAlert?.trim() && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-rose-50/90 dark:bg-rose-500/12 border border-rose-200/80 dark:border-rose-500/25 text-rose-700 dark:text-rose-300 text-[11px] font-medium flex items-start gap-1.5">
                      <ShieldAlert className="w-3.5 h-3.5 shrink-0 mt-0.5" />
                      <span className="whitespace-normal break-words">
                        {selectedClient.patchTestAlert.trim()}
                      </span>
                    </div>
                  )}
                </div>

                {/* Upload Signed R2 Before/After Photo */}
                <form
                  onSubmit={handleUploadGalleryPhoto}
                  className="rounded-2xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 p-3 space-y-2"
                >
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-900 dark:text-white">
                    <Camera className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span>Add Before / After Photo</span>
                  </div>
                  {galleryError && (
                    <div className="px-2.5 py-1.5 rounded-xl bg-amber-50/90 dark:bg-amber-500/12 border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-[11px] font-medium">
                      {galleryError}
                    </div>
                  )}
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    <SalonSelect
                      value={photoCategory}
                      onValueChange={(v) =>
                        setPhotoCategory(v as 'before' | 'after' | 'reference' | 'other')
                      }
                      className="w-full min-h-[44px] sm:min-h-[34px] px-2.5 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white"
                    >
                      <option value="after">After Result</option>
                      <option value="before">Before Look</option>
                      <option value="reference">Reference / Goal</option>
                      <option value="other">Other</option>
                    </SalonSelect>
                    <label className="min-h-[44px] sm:min-h-[34px] px-2.5 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-dashed border-slate-300 dark:border-white/20 text-xs font-medium text-slate-700 dark:text-zinc-200 flex items-center gap-1.5 cursor-pointer hover:bg-white dark:hover:bg-white/[0.1] overflow-hidden">
                      <Upload className="w-3.5 h-3.5 shrink-0 text-teal-700 dark:text-teal-400" />
                      <span className="truncate">
                        {photoFile ? photoFile.name : 'Choose Photo'}
                      </span>
                      <input
                        ref={galleryFileInputRef}
                        type="file"
                        accept="image/jpeg,image/png,image/webp,image/heic,image/heif"
                        onChange={(e) => {
                          setGalleryError(null);
                          setPhotoFile(e.target.files?.[0] || null);
                        }}
                        className="sr-only"
                      />
                    </label>
                  </div>
                  <input
                    type="text"
                    value={photoCaption}
                    onChange={(e) => setPhotoCaption(e.target.value)}
                    placeholder="Caption (e.g. Balayage 20V + gloss toner)"
                    className="w-full min-h-[44px] sm:min-h-[34px] px-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-base sm:text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-teal-600"
                  />
                  <div className="flex justify-end">
                    <button
                      type="submit"
                      disabled={isUploadingPhoto || !photoFile}
                      className="tahoe-touch-target min-h-[44px] sm:min-h-[32px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-xs font-semibold inline-flex items-center gap-1.5 disabled:opacity-45 disabled:cursor-not-allowed cursor-pointer"
                    >
                      <Upload className="w-3.5 h-3.5 shrink-0" />
                      <span>{isUploadingPhoto ? 'Uploading...' : 'Save to Photo Vault'}</span>
                    </button>
                  </div>
                </form>

                {/* Filter + Photo Grid */}
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
                    Vault Photos ({galleryItems.length})
                  </span>
                  <div className="inline-flex items-center gap-1 flex-wrap">
                    {(['all', 'before', 'after', 'reference'] as const).map((cat) => (
                      <button
                        key={cat}
                        type="button"
                        onClick={() => setGalleryFilter(cat)}
                        className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold capitalize transition cursor-pointer ${
                          galleryFilter === cat
                            ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                            : 'bg-white/75 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 border border-slate-200/75 dark:border-white/10'
                        }`}
                      >
                        {cat}
                      </button>
                    ))}
                  </div>
                </div>

                {isLoadingGallery ? (
                  <div className={`${CLIENT_DRAWER_CARD_CLS} text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-2`}>
                    <RotateCw className="w-3.5 h-3.5 animate-spin shrink-0" />
                    <span>Resolving signed vault photos…</span>
                  </div>
                ) : (() => {
                  const visiblePhotos =
                    galleryFilter === 'all'
                      ? galleryItems
                      : galleryItems.filter((item) => item.category === galleryFilter);
                  if (visiblePhotos.length === 0) {
                    return (
                      <div className={`${CLIENT_DRAWER_CARD_CLS} text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-2`}>
                        <ImageIcon className="w-4 h-4 shrink-0 text-slate-400" />
                        <span>
                          {galleryItems.length === 0
                            ? 'No before/after photos uploaded yet'
                            : `No "${galleryFilter}" photos yet`}
                        </span>
                      </div>
                    );
                  }
                  return (
                    <div className="grid grid-cols-2 gap-2 pb-2">
                      {visiblePhotos.map((item, idx) => {
                        const safeSrc = sanitizeHref(item.signedUrl);
                        return (
                          <div
                            key={item._id || `${item.key}-${idx}`}
                            className="rounded-xl bg-white/85 dark:bg-white/[0.05] border border-slate-200/80 dark:border-white/10 overflow-hidden flex flex-col"
                          >
                            {safeSrc ? (
                              <button
                                type="button"
                                onClick={() => setLightboxPhoto(item)}
                                className="relative aspect-[4/3] w-full bg-slate-100 dark:bg-white/[0.04] overflow-hidden cursor-pointer group"
                              >
                                {/* eslint-disable-next-line @next/next/no-img-element */}
                                <img
                                  src={safeSrc}
                                  alt={item.caption || `${item.category} client look`}
                                  className="w-full h-full object-cover"
                                />
                                <span className="absolute top-1.5 left-1.5 px-1.5 py-0.5 rounded-md bg-black/65 text-white text-[10px] font-semibold capitalize">
                                  {item.category}
                                </span>
                              </button>
                            ) : (
                              <div className="aspect-[4/3] w-full bg-slate-100 dark:bg-white/[0.04] flex flex-col items-center justify-center gap-1 text-[10px] text-slate-400 p-2 text-center">
                                <ImageIcon className="w-4 h-4" />
                                <span>Signed URL unavailable</span>
                              </div>
                            )}
                            <div className="p-2 space-y-0.5">
                              <div className="text-[11px] font-medium text-slate-800 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                {item.caption || `${item.category.toUpperCase()} look`}
                              </div>
                              <div className="text-[10px] text-slate-400 dark:text-zinc-500 tabular-nums">
                                {item.takenAt ? formatShortDate(item.takenAt) : 'Recent'}
                                {item.uploadedBy ? ` · ${item.uploadedBy}` : ''}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>
            ) : (
              /* Page 1 Body: Unified Account Overview Card */
              <div
                data-testid="client-overview-body"
                className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 pt-1 pb-4 lg:pb-3"
              >
                <SalonInspectorOverviewCard title="Account Overview">
                  <SalonInspectorKvRow
                    label="Client Name"
                    value={selectedClient.name}
                    emphasis
                  />
                  <SalonInspectorKvRow
                    label="Gender"
                    value={formatClientGenderLabel(selectedClient.gender) || null}
                  />
                  <SalonInspectorKvRow
                    label="DOB"
                    value={formatDobDisplay(selectedClient.dateOfBirth)}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Age"
                    value={clientAge !== null ? clientAge : null}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Anniversary"
                    value={selectedClient.anniversaryDate ? formatShortDate(selectedClient.anniversaryDate) : null}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Referral Source"
                    value={selectedClient.referralSource?.trim() || null}
                  />
                  <SalonInspectorKvRow
                    label="Phone"
                    tabular
                    value={
                      <a
                        href={`tel:${selectedClient.phone.replace(/\s+/g, '')}`}
                        className="font-medium text-slate-800 dark:text-zinc-200 hover:underline tabular-nums transition"
                      >
                        {selectedClient.phone}
                      </a>
                    }
                  />
                  <SalonInspectorKvRow
                    label="Mail"
                    value={
                      selectedClient.email ? (
                        <a
                          href={`mailto:${selectedClient.email}`}
                          className="font-medium text-slate-800 dark:text-zinc-200 hover:underline break-all transition"
                        >
                          {selectedClient.email}
                        </a>
                      ) : null
                    }
                  />
                  <SalonInspectorKvRow
                    label="Total Visits"
                    value={selectedClient.totalVisits || 0}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Last Visit"
                    value={formatShortDate(selectedClient.lastVisit)}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Lifetime Spend"
                    value={`₹${(selectedClient.totalSpent || 0).toLocaleString('en-IN')}`}
                    emphasis
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Loyalty Points"
                    value={`${(selectedClient.loyaltyPoints || 0).toLocaleString('en-IN')} pts`}
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Wallet Balance"
                    value={
                      <span className="inline-flex items-center justify-end gap-2 flex-wrap">
                        <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                          ₹{(selectedClient.walletBalance || 0).toLocaleString('en-IN')}
                        </span>
                        <RoleGuard allowed={['SUPER_ADMIN', 'TENANT_ADMIN', 'OWNER', 'MANAGER']}>
                          <button
                            type="button"
                            onClick={() => {
                              setWalletAdjustError(null);
                              setWalletAdjustOpen((v) => !v);
                            }}
                            className="px-2 py-0.5 rounded-lg bg-teal-600/12 hover:bg-teal-600/20 text-teal-800 dark:text-teal-300 text-[10.5px] font-semibold inline-flex items-center gap-1 cursor-pointer transition"
                          >
                            <Wallet className="w-3 h-3 shrink-0" />
                            <span>{walletAdjustOpen ? 'Close' : 'Top-Up / Deduct'}</span>
                          </button>
                        </RoleGuard>
                      </span>
                    }
                    tabular
                  />
                  {walletAdjustOpen && (
                    <RoleGuard allowed={['SUPER_ADMIN', 'TENANT_ADMIN', 'OWNER', 'MANAGER']}>
                      <form
                        onSubmit={handleSubmitWalletAdjust}
                        className="my-2 p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/12 space-y-2"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-200">
                            Adjust Wallet Balance
                          </span>
                          <div className="inline-flex rounded-lg bg-slate-100 dark:bg-white/[0.06] p-0.5">
                            <button
                              type="button"
                              onClick={() => {
                                setWalletAdjustType('credit');
                                setWalletAdjustError(null);
                              }}
                              className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                                walletAdjustType === 'credit'
                                  ? 'bg-emerald-600 text-white'
                                  : 'text-slate-600 dark:text-zinc-300'
                              }`}
                            >
                              + Top-Up
                            </button>
                            <button
                              type="button"
                              onClick={() => {
                                setWalletAdjustType('debit');
                                setWalletAdjustError(null);
                              }}
                              className={`px-2 py-0.5 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                                walletAdjustType === 'debit'
                                  ? 'bg-rose-600 text-white'
                                  : 'text-slate-600 dark:text-zinc-300'
                              }`}
                            >
                              − Deduct
                            </button>
                          </div>
                        </div>
                        {walletAdjustError && (
                          <div className="px-2 py-1 rounded-lg bg-amber-50 dark:bg-amber-500/15 text-amber-900 dark:text-amber-200 text-[11px]">
                            {walletAdjustError}
                          </div>
                        )}
                        <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                          <input
                            type="number"
                            min={1}
                            step="0.01"
                            value={walletAdjustAmount}
                            onChange={(e) => {
                              setWalletAdjustError(null);
                              setWalletAdjustAmount(e.target.value);
                            }}
                            placeholder="Amount (₹)"
                            aria-label="Wallet adjustment amount"
                            className="w-full min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/90 dark:border-white/12 text-base sm:text-xs font-semibold tabular-nums text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                          />
                          <input
                            type="text"
                            value={walletAdjustReason}
                            onChange={(e) => setWalletAdjustReason(e.target.value)}
                            placeholder="Reason (optional)"
                            aria-label="Wallet adjustment reason"
                            className="w-full min-h-[40px] sm:min-h-[32px] px-2.5 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/90 dark:border-white/12 text-base sm:text-xs text-slate-900 dark:text-white focus:outline-none focus:border-teal-600"
                          />
                        </div>
                        <div className="flex items-center justify-between gap-1.5">
                          <div className="flex items-center gap-1 flex-wrap">
                            {[500, 1000, 2500].map((preset) => (
                              <button
                                key={preset}
                                type="button"
                                onClick={() => setWalletAdjustAmount(String(preset))}
                                className="px-1.5 py-0.5 rounded-md bg-slate-100 hover:bg-slate-200 dark:bg-white/[0.08] text-[10px] font-semibold text-slate-700 dark:text-zinc-300 tabular-nums cursor-pointer"
                              >
                                ₹{preset}
                              </button>
                            ))}
                          </div>
                          <button
                            type="submit"
                            disabled={isAdjustingWallet}
                            className="min-h-[34px] px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 text-white text-[11px] font-semibold disabled:opacity-50 cursor-pointer shrink-0"
                          >
                            {isAdjustingWallet
                              ? 'Applying...'
                              : walletAdjustType === 'credit'
                              ? 'Credit Wallet'
                              : 'Deduct Wallet'}
                          </button>
                        </div>
                      </form>
                    </RoleGuard>
                  )}
                  <SalonInspectorKvRow
                    label="Segment"
                    value={getSegmentDisplayLabel(selectedClient.segment)}
                  />
                  <SalonInspectorKvRow
                    label="Membership Tier"
                    value={
                      selectedClient.membershipTier !== 'None'
                        ? selectedClient.membershipTier
                        : 'Standard'
                    }
                  />
                  <SalonInspectorKvRow
                    label="Profile Keywords"
                    value={
                      selectedClient.tags && selectedClient.tags.length > 0
                        ? selectedClient.tags.join(', ')
                        : null
                    }
                  />
                  <SalonInspectorKvRow
                    label="Preferred Stylist"
                    value={selectedClient.preferredStylist || 'No preference'}
                  />
                  <SalonInspectorKvRow
                    label="Active Passes"
                    value={
                      activePackages.length > 0
                        ? activePackages
                            .map((p) => `${p.name} (${p.remainingSessions}/${p.totalSessions})`)
                            .join(', ')
                        : 'None'
                    }
                    tabular
                  />
                  <SalonInspectorKvRow
                    label="Allergy"
                    value={
                      selectedClient.patchTestAlert?.trim() ? (
                        <span className="inline-flex items-start justify-end gap-1 font-semibold text-rose-700 dark:text-rose-300">
                          <ShieldAlert className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                          <span>{selectedClient.patchTestAlert.trim()}</span>
                        </span>
                      ) : (
                        'None'
                      )
                    }
                  />
                  <SalonInspectorKvRow
                    label="Color Formula Recipe"
                    value={selectedClient.colorFormulaNotes?.trim() || null}
                  />
                  <SalonInspectorKvRow
                    label="Notes"
                    value={selectedClient.generalNotes?.trim() || null}
                  />
                </SalonInspectorOverviewCard>
              </div>
            )}
          </motion.div>
        </div>
      );
    }

    return null;
  };

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-3 lg:space-y-0 lg:flex-1 lg:h-full lg:min-h-0 lg:flex lg:flex-col lg:overflow-y-clip lg:overflow-x-visible @container">
        {/* Portaled ⋮ Header Actions Menu (Liquid Glass) */}
        {isHeaderMenuOpen &&
          headerMenuCoords &&
          selectedClient &&
          typeof document !== 'undefined' &&
          createPortal(
            <div className={headerMenuCoords.isDark ? 'dark' : ''}>
              <div
                ref={headerMenuPopoverRef}
                role="menu"
                aria-label="Client profile actions"
                style={{
                  position: 'fixed',
                  top: headerMenuCoords.top,
                  left: headerMenuCoords.left,
                  width: 196,
                  zIndex: 9999,
                }}
                className={`${TAHOE_GLASS_MENU_SURFACE} rounded-2xl p-1.5`}
              >
                <button
                  type="button"
                  role="menuitem"
                  onClick={() => {
                    setIsHeaderMenuOpen(false);
                    handleOpenEdit(selectedClient);
                  }}
                  className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09] flex items-center gap-2 transition cursor-pointer"
                >
                  <Edit2 className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400 shrink-0" />
                  <span>Edit Profile</span>
                </button>
                <RoleGuard allowed={['SUPER_ADMIN', 'TENANT_ADMIN', 'OWNER', 'MANAGER']}>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsHeaderMenuOpen(false);
                      setDetailsPage('overview');
                      setWalletAdjustError(null);
                      setWalletAdjustOpen(true);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-slate-700 dark:text-zinc-200 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.09] flex items-center gap-2 transition cursor-pointer"
                  >
                    <Wallet className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                    <span>Top-Up / Deduct Wallet</span>
                  </button>
                </RoleGuard>
                <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                  <button
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      setIsHeaderMenuOpen(false);
                      setDeleteConfirmAnchorRect(
                        headerMenuBtnRef.current?.getBoundingClientRect() ?? null
                      );
                      setDeleteConfirmClient(selectedClient);
                    }}
                    className="w-full px-2.5 py-2 rounded-xl text-left text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 flex items-center gap-2 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5 shrink-0" />
                    <span>Delete Profile</span>
                  </button>
                </RoleGuard>
              </div>
            </div>,
            document.body
          )}

        {/* Photo Vault Lightbox Preview */}
        {lightboxPhoto &&
          sanitizeHref(lightboxPhoto.signedUrl) &&
          typeof document !== 'undefined' &&
          createPortal(
            <div
              role="dialog"
              aria-modal="true"
              aria-label="Client Vault Photo Preview"
              onClick={(e) => {
                if (e.target === e.currentTarget) setLightboxPhoto(null);
              }}
              className="fixed inset-0 z-[320] bg-black/75 flex items-center justify-center p-4"
            >
              <div className="max-w-2xl w-full rounded-2xl bg-[#14161c] border border-white/15 overflow-hidden shadow-2xl">
                <div className="px-4 py-2.5 flex items-center justify-between gap-2 text-white">
                  <div className="min-w-0">
                    <div className="text-xs font-semibold capitalize">
                      {lightboxPhoto.category} Photo
                      {lightboxPhoto.caption ? ` · ${lightboxPhoto.caption}` : ''}
                    </div>
                    {lightboxPhoto.takenAt && (
                      <div className="text-[11px] text-zinc-400 tabular-nums">
                        {formatShortDate(lightboxPhoto.takenAt)}
                      </div>
                    )}
                  </div>
                  <button
                    type="button"
                    onClick={() => setLightboxPhoto(null)}
                    aria-label="Close preview"
                    className="w-8 h-8 rounded-xl bg-white/10 hover:bg-white/20 text-white flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
                <div className="bg-black flex items-center justify-center max-h-[75vh]">
                  {/* eslint-disable-next-line @next/next/no-img-element */}
                  <img
                    src={sanitizeHref(lightboxPhoto.signedUrl)}
                    alt={lightboxPhoto.caption || 'Client vault photo'}
                    className="max-h-[75vh] w-auto object-contain"
                  />
                </div>
              </div>
            </div>,
            document.body
          )}

        {/* Liquid Glass Anchored Confirmation Dialog for Client Deletion */}
        <SalonConfirmDialog
          open={Boolean(deleteConfirmClient)}
          title="Delete client profile?"
          description={
            deleteConfirmClient
              ? `Permanently remove ${deleteConfirmClient.name} and their salon profile record.`
              : ''
          }
          confirmLabel="Delete Profile"
          cancelLabel="Cancel"
          tone="danger"
          anchorRect={deleteConfirmAnchorRect}
          onConfirm={() => {
            if (deleteConfirmClient) {
              void handleConfirmDeleteClient(deleteConfirmClient);
            }
          }}
          onCancel={() => {
            setDeleteConfirmClient(null);
            setDeleteConfirmAnchorRect(null);
          }}
        />
        {/* Status Toast Feedback */}
        {typeof document !== 'undefined' &&
          createPortal(
            <AnimatePresence>
              {toastMessage && (
                <motion.div
                  initial={{ opacity: 0, y: -8 }}
                  animate={{ opacity: 1, y: 0 }}
                  exit={{ opacity: 0, y: -8 }}
                  className={`fixed top-[max(1rem,env(safe-area-inset-top))] right-[max(1rem,env(safe-area-inset-right))] left-4 sm:left-auto z-[135] max-w-[calc(100vw-2rem)] sm:max-w-sm px-3.5 py-2 rounded-xl text-xs font-medium shadow-lg flex items-center gap-2 ${
                    toastMessage.isError
                      ? 'bg-rose-600 text-white'
                      : 'bg-slate-900 dark:bg-white text-white dark:text-slate-900'
                  }`}
                >
                  {toastMessage.isError ? (
                    <AlertCircle className="w-3.5 h-3.5 text-white shrink-0" />
                  ) : (
                    <CheckCircle2 className="w-3.5 h-3.5 text-teal-400 dark:text-teal-600 shrink-0" />
                  )}
                  <span>{toastMessage.text}</span>
                </motion.div>
              )}
            </AnimatePresence>,
            document.body
          )}

        {/* ── CLIENT INTELLIGENCE BENTO KPI STRIP (Full-width & Hideable Above Split) ── */}
        <SalonKpiStrip visible={showKpiWidgets}>
          <SalonKpiCard
            label="Repeat Retention"
            value={`${summaryStats.repeatRatePct}%`}
            tone="pink"
            badge={`${summaryStats.repeatCount}/${summaryStats.totalClients} repeat`}
            subtext={`${summaryStats.oneVisitCount} one-visit drop-offs · ${summaryStats.totalVisitsAll.toLocaleString('en-IN')} visits`}
            tooltip={`Repeat guests (2+ visits): ${summaryStats.repeatCount} · Single-visit guests: ${summaryStats.oneVisitCount} · Total profiles: ${summaryStats.totalClients}`}
            microVisual={
              <MicroCapsuleBars
                tone="pink"
                labels={['Repeat', '1-Visit', 'VIPs', 'Total']}
                values={[
                  Math.max(1, summaryStats.repeatCount),
                  Math.max(1, summaryStats.oneVisitCount),
                  Math.max(1, summaryStats.vipAndTierCount),
                  Math.max(1, summaryStats.totalClients)
                ]}
              />
            }
            onClick={() => {
              setSelectedSegment('All');
              setCurrentPage(1);
            }}
            isActive={false}
          />
          <SalonKpiCard
            label="VIP Spend Share"
            value={`₹${summaryStats.vipSpend.toLocaleString('en-IN')}`}
            tone="purple"
            badge={`${summaryStats.vipAndTierCount} VIPs`}
            subtext={`of ₹${summaryStats.totalRevenueAll.toLocaleString('en-IN')} salon revenue`}
            tooltip={`VIP / Platinum / Gold clients contribute ${summaryStats.vipSpendSharePct}% (₹${summaryStats.vipSpend.toLocaleString('en-IN')}) of total salon spend`}
            microVisual={<MicroGradientRing pct={summaryStats.vipSpendSharePct} tone="pink" />}
            onClick={() => {
              setSelectedSegment((prev) => (prev === 'VIP' ? 'All' : 'VIP'));
              setCurrentPage(1);
            }}
            isActive={selectedSegment === 'VIP'}
          />
          <SalonKpiCard
            label="At-Risk Churn (45d+)"
            value={summaryStats.followUpDueCount}
            tone={summaryStats.followUpDueCount > 0 ? 'coral' : 'pink'}
            badge={
              summaryStats.followUpDueCount > 0
                ? `₹${Math.round(summaryStats.atRiskSpend / 1000)}k at stake`
                : 'Healthy'
            }
            subtext={
              summaryStats.followUpDueCount > 0
                ? '45+ days since last visit'
                : 'All clients recently active'
            }
            tooltip={`${summaryStats.followUpDueCount} At-Risk/Inactive clients representing ₹${summaryStats.atRiskSpend.toLocaleString('en-IN')} in historical spend`}
            bottomVisual={
              <MicroProportionalTrack
                segments={[
                  {
                    pct: summaryStats.totalClients > 0 ? ((summaryStats.totalClients - summaryStats.followUpDueCount) / summaryStats.totalClients) * 100 : 100,
                    tone: 'pink',
                    label: 'Active',
                  },
                  {
                    pct: summaryStats.totalClients > 0 ? (summaryStats.followUpDueCount / summaryStats.totalClients) * 100 : 0,
                    tone: 'coral',
                    label: 'At-Risk',
                  },
                ]}
              />
            }
            onClick={() => {
              setSelectedSegment((prev) => (prev === 'At-Risk' ? 'All' : 'At-Risk'));
              setCurrentPage(1);
            }}
            isActive={selectedSegment === 'At-Risk'}
          />
          <SalonKpiCard
            label="Safety Flags & Credits"
            value={`${summaryStats.activePackagePasses} Passes`}
            tone={summaryStats.allergyFlagCount > 0 ? 'coral' : 'purple'}
            badge={
              summaryStats.allergyFlagCount > 0
                ? `${summaryStats.allergyFlagCount} allergy flags`
                : 'No flags'
            }
            subtext={`${summaryStats.remainingPackageSessions} sessions · ₹${summaryStats.totalWalletCredits.toLocaleString('en-IN')} wallet`}
            tooltip={`Patch-test/allergy flags: ${summaryStats.allergyFlagCount} · Active prepaid passes: ${summaryStats.activePackagePasses} (${summaryStats.remainingPackageSessions} sessions) · Stored wallet credits: ₹${summaryStats.totalWalletCredits.toLocaleString('en-IN')}`}
            microVisual={
              <MicroStepDots
                filled={Math.min(5, Math.max(1, summaryStats.activePackagePasses))}
                total={5}
                tone="purple"
              />
            }
            onClick={() => {
              window.dispatchEvent(
                new CustomEvent('tharo:widget-drilldown', {
                  detail: {
                    vertical: 'salon',
                    widgetId: 'salon_client_packages',
                    targetSubTab: 'loyalty',
                  },
                })
              );
            }}
          />
        </SalonKpiStrip>

        {/* ── WORKSPACE BELOW KPIS: ADAPTIVE LEFT FILTER DRAWER + TOOLBAR/LIST + RIGHT INSPECTOR ── */}
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible min-w-0">
          <SalonAdaptiveFilterDrawer
            mode={filterController.mode}
            isDockedOpen={filterController.isDockedOpen}
            isOverlayOpen={filterController.isOverlayOpen}
            onCloseOverlay={filterController.closeOverlay}
            ariaLabel="Client Filters and Operations"
          >
            <div className="flex flex-col h-full min-h-0 overflow-hidden">
              {/* Pinned Header + Search */}
              <div className="p-3 pb-2.5 space-y-2.5 shrink-0">
                <div className="flex items-center justify-between gap-2 px-0.5">
                  <h3 className="text-[13.5px] font-semibold tracking-tight text-slate-900 dark:text-white truncate">
                    Filters
                  </h3>
                  <div className="flex items-center gap-1 shrink-0">
                    {(activeClientFilterCount > 0 || searchQuery.trim() !== '') && (
                      <button
                        type="button"
                        onClick={handleResetClientFilters}
                        className="tahoe-touch-target relative text-[11px] font-medium text-teal-700 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded-lg cursor-pointer"
                      >
                        Reset
                      </button>
                    )}
                    {filterController.mode !== 'overlay' && (
                      <button
                        type="button"
                        onClick={handleCloseClientDrawer}
                        title="Close Filters Sidebar"
                        aria-label="Close Filters Sidebar"
                        className="tahoe-touch-target relative w-8 h-8 lg:w-7 lg:h-7 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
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
              </div>

              {/* Scrollable Filter Sections */}
              <div className="px-3 pt-1 pb-3 space-y-2.5 min-h-0 overflow-y-auto overscroll-contain scrollbar-none">
                <SalonAtlasFilterSection
                  layoutId="salon-clients-atlas"
                  domainLabel="Segment"
                  hasDateValues
                  isVisible={viewMode === 'atlas'}
                />

                <SalonFilterDisclosureSection
                  title="Client Segment"
                  summary={!isSegmentDisclosureOpen && selectedSegment !== 'All' ? (selectedSegment === 'At-Risk' ? 'Follow-Up' : selectedSegment) : undefined}
                  isOpen={isSegmentDisclosureOpen}
                  onToggle={() => setIsSegmentDisclosureOpen((prev) => !prev)}
                >
                  <div className="space-y-0.5">
                    {SEGMENT_FILTERS.map((segment) => {
                      const count = segmentCounts[segment] || 0;
                      const label = segment === 'At-Risk' ? 'Follow-Up' : segment === 'All' ? 'All Clients' : segment;
                      const active = selectedSegment === segment;
                      return (
                        <button
                          key={segment}
                          type="button"
                          onClick={() => setSelectedSegment(segment)}
                          className={`w-full min-h-[40px] lg:min-h-[30px] px-2.5 py-1.5 rounded-xl flex items-center justify-between text-left text-[12.5px] transition cursor-pointer ${
                            active
                              ? 'bg-white/88 dark:bg-white/[0.11] text-[#0f766e] dark:text-teal-300 font-semibold shadow-[0_1px_3px_rgba(15,23,42,0.06),inset_0_1px_0_rgba(255,255,255,0.95)] dark:shadow-[inset_0_1px_0_rgba(255,255,255,0.14)]'
                              : 'text-slate-700 dark:text-slate-300 hover:bg-white/55 dark:hover:bg-white/[0.06]'
                          }`}
                        >
                          <span className="truncate">{label}</span>
                          <span className="text-[11px] tabular-nums opacity-70">{count}</span>
                        </button>
                      );
                    })}
                  </div>
                </SalonFilterDisclosureSection>

                <SalonFilterSortSection
                  isOpen={isSortDisclosureOpen}
                  onToggle={() => setIsSortDisclosureOpen((prev) => !prev)}
                  options={SORT_OPTIONS}
                  activeValue={sortField}
                  activeDirection={sortDirection}
                  defaultValue="lastVisit"
                  onSelect={handleSelectDrawerSort}
                />
              </div>
            </div>
          </SalonAdaptiveFilterDrawer>

          {/* Main Catalog Column (Toolbar + List/Grid) */}
          <div className="flex-1 min-w-0 space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-y-clip lg:overflow-x-visible lg:gap-3">
            {/* Unified Full-Width Controls Toolbar (Desktop/Tablet >= 768px untouched) */}
            <div className="hidden md:block shrink-0">
              <SalonToolbarBar className="shrink-0">
                <div className="flex items-center gap-2 min-w-0 flex-1">
                  {onBack && (
                    <button
                      type="button"
                      onClick={onBack}
                      title="Back"
                      className="tahoe-touch-target relative w-8 h-8 flex items-center justify-center rounded-full text-slate-600 dark:text-zinc-300 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                    >
                      <ArrowLeft className="w-3.5 h-3.5" />
                    </button>
                  )}

                  {!filterController.isInlineDocked && (
                    <SalonFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      compact={filterController.isToolbarCompact}
                      onClick={filterController.toggleFilters}
                      activeCount={activeClientFilterCount}
                    />
                  )}

                  {filterController.showToolbarSearch && (
                    <SalonToolbarSearch
                      value={searchQuery}
                      onChange={setSearchQuery}
                      placeholder="Search name, phone, email, formula, notes"
                      compact={filterController.isSearchCompact}
                      enableSlashShortcut={false}
                      className="flex-1 min-w-0 max-w-[320px]"
                    />
                  )}
                  <SalonDrilldownFilterPill
                    label={activeDrilldownLabel}
                    onClear={handleResetClientFilters}
                  />
                </div>

                <div className="flex flex-wrap sm:flex-nowrap items-center justify-end gap-1.5 min-w-0 max-w-full shrink-0 ml-auto">
                  <SalonListPagination
                    totalItems={visibleClients.length}
                    currentPage={safeClientPage}
                    pageSize={dynamicPageSize}
                    onPageChange={setCurrentPage}
                    onOpenAtlas={() => setViewMode('atlas')}
                  />

                  <SalonToolbarOverflowMenu
                    compact={filterController.isToolbarCompact || isAnyPanelOpen ? true : undefined}
                    items={[
                      {
                        id: 'refresh-clients',
                        label: 'Refresh client records',
                        title: 'Refresh client records',
                        icon: (
                          <RotateCw
                            className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                          />
                        ),
                        onClick: fetchClients,
                      },
                    ]}
                    viewToggle={{
                      layoutId: 'salon-clients-view-mode',
                      ariaLabel: 'View layout',
                      value: viewMode,
                      onChange: (next) => setViewMode(next as ViewMode),
                      options: appendAtlasViewOption([
                        {
                          value: 'list',
                          label: 'List View',
                          icon: <List className="w-3.5 h-3.5 shrink-0" />,
                        },
                        {
                          value: 'grid',
                          label: 'Grid View',
                          icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" />,
                        },
                      ]),
                    }}
                  />

                  {!(panelMode === 'form' && !editingClient) && clients.length > 0 && (
                    <SalonToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label="Add Client"
                      mobileLabel="Add"
                      compact={filterController.isToolbarCompact || isAnyPanelOpen}
                      onClick={handleOpenAdd}
                      isActive={panelMode === 'form' && !editingClient}
                      title={panelMode === 'form' && !editingClient ? 'Close Add Client' : 'Add Client'}
                    />
                  )}
                </div>
              </SalonToolbarBar>
            </div>

            {/* Mobile Non-Overlapping 2-Tier Toolbar (< 768px) */}
            <div className="md:hidden shrink-0">
              <SalonToolbarBar compact className="!flex-col !items-stretch !gap-2">
                <div className="flex flex-wrap items-center justify-between gap-1.5 min-w-0 w-full">
                  <div className="flex items-center gap-1.5 min-w-0 flex-1">
                    {onBack && (
                      <button
                        type="button"
                        onClick={onBack}
                        title="Back"
                        className="tahoe-touch-target relative w-8 h-8 flex items-center justify-center rounded-full text-slate-600 dark:text-zinc-300 hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                      >
                        <ArrowLeft className="w-3.5 h-3.5" />
                      </button>
                    )}

                    <SalonFiltersToggleButton
                      isOpen={filterController.isFilterVisible}
                      compact
                      onClick={filterController.toggleFilters}
                      activeCount={activeClientFilterCount}
                    />

                    <SalonToolbarOverflowMenu
                      compact
                      items={[
                        {
                          id: 'refresh-clients-mobile',
                          label: 'Refresh client records',
                          title: 'Refresh client records',
                          icon: (
                            <RotateCw
                              className={`w-4 h-4 shrink-0 ${isLoading ? 'animate-spin text-teal-700 dark:text-teal-400' : ''}`}
                            />
                          ),
                          onClick: fetchClients,
                        },
                      ]}
                      viewToggle={{
                        layoutId: 'salon-clients-view-mode-mobile',
                        ariaLabel: 'View layout',
                        value: viewMode,
                        onChange: (next) => setViewMode(next as ViewMode),
                        options: appendAtlasViewOption([
                          {
                            value: 'list',
                            label: 'List View',
                            icon: <List className="w-3.5 h-3.5 shrink-0" />,
                          },
                          {
                            value: 'grid',
                            label: 'Grid View',
                            icon: <LayoutGrid className="w-3.5 h-3.5 shrink-0" />,
                          },
                        ]),
                      }}
                    />

                    <SalonToolbarSearch
                      value={searchQuery}
                      onChange={setSearchQuery}
                      placeholder="Search name, phone, email"
                      compact
                      enableSlashShortcut={false}
                      className="min-w-0 max-w-full"
                    />
                  </div>

                  <div className="flex items-center justify-end gap-1 shrink-0 ml-auto">
                    <SalonListPagination
                      totalItems={visibleClients.length}
                      currentPage={safeClientPage}
                      pageSize={dynamicPageSize}
                      onPageChange={setCurrentPage}
                      onOpenAtlas={() => setViewMode('atlas')}
                    />

                    {!(panelMode === 'form' && !editingClient) && clients.length > 0 && (
                      <SalonToolbarPrimaryButton
                        icon={<Plus className="w-3.5 h-3.5" />}
                        label="Add Client"
                        mobileLabel="Add"
                        compact
                        onClick={handleOpenAdd}
                        isActive={panelMode === 'form' && !editingClient}
                        title={panelMode === 'form' && !editingClient ? 'Close Add Client' : 'Add Client'}
                      />
                    )}
                  </div>
                </div>

                {(Boolean(activeDrilldownLabel) ||
                  selectedSegment !== 'All' ||
                  sortField !== 'lastVisit' ||
                  sortDirection !== 'desc') && (
                  <div className="flex items-center justify-between gap-2 pt-1.5 border-t border-slate-200/60 dark:border-white/[0.08] min-w-0 w-full">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1 overflow-x-auto scrollbar-none">
                      {activeDrilldownLabel && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-teal-500/12 text-teal-800 dark:text-teal-300 text-[11px] font-semibold truncate">
                          Showing: {activeDrilldownLabel}
                        </span>
                      )}
                      {selectedSegment !== 'All' && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-700 dark:text-zinc-200 text-[11px] font-medium shrink-0">
                          {selectedSegment === 'At-Risk' ? 'Follow-Up' : selectedSegment}
                        </span>
                      )}
                      {(sortField !== 'lastVisit' || sortDirection !== 'desc') && (
                        <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-slate-900/[0.06] dark:bg-white/[0.08] text-slate-600 dark:text-zinc-300 text-[11px] font-medium shrink-0">
                          Sort: {SORT_OPTIONS.find((o) => o.value === sortField)?.label || sortField} ({sortDirection === 'asc' ? '↑' : '↓'})
                        </span>
                      )}
                    </div>
                    <button
                      type="button"
                      onClick={handleResetClientFilters}
                      className="shrink-0 inline-flex items-center gap-1 px-2 py-1 rounded-lg text-[11px] font-semibold text-slate-600 hover:text-slate-900 dark:text-zinc-300 dark:hover:text-white bg-slate-900/[0.05] dark:bg-white/[0.08] cursor-pointer"
                    >
                      <span>Clear</span>
                      <X className="w-3 h-3" />
                    </button>
                  </div>
                )}
              </SalonToolbarBar>
            </div>

          {/* Main Scrollable Client List / Cards Container */}
          <div
            ref={clientsCanvasRef}
            data-salon-scroll-canvas="true"
            className={`flex-1 min-w-0 lg:min-h-0 pb-1 @container ${
              viewMode === 'list' && pagedClients.length > 0
                ? 'lg:flex lg:flex-col lg:overflow-hidden'
                : `lg:overflow-y-auto overscroll-contain scrollbar-none ${
                    visibleClients.length > 0 && (viewMode === 'grid' || viewMode === 'atlas')
                      ? 'salon-grid-shadow-canvas'
                      : ''
                  }`
            }`}
          >

            {/* ── EMPTY STATE ── */}
            {visibleClients.length === 0 ? (
              <SalonEmptyState
                icon={<Users className="w-5 h-5" />}
                title={clients.length === 0 ? 'No clients added yet' : 'No matching clients'}
                hint={
                  clients.length === 0
                    ? 'Add your first salon client to track colour formulas, visit history, loyalty points, and wallet balance'
                    : 'Adjust your search keywords or segment filter to view matching clients'
                }
                actionLabel={clients.length === 0 ? 'Add First Client' : undefined}
                onAction={clients.length === 0 ? () => handleOpenAdd() : undefined}
                secondaryLabel={clients.length > 0 ? 'Clear Filters' : undefined}
                onSecondaryAction={clients.length > 0 ? handleResetClientFilters : undefined}
              />
            ) : viewMode === 'atlas' ? (
              <SalonSemanticAtlas
                layoutId="salon-clients-atlas"
                domainLabel="Segment"
                gridPageSize={dynamicPageSize}
                items={atlasClientItems}
                onSelectItem={(item, targetPage) => {
                  const target = visibleClients[item.index];
                  setCurrentPage(targetPage);
                  setViewMode('grid');
                  triggerClientPulse(item.id);
                  if (target) handleSelectClient(target);
                }}
                onFocusGroup={(groupKey) => {
                  const matchedSeg = SEGMENT_FILTERS.find(
                    (s) => s !== 'All' && getSegmentDisplayLabel(s) === groupKey
                  );
                  if (matchedSeg) {
                    setSelectedSegment(matchedSeg);
                    setCurrentPage(1);
                  }
                  setViewMode('grid');
                }}
                onExitAtlas={() => setViewMode('grid')}
              />
            ) : viewMode === 'grid' ? (
              /* ── GRID VIEW (Clean Monochrome Clickable Cards Matching Reference Stack) ── */
              <SalonZoomCanvas modeKey="clients-grid">
                <div className={`${SALON_STANDARD_GRID_COLS_CLASS} pb-[calc(96px+env(safe-area-inset-bottom))] md:pb-2.5`}>
                  {pagedClients.map((client) => {
                    const isSelected = selectedClient?._id === client._id && panelMode !== null;
                    const genderLabel = formatClientGenderLabel(client.gender);
                    const clientAge = calculateAgeFromDob(client.dateOfBirth);

                    return (
                      <div
                        key={client._id}
                        role="button"
                        tabIndex={0}
                        data-salon-selected={isSelected ? 'true' : undefined}
                        onClick={() => handleSelectClient(client)}
                        onDoubleClick={(e) => {
                          if (!onNavigateToChats) return;
                          if (typeof window === 'undefined' || window.innerWidth < 1024) return;
                          const targetEl = e.target as HTMLElement | null;
                          if (targetEl?.closest('button, a, input, select')) return;
                          e.stopPropagation();
                          onNavigateToChats(client.phone, client.name);
                        }}
                        onKeyDown={(e) => {
                          if (e.key === 'Enter' || e.key === ' ') {
                            e.preventDefault();
                            handleSelectClient(client);
                          }
                        }}
                        className={`h-full group rounded-2xl p-3 md:p-2.5 salon-tahoe-grid-card flex flex-col justify-between gap-2 md:gap-2.5 cursor-pointer text-left focus:outline-none focus-visible:ring-2 focus-visible:ring-slate-900/25 dark:focus-visible:ring-white/30 ${
                          isSelected ? 'salon-card-selected' : ''
                        } ${highlightedClientId === client._id ? 'salon-atlas-target-ring' : ''}`}
                      >
                        <div className="space-y-1.5 md:space-y-1 min-w-0">
                          {/* Header Band (< 768px compact truncated; >= 768px untouched) */}
                          <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] flex md:hidden items-center justify-between gap-2 min-w-0">
                            <h3 className="min-w-0 flex-1 truncate leading-snug text-xs">
                              {renderClientTierName(client, 'card')}
                              {(genderLabel || clientAge !== null) && (
                                <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 tabular-nums">
                                  {genderLabel ? ` · ${genderLabel}` : ''}
                                  {clientAge !== null ? ` · ${clientAge}` : ''}
                                </span>
                              )}
                            </h3>
                            <span className={`text-[11px] leading-snug font-semibold shrink-0 whitespace-nowrap ${getSegmentTextClass(client.segment)}`}>
                              {getSegmentDisplayLabel(client.segment)}
                            </span>
                          </div>
                          <div className="hidden md:flex pb-1.5 border-b border-slate-100 dark:border-white/[0.06] items-baseline justify-between gap-2 min-w-0">
                            <h3 className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                              {renderClientTierName(client, 'card')}
                              {genderLabel && (
                                <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                                  {' | '}
                                  {genderLabel}
                                </span>
                              )}
                              {clientAge !== null && (
                                <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                                  {' | '}
                                  {clientAge}
                                </span>
                              )}
                            </h3>
                            <span className={`text-[11px] leading-snug font-semibold shrink-0 whitespace-nowrap ${getSegmentTextClass(client.segment)}`}>
                              {getSegmentDisplayLabel(client.segment)}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 md:block md:space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                            <div className="min-w-0">
                              <SalonPhoneInline
                                phone={client.phone}
                                className="text-slate-700 dark:text-zinc-200 font-medium max-w-full"
                                iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                              />
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200 truncate">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal">Stylist: </span>
                              <span className="font-medium">{client.preferredStylist || 'Any'}</span>
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200 truncate">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal">Last: </span>
                              <span className="font-medium">
                                {client.lastVisit && !Number.isNaN(new Date(client.lastVisit).getTime())
                                  ? new Date(client.lastVisit).toLocaleDateString('en-GB')
                                  : 'No visits'}
                              </span>
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200 truncate">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal md:hidden">Pts: </span>
                              <span className="hidden md:inline text-slate-500 dark:text-zinc-400 font-normal">Loyalty Point: </span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                {(client.loyaltyPoints || 0).toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200 truncate">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal md:hidden">Wallet: </span>
                              <span className="hidden md:inline text-slate-500 dark:text-zinc-400 font-normal">Wallet Balance: </span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                ₹{(client.walletBalance || 0).toLocaleString('en-IN')}
                              </span>
                            </div>
                            {client.email && (
                              <div className="min-w-0 col-span-2 md:col-span-1">
                                <SalonEmailInline
                                  email={client.email}
                                  className="text-slate-600 dark:text-zinc-300 max-w-full"
                                  iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                                />
                              </div>
                            )}
                            {client.patchTestAlert?.trim() && (
                              <div className="col-span-2 md:col-span-1 min-w-0">
                                {renderClientAllergyAlert(client, 'card')}
                              </div>
                            )}
                          </div>
                        </div>

                        {/* Stack Footer: Equal-height Curved Action Buttons */}
                        {renderClientCardFooterActions(client, 'grid')}
                      </div>
                    );
                  })}
                </div>
              </SalonZoomCanvas>
            ) : (
              /* ── LIST / TABLE VIEW (Apple HIG Sortable Desktop Table + Zero-Scroll Mobile Rows) ── */
              <div className="@container h-fit max-h-full flex flex-col rounded-2xl salon-tahoe-table-shell overflow-hidden">
                {/* Desktop Sortable Table */}
                <div className="hidden lg:block overflow-x-auto overscroll-x-contain flex-initial min-h-0 lg:overflow-y-auto overscroll-contain scrollbar-none">
                  <table className="w-full text-left border-collapse">
                    <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#18181d]/95 backdrop-blur-sm">
                      <tr className="border-b border-slate-200/80 dark:border-white/10 bg-slate-50/70 dark:bg-white/[0.03] text-[11px] font-semibold text-slate-600 dark:text-zinc-400">
                        <th className="py-2.5 px-3 @[960px]:px-3.5 text-center align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('name')}
                            className="inline-flex items-center justify-center gap-1.5 mx-auto hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Client</span>
                            {renderSortIcon('name')}
                          </button>
                        </th>
                        <th className="hidden @[660px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">Contact</th>
                        <th className="hidden @[580px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">Segment</th>
                        <th className="hidden @[860px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">Stylist</th>
                        <th className="hidden @[1020px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">Allergy</th>
                        <th className="hidden @[920px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('lastVisit')}
                            className="inline-flex items-center justify-center gap-1.5 mx-auto hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Last Visit</span>
                            {renderSortIcon('lastVisit')}
                          </button>
                        </th>
                        <th className="hidden @[780px]:table-cell py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('totalVisits')}
                            className="inline-flex items-center justify-center gap-1.5 mx-auto hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Visits &amp; Points</span>
                            {renderSortIcon('totalVisits')}
                          </button>
                        </th>
                        <th className="py-2.5 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                          <button
                            type="button"
                            onClick={() => handleSortColumn('totalSpent')}
                            className="inline-flex items-center justify-center gap-1.5 mx-auto hover:text-slate-900 dark:hover:text-white cursor-pointer"
                          >
                            <span>Spend</span>
                            {renderSortIcon('totalSpent')}
                          </button>
                        </th>
                        <th className="py-2.5 pl-2 pr-3 @[960px]:px-3.5 text-center align-middle whitespace-nowrap">Actions</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-white/[0.06] text-xs">
                      {pagedClients.map((client) => {
                        const isSelected =
                          selectedClient?._id === client._id && panelMode !== null;
                        const genderLabel = formatClientGenderLabel(client.gender);
                        const clientAge = calculateAgeFromDob(client.dateOfBirth);
                        const activePasses = getActiveClientPackageCount(client);
                        const hasAllergy = Boolean(client.patchTestAlert?.trim());

                        return (
                          <tr
                            key={client._id}
                            data-salon-selected={isSelected ? 'true' : undefined}
                            onClick={() => handleSelectClient(client)}
                            onDoubleClick={(e) => {
                              if (!onNavigateToChats) return;
                              if (typeof window === 'undefined' || window.innerWidth < 1024) return;
                              const targetEl = e.target as HTMLElement | null;
                              if (targetEl?.closest('button, a, input, select')) return;
                              e.stopPropagation();
                              onNavigateToChats(client.phone, client.name);
                            }}
                            className={`cursor-pointer ${
                              isSelected ? 'salon-row-selected' : ''
                            }`}
                          >
                            <td className="py-2 px-3 @[960px]:px-3.5 text-left align-middle">
                              <div className="whitespace-normal break-words leading-snug">
                                {renderClientTierName(client, 'table')}
                              </div>
                              {(genderLabel || clientAge !== null) && (
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug mt-0.5 tabular-nums">
                                  {genderLabel}
                                  {genderLabel && clientAge !== null ? ' | ' : ''}
                                  {clientAge !== null ? clientAge : ''}
                                </div>
                              )}
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal break-words mt-0.5 @[660px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-zinc-300">Contact:</span>{' '}
                                {client.phone}
                                {client.email ? ` · ${client.email}` : ''}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug mt-0.5 @[580px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-zinc-300">Segment:</span>{' '}
                                <span className={getSegmentTextClass(client.segment)}>
                                  {getSegmentDisplayLabel(client.segment)}
                                </span>
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug mt-0.5 @[860px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-zinc-300">Stylist:</span>{' '}
                                {client.preferredStylist || 'Any'}
                              </div>
                              {hasAllergy && (
                                <div className="mt-1 @[1020px]:hidden">
                                  {renderClientAllergyAlert(client, 'table')}
                                </div>
                              )}
                            </td>
                            <td className="hidden @[660px]:table-cell py-2 px-2.5 @[960px]:px-3 min-w-[175px] text-center align-middle text-slate-600 dark:text-zinc-300 tabular-nums">
                              <div className="font-medium text-slate-800 dark:text-zinc-200 whitespace-nowrap">
                                {client.phone}
                              </div>
                              {client.email && (
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug mt-0.5">
                                  {client.email}
                                </div>
                              )}
                            </td>
                            <td className="hidden @[580px]:table-cell py-2 px-2.5 @[960px]:px-3 text-center align-middle whitespace-nowrap">
                              <span className={getSegmentTextClass(client.segment)}>
                                {getSegmentDisplayLabel(client.segment)}
                              </span>
                            </td>
                            <td className="hidden @[860px]:table-cell py-2 px-2.5 @[960px]:px-3 text-center align-middle text-slate-600 dark:text-zinc-300 whitespace-normal break-words leading-snug">
                              {client.preferredStylist || 'Any'}
                            </td>
                            <td className="hidden @[1020px]:table-cell py-2 px-2.5 @[960px]:px-3 text-center align-middle max-w-[210px]">
                              {hasAllergy ? (
                                renderClientAllergyAlert(client, 'table')
                              ) : (
                                <span className="text-slate-400 dark:text-zinc-500">—</span>
                              )}
                            </td>
                            <td className="hidden @[920px]:table-cell py-2 px-2.5 @[960px]:px-3 text-center align-middle text-slate-600 dark:text-zinc-300 tabular-nums whitespace-nowrap">
                              {formatShortDate(client.lastVisit)}
                            </td>
                            <td className="hidden @[780px]:table-cell py-2 px-2.5 @[960px]:px-3 text-center align-middle tabular-nums">
                              <div className="font-medium text-slate-800 dark:text-zinc-200">
                                {client.totalVisits || 0} visits
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                {(client.loyaltyPoints || 0).toLocaleString('en-IN')} pts
                                {(client.walletBalance || 0) > 0
                                  ? ` · ₹${(client.walletBalance || 0).toLocaleString('en-IN')}`
                                  : ''}
                              </div>
                            </td>
                            <td className="py-2 px-2.5 @[960px]:px-3 text-center align-middle font-semibold text-slate-900 dark:text-white tabular-nums">
                              <div>₹{(client.totalSpent || 0).toLocaleString('en-IN')}</div>
                              {activePasses > 0 && (
                                <div className="text-[10px] font-medium text-teal-700 dark:text-teal-400 mt-0.5">
                                  {activePasses} pass{activePasses > 1 ? 'es' : ''}
                                </div>
                              )}
                              <div className="text-[10.5px] font-normal text-slate-500 dark:text-zinc-400 mt-0.5 @[780px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-zinc-300">Visits:</span>{' '}
                                {client.totalVisits || 0} · {(client.loyaltyPoints || 0).toLocaleString('en-IN')} pts
                                {(client.walletBalance || 0) > 0
                                  ? ` · ₹${(client.walletBalance || 0).toLocaleString('en-IN')} wallet`
                                  : ''}
                              </div>
                              <div className="text-[10.5px] font-normal text-slate-500 dark:text-zinc-400 mt-0.5 @[920px]:hidden">
                                <span className="font-semibold text-slate-600 dark:text-zinc-300">Last Visit:</span>{' '}
                                {formatShortDate(client.lastVisit)}
                              </div>
                            </td>
                            <td
                              className="py-2 pl-2 pr-3 @[960px]:px-3.5 text-center align-middle whitespace-nowrap"
                              onClick={(e) => e.stopPropagation()}
                            >
                              {(() => {
                                const isViewingDrawerOpen =
                                  panelMode === 'details' && Boolean(selectedClient);
                                return (
                                  <div className={SALON_TABLE_ACTION_GROUP_CLASS}>
                                    <SalonViewActionButton
                                      isSelected={
                                        selectedClient?._id === client._id &&
                                        panelMode === 'details'
                                      }
                                      onClick={() => handleSelectClient(client)}
                                      label={`View dossier for ${client.name}`}
                                    />
                                    {onNavigateToSchedule && (
                                      <button
                                        type="button"
                                        onClick={() =>
                                          onNavigateToSchedule({
                                            id: client._id,
                                            name: client.name,
                                            phone: client.phone,
                                          })
                                        }
                                        title={`Book visit for ${client.name}`}
                                        className={`tahoe-touch-target relative h-7 px-2 rounded-lg font-semibold text-[11px] inline-flex items-center justify-center gap-1 cursor-pointer shrink-0 ${SALON_MINT_BOOK_BTN_CLASS}`}
                                      >
                                        <CalendarPlus className="w-3 h-3 shrink-0" />
                                        <span>Book</span>
                                      </button>
                                    )}
                                    {onNavigateToChats && (
                                      <button
                                        type="button"
                                        onClick={() => onNavigateToChats(client.phone, client.name)}
                                        title={`Chat with ${client.name}`}
                                        className="tahoe-touch-target relative h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/[0.12] bg-white/90 hover:bg-sky-50/85 hover:border-sky-300/85 dark:bg-white/[0.05] dark:hover:bg-sky-500/15 dark:hover:border-sky-500/40 text-slate-700 hover:text-sky-700 dark:text-zinc-200 dark:hover:text-sky-300 font-semibold text-[11px] inline-flex items-center justify-center transition cursor-pointer shrink-0"
                                      >
                                        <span>Chat</span>
                                      </button>
                                    )}
                                    {!isViewingDrawerOpen && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() => handleOpenEdit(client)}
                                          title="Edit client"
                                          aria-label={`Edit ${client.name}`}
                                          className={getSalonTableIconBtnClass('sky')}
                                        >
                                          <Edit2 className="w-3.5 h-3.5" />
                                        </button>
                                        <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                                          <button
                                            type="button"
                                            onClick={(e) => {
                                              setDeleteConfirmAnchorRect(
                                                e.currentTarget.getBoundingClientRect()
                                              );
                                              setDeleteConfirmClient(client);
                                            }}
                                            title="Delete client"
                                            aria-label={`Delete ${client.name}`}
                                            className={getSalonTableIconBtnClass('rose')}
                                          >
                                            <Trash2 className="w-3.5 h-3.5" />
                                          </button>
                                        </RoleGuard>
                                      </>
                                    )}
                                  </div>
                                );
                              })()}
                            </td>
                          </tr>
                        );
                      })}
                    </tbody>
                  </table>
                </div>

                {/* Salon Phone Compact Single-Row List View (< md) */}
                <SalonMobileListContainer>
                  {pagedClients.map((client) => {
                    const isSelected =
                      selectedClient?._id === client._id && panelMode !== null;
                    return (
                      <SalonMobileListRow
                        key={`mob_list_client_${client._id}`}
                        isSelected={isSelected}
                        onClick={() => handleSelectClient(client)}
                        title={renderClientTierName(client, 'table')}
                        subtitle={`${client.phone} · ${client.preferredStylist || 'Any stylist'} · ${(client.loyaltyPoints || 0).toLocaleString('en-IN')} pts`}
                        trailingMetric={`₹${(client.walletBalance || 0).toLocaleString('en-IN')}`}
                        statusPill={
                          <span className={`text-[10.5px] font-semibold ${getSegmentTextClass(client.segment)}`}>
                            {getSegmentDisplayLabel(client.segment)}
                          </span>
                        }
                        actions={[
                          ...(onNavigateToSchedule
                            ? [
                                {
                                  id: 'book',
                                  label: 'Book Appointment',
                                  icon: <CalendarPlus className="w-3.5 h-3.5" />,
                                  tone: 'primary' as const,
                                  onClick: () =>
                                    onNavigateToSchedule({
                                      id: client._id,
                                      name: client.name,
                                      phone: client.phone,
                                    }),
                                },
                              ]
                            : []),
                          ...(onNavigateToChats
                            ? [
                                {
                                  id: 'chat',
                                  label: 'WhatsApp Chat',
                                  icon: <MessageSquare className="w-3.5 h-3.5" />,
                                  onClick: () => onNavigateToChats(client.phone, client.name),
                                },
                              ]
                            : []),
                          {
                            id: 'edit',
                            label: 'Edit Client',
                            icon: <Edit2 className="w-3.5 h-3.5" />,
                            onClick: () => handleOpenEdit(client),
                          },
                          {
                            id: 'delete',
                            label: 'Delete Client',
                            icon: <Trash2 className="w-3.5 h-3.5" />,
                            tone: 'danger',
                            onClick: () => {
                              setDeleteConfirmAnchorRect(document.body.getBoundingClientRect());
                              setDeleteConfirmClient(client);
                            },
                          },
                        ]}
                      />
                    );
                  })}
                </SalonMobileListContainer>

                {/* Tablet Responsive Client Cards (768px-1023px untouched) */}
                <div className={`hidden md:grid ${SALON_MOBILE_CARD_GRID_CLASS} p-2 md:pb-2 min-h-0 overflow-y-auto scrollbar-none`}>
                  {pagedClients.map((client) => {
                    const isSelected =
                      selectedClient?._id === client._id && panelMode !== null;
                    const genderLabel = formatClientGenderLabel(client.gender);
                    const clientAge = calculateAgeFromDob(client.dateOfBirth);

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
                        className={`p-3 md:p-2.5 rounded-xl salon-tahoe-grid-card flex flex-col justify-between gap-2 md:gap-2.5 transition cursor-pointer ${
                          isSelected ? 'salon-card-selected' : ''
                        }`}
                      >
                        <div className="space-y-1.5 md:space-y-1 min-w-0">
                          <div className="pb-1.5 border-b border-slate-100 dark:border-white/[0.06] flex md:hidden items-center justify-between gap-2 min-w-0">
                            <div className="min-w-0 flex-1 truncate leading-snug text-xs">
                              {renderClientTierName(client, 'card')}
                              {(genderLabel || clientAge !== null) && (
                                <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 tabular-nums">
                                  {genderLabel ? ` · ${genderLabel}` : ''}
                                  {clientAge !== null ? ` · ${clientAge}` : ''}
                                </span>
                              )}
                            </div>
                            <span className={`text-[11px] leading-snug font-semibold shrink-0 whitespace-nowrap ${getSegmentTextClass(client.segment)}`}>
                              {getSegmentDisplayLabel(client.segment)}
                            </span>
                          </div>
                          <div className="hidden md:flex pb-1.5 border-b border-slate-100 dark:border-white/[0.06] items-baseline justify-between gap-2 min-w-0">
                            <div className="min-w-0 flex-1 whitespace-normal break-words leading-snug">
                              {renderClientTierName(client, 'card')}
                              {genderLabel && (
                                <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                                  {' | '}
                                  {genderLabel}
                                </span>
                              )}
                              {clientAge !== null && (
                                <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                                  {' | '}
                                  {clientAge}
                                </span>
                              )}
                            </div>
                            <span className={`text-[11px] leading-snug font-semibold shrink-0 whitespace-nowrap ${getSegmentTextClass(client.segment)}`}>
                              {getSegmentDisplayLabel(client.segment)}
                            </span>
                          </div>

                          <div className="grid grid-cols-2 gap-x-2 gap-y-1.5 md:block md:space-y-0.5 text-[11px] leading-snug tabular-nums min-w-0">
                            <div className="min-w-0">
                              <SalonPhoneInline
                                phone={client.phone}
                                className="text-slate-700 dark:text-zinc-200 font-medium max-w-full"
                                iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                              />
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200 truncate">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal">Stylist: </span>
                              <span className="font-medium">{client.preferredStylist || 'Any'}</span>
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200 truncate">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal">Last: </span>
                              <span className="font-medium">
                                {client.lastVisit && !Number.isNaN(new Date(client.lastVisit).getTime())
                                  ? new Date(client.lastVisit).toLocaleDateString('en-GB')
                                  : 'No visits'}
                              </span>
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200 truncate">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal md:hidden">Pts: </span>
                              <span className="hidden md:inline text-slate-500 dark:text-zinc-400 font-normal">Loyalty Point: </span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                {(client.loyaltyPoints || 0).toLocaleString('en-IN')}
                              </span>
                            </div>
                            <div className="text-slate-800 dark:text-zinc-200 truncate">
                              <span className="text-slate-500 dark:text-zinc-400 font-normal md:hidden">Wallet: </span>
                              <span className="hidden md:inline text-slate-500 dark:text-zinc-400 font-normal">Wallet Balance: </span>
                              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                ₹{(client.walletBalance || 0).toLocaleString('en-IN')}
                              </span>
                            </div>
                            {client.email && (
                              <div className="min-w-0 col-span-2 md:col-span-1">
                                <SalonEmailInline
                                  email={client.email}
                                  className="text-slate-600 dark:text-zinc-300 max-w-full"
                                  iconClassName="w-3 h-3 text-slate-500 dark:text-zinc-400 shrink-0"
                                />
                              </div>
                            )}
                            {client.patchTestAlert?.trim() && (
                              <div className="col-span-2 md:col-span-1 min-w-0">
                                {renderClientAllergyAlert(client, 'card')}
                              </div>
                            )}
                          </div>
                        </div>

                        {renderClientCardFooterActions(client, 'mobile')}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
          </div>

          {/* ── RIGHT SPLIT INSPECTOR / MOBILE SHEET (Sibling in horizontal workspace row) ── */}
          <SalonSplitInspector
            isOpen={isAnyPanelOpen}
            panelKey={
              panelMode === 'details' && selectedClient
                ? `details-${selectedClient._id}`
                : panelMode
                ? `${panelMode}-${selectedClient?._id || 'new'}`
                : null
            }
            onClose={closeInspector}
            ariaLabel="Client Inspector Panel"
            surface={panelMode === 'details' ? 'slate' : 'glass'}
            size="standard"
          >
            {renderInspectorContent()}
          </SalonSplitInspector>
        </div>
      </div>
    </MotionConfig>
  );
};
