'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import { MotionConfig } from 'framer-motion';
import {
  Building2,
  CalendarPlus,
  CheckCircle2,
  Compass,
  Copy,
  Handshake,
  Inbox,
  ListChecks,
  Loader2,
  Lock,
  MessageSquare,
  Plus,
  RefreshCw,
  ShieldCheck,
  Sparkles,
  Trash2,
  X,
  XCircle,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import type { RealEstateProperty } from '@/types/realEstate';
import {
  BrokerListPagination,
  BrokerToolbarBar,
  BrokerToolbarOverflowMenu,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
  paginateSalonItems,
  useSalonDynamicPageSize,
} from './BrokerFilterPrimitives';
import {
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerSplitInspector,
  CP_CONTENT_SURFACE,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
  type BrokerSegmentedOption,
} from './BrokerTahoePrimitives';
import {
  formatInrCompact,
  formatInrRange,
} from './BrokerFrontOfficeInspectors';
import { ReConfirmDialog, ReEmptyState } from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { extractErrorMessage } from '../shared/realEstateUtils';

export type BrokerPropertiesMode =
  | 'folders'
  | 'all'
  | 'matchmaker'
  | 'cobroking'
  | 'import_queue';

type BrokerPoolProperty = RealEstateProperty & {
  ownerDetails?: {
    name?: string;
    phone?: string;
    flatNumber?: string;
    isMaskedForCoBroking?: boolean;
  };
  coBrokingDetails?: {
    isSharedOnNetwork?: boolean;
    partnerBrokerName?: string;
    partnerReraId?: string;
    splitTerms?: string;
    listingLocked?: boolean;
  };
};

interface MatchListingItem {
  kind: 'property' | 'unit';
  id: string;
  code: string;
  title: string;
  city: string;
  community: string;
  propertyType: string;
  listingType: 'Sale' | 'Rent' | 'Off-Plan';
  inventoryCategory: string;
  bedrooms: number;
  areaSqFt: number;
  price: number;
  vastuScore?: number;
  isCoBroking?: boolean;
  splitTerms?: string;
  score: number;
  reasons: string[];
}

interface MatchmakerRow {
  requirement: {
    _id: string;
    leadId: string;
    contactName: string;
    contactPhone: string;
    title: string;
    intent: string;
    bhkConfig?: string;
    budgetMin: number;
    budgetMax: number;
    preferredLocations: string[];
    preferredCity?: string;
    urgency: string;
    status: string;
    assignedAgentName?: string;
  };
  matchCount: number;
  topScore: number;
  matches: MatchListingItem[];
}

interface MandateLaunchRow {
  _id: string;
  mandateCode: string;
  projectId: string;
  projectName: string;
  developerName: string;
  mandateType: string;
  status: string;
  commissionSlabPct: number;
  volumeAcceleratorPct?: number;
  subBrokerDefaultSplitPct?: number;
  leadProtectionDays: number;
  targetUnits: number;
  unitsSoldCount: number;
  validTo: string;
  daysToExpiry: number;
  progressPct: number;
}

interface ListingImportRow {
  _id: string;
  sourceChannel: 'WhatsApp Group' | 'CSV Upload' | 'Portal Export' | 'Partner Forward';
  rawSnippet?: string;
  title: string;
  city: string;
  community: string;
  propertyType: string;
  listingType: 'Sale' | 'Rent' | 'Off-Plan';
  inventoryCategory: 'Primary Developer' | 'Resale Direct' | 'Rental' | 'Co-Broking Network';
  bedrooms: number;
  carpetAreaSqFt?: number;
  price: number;
  ownerMasked: boolean;
  partnerBrokerName?: string;
  splitTerms?: string;
  status: 'Pending Review' | 'Published' | 'Rejected';
  publishedPropertyId?: string;
  notes?: string;
  createdAt?: string;
}

interface BrokerPropertiesIntelligenceWorkspaceProps {
  mode: 'matchmaker' | 'cobroking' | 'import_queue';
  modeOptions: readonly BrokerSegmentedOption<BrokerPropertiesMode>[];
  onChangeMode: (next: BrokerPropertiesMode) => void;
  showKpiWidgets: boolean;
  onInventoryMutated: () => void;
  onNotify: (msg: string, type?: 'success' | 'error' | 'info') => void;
}

const TABLE_CELL_BORDER =
  'border-b border-slate-200/80 dark:border-white/[0.085] [&:not(:last-child)]:border-r [&:not(:last-child)]:border-slate-200/75 dark:[&:not(:last-child)]:border-white/[0.075]';
const SLATE_CARD =
  'p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10';
const VASTU_STUDIO_HREF =
  '/broker/vastu?returnTo=%2F%3Fvertical%3Dbroker_os%26tab%3Dbroker_os%26subtab%3Dproperties';

type RightInspectorState =
  | { kind: 'match-detail'; row: MatchmakerRow }
  | { kind: 'cobroke-edit'; property: BrokerPoolProperty }
  | { kind: 'import-add' }
  | { kind: 'import-detail'; item: ListingImportRow }
  | null;

export const BrokerPropertiesIntelligenceWorkspace: React.FC<
  BrokerPropertiesIntelligenceWorkspaceProps
> = ({ mode, modeOptions, onChangeMode, showKpiWidgets, onInventoryMutated, onNotify }) => {
  const router = useRouter();
  const [matchRows, setMatchRows] = useState<MatchmakerRow[]>([]);
  const [totalPoolCount, setTotalPoolCount] = useState(0);
  const [poolProperties, setPoolProperties] = useState<BrokerPoolProperty[]>([]);
  const [mandateLaunches, setMandateLaunches] = useState<MandateLaunchRow[]>([]);
  const [importItems, setImportItems] = useState<ListingImportRow[]>([]);

  const [loading, setLoading] = useState(true);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  const [coBrokeSubTab, setCoBrokeSubTab] = useState<'pool' | 'launches'>('pool');
  const [onlySharedCoBroke, setOnlySharedCoBroke] = useState(false);
  const [importStatusFilter, setImportStatusFilter] = useState<'all' | 'Pending Review' | 'Published' | 'Rejected'>('all');

  const [rightPanel, setRightPanel] = useState<RightInspectorState>(null);

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: 'table',
    hasKpiRow: showKpiWidgets,
    isFilterRailDocked: false,
    isRightInspectorOpen: Boolean(rightPanel),
    tableRowHeight: 62,
    extraTopOffset: mode !== 'matchmaker' ? 44 : 0,
  });

  // Co-broking edit form state
  const [cbShared, setCbShared] = useState(true);
  const [cbMasked, setCbMasked] = useState(true);
  const [cbSplitTerms, setCbSplitTerms] = useState('50/50');
  const [cbPartnerName, setCbPartnerName] = useState('');
  const [cbPartnerRera, setCbPartnerRera] = useState('');
  const [savingCoBroke, setSavingCoBroke] = useState(false);

  // Stage import form state
  const [impSource, setImpSource] = useState<ListingImportRow['sourceChannel']>('WhatsApp Group');
  const [impSnippet, setImpSnippet] = useState('');
  const [impTitle, setImpTitle] = useState('');
  const [impCity, setImpCity] = useState('Mumbai');
  const [impCommunity, setImpCommunity] = useState('');
  const [impListingType, setImpListingType] = useState<'Sale' | 'Rent' | 'Off-Plan'>('Sale');
  const [impCategory, setImpCategory] =
    useState<ListingImportRow['inventoryCategory']>('Resale Direct');
  const [impBedrooms, setImpBedrooms] = useState('3');
  const [impPrice, setImpPrice] = useState('');
  const [impArea, setImpArea] = useState('');
  const [impSplit, setImpSplit] = useState('50/50');
  const [impMasked, setImpMasked] = useState(true);
  const [savingImport, setSavingImport] = useState(false);
  const [busyImportId, setBusyImportId] = useState<string | null>(null);
  const [bookingMatchId, setBookingMatchId] = useState<string | null>(null);
  const [deleteImportAnchor, setDeleteImportAnchor] = useState<HTMLElement | null>(null);

  const handleModeSwitch = useCallback(
    (next: BrokerPropertiesMode) => {
      setPage(1);
      setRightPanel(null);
      onChangeMode(next);
    },
    [onChangeMode]
  );

  const loadData = useCallback(async () => {
    setLoading(true);
    setErrorMsg(null);
    try {
      const [matchRes, poolRes, queueRes] = await Promise.all([
        apiClient<{ results?: MatchmakerRow[]; totalPoolCount?: number }>(
          '/api/real-estate/broker/front-office/matchmaker'
        ),
        apiClient<{
          properties?: BrokerPoolProperty[];
          mandateLaunches?: MandateLaunchRow[];
        }>('/api/real-estate/broker/front-office/cobroking/pool'),
        apiClient<{ items?: ListingImportRow[] }>(
          '/api/real-estate/broker/front-office/import-queue'
        ),
      ]);
      if (matchRes?.results) setMatchRows(matchRes.results);
      if (typeof matchRes?.totalPoolCount === 'number') {
        setTotalPoolCount(matchRes.totalPoolCount);
      }
      if (poolRes?.properties) setPoolProperties(poolRes.properties);
      if (poolRes?.mandateLaunches) setMandateLaunches(poolRes.mandateLaunches);
      if (queueRes?.items) setImportItems(queueRes.items);
    } catch (err: unknown) {
      setErrorMsg(extractErrorMessage(err, 'Could not load Properties Intelligence data.'));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void loadData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [loadData]);

  useEffect(() => {
    const handleSync = () => {
      void loadData();
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('salon-data-updated', handleSync);
    return () => {
      window.removeEventListener('tharo:broker_data_updated', handleSync);
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('salon-data-updated', handleSync);
    };
  }, [loadData]);

  const queryLower = searchQuery.trim().toLowerCase();

  const filteredMatches = useMemo(() => {
    return matchRows.filter((row) => {
      if (!queryLower) return true;
      const hay = [
        row.requirement.title,
        row.requirement.contactName,
        row.requirement.contactPhone,
        ...(row.requirement.preferredLocations || []),
        ...row.matches.map((m) => `${m.title} ${m.community}`),
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(queryLower);
    });
  }, [matchRows, queryLower]);

  const filteredCoBrokeProps = useMemo(() => {
    return poolProperties.filter((p) => {
      if (onlySharedCoBroke && !p.coBrokingDetails?.isSharedOnNetwork) return false;
      if (!queryLower) return true;
      const hay = [
        p.title,
        p.propertyCode,
        p.city,
        p.community,
        p.coBrokingDetails?.partnerBrokerName,
      ]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(queryLower);
    });
  }, [poolProperties, onlySharedCoBroke, queryLower]);

  const filteredLaunches = useMemo(() => {
    return mandateLaunches.filter((m) => {
      if (!queryLower) return true;
      const hay = [m.projectName, m.developerName, m.mandateCode, m.mandateType]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(queryLower);
    });
  }, [mandateLaunches, queryLower]);

  const filteredImports = useMemo(() => {
    return importItems.filter((item) => {
      if (importStatusFilter !== 'all' && item.status !== importStatusFilter) return false;
      if (!queryLower) return true;
      const hay = [item.title, item.community, item.city, item.sourceChannel, item.partnerBrokerName]
        .filter(Boolean)
        .join(' ')
        .toLowerCase();
      return hay.includes(queryLower);
    });
  }, [importItems, importStatusFilter, queryLower]);

  const activeTotalItems =
    mode === 'matchmaker'
      ? filteredMatches.length
      : mode === 'cobroking'
      ? coBrokeSubTab === 'pool'
        ? filteredCoBrokeProps.length
        : filteredLaunches.length
      : filteredImports.length;

  const pagedMatches = useMemo(
    () => paginateSalonItems(filteredMatches, page, dynamicPageSize).pagedItems,
    [filteredMatches, page, dynamicPageSize]
  );
  const pagedCoBrokeProps = useMemo(
    () => paginateSalonItems(filteredCoBrokeProps, page, dynamicPageSize).pagedItems,
    [filteredCoBrokeProps, page, dynamicPageSize]
  );
  const pagedLaunches = useMemo(
    () => paginateSalonItems(filteredLaunches, page, dynamicPageSize).pagedItems,
    [filteredLaunches, page, dynamicPageSize]
  );
  const pagedImports = useMemo(
    () => paginateSalonItems(filteredImports, page, dynamicPageSize).pagedItems,
    [filteredImports, page, dynamicPageSize]
  );

  // KPIs
  const highFitMatchesCount = useMemo(
    () => matchRows.filter((r) => r.topScore >= 75).length,
    [matchRows]
  );
  const sharedCoBrokeCount = useMemo(
    () => poolProperties.filter((p) => p.coBrokingDetails?.isSharedOnNetwork).length,
    [poolProperties]
  );
  const pendingImportCount = useMemo(
    () => importItems.filter((i) => i.status === 'Pending Review').length,
    [importItems]
  );

  const openCoBrokeEditor = (property: BrokerPoolProperty) => {
    setCbShared(Boolean(property.coBrokingDetails?.isSharedOnNetwork));
    setCbMasked(property.ownerDetails?.isMaskedForCoBroking !== false);
    setCbSplitTerms(property.coBrokingDetails?.splitTerms || '50/50');
    setCbPartnerName(property.coBrokingDetails?.partnerBrokerName || '');
    setCbPartnerRera(property.coBrokingDetails?.partnerReraId || '');
    setRightPanel({ kind: 'cobroke-edit', property });
  };

  const handleSaveCoBroke = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rightPanel?.kind !== 'cobroke-edit') return;
    setSavingCoBroke(true);
    try {
      const res = await apiClient<{ property?: BrokerPoolProperty }>(
        `/api/real-estate/broker/front-office/properties/${rightPanel.property._id}/cobroking`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            isSharedOnNetwork: cbShared,
            isMaskedForCoBroking: cbMasked,
            splitTerms: cbSplitTerms.trim() || '50/50',
            partnerBrokerName: cbPartnerName.trim(),
            partnerReraId: cbPartnerRera.trim(),
          }),
        }
      );
      if (res?.property) {
        setPoolProperties((prev) =>
          prev.map((p) => (p._id === res.property!._id ? res.property! : p))
        );
        onInventoryMutated();
        onNotify(
          cbShared
            ? 'Listing shared to Co-Broking Pool with owner privacy settings.'
            : 'Listing removed from Co-Broking Pool.'
        );
        setRightPanel(null);
      }
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not save co-broking settings.'), 'error');
    } finally {
      setSavingCoBroke(false);
    }
  };

  const handleStageImport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!impTitle.trim() && !impSnippet.trim()) {
      onNotify('Enter a listing title or paste a WhatsApp snippet.', 'error');
      return;
    }
    setSavingImport(true);
    try {
      const res = await apiClient<{ item?: ListingImportRow }>(
        '/api/real-estate/broker/front-office/import-queue',
        {
          method: 'POST',
          body: JSON.stringify({
            sourceChannel: impSource,
            rawSnippet: impSnippet.trim() || undefined,
            title: impTitle.trim() || undefined,
            city: impCity.trim() || 'Mumbai',
            community: impCommunity.trim() || undefined,
            listingType: impListingType,
            inventoryCategory: impCategory,
            bedrooms: impBedrooms ? Number(impBedrooms) : undefined,
            price: impPrice ? Number(impPrice) : undefined,
            carpetAreaSqFt: impArea ? Number(impArea) : undefined,
            splitTerms: impSplit.trim() || '50/50',
            ownerMasked: impMasked,
          }),
        }
      );
      if (res?.item) {
        setImportItems((prev) => [res.item!, ...prev]);
        setImpSnippet('');
        setImpTitle('');
        setImpCommunity('');
        setImpPrice('');
        setImpArea('');
        setRightPanel({ kind: 'import-detail', item: res.item });
        onNotify('Listing staged in Import Review Queue.');
      }
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not stage listing.'), 'error');
    } finally {
      setSavingImport(false);
    }
  };

  const handlePublishImport = async (item: ListingImportRow) => {
    setBusyImportId(item._id);
    try {
      const res = await apiClient<{ item?: ListingImportRow }>(
        `/api/real-estate/broker/front-office/import-queue/${item._id}/publish`,
        { method: 'PATCH' }
      );
      if (res?.item) {
        setImportItems((prev) => prev.map((x) => (x._id === item._id ? res.item! : x)));
        setRightPanel({ kind: 'import-detail', item: res.item });
        onInventoryMutated();
        onNotify(`Published "${item.title}" to live inventory.`);
      }
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not publish listing.'), 'error');
    } finally {
      setBusyImportId(null);
    }
  };

  const handleRejectImport = async (item: ListingImportRow) => {
    setBusyImportId(item._id);
    try {
      const res = await apiClient<{ item?: ListingImportRow }>(
        `/api/real-estate/broker/front-office/import-queue/${item._id}/reject`,
        { method: 'PATCH' }
      );
      if (res?.item) {
        setImportItems((prev) => prev.map((x) => (x._id === item._id ? res.item! : x)));
        setRightPanel({ kind: 'import-detail', item: res.item });
        onNotify('Listing marked as Rejected.');
      }
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not reject listing.'), 'error');
    } finally {
      setBusyImportId(null);
    }
  };

  const handleDeleteImport = async (item: ListingImportRow) => {
    setBusyImportId(item._id);
    try {
      await apiClient(`/api/real-estate/broker/front-office/import-queue/${item._id}`, {
        method: 'DELETE',
      });
      setImportItems((prev) => prev.filter((x) => x._id !== item._id));
      setDeleteImportAnchor(null);
      setRightPanel(null);
      onNotify('Staged item removed from queue.');
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not delete staged item.'), 'error');
    } finally {
      setBusyImportId(null);
    }
  };

  const buildShortlistMessage = (row: MatchmakerRow) => {
    const lines = [
      `Hi ${row.requirement.contactName},`,
      `Here are curated property options matching your "${row.requirement.title}" brief (${formatInrRange(
        row.requirement.budgetMin,
        row.requirement.budgetMax
      )}):`,
      '',
      ...row.matches.slice(0, 5).map(
        (m, idx) =>
          `${idx + 1}. ${m.title} — ${formatInrCompact(m.price)}${
            m.community ? ` · ${m.community}` : ''
          }${m.areaSqFt ? ` · ${m.areaSqFt} sq.ft` : ''} (${m.score}% match)`
      ),
      '',
      'Reply with the option numbers you would like to visit this week.',
    ];
    return lines.join('\n');
  };

  const handleShareWhatsAppShortlist = (row: MatchmakerRow) => {
    const text = buildShortlistMessage(row);
    const digits = String(row.requirement.contactPhone || '').replace(/[^0-9]/g, '');
    const waPhone = digits.length === 10 ? `91${digits}` : digits;
    if (waPhone.length >= 10) {
      window.open(
        `https://wa.me/${waPhone}?text=${encodeURIComponent(text)}`,
        '_blank',
        'noopener,noreferrer'
      );
      onNotify('Opened WhatsApp shortlist draft.');
    } else {
      void navigator.clipboard?.writeText(text);
      onNotify('Shortlist copied to clipboard.');
    }
  };

  const handleCopyShortlist = (row: MatchmakerRow) => {
    const text = buildShortlistMessage(row);
    void navigator.clipboard?.writeText(text);
    onNotify('Formatted shortlist copied to clipboard.');
  };

  const handleBookVisitFromMatch = useCallback(async (row: MatchmakerRow, match: MatchListingItem) => {
    setBookingMatchId(match.id);
    try {
      const tomorrow = new Date();
      tomorrow.setDate(tomorrow.getDate() + 1);
      tomorrow.setHours(11, 0, 0, 0);
      await apiClient('/api/real-estate/broker/operations/visits', {
        method: 'POST',
        body: JSON.stringify({
          leadId: row.requirement.leadId,
          clientName: row.requirement.contactName,
          clientPhone: row.requirement.contactPhone,
          projectNameOrProperty: match.title,
          agentName: row.requirement.assignedAgentName || 'Channel Partner Desk',
          scheduledAt: tomorrow.toISOString(),
          notes: `Booked from Matchmaker (${match.score}% fit for "${row.requirement.title}")`,
        }),
      });
      onNotify(`Site visit scheduled for ${row.requirement.contactName} at ${match.title}.`);
    } catch (err: unknown) {
      onNotify(extractErrorMessage(err, 'Could not schedule site visit.'), 'error');
    } finally {
      setBookingMatchId(null);
    }
  }, [onNotify]);

  const inspectorKey = rightPanel
    ? rightPanel.kind === 'match-detail'
      ? `match-${rightPanel.row.requirement._id}`
      : rightPanel.kind === 'cobroke-edit'
      ? `cobroke-${rightPanel.property._id}`
      : rightPanel.kind === 'import-detail'
      ? `import-${rightPanel.item._id}`
      : 'import-add'
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 flex flex-col min-h-0 overflow-hidden space-y-3 @container">
        {/* Collapsible 4-Column Tahoe KPI Strip */}
        <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
          <BrokerKpiCard
            label="Matchable Stock"
            value={totalPoolCount}
            subtext="Active properties & mandate units"
            icon={<Building2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
            isActive={mode === 'matchmaker'}
            onClick={() => handleModeSwitch('matchmaker')}
          />
          <BrokerKpiCard
            label="High-Fit Briefs (≥75%)"
            value={highFitMatchesCount}
            subtext={`${matchRows.length} active buyer briefs scored`}
            icon={<Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            isActive={false}
            onClick={() => handleModeSwitch('matchmaker')}
          />
          <BrokerKpiCard
            label="Shared Co-Broking"
            value={sharedCoBrokeCount}
            subtext={`${mandateLaunches.length} developer mandates`}
            icon={<Handshake className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
            isActive={mode === 'cobroking'}
            onClick={() => handleModeSwitch('cobroking')}
          />
          <BrokerKpiCard
            label="Pending Import Review"
            value={pendingImportCount}
            subtext={`${importItems.length} total staged listings`}
            icon={<Inbox className="w-4 h-4 text-amber-500 dark:text-amber-400" />}
            isActive={mode === 'import_queue'}
            onClick={() => handleModeSwitch('import_queue')}
          />
        </BrokerKpiStrip>

        {/* Main Split Row */}
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
          <div className="flex-1 min-w-0 w-full @container flex flex-col min-h-0 gap-3 overflow-hidden">
            {/* Unified Concentric Upper Toolbar */}
            <BrokerToolbarBar
              nowrap
              compactThreshold={860}
              workspaceId="broker-os-workspace"
              className="shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                <BrokerSegmentedControl<BrokerPropertiesMode>
                  layoutId="broker-properties-browse-mode"
                  ariaLabel="Properties workspace mode"
                  value={mode}
                  onChange={handleModeSwitch}
                  options={modeOptions}
                  equalWidth={false}
                />
                <BrokerToolbarSearch
                  value={searchQuery}
                  onChange={(val) => {
                    setSearchQuery(val);
                    setPage(1);
                  }}
                  placeholder={
                    mode === 'matchmaker'
                      ? 'Search buyer brief, location or matched unit'
                      : mode === 'cobroking'
                      ? 'Search shared property, partner or mandate'
                      : 'Search staged title, locality or channel'
                  }
                  surface="toolbar"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <BrokerListPagination
                  page={page}
                  totalItems={activeTotalItems}
                  pageSize={dynamicPageSize}
                  onPageChange={setPage}
                />
                <BrokerToolbarOverflowMenu
                  items={[
                    {
                      id: 'open-vastu-studio',
                      label: 'Floor Plan & Vastu Studio',
                      icon: <Compass className="w-4 h-4 shrink-0 text-emerald-600" />,
                      onClick: () => {
                        router.push(VASTU_STUDIO_HREF);
                      },
                      tooltip: 'Open Floor Plan & Vastu Studio',
                    },
                    {
                      id: 'refresh-a2',
                      label: 'Refresh',
                      icon: <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />,
                      onClick: () => void loadData(),
                      tooltip: 'Refresh Properties Data',
                    },
                  ]}
                />
                {mode === 'import_queue' ? (
                  rightPanel?.kind !== 'import-add' && (
                    <BrokerToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label="Stage Listing"
                      mobileLabel="Stage"
                      onClick={() => setRightPanel({ kind: 'import-add' })}
                    />
                  )
                ) : (
                  <BrokerToolbarPrimaryButton
                    icon={<Compass className="w-3.5 h-3.5" />}
                    label="Vastu Studio"
                    mobileLabel="Vastu"
                    onClick={() => {
                      router.push(VASTU_STUDIO_HREF);
                    }}
                  />
                )}
              </div>
            </BrokerToolbarBar>

            {/* Sub-mode Controls for Co-Broking & Import Queue */}
            {mode === 'cobroking' && (
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <BrokerSegmentedControl<'pool' | 'launches'>
                  layoutId="cobroke-submode"
                  ariaLabel="Co-broking or launches"
                  value={coBrokeSubTab}
                  onChange={(v) => {
                    setCoBrokeSubTab(v);
                    setPage(1);
                  }}
                  options={[
                    { value: 'pool', label: `Co-Broking Pool (${poolProperties.length})` },
                    { value: 'launches', label: `Mandate EOI & Launches (${mandateLaunches.length})` },
                  ]}
                  equalWidth={false}
                />
                {coBrokeSubTab === 'pool' && (
                  <button
                    type="button"
                    onClick={() => {
                      setOnlySharedCoBroke((prev) => !prev);
                      setPage(1);
                    }}
                    className={`h-8 px-3 rounded-xl text-xs font-semibold border transition cursor-pointer ${
                      onlySharedCoBroke
                        ? 'bg-emerald-600/12 border-emerald-500/35 text-emerald-800 dark:text-emerald-300'
                        : 'bg-white/85 dark:bg-white/[0.05] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                    }`}
                  >
                    {onlySharedCoBroke ? 'Showing Shared Only' : 'Filter: Shared Only'}
                  </button>
                )}
              </div>
            )}

            {mode === 'import_queue' && (
              <div className="flex items-center gap-2 shrink-0">
                <BrokerSegmentedControl<'all' | 'Pending Review' | 'Published' | 'Rejected'>
                  layoutId="import-queue-status"
                  ariaLabel="Import queue status filter"
                  value={importStatusFilter}
                  onChange={(v) => {
                    setImportStatusFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { value: 'all', label: `All (${importItems.length})` },
                    { value: 'Pending Review', label: `Pending (${pendingImportCount})` },
                    { value: 'Published', label: 'Published' },
                    { value: 'Rejected', label: 'Rejected' },
                  ]}
                  equalWidth={false}
                />
              </div>
            )}

            {errorMsg && (
              <div className="px-3.5 py-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 flex items-center justify-between gap-3 text-xs text-amber-900 dark:text-amber-200 shrink-0">
                <span>{errorMsg}</span>
                <button
                  type="button"
                  onClick={() => void loadData()}
                  className="font-semibold underline cursor-pointer shrink-0"
                >
                  Retry
                </button>
              </div>
            )}

            {/* Main Content Canvas */}
            <div className={`${CP_CONTENT_SURFACE} flex-1 min-h-0 flex flex-col overflow-hidden`}>
              {loading ? (
                <div className="flex-1 flex flex-col items-center justify-center py-16 gap-2 text-xs text-slate-500 dark:text-zinc-400">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                  <span>Scoring inventory and loading workspace</span>
                </div>
              ) : mode === 'matchmaker' ? (
                /* ── VIEW 1: DETERMINISTIC INVENTORY MATCHMAKER ── */
                pagedMatches.length === 0 ? (
                  <div className="p-8">
                    <ReEmptyState
                      icon={<Sparkles className="w-6 h-6" />}
                      title="No active buyer briefs to match yet"
                      description="Add structured buyer requirements under Clients -> Requirements to automatically score and rank matching properties and mandate units."
                    />
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto overflow-x-hidden">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#181920]/95 backdrop-blur-sm">
                        <tr>
                          <th
                            className={`px-3.5 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Buyer Requirement
                          </th>
                          <th
                            className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Budget (₹)
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Matches
                          </th>
                          <th
                            className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Top Fit Score
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap w-16 ${TABLE_CELL_BORDER}`}
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedMatches.map((row) => {
                          const isSelected =
                            rightPanel?.kind === 'match-detail' &&
                            rightPanel.row.requirement._id === row.requirement._id;
                          return (
                            <tr
                              key={row.requirement._id}
                              onClick={() => setRightPanel({ kind: 'match-detail', row })}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.09]'
                                  : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.03]'
                              }`}
                            >
                              <td
                                className={`px-3.5 py-2.5 text-left align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                  {row.requirement.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums whitespace-normal break-words">
                                  {row.requirement.contactName} · {row.requirement.contactPhone}
                                </div>
                                <div className="@[620px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                                  Budget: {formatInrRange(row.requirement.budgetMin, row.requirement.budgetMax)}
                                </div>
                                <div className="@[760px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5 tabular-nums">
                                  Top Fit: {row.topScore > 0 ? `${row.topScore}%` : 'No matches yet'}
                                </div>
                              </td>
                              <td
                                className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                  {formatInrRange(row.requirement.budgetMin, row.requirement.budgetMax)}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  {row.requirement.intent} · {row.requirement.bhkConfig || 'Any'}
                                </div>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                <span className="font-bold text-slate-900 dark:text-white">
                                  {row.matchCount}
                                </span>{' '}
                                <span className="text-slate-500 dark:text-zinc-400">units</span>
                              </td>
                              <td
                                className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                {row.topScore > 0 ? (
                                  <span
                                    className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                      row.topScore >= 80
                                        ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                        : row.topScore >= 60
                                        ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                        : 'bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-zinc-300'
                                    }`}
                                  >
                                    {row.topScore}% Match
                                  </span>
                                ) : (
                                  <span className="text-slate-400 dark:text-zinc-500">No fit</span>
                                )}
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  data-tahoe-tooltip="Inspect Matched Units"
                                  aria-label="Inspect Matched Units"
                                  onClick={() => setRightPanel({ kind: 'match-detail', row })}
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                >
                                  <ListChecks className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              ) : mode === 'cobroking' && coBrokeSubTab === 'pool' ? (
                /* ── VIEW 2A: CO-BROKING POOL (@container CARD GRID) ── */
                pagedCoBrokeProps.length === 0 ? (
                  <div className="p-8">
                    <ReEmptyState
                      icon={<Handshake className="w-6 h-6" />}
                      title="No properties in Co-Broking Pool"
                      description="Add properties in All Stock or clear the Shared Only filter to configure co-broking split terms and owner phone masking."
                    />
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto p-3.5 sm:p-4">
                    <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[880px]:grid-cols-3 gap-3.5">
                      {pagedCoBrokeProps.map((prop) => {
                        const shared = Boolean(prop.coBrokingDetails?.isSharedOnNetwork);
                        const masked = prop.ownerDetails?.isMaskedForCoBroking !== false;
                        return (
                          <div
                            key={prop._id}
                            onClick={() => openCoBrokeEditor(prop)}
                            className="h-full flex flex-col justify-between rounded-2xl p-4 bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.08] hover:border-emerald-600/35 dark:hover:border-emerald-400/30 shadow-2xs transition-colors cursor-pointer"
                          >
                            <div className="space-y-2 min-w-0">
                              <div className="flex items-start justify-between gap-2">
                                <h3 className="text-xs sm:text-[13px] font-bold text-slate-900 dark:text-slate-100 whitespace-normal break-words leading-snug">
                                  {prop.title}
                                </h3>
                                <span
                                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold shrink-0 ${
                                    shared
                                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-400'
                                  }`}
                                >
                                  {shared ? 'Shared' : 'Private'}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                {prop.community ? `${prop.community}, ` : ''}
                                {prop.city} · {prop.bedrooms > 0 ? `${prop.bedrooms} BHK` : prop.propertyType}
                                {prop.carpetAreaSqFt ? ` · ${prop.carpetAreaSqFt} sq.ft` : ''}
                              </div>
                              <div className="flex flex-wrap items-center gap-1.5 text-[10.5px]">
                                <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-700 dark:text-zinc-300 font-medium tabular-nums">
                                  Split: {prop.coBrokingDetails?.splitTerms || '50/50'}
                                </span>
                                {masked && (
                                  <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 font-medium">
                                    <Lock className="w-2.5 h-2.5" />
                                    <span>Owner Masked</span>
                                  </span>
                                )}
                              </div>
                            </div>

                            <div className="mt-auto pt-2.5 mt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                              <span className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white tabular-nums">
                                {formatInrCompact(prop.price)}
                              </span>
                              <button
                                type="button"
                                onClick={(e) => {
                                  e.stopPropagation();
                                  openCoBrokeEditor(prop);
                                }}
                                data-tahoe-tooltip="Configure Co-Broking"
                                className="h-7 px-2.5 inline-flex items-center justify-center gap-1.5 rounded-lg bg-slate-100 hover:bg-emerald-50 text-slate-700 hover:text-emerald-700 dark:bg-white/[0.06] dark:hover:bg-emerald-500/15 dark:text-slate-200 dark:hover:text-emerald-300 border border-slate-200/70 dark:border-white/[0.08] text-[11px] font-semibold transition-colors shrink-0 cursor-pointer"
                              >
                                <ListChecks className="w-3.5 h-3.5 shrink-0" />
                                <span>Action</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )
              ) : mode === 'cobroking' ? (
                /* ── VIEW 2B: MANDATE EOI & LAUNCHES TABLE ── */
                pagedLaunches.length === 0 ? (
                  <div className="p-8">
                    <ReEmptyState
                      icon={<Building2 className="w-6 h-6" />}
                      title="No developer mandates active yet"
                      description="Create a developer mandate from Folders -> New Mandate to track EOI launches, volume slabs, and sales velocity."
                    />
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto overflow-x-hidden">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#181920]/95 backdrop-blur-sm">
                        <tr>
                          <th
                            className={`px-3.5 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Mandate Project &amp; Builder
                          </th>
                          <th
                            className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Slab &amp; Split
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            EOI / Booked Target
                          </th>
                          <th
                            className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Validity &amp; Tag Window
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedLaunches.map((m) => (
                          <tr
                            key={m._id}
                            className="hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors"
                          >
                            <td
                              className={`px-3.5 py-2.5 text-left align-middle ${TABLE_CELL_BORDER}`}
                            >
                              <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                {m.projectName}{' '}
                                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                                  ({m.mandateCode})
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                {m.developerName} · {m.mandateType}
                              </div>
                            </td>
                            <td
                              className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                            >
                              <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {m.commissionSlabPct}%
                                {m.volumeAcceleratorPct ? ` (+${m.volumeAcceleratorPct}%)` : ''}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                Sub-broker {m.subBrokerDefaultSplitPct || 50}%
                              </div>
                            </td>
                            <td
                              className={`px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                            >
                              <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                {m.unitsSoldCount} / {m.targetUnits} units ({m.progressPct}%)
                              </div>
                              <div className="w-28 h-1.5 mx-auto mt-1 rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                                <div
                                  className="h-full rounded-full bg-emerald-600"
                                  style={{ width: `${m.progressPct}%` }}
                                />
                              </div>
                            </td>
                            <td
                              className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                            >
                              <div className="font-medium text-slate-800 dark:text-zinc-200">
                                {m.daysToExpiry > 0 ? `${m.daysToExpiry}d left` : 'Expired'}
                              </div>
                              <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                {m.leadProtectionDays}d CP lock-in
                              </div>
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )
              ) : (
                /* ── VIEW 3: LISTING IMPORT REVIEW QUEUE ── */
                pagedImports.length === 0 ? (
                  <div className="p-8">
                    <ReEmptyState
                      icon={<Inbox className="w-6 h-6" />}
                      title="Import Review Queue is clear"
                      description="Paste raw WhatsApp broker-group messages or CSV listing rows here to auto-extract price, BHK, and area before publishing live."
                      action={
                        <button
                          type="button"
                          onClick={() => setRightPanel({ kind: 'import-add' })}
                          className={CP_PRIMARY_BTN}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Stage Listing</span>
                        </button>
                      }
                    />
                  </div>
                ) : (
                  <div className="flex-1 overflow-y-auto overflow-x-hidden">
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#181920]/95 backdrop-blur-sm">
                        <tr>
                          <th
                            className={`px-3.5 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Staged Listing
                          </th>
                          <th
                            className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Source &amp; Category
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Price (₹)
                          </th>
                          <th
                            className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Review Status
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap w-16 ${TABLE_CELL_BORDER}`}
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedImports.map((item) => {
                          const isSelected =
                            rightPanel?.kind === 'import-detail' &&
                            rightPanel.item._id === item._id;
                          return (
                            <tr
                              key={item._id}
                              onClick={() => setRightPanel({ kind: 'import-detail', item })}
                              className={`cursor-pointer transition-colors ${
                                isSelected
                                  ? 'bg-emerald-500/[0.06] dark:bg-emerald-500/[0.09]'
                                  : 'hover:bg-slate-50/90 dark:hover:bg-white/[0.03]'
                              }`}
                            >
                              <td
                                className={`px-3.5 py-2.5 text-left align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                  {item.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                                  {item.community ? `${item.community}, ` : ''}
                                  {item.city} · {item.bedrooms} BHK
                                  {item.carpetAreaSqFt ? ` · ${item.carpetAreaSqFt} sq.ft` : ''}
                                </div>
                                <div className="@[760px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                                  Status: {item.status}
                                </div>
                              </td>
                              <td
                                className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-medium text-slate-800 dark:text-zinc-200">
                                  {item.sourceChannel}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  {item.inventoryCategory}
                                </div>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle tabular-nums font-semibold text-slate-900 dark:text-zinc-100 ${TABLE_CELL_BORDER}`}
                              >
                                {formatInrCompact(item.price)}
                              </td>
                              <td
                                className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <span
                                  className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                    item.status === 'Published'
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : item.status === 'Rejected'
                                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                                      : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                  }`}
                                >
                                  {item.status}
                                </span>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  data-tahoe-tooltip="Review Staged Listing"
                                  aria-label="Review Staged Listing"
                                  onClick={() => setRightPanel({ kind: 'import-detail', item })}
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                >
                                  <ListChecks className="w-3.5 h-3.5" />
                                </button>
                              </td>
                            </tr>
                          );
                        })}
                      </tbody>
                    </table>
                  </div>
                )
              )}
            </div>
          </div>

          {/* Right Split Inspector (Mandatory operational surface="slate") */}
          <BrokerSplitInspector
            isOpen={Boolean(rightPanel)}
            panelKey={inspectorKey}
            onClose={() => setRightPanel(null)}
            ariaLabel="Properties Intelligence Inspector"
            size={rightPanel?.kind === 'match-detail' ? 'wide' : 'standard'}
            surface="slate"
            workspaceId="broker-os-workspace"
          >
            {/* 1. Matchmaker Shortlist Inspector */}
            {rightPanel?.kind === 'match-detail' && (
              <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      {rightPanel.row.requirement.title}
                    </h3>
                    <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 tabular-nums mt-0.5">
                      {rightPanel.row.requirement.contactName} ·{' '}
                      {formatInrRange(
                        rightPanel.row.requirement.budgetMin,
                        rightPanel.row.requirement.budgetMax
                      )}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRightPanel(null)}
                    aria-label="Close matchmaker inspector"
                    className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="px-4 pb-2.5 flex items-center gap-1.5 flex-wrap shrink-0">
                  <button
                    type="button"
                    disabled={rightPanel.row.matches.length === 0}
                    onClick={() => handleShareWhatsAppShortlist(rightPanel.row)}
                    className={CP_PRIMARY_BTN}
                  >
                    <MessageSquare className="w-3.5 h-3.5" />
                    <span>Share Shortlist</span>
                  </button>
                  <button
                    type="button"
                    disabled={rightPanel.row.matches.length === 0}
                    onClick={() => handleCopyShortlist(rightPanel.row)}
                    className={CP_SECONDARY_BTN}
                  >
                    <Copy className="w-3.5 h-3.5" />
                    <span>Copy Brief</span>
                  </button>
                </div>

                <div className="flex-1 min-h-0 px-4 pb-4 overflow-y-auto overscroll-contain space-y-2.5 text-xs">
                  {rightPanel.row.matches.length === 0 ? (
                    <div className={`${SLATE_CARD} text-center py-6 space-y-1`}>
                      <div className="font-semibold text-slate-800 dark:text-zinc-200">
                        No strong inventory matches yet
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Add more properties or widen the buyer budget band to see ranked matches.
                      </p>
                    </div>
                  ) : (
                    rightPanel.row.matches.map((m) => (
                      <div key={`${m.kind}-${m.id}`} className={`${SLATE_CARD} space-y-2`}>
                        <div className="flex items-start justify-between gap-2">
                          <div className="min-w-0">
                            <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                              {m.title}
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 tabular-nums">
                              {m.community ? `${m.community}, ` : ''}
                              {m.city} · {m.bedrooms > 0 ? `${m.bedrooms} BHK` : m.propertyType}
                              {m.areaSqFt ? ` · ${m.areaSqFt} sq.ft` : ''}
                            </div>
                          </div>
                          <span className="px-2 py-0.5 rounded-full text-[11px] font-bold bg-emerald-500/15 text-emerald-700 dark:text-emerald-300 tabular-nums shrink-0">
                            {m.score}% Fit
                          </span>
                        </div>

                        <div className="flex flex-wrap gap-1">
                          {m.reasons.map((reason) => (
                            <span
                              key={reason}
                              className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-[10.5px] font-medium text-slate-600 dark:text-zinc-300"
                            >
                              {reason}
                            </span>
                          ))}
                        </div>

                        <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-between gap-2">
                          <span className="font-bold text-slate-900 dark:text-white tabular-nums">
                            {formatInrCompact(m.price)}
                          </span>
                          <div className="flex items-center gap-2.5 shrink-0">
                            <button
                              type="button"
                              disabled={bookingMatchId === m.id}
                              onClick={() => void handleBookVisitFromMatch(rightPanel.row, m)}
                              className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-emerald-500/12 hover:bg-emerald-500/20 text-[11px] font-semibold text-emerald-700 dark:text-emerald-300 transition cursor-pointer disabled:opacity-50"
                            >
                              {bookingMatchId === m.id ? (
                                <Loader2 className="w-3 h-3 animate-spin" />
                              ) : (
                                <CalendarPlus className="w-3 h-3" />
                              )}
                              <span>Book Visit</span>
                            </button>
                            <a
                              href={`/broker/vastu?mode=analysis&${
                                m.kind === 'unit' ? 'unitId' : 'propertyId'
                              }=${encodeURIComponent(m.id)}&autoload=1&returnTo=${encodeURIComponent(
                                '/?vertical=broker_os&tab=broker_os&subtab=properties'
                              )}`}
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-slate-700 dark:text-zinc-300 hover:text-emerald-700 dark:hover:text-emerald-400"
                            >
                              <Compass className="w-3.5 h-3.5" />
                              <span>
                                {typeof m.vastuScore === 'number'
                                  ? `Vastu ${m.vastuScore}%`
                                  : 'Vastu'}
                              </span>
                            </a>
                          </div>
                        </div>
                      </div>
                    ))
                  )}
                </div>
              </div>
            )}

            {/* 2. Co-Broking Configuration Inspector */}
            {rightPanel?.kind === 'cobroke-edit' && (
              <form
                onSubmit={handleSaveCoBroke}
                className="flex flex-col flex-1 min-h-0 overflow-hidden"
              >
                <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      Co-Broking &amp; Privacy
                    </h3>
                    <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words">
                      {rightPanel.property.title}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRightPanel(null)}
                    aria-label="Close co-broking panel"
                    className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 px-4 pb-3 overflow-y-auto overscroll-contain space-y-3 text-xs">
                  <label className={`${SLATE_CARD} flex items-center justify-between gap-3 cursor-pointer`}>
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-zinc-100">
                        Share on Co-Broking Pool
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Allow trusted sub-brokers to pitch this unit
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={cbShared}
                      onChange={(e) => setCbShared(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                    />
                  </label>

                  <label className={`${SLATE_CARD} flex items-center justify-between gap-3 cursor-pointer`}>
                    <div>
                      <div className="font-semibold text-slate-900 dark:text-zinc-100">
                        Mask Owner Phone &amp; Flat No
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                        Prevents direct owner circumvention
                      </div>
                    </div>
                    <input
                      type="checkbox"
                      checked={cbMasked}
                      onChange={(e) => setCbMasked(e.target.checked)}
                      className="w-4 h-4 accent-emerald-600 cursor-pointer"
                    />
                  </label>

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Brokerage Split Terms</label>
                    <ReSelect
                      value={cbSplitTerms}
                      onChange={setCbSplitTerms}
                      options={[
                        { value: '50/50', label: '50 / 50 Equal Split' },
                        { value: '60/40', label: '60 / 40 Listing Heavy' },
                        { value: '70/30', label: '70 / 30 Mandate Split' },
                        { value: 'Side-by-Side', label: 'Side-by-Side (Each Side Own Client)' },
                      ]}
                      ariaLabel="Split terms"
                    />
                  </div>

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Co-Broker Agency Name (optional)</label>
                    <input
                      type="text"
                      value={cbPartnerName}
                      onChange={(e) => setCbPartnerName(e.target.value)}
                      placeholder="e.g. Prime Horizon Realtors"
                      className={CP_INPUT}
                    />
                  </div>

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Partner RERA ID (optional)</label>
                    <input
                      type="text"
                      value={cbPartnerRera}
                      onChange={(e) => setCbPartnerRera(e.target.value)}
                      placeholder="A51800099123"
                      className={`${CP_INPUT} tabular-nums`}
                    />
                  </div>

                  <a
                    href={`/broker/vastu?mode=analysis&propertyId=${encodeURIComponent(
                      rightPanel.property._id
                    )}&autoload=1&returnTo=${encodeURIComponent(
                      '/?vertical=broker_os&tab=broker_os&subtab=properties'
                    )}`}
                    className={`${CP_SECONDARY_BTN} w-full`}
                  >
                    <Compass className="w-3.5 h-3.5 text-emerald-600" />
                    <span>Open in Floor Plan &amp; Vastu Studio</span>
                  </a>
                </div>

                <div className="px-4 py-3 flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRightPanel(null)}
                    className={CP_SECONDARY_BTN}
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={savingCoBroke} className={CP_PRIMARY_BTN}>
                    {savingCoBroke ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ShieldCheck className="w-3.5 h-3.5" />
                    )}
                    <span>Save Settings</span>
                  </button>
                </div>
              </form>
            )}

            {/* 3. Stage Listing Import Panel */}
            {rightPanel?.kind === 'import-add' && (
              <form
                onSubmit={handleStageImport}
                className="flex flex-col flex-1 min-h-0 overflow-hidden"
              >
                <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-bold text-slate-900 dark:text-white leading-snug">
                      Stage Listing for Review
                    </h3>
                    <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                      Paste a WhatsApp forward to auto-extract BHK, ₹ price &amp; area
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRightPanel(null)}
                    aria-label="Close stage listing panel"
                    className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 px-4 pb-3 overflow-y-auto overscroll-contain space-y-3 text-xs">
                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Source Channel</label>
                    <ReSelect
                      value={impSource}
                      onChange={(v) => setImpSource(v as ListingImportRow['sourceChannel'])}
                      options={[
                        { value: 'WhatsApp Group', label: 'WhatsApp Broker Group' },
                        { value: 'Partner Forward', label: 'Sub-Broker Forward' },
                        { value: 'CSV Upload', label: 'CSV / Sheet Row' },
                        { value: 'Portal Export', label: 'Portal Export' },
                      ]}
                      ariaLabel="Import source channel"
                    />
                  </div>

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Raw WhatsApp / Listing Text (auto-parses ₹ &amp; BHK)</label>
                    <textarea
                      rows={3}
                      value={impSnippet}
                      onChange={(e) => setImpSnippet(e.target.value)}
                      placeholder="3 BHK sea-view in Worli, 1450 sqft carpet, asking 6.5 Cr negotiable, 2 parking, side-by-side"
                      className={`${CP_INPUT} resize-none`}
                    />
                  </div>

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Listing Title (optional if snippet pasted)</label>
                    <input
                      type="text"
                      value={impTitle}
                      onChange={(e) => setImpTitle(e.target.value)}
                      placeholder="e.g. 3 BHK Higher Floor · Lodha Park"
                      className={CP_INPUT}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>City</label>
                      <input
                        type="text"
                        value={impCity}
                        onChange={(e) => setImpCity(e.target.value)}
                        className={CP_INPUT}
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Locality / Micro-Market</label>
                      <input
                        type="text"
                        value={impCommunity}
                        onChange={(e) => setImpCommunity(e.target.value)}
                        placeholder="Worli / Bandra"
                        className={CP_INPUT}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Listing Type</label>
                      <ReSelect
                        value={impListingType}
                        onChange={(v) => setImpListingType(v as 'Sale' | 'Rent' | 'Off-Plan')}
                        options={[
                          { value: 'Sale', label: 'Sale / Resale' },
                          { value: 'Rent', label: 'Rent / Lease' },
                          { value: 'Off-Plan', label: 'Primary / New Launch' },
                        ]}
                        ariaLabel="Listing type"
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Inventory Bucket</label>
                      <ReSelect
                        value={impCategory}
                        onChange={(v) =>
                          setImpCategory(v as ListingImportRow['inventoryCategory'])
                        }
                        options={[
                          { value: 'Resale Direct', label: 'Resale Direct' },
                          { value: 'Co-Broking Network', label: 'Co-Broking Network' },
                          { value: 'Primary Developer', label: 'Primary Developer' },
                          { value: 'Rental', label: 'Rental' },
                        ]}
                        ariaLabel="Inventory category"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>BHK</label>
                      <input
                        type="number"
                        min={0}
                        max={20}
                        value={impBedrooms}
                        onChange={(e) => setImpBedrooms(e.target.value)}
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Carpet Sq.Ft</label>
                      <input
                        type="number"
                        min={0}
                        value={impArea}
                        onChange={(e) => setImpArea(e.target.value)}
                        placeholder="1350"
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Price (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={impPrice}
                        onChange={(e) => setImpPrice(e.target.value)}
                        placeholder="Auto"
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5 items-end">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Split Terms</label>
                      <input
                        type="text"
                        value={impSplit}
                        onChange={(e) => setImpSplit(e.target.value)}
                        className={CP_INPUT}
                      />
                    </div>
                    <label className="flex items-center gap-2 h-9 px-2.5 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 cursor-pointer">
                      <input
                        type="checkbox"
                        checked={impMasked}
                        onChange={(e) => setImpMasked(e.target.checked)}
                        className="w-3.5 h-3.5 accent-emerald-600"
                      />
                      <span className="text-[11.5px] font-medium text-slate-700 dark:text-zinc-200">
                        Mask Owner
                      </span>
                    </label>
                  </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-end gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => setRightPanel(null)}
                    className={CP_SECONDARY_BTN}
                  >
                    Cancel
                  </button>
                  <button type="submit" disabled={savingImport} className={CP_PRIMARY_BTN}>
                    {savingImport ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Plus className="w-3.5 h-3.5" />
                    )}
                    <span>Add to Queue</span>
                  </button>
                </div>
              </form>
            )}

            {/* 4. Staged Import Review Inspector */}
            {rightPanel?.kind === 'import-detail' && (
              <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
                <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                      {rightPanel.item.title}
                    </h3>
                    <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                      {rightPanel.item.sourceChannel} · {rightPanel.item.status}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRightPanel(null)}
                    aria-label="Close review panel"
                    className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 px-4 pb-4 overflow-y-auto overscroll-contain space-y-3 text-xs">
                  <div className={SLATE_CARD}>
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">Asking Price</div>
                        <div className="font-bold text-slate-900 dark:text-white tabular-nums mt-0.5">
                          {formatInrCompact(rightPanel.item.price)}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">Configuration</div>
                        <div className="font-medium text-slate-800 dark:text-zinc-200 tabular-nums mt-0.5">
                          {rightPanel.item.bedrooms} BHK ·{' '}
                          {rightPanel.item.carpetAreaSqFt
                            ? `${rightPanel.item.carpetAreaSqFt} sq.ft`
                            : rightPanel.item.propertyType}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">Location</div>
                        <div className="font-medium text-slate-800 dark:text-zinc-200 mt-0.5 whitespace-normal break-words">
                          {rightPanel.item.community ? `${rightPanel.item.community}, ` : ''}
                          {rightPanel.item.city}
                        </div>
                      </div>
                      <div>
                        <div className="text-[11px] text-slate-500 dark:text-zinc-400">Bucket &amp; Split</div>
                        <div className="font-medium text-slate-800 dark:text-zinc-200 mt-0.5">
                          {rightPanel.item.inventoryCategory} ({rightPanel.item.splitTerms || '50/50'})
                        </div>
                      </div>
                    </div>
                  </div>

                  {rightPanel.item.rawSnippet && (
                    <div className={SLATE_CARD}>
                      <div className="text-[11px] font-semibold text-slate-500 dark:text-zinc-400 mb-1">
                        Original Source Snippet
                      </div>
                      <p className="text-slate-700 dark:text-zinc-300 whitespace-normal break-words leading-relaxed max-h-28 overflow-y-auto">
                        {rightPanel.item.rawSnippet}
                      </p>
                    </div>
                  )}

                  {rightPanel.item.status === 'Pending Review' && (
                    <div className="flex items-center gap-2 pt-1">
                      <button
                        type="button"
                        disabled={busyImportId === rightPanel.item._id}
                        onClick={() => void handlePublishImport(rightPanel.item)}
                        className={`${CP_PRIMARY_BTN} flex-1`}
                      >
                        {busyImportId === rightPanel.item._id ? (
                          <Loader2 className="w-3.5 h-3.5 animate-spin" />
                        ) : (
                          <CheckCircle2 className="w-3.5 h-3.5" />
                        )}
                        <span>Approve &amp; Publish</span>
                      </button>
                      <button
                        type="button"
                        disabled={busyImportId === rightPanel.item._id}
                        onClick={() => void handleRejectImport(rightPanel.item)}
                        className={CP_SECONDARY_BTN}
                      >
                        <XCircle className="w-3.5 h-3.5 text-rose-500" />
                        <span>Reject</span>
                      </button>
                    </div>
                  )}
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={(e) => setDeleteImportAnchor(e.currentTarget)}
                    className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                    <span>Delete</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setRightPanel(null)}
                    className={CP_SECONDARY_BTN}
                  >
                    Done
                  </button>
                </div>

                <ReConfirmDialog
                  open={Boolean(deleteImportAnchor)}
                  anchorEl={deleteImportAnchor}
                  title="Delete Staged Listing"
                  description={`Remove "${rightPanel.item.title}" from the Import Review Queue?`}
                  confirmLabel="Delete"
                  destructive
                  loading={busyImportId === rightPanel.item._id}
                  onCancel={() => setDeleteImportAnchor(null)}
                  onConfirm={() => void handleDeleteImport(rightPanel.item)}
                />
              </div>
            )}
          </BrokerSplitInspector>
        </div>
      </div>
    </MotionConfig>
  );
};
