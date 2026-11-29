'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  ArrowUpRight,
  BarChart3,
  Building2,
  CheckCircle2,
  Download,
  FileText,
  Globe,
  Link2,
  ListChecks,
  Loader2,
  Megaphone,
  Plus,
  RefreshCw,
  Send,
  Sparkles,
  Trash2,
  TrendingUp,
  Users,
  X,
} from 'lucide-react';
import { apiClient, getAuthToken, getStoredTenantId } from '@/lib/api';
import type {
  PortalChannelKey,
  PortalIntegrationsConfig,
  PortalPullSyncResult,
  RealEstateProperty,
} from '@/types/realEstate';
import {
  ReConfirmDialog,
  ReEmptyState,
  ReToastBanner,
  useReToast,
} from '../shared/RealEstatePrimitives';
import { ReSelect } from '../shared/ReSelect';
import { extractErrorMessage } from '../shared/realEstateUtils';
import { useBrokerInspector } from './BrokerInspectorContext';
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
  BrokerPortalsConnectDrawer,
  type PortalDraftMap,
  type PortalDrawerTab,
  buildDraftFromConfig,
} from './BrokerPortalsConnectDrawer';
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
} from './BrokerTahoePrimitives';
import { formatInrCompact, formatShortDate } from './BrokerFrontOfficeInspectors';

type GrowthSection = 'attribution' | 'portals' | 'campaigns' | 'feed';
type PortalFeedFilter = 'all' | '99acres' | 'magicbricks';
type PortalTargetName =
  | '99acres'
  | 'MagicBricks'
  | 'Housing.com'
  | 'NoBroker'
  | 'Meta Lead Ads'
  | 'Google Ads';

interface AttributionSummary {
  totalLeads: number;
  totalVisits: number;
  totalDeals: number;
  totalClosedDeals: number;
  totalDealValue: number;
  visitConversionPct: number;
  dealConversionPct: number;
  topChannel: string;
}

interface AttributionRow {
  source: string;
  leads: number;
  visits: number;
  deals: number;
  closedDeals: number;
  dealValue: number;
  visitRatePct: number;
  dealRatePct: number;
}

interface BrokerCampaignRecord {
  _id: string;
  name: string;
  channel:
    | 'Meta Ads (Instagram / FB)'
    | 'Google Search & YouTube'
    | '99acres & MagicBricks'
    | 'CP Roadshow & Events'
    | 'Print & Hoarding';
  linkedProject: string;
  budget: number;
  spent: number;
  leadsCount: number;
  siteVisitsCount: number;
  bookingsCount: number;
  status: 'Draft' | 'Active' | 'Paused' | 'Completed';
  utmSource?: string;
  createdAt?: string;
}

interface PortalRequestRecord {
  _id: string;
  portalName: PortalTargetName;
  city: string;
  monthlyLeadVolume: string;
  contactPerson: string;
  contactPhone: string;
  accountEmail?: string;
  notes?: string;
  status: 'Requested' | 'Discovery Scheduled' | 'Active';
  createdAt?: string;
}

interface BrokerMarketingViewProps {
  showKpiWidgets?: boolean;
}

const TABLE_CELL_BORDER =
  'border-b border-slate-200/80 dark:border-white/[0.085] [&:not(:last-child)]:border-r [&:not(:last-child)]:border-slate-200/75 dark:[&:not(:last-child)]:border-white/[0.075]';
const SLATE_CARD =
  'p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10';
const CALM_BANNER =
  'px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200 text-[11.5px] leading-snug';

const PORTAL_CATALOG: Array<{
  name: PortalTargetName;
  category: 'Indian Property Portal' | 'Paid Acquisition';
  description: string;
  currentMode: string;
  hasWebhookDrawer: boolean;
}> = [
  {
    name: '99acres',
    category: 'Indian Property Portal',
    description:
      'Receive buyer enquiries and export formatted residential & commercial listings for 99acres.',
    currentMode: 'CSV / Webhook Ready · Direct API via Onboarding',
    hasWebhookDrawer: true,
  },
  {
    name: 'MagicBricks',
    category: 'Indian Property Portal',
    description:
      'Capture resale & primary project leads via webhook or CSV upload while direct API scope is finalized.',
    currentMode: 'CSV / Webhook Ready · Direct API via Onboarding',
    hasWebhookDrawer: true,
  },
  {
    name: 'Housing.com',
    category: 'Indian Property Portal',
    description:
      'Route Housing.com project enquiries into Clients with automatic advisor assignment.',
    currentMode: 'Webhook Ready · Direct API via Onboarding',
    hasWebhookDrawer: true,
  },
  {
    name: 'NoBroker',
    category: 'Indian Property Portal',
    description:
      'Import owner/tenant CSV sheets and request verified brokerage feed onboarding after discovery.',
    currentMode: 'CSV Import Ready · Direct API via Onboarding',
    hasWebhookDrawer: false,
  },
  {
    name: 'Meta Lead Ads',
    category: 'Paid Acquisition',
    description:
      'Sync Instagram & Facebook instant lead forms into Clients and trigger WhatsApp flows via top-bar Automate.',
    currentMode: 'Webhook & Connectors Ready',
    hasWebhookDrawer: false,
  },
  {
    name: 'Google Ads',
    category: 'Paid Acquisition',
    description:
      'Track Search & YouTube lead forms via UTM source attribution and webhook capture.',
    currentMode: 'UTM Attribution & Webhook Ready',
    hasWebhookDrawer: false,
  },
];

type GrowthRightInspector =
  | { kind: 'portal-connect' }
  | { kind: 'portal-request'; portalName: PortalTargetName }
  | { kind: 'campaign-add' }
  | { kind: 'campaign-edit'; item: BrokerCampaignRecord }
  | null;

export const BrokerMarketingView: React.FC<BrokerMarketingViewProps> = ({
  showKpiWidgets = true,
}) => {
  const [section, setSection] = useState<GrowthSection>('attribution');
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [page, setPage] = useState(1);

  // Attribution
  const [attrSummary, setAttrSummary] = useState<AttributionSummary>({
    totalLeads: 0,
    totalVisits: 0,
    totalDeals: 0,
    totalClosedDeals: 0,
    totalDealValue: 0,
    visitConversionPct: 0,
    dealConversionPct: 0,
    topChannel: 'No leads yet',
  });
  const [attrBreakdown, setAttrBreakdown] = useState<AttributionRow[]>([]);

  // Campaigns
  const [campaigns, setCampaigns] = useState<BrokerCampaignRecord[]>([]);

  // Portal Requests & Legacy Feed/Webhook Config
  const [portalRequests, setPortalRequests] = useState<PortalRequestRecord[]>([]);
  const [properties, setProperties] = useState<RealEstateProperty[]>([]);
  const [portalConfig, setPortalConfig] = useState<PortalIntegrationsConfig | null>(null);
  const [draft, setDraft] = useState<PortalDraftMap>(() => buildDraftFromConfig(null));
  const [portalFilter, setPortalFilter] = useState<PortalFeedFilter>('all');
  const [drawerTab, setDrawerTab] = useState<PortalDrawerTab>('keys');
  const [togglingIds, setTogglingIds] = useState<Record<string, boolean>>({});
  const [savingConfig, setSavingConfig] = useState(false);
  const [syncingPortals, setSyncingPortals] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [rotatingTokens, setRotatingTokens] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [lastSyncResults, setLastSyncResults] = useState<PortalPullSyncResult[]>([]);

  // Right Split Inspector
  const [rightPanel, setRightPanel] = useState<GrowthRightInspector>(null);

  // Portal Onboarding Request form
  const [reqCity, setReqCity] = useState('Mumbai');
  const [reqVolume, setReqVolume] = useState('100-500 / month');
  const [reqContact, setReqContact] = useState('');
  const [reqPhone, setReqPhone] = useState('');
  const [reqEmail, setReqEmail] = useState('');
  const [reqNotes, setReqNotes] = useState('');
  const [reqError, setReqError] = useState<string | null>(null);
  const [submittingReq, setSubmittingReq] = useState(false);

  // Campaign Add/Edit form
  const [campName, setCampName] = useState('');
  const [campChannel, setCampChannel] = useState<BrokerCampaignRecord['channel']>(
    'Meta Ads (Instagram / FB)'
  );
  const [campProject, setCampProject] = useState('');
  const [campBudget, setCampBudget] = useState('150000');
  const [campSpent, setCampSpent] = useState('0');
  const [campLeads, setCampLeads] = useState('0');
  const [campVisits, setCampVisits] = useState('0');
  const [campBookings, setCampBookings] = useState('0');
  const [campStatus, setCampStatus] = useState<BrokerCampaignRecord['status']>('Active');
  const [campUtm, setCampUtm] = useState('');
  const [campError, setCampError] = useState<string | null>(null);
  const [savingCamp, setSavingCamp] = useState(false);
  const [deleteCampAnchor, setDeleteCampAnchor] = useState<HTMLElement | null>(null);
  const [deletingCamp, setDeletingCamp] = useState(false);

  const { activePanel, openInspector, closeInspector } = useBrokerInspector();
  const { toast, showToast, clearToast } = useReToast();

  const isRightOpen = rightPanel !== null && activePanel === null;

  const dynamicPageSize = useSalonDynamicPageSize({
    viewMode: section === 'portals' ? 'grid' : 'table',
    hasKpiRow: showKpiWidgets,
    isFilterRailDocked: false,
    isRightInspectorOpen: isRightOpen,
    tableRowHeight: 62,
  });

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [attrRes, campRes, reqsRes, propsRes, cfgRes] = await Promise.all([
        apiClient<{ summary?: AttributionSummary; breakdown?: AttributionRow[] }>(
          '/api/real-estate/broker/front-office/growth/attribution'
        ).catch(() => null),
        apiClient<{ campaigns?: BrokerCampaignRecord[] }>(
          '/api/real-estate/broker/front-office/growth/campaigns'
        ).catch(() => null),
        apiClient<{ requests?: PortalRequestRecord[] }>(
          '/api/real-estate/broker/front-office/growth/portal-requests'
        ).catch(() => null),
        apiClient<{ properties?: RealEstateProperty[] }>(
          '/api/real-estate/properties?vertical=broker_os'
        ).catch(() => null),
        apiClient<{ config?: PortalIntegrationsConfig }>('/api/real-estate/cp/portals/config').catch(
          () => null
        ),
      ]);

      if (attrRes?.summary) setAttrSummary(attrRes.summary);
      if (attrRes?.breakdown) setAttrBreakdown(attrRes.breakdown);
      if (campRes?.campaigns) setCampaigns(campRes.campaigns);
      if (reqsRes?.requests) setPortalRequests(reqsRes.requests);
      if (propsRes?.properties) setProperties(propsRes.properties);
      if (cfgRes?.config) {
        setPortalConfig(cfgRes.config);
        setDraft(buildDraftFromConfig(cfgRes.config));
      }
    } catch {
      showToast('Unable to load Growth & Portals data right now.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      void fetchData();
    }, 0);
    return () => window.clearTimeout(timer);
  }, [fetchData]);

  useEffect(() => {
    const handleSync = () => {
      void fetchData();
    };
    window.addEventListener('tharo:broker_data_updated', handleSync);
    window.addEventListener('tharo:metadata_updated', handleSync);
    window.addEventListener('salon-data-updated', handleSync);
    return () => {
      window.removeEventListener('tharo:broker_data_updated', handleSync);
      window.removeEventListener('tharo:metadata_updated', handleSync);
      window.removeEventListener('salon-data-updated', handleSync);
    };
  }, [fetchData]);

  const handleSectionChange = (next: GrowthSection) => {
    setSection(next);
    setPage(1);
    setRightPanel(null);
  };

  const openPortalConnectDrawer = (tab: PortalDrawerTab = 'webhooks') => {
    closeInspector();
    setDrawerTab(tab);
    setRightPanel({ kind: 'portal-connect' });
  };

  const openPortalRequestInspector = (portalName: PortalTargetName) => {
    closeInspector();
    setReqError(null);
    setReqNotes('');
    setRightPanel({ kind: 'portal-request', portalName });
  };

  const openCampaignForm = (existing?: BrokerCampaignRecord) => {
    closeInspector();
    setCampError(null);
    if (existing) {
      setCampName(existing.name);
      setCampChannel(existing.channel);
      setCampProject(existing.linkedProject);
      setCampBudget(String(existing.budget ?? 0));
      setCampSpent(String(existing.spent ?? 0));
      setCampLeads(String(existing.leadsCount ?? 0));
      setCampVisits(String(existing.siteVisitsCount ?? 0));
      setCampBookings(String(existing.bookingsCount ?? 0));
      setCampStatus(existing.status);
      setCampUtm(existing.utmSource || '');
      setRightPanel({ kind: 'campaign-edit', item: existing });
    } else {
      setCampName('');
      setCampChannel('Meta Ads (Instagram / FB)');
      setCampProject('');
      setCampBudget('150000');
      setCampSpent('0');
      setCampLeads('0');
      setCampVisits('0');
      setCampBookings('0');
      setCampStatus('Active');
      setCampUtm('');
      setRightPanel({ kind: 'campaign-add' });
    }
  };

  const handleOpenGlobalInspector = (panel: 'parser' | 'brochure', prop?: RealEstateProperty) => {
    setRightPanel(null);
    openInspector(panel, prop ? { property: prop } : undefined);
  };

  // ── Mutations ─────────────────────────────────────────────────────────────

  const handleSubmitPortalRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (rightPanel?.kind !== 'portal-request') return;
    setReqError(null);
    const digits = reqPhone.replace(/[^0-9]/g, '');
    const last10 = digits.length > 10 ? digits.slice(-10) : digits;
    if (!reqContact.trim() || last10.length !== 10) {
      setReqError('Enter a contact person name and valid 10-digit Indian mobile number (+91).');
      return;
    }
    setSubmittingReq(true);
    try {
      const res = await apiClient<{ request?: PortalRequestRecord }>(
        '/api/real-estate/broker/front-office/growth/portal-requests',
        {
          method: 'POST',
          body: JSON.stringify({
            portalName: rightPanel.portalName,
            city: reqCity.trim() || 'Mumbai',
            monthlyLeadVolume: reqVolume,
            contactPerson: reqContact.trim(),
            contactPhone: last10,
            accountEmail: reqEmail.trim() || undefined,
            notes: reqNotes.trim() || undefined,
          }),
        }
      );
      if (res?.request) {
        setPortalRequests((prev) => [res.request!, ...prev]);
        showToast(`Onboarding request logged for ${rightPanel.portalName}.`);
        setRightPanel(null);
      }
    } catch (err: unknown) {
      setReqError(extractErrorMessage(err, 'Could not submit onboarding request.'));
    } finally {
      setSubmittingReq(false);
    }
  };

  const handleSaveCampaign = async (e: React.FormEvent) => {
    e.preventDefault();
    setCampError(null);
    if (!campName.trim() || !campProject.trim()) {
      setCampError('Campaign name and linked project are required.');
      return;
    }
    const isEdit = rightPanel?.kind === 'campaign-edit';
    setSavingCamp(true);
    try {
      const res = await apiClient<{ campaign?: BrokerCampaignRecord }>(
        isEdit
          ? `/api/real-estate/broker/front-office/growth/campaigns/${rightPanel.item._id}`
          : '/api/real-estate/broker/front-office/growth/campaigns',
        {
          method: isEdit ? 'PUT' : 'POST',
          body: JSON.stringify({
            name: campName.trim(),
            channel: campChannel,
            linkedProject: campProject.trim(),
            budget: Number(campBudget || 0),
            spent: Number(campSpent || 0),
            leadsCount: Number(campLeads || 0),
            siteVisitsCount: Number(campVisits || 0),
            bookingsCount: Number(campBookings || 0),
            status: campStatus,
            utmSource: campUtm.trim() || undefined,
          }),
        }
      );
      if (res?.campaign) {
        if (isEdit) {
          setCampaigns((prev) =>
            prev.map((c) => (c._id === res.campaign!._id ? res.campaign! : c))
          );
          showToast('Campaign updated.');
        } else {
          setCampaigns((prev) => [res.campaign!, ...prev]);
          showToast('Campaign created.');
        }
        setRightPanel(null);
      }
    } catch (err: unknown) {
      setCampError(extractErrorMessage(err, 'Could not save campaign.'));
    } finally {
      setSavingCamp(false);
    }
  };

  const handleDeleteCampaign = async () => {
    if (rightPanel?.kind !== 'campaign-edit') return;
    setDeletingCamp(true);
    try {
      await apiClient(
        `/api/real-estate/broker/front-office/growth/campaigns/${rightPanel.item._id}`,
        { method: 'DELETE' }
      );
      setCampaigns((prev) => prev.filter((c) => c._id !== rightPanel.item._id));
      setDeleteCampAnchor(null);
      setRightPanel(null);
      showToast('Campaign deleted.');
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Could not delete campaign.'), 'error');
    } finally {
      setDeletingCamp(false);
    }
  };

  // Existing Feed & Webhook Handlers (Preserved 100%)
  const handleTogglePropertyPortal = async (
    prop: RealEstateProperty,
    field: 'ninetyNineAcres' | 'magicBricks'
  ) => {
    const toggleKey = `${prop._id}:${field}`;
    if (togglingIds[toggleKey]) return;
    const prevValue = Boolean(prop.portalSyndication?.[field]);
    const nextValue = !prevValue;

    setTogglingIds((prev) => ({ ...prev, [toggleKey]: true }));
    setProperties((prev) =>
      prev.map((item) =>
        item._id === prop._id
          ? { ...item, portalSyndication: { ...item.portalSyndication, [field]: nextValue } }
          : item
      )
    );

    try {
      const res = await apiClient<{ property?: RealEstateProperty }>(
        `/api/real-estate/properties/${prop._id}`,
        {
          method: 'PUT',
          body: JSON.stringify({ portalSyndication: { [field]: nextValue } }),
        }
      );
      if (res?.property) {
        setProperties((prev) =>
          prev.map((item) => (item._id === prop._id ? res.property! : item))
        );
      }
      const portalLabel = field === 'ninetyNineAcres' ? '99acres' : 'MagicBricks';
      showToast(
        `${prop.propertyCode || prop.title} ${nextValue ? 'marked for' : 'removed from'} ${portalLabel} CSV feed.`,
        'success'
      );
    } catch (err: unknown) {
      setProperties((prev) =>
        prev.map((item) =>
          item._id === prop._id
            ? { ...item, portalSyndication: { ...item.portalSyndication, [field]: prevValue } }
            : item
        )
      );
      showToast(extractErrorMessage(err, 'Could not update portal feed flag.'), 'error');
    } finally {
      setTogglingIds((prev) => ({ ...prev, [toggleKey]: false }));
    }
  };

  const handleSaveConfig = async () => {
    try {
      setSavingConfig(true);
      const res = await apiClient<{ config: PortalIntegrationsConfig }>(
        '/api/real-estate/cp/portals/config',
        { method: 'PUT', body: JSON.stringify(draft) }
      );
      if (res?.config) {
        setPortalConfig(res.config);
        setDraft(buildDraftFromConfig(res.config));
      }
      showToast('Webhook and portal feed settings saved.', 'success');
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Unable to save portal settings.'), 'error');
    } finally {
      setSavingConfig(false);
    }
  };

  const handleSyncNow = async () => {
    try {
      setSyncingPortals(true);
      const res = await apiClient<{
        results?: PortalPullSyncResult[];
        config?: PortalIntegrationsConfig;
      }>('/api/real-estate/cp/portals/sync', {
        method: 'POST',
        body: JSON.stringify({ portal: 'all' }),
      });
      if (res?.results) setLastSyncResults(res.results);
      if (res?.config) {
        setPortalConfig(res.config);
        setDraft(buildDraftFromConfig(res.config));
      }
      showToast('Portal sync health verified.', 'success');
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Portal check failed.'), 'error');
    } finally {
      setSyncingPortals(false);
    }
  };

  const handleTestWebhook = async (portal: PortalChannelKey) => {
    try {
      setTestingWebhook(true);
      const res = await apiClient<{
        deduplicated?: boolean;
        config?: PortalIntegrationsConfig;
      }>('/api/real-estate/cp/portals/test-webhook', {
        method: 'POST',
        body: JSON.stringify({ portal }),
      });
      if (res?.config) setPortalConfig(res.config);
      showToast(
        res?.deduplicated
          ? 'Test webhook merged into existing lead.'
          : 'Test portal lead created in Clients.',
        'success'
      );
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Webhook test failed.'), 'error');
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleRotateTokens = async () => {
    try {
      setRotatingTokens(true);
      const res = await apiClient<{ config: PortalIntegrationsConfig }>(
        '/api/real-estate/cp/portals/config',
        { method: 'PUT', body: JSON.stringify({ rotateTokens: true }) }
      );
      if (res?.config) setPortalConfig(res.config);
      showToast('Webhook security tokens rotated.', 'success');
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'Unable to rotate tokens.'), 'error');
    } finally {
      setRotatingTokens(false);
    }
  };

  const handleExportCsv = async () => {
    try {
      setExportingCsv(true);
      const token = await getAuthToken();
      const tenantId = getStoredTenantId();
      const response = await fetch(
        `/api/real-estate/cp/portals/export.csv?portal=${encodeURIComponent(portalFilter)}`,
        {
          headers: {
            'x-active-vertical': 'broker_os',
            ...(token ? { Authorization: `Bearer ${token}` } : {}),
            ...(tenantId ? { 'x-tenant-id': tenantId } : {}),
          },
        }
      );
      if (!response.ok) throw new Error('Could not export portal listings CSV.');
      const blob = await response.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tharo-portal-feed-${portalFilter}.csv`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showToast('Exported Indian portal feed CSV.', 'success');
    } catch (err: unknown) {
      showToast(extractErrorMessage(err, 'CSV export failed.'), 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  // ── Filtered Lists ────────────────────────────────────────────────────────

  const needle = searchQuery.trim().toLowerCase();

  const filteredAttribution = useMemo(
    () => attrBreakdown.filter((r) => !needle || r.source.toLowerCase().includes(needle)),
    [attrBreakdown, needle]
  );

  const filteredCampaigns = useMemo(
    () =>
      campaigns.filter(
        (c) =>
          !needle ||
          `${c.name} ${c.linkedProject} ${c.channel} ${c.utmSource || ''}`
            .toLowerCase()
            .includes(needle)
      ),
    [campaigns, needle]
  );

  const filteredProperties = useMemo(
    () =>
      properties
        .filter((prop) => !prop.isPublicHidden)
        .filter((prop) => {
          if (portalFilter === '99acres') return Boolean(prop.portalSyndication?.ninetyNineAcres);
          if (portalFilter === 'magicbricks') return Boolean(prop.portalSyndication?.magicBricks);
          return true;
        })
        .filter(
          (prop) =>
            !needle ||
            `${prop.title} ${prop.city} ${prop.community} ${prop.propertyCode}`
              .toLowerCase()
              .includes(needle)
        ),
    [properties, portalFilter, needle]
  );

  const activeTotalItems =
    section === 'attribution'
      ? filteredAttribution.length
      : section === 'campaigns'
      ? filteredCampaigns.length
      : section === 'feed'
      ? filteredProperties.length
      : PORTAL_CATALOG.length;

  const pagedAttribution = useMemo(
    () => paginateSalonItems(filteredAttribution, page, dynamicPageSize).pagedItems,
    [filteredAttribution, page, dynamicPageSize]
  );
  const pagedCampaigns = useMemo(
    () => paginateSalonItems(filteredCampaigns, page, dynamicPageSize).pagedItems,
    [filteredCampaigns, page, dynamicPageSize]
  );
  const pagedProperties = useMemo(
    () => paginateSalonItems(filteredProperties, page, dynamicPageSize).pagedItems,
    [filteredProperties, page, dynamicPageSize]
  );

  const requestByPortal = useMemo(() => {
    const map = new Map<PortalTargetName, PortalRequestRecord>();
    for (const r of portalRequests) {
      if (!map.has(r.portalName)) map.set(r.portalName, r);
    }
    return map;
  }, [portalRequests]);

  const inspectorKey = rightPanel
    ? rightPanel.kind === 'portal-request'
      ? `portal-req-${rightPanel.portalName}`
      : rightPanel.kind === 'campaign-edit'
      ? `camp-edit-${rightPanel.item._id}`
      : rightPanel.kind
    : null;

  return (
    <MotionConfig reducedMotion="user">
      <div className="flex-1 flex flex-col min-h-0 overflow-y-auto lg:overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4 @container">
        <ReToastBanner toast={toast} onClose={clearToast} />

        {/* Collapsible 4-Column Real Attribution KPI Strip */}
        <BrokerKpiStrip visible={showKpiWidgets} columns={4}>
          <BrokerKpiCard
            label="Tracked CRM Leads"
            value={attrSummary.totalLeads}
            subtext={`Top source: ${attrSummary.topChannel}`}
            icon={<Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />}
            isActive={section === 'attribution'}
            onClick={() => handleSectionChange('attribution')}
          />
          <BrokerKpiCard
            label="Lead → Visit Rate"
            value={`${attrSummary.visitConversionPct}%`}
            subtext={`${attrSummary.totalVisits} logged site visits`}
            icon={<TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />}
            isActive={false}
            onClick={() => handleSectionChange('attribution')}
          />
          <BrokerKpiCard
            label="Attributed Pipeline"
            value={formatInrCompact(attrSummary.totalDealValue)}
            subtext={`${attrSummary.totalDeals} active & closed deals`}
            icon={<BarChart3 className="w-4 h-4 text-sky-600 dark:text-sky-400" />}
            isActive={section === 'campaigns'}
            onClick={() => handleSectionChange('campaigns')}
          />
          <BrokerKpiCard
            label="Portal Setup Requests"
            value={portalRequests.length}
            subtext="Discovery-led API onboarding"
            icon={<Globe className="w-4 h-4 text-amber-500 dark:text-amber-400" />}
            isActive={section === 'portals'}
            onClick={() => handleSectionChange('portals')}
          />
        </BrokerKpiStrip>

        {/* Tri-Pane Workspace Row */}
        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
          <div className="flex-1 min-w-0 w-full @container flex flex-col min-h-0 gap-3 overflow-hidden">
            {/* Concentric Upper Toolbar */}
            <BrokerToolbarBar
              nowrap
              compactThreshold={860}
              workspaceId="broker-os-workspace"
              className="shrink-0"
            >
              <div className="flex items-center gap-2 min-w-0 flex-1 overflow-hidden">
                <BrokerSegmentedControl<GrowthSection>
                  layoutId="broker-growth-section"
                  ariaLabel="Growth and Portals sections"
                  value={section}
                  onChange={handleSectionChange}
                  equalWidth={false}
                  options={[
                    { value: 'attribution', label: 'Attribution' },
                    { value: 'portals', label: 'Portals' },
                    { value: 'campaigns', label: 'Campaigns' },
                    { value: 'feed', label: 'Feed & Intake' },
                  ]}
                />
                {section !== 'portals' && (
                  <BrokerToolbarSearch
                    value={searchQuery}
                    onChange={(v) => {
                      setSearchQuery(v);
                      setPage(1);
                    }}
                    placeholder={
                      section === 'attribution'
                        ? 'Search lead source or channel'
                        : section === 'campaigns'
                        ? 'Search campaign, project or UTM'
                        : 'Search listing title, city or code'
                    }
                    surface="toolbar"
                  />
                )}
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto">
                {section !== 'portals' && (
                  <BrokerListPagination
                    page={page}
                    totalItems={activeTotalItems}
                    pageSize={dynamicPageSize}
                    onPageChange={setPage}
                  />
                )}
                <BrokerToolbarOverflowMenu
                  items={[
                    {
                      id: 'webhook-setup',
                      label: 'Webhook & CSV Intake',
                      icon: <Link2 className="w-3.5 h-3.5" />,
                      onClick: () => openPortalConnectDrawer('webhooks'),
                      tooltip: 'Open Webhook & CSV Setup',
                    },
                    {
                      id: 'whatsapp-parser',
                      label: 'Parse WhatsApp Listing',
                      icon: <Sparkles className="w-3.5 h-3.5 text-emerald-600" />,
                      onClick: () => handleOpenGlobalInspector('parser'),
                      tooltip: 'Parse WhatsApp Group Text',
                    },
                    {
                      id: 'export-feed-csv',
                      label: exportingCsv ? 'Exporting CSV' : 'Export Feed CSV',
                      icon: <Download className="w-3.5 h-3.5" />,
                      disabled: exportingCsv,
                      onClick: () => void handleExportCsv(),
                      tooltip: 'Download Portal Feed CSV',
                    },
                    {
                      id: 'refresh-growth',
                      label: 'Refresh',
                      icon: <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />,
                      onClick: () => void fetchData(),
                      tooltip: 'Refresh Growth Data',
                    },
                  ]}
                />
                {section === 'campaigns' ? (
                  rightPanel?.kind !== 'campaign-add' && (
                    <BrokerToolbarPrimaryButton
                      icon={<Plus className="w-3.5 h-3.5" />}
                      label="New Campaign"
                      mobileLabel="Add"
                      onClick={() => openCampaignForm()}
                    />
                  )
                ) : (
                  <BrokerToolbarPrimaryButton
                    icon={<Link2 className="w-3.5 h-3.5" />}
                    label="Webhook Intake"
                    mobileLabel="Intake"
                    onClick={() => openPortalConnectDrawer('webhooks')}
                  />
                )}
              </div>
            </BrokerToolbarBar>

            {/* Sub-bar for Feed & Intake filter */}
            {section === 'feed' && (
              <div className="flex flex-wrap items-center justify-between gap-2 shrink-0">
                <BrokerSegmentedControl<PortalFeedFilter>
                  layoutId="feed-portal-filter"
                  ariaLabel="Feed export filter"
                  value={portalFilter}
                  onChange={(v) => {
                    setPortalFilter(v);
                    setPage(1);
                  }}
                  options={[
                    { value: 'all', label: `All Active (${properties.length})` },
                    { value: '99acres', label: '99acres Feed' },
                    { value: 'magicbricks', label: 'MagicBricks Feed' },
                  ]}
                  equalWidth={false}
                />
                <button
                  type="button"
                  disabled={exportingCsv}
                  onClick={() => void handleExportCsv()}
                  className={CP_SECONDARY_BTN}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingCsv ? 'Exporting...' : 'Download Portal CSV'}</span>
                </button>
              </div>
            )}

            {/* Main Content Surface */}
            <div className={`${CP_CONTENT_SURFACE} flex-1 min-h-0 flex flex-col overflow-hidden`}>
              {loading ? (
                <div className="flex-1 flex flex-col items-center justify-center py-16 gap-2 text-xs text-slate-500 dark:text-zinc-400">
                  <Loader2 className="w-5 h-5 animate-spin text-emerald-600" />
                  <span>Loading attribution and portal hub</span>
                </div>
              ) : section === 'attribution' ? (
                /* ── TAB 1: REAL CRM SOURCE ATTRIBUTION ── */
                <div className="flex-1 overflow-y-auto overflow-x-hidden flex flex-col">
                  {/* Top-bar Messaging & Automation Callout (Zero Duplication) */}
                  <div className="px-4 py-3 border-b border-slate-200/80 dark:border-white/[0.08] bg-slate-50/75 dark:bg-white/[0.02] flex flex-wrap items-center justify-between gap-2 text-xs">
                    <div className="min-w-0">
                      <span className="font-semibold text-slate-900 dark:text-zinc-100">
                        WhatsApp Broadcasts &amp; Automations live in your top bar
                      </span>
                      <span className="text-slate-500 dark:text-zinc-400 ml-1.5">
                        Use Chats, Templates, Broadcast, and Automate above — this hub tracks lead-to-deal ROI across every acquisition channel.
                      </span>
                    </div>
                  </div>

                  {pagedAttribution.length === 0 ? (
                    <div className="p-8">
                      <ReEmptyState
                        icon={<BarChart3 className="w-6 h-6" />}
                        title="No attributed leads yet"
                        description="As soon as leads enter Clients from Meta Ads, Google Ads, Walk-ins, Referrals, or CSV imports, live funnel conversion metrics appear here."
                        action={
                          <button
                            type="button"
                            onClick={() => openPortalConnectDrawer('webhooks')}
                            className={CP_PRIMARY_BTN}
                          >
                            <Link2 className="w-3.5 h-3.5" />
                            <span>Set Up Webhook Intake</span>
                          </button>
                        }
                      />
                    </div>
                  ) : (
                    <table className="w-full border-collapse text-xs">
                      <thead className="sticky top-0 z-10 bg-slate-50/95 dark:bg-[#181920]/95 backdrop-blur-sm">
                        <tr>
                          <th
                            className={`px-3.5 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Acquisition Source
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Leads
                          </th>
                          <th
                            className={`hidden @[580px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Site Visits
                          </th>
                          <th
                            className={`hidden @[720px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Deals
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Pipeline Value (₹)
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedAttribution.map((row) => (
                          <tr
                            key={row.source}
                            className="hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors"
                          >
                            <td
                              className={`px-3.5 py-2.5 text-left align-middle ${TABLE_CELL_BORDER}`}
                            >
                              <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words">
                                {row.source}
                              </div>
                              <div className="@[580px]:hidden text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums mt-0.5">
                                Visits: {row.visits} ({row.visitRatePct}%) · Deals: {row.deals}
                              </div>
                            </td>
                            <td
                              className={`px-3 py-2.5 text-center align-middle tabular-nums font-semibold text-slate-900 dark:text-white ${TABLE_CELL_BORDER}`}
                            >
                              {row.leads.toLocaleString('en-IN')}
                            </td>
                            <td
                              className={`hidden @[580px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                            >
                              <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                {row.visits}
                              </span>{' '}
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                                ({row.visitRatePct}%)
                              </span>
                            </td>
                            <td
                              className={`hidden @[720px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                            >
                              <span className="font-semibold text-emerald-700 dark:text-emerald-400">
                                {row.deals}
                              </span>{' '}
                              <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                                ({row.dealRatePct}%)
                              </span>
                            </td>
                            <td
                              className={`px-3 py-2.5 text-center align-middle tabular-nums font-bold text-slate-900 dark:text-white ${TABLE_CELL_BORDER}`}
                            >
                              {formatInrCompact(row.dealValue)}
                            </td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ) : section === 'portals' ? (
                /* ── TAB 2: DISCOVERY-READY PORTAL INTEGRATIONS HUB ── */
                <div className="flex-1 overflow-y-auto p-3.5 sm:p-4 space-y-3.5">
                  <div className="px-3.5 py-2.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.03] border border-slate-200/80 dark:border-white/[0.08] text-xs text-slate-700 dark:text-zinc-300 leading-relaxed">
                    <span className="font-semibold text-slate-900 dark:text-white">
                      Honest Direct-API Onboarding:
                    </span>{' '}
                    CSV export &amp; webhook lead capture work immediately today. Direct API connectors for Indian property portals are configured with your team during partner onboarding once account requirements are confirmed.
                  </div>

                  <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[920px]:grid-cols-3 gap-3.5">
                    {PORTAL_CATALOG.map((portal) => {
                      const existingReq = requestByPortal.get(portal.name);
                      return (
                        <div
                          key={portal.name}
                          className="h-full flex flex-col justify-between rounded-2xl p-4 bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/[0.08] shadow-2xs"
                        >
                          <div className="space-y-2 min-w-0">
                            <div className="flex items-start justify-between gap-2">
                              <h3 className="text-[13px] font-bold text-slate-900 dark:text-white leading-snug">
                                {portal.name}
                              </h3>
                              <span
                                className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold shrink-0 ${
                                  existingReq
                                    ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                                    : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300'
                                }`}
                              >
                                {existingReq ? existingReq.status : portal.category}
                              </span>
                            </div>

                            <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                              {portal.description}
                            </p>

                            <div className="text-[11px] font-medium text-slate-700 dark:text-zinc-300">
                              {portal.currentMode}
                            </div>

                            {existingReq && (
                              <div className="text-[11px] text-emerald-700 dark:text-emerald-400 tabular-nums">
                                Requested {formatShortDate(existingReq.createdAt)} · {existingReq.city}
                              </div>
                            )}
                          </div>

                          <div className="mt-auto pt-3 mt-3 border-t border-slate-100 dark:border-white/[0.06] flex items-center justify-between gap-2">
                            {portal.hasWebhookDrawer ? (
                              <button
                                type="button"
                                onClick={() => openPortalConnectDrawer('webhooks')}
                                className={CP_SECONDARY_BTN}
                              >
                                <Link2 className="w-3.5 h-3.5" />
                                <span>Webhook / CSV</span>
                              </button>
                            ) : (
                              <span className="text-[11px] text-slate-400 dark:text-zinc-500">
                                Onboarding setup
                              </span>
                            )}
                            <button
                              type="button"
                              onClick={() => openPortalRequestInspector(portal.name)}
                              className={CP_PRIMARY_BTN}
                            >
                              <ArrowUpRight className="w-3.5 h-3.5" />
                              <span>{existingReq ? 'Update Request' : 'Request API'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                </div>
              ) : section === 'campaigns' ? (
                /* ── TAB 3: INDIA CAMPAIGNS & CPL LEDGER ── */
                pagedCampaigns.length === 0 ? (
                  <div className="p-8">
                    <ReEmptyState
                      icon={<Megaphone className="w-6 h-6" />}
                      title="No marketing campaigns logged yet"
                      description="Track Meta Ads, Google Search, CP Roadshows, and Print campaigns in ₹ to monitor real cost-per-lead and bookings."
                      action={
                        <button
                          type="button"
                          onClick={() => openCampaignForm()}
                          className={CP_PRIMARY_BTN}
                        >
                          <Plus className="w-3.5 h-3.5" />
                          <span>Create Campaign</span>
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
                            Campaign &amp; Project
                          </th>
                          <th
                            className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Channel
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Spent / Budget (₹)
                          </th>
                          <th
                            className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Leads &amp; CPL
                          </th>
                          <th
                            className={`hidden @[880px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Status
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap w-16 ${TABLE_CELL_BORDER}`}
                          >
                            Actions
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedCampaigns.map((camp) => {
                          const cpl =
                            camp.leadsCount > 0 ? Math.round(camp.spent / camp.leadsCount) : 0;
                          return (
                            <tr
                              key={camp._id}
                              onClick={() => openCampaignForm(camp)}
                              className="hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors cursor-pointer"
                            >
                              <td
                                className={`px-3.5 py-2.5 text-left align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                  {camp.name}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                  {camp.linkedProject}
                                  {camp.utmSource ? ` · utm:${camp.utmSource}` : ''}
                                </div>
                                <div className="@[620px]:hidden text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                                  Channel: {camp.channel}
                                </div>
                              </td>
                              <td
                                className={`hidden @[620px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                {camp.channel}
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-white">
                                  {formatInrCompact(camp.spent)}
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  of {formatInrCompact(camp.budget)}
                                </div>
                              </td>
                              <td
                                className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle tabular-nums ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100">
                                  {camp.leadsCount} leads
                                </div>
                                <div className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                                  {cpl > 0 ? `CPL ₹${cpl.toLocaleString('en-IN')}` : 'CPL —'}
                                </div>
                              </td>
                              <td
                                className={`hidden @[880px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <span
                                  className={`inline-flex px-2 py-0.5 rounded-full text-[11px] font-semibold ${
                                    camp.status === 'Active'
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : camp.status === 'Paused'
                                      ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                                      : 'bg-slate-100 dark:bg-white/[0.08] text-slate-600 dark:text-zinc-300'
                                  }`}
                                >
                                  {camp.status}
                                </span>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                                onClick={(e) => e.stopPropagation()}
                              >
                                <button
                                  type="button"
                                  data-tahoe-tooltip="Edit Campaign"
                                  aria-label="Edit Campaign"
                                  onClick={() => openCampaignForm(camp)}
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
              ) : (
                /* ── TAB 4: PORTAL FEED & BROCHURE EXPORT ── */
                pagedProperties.length === 0 ? (
                  <div className="p-8">
                    <ReEmptyState
                      icon={<Building2 className="w-6 h-6" />}
                      title="No listings in portal feed"
                      description="Add properties in the Properties tab to mark them for 99acres / MagicBricks CSV exports or generate branded brochures."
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
                            Listing &amp; Location
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            Price (₹)
                          </th>
                          <th
                            className={`hidden @[640px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            99acres CSV
                          </th>
                          <th
                            className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap ${TABLE_CELL_BORDER}`}
                          >
                            MagicBricks CSV
                          </th>
                          <th
                            className={`px-3 py-2.5 text-center align-middle text-[11px] font-semibold text-slate-600 dark:text-zinc-300 whitespace-nowrap w-20 ${TABLE_CELL_BORDER}`}
                          >
                            Brochure
                          </th>
                        </tr>
                      </thead>
                      <tbody>
                        {pagedProperties.map((prop) => {
                          const on99 = Boolean(prop.portalSyndication?.ninetyNineAcres);
                          const onMb = Boolean(prop.portalSyndication?.magicBricks);
                          return (
                            <tr
                              key={prop._id}
                              className="hover:bg-slate-50/90 dark:hover:bg-white/[0.03] transition-colors"
                            >
                              <td
                                className={`px-3.5 py-2.5 text-left align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 whitespace-normal break-words leading-snug">
                                  {prop.title}
                                </div>
                                <div className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                                  {prop.community ? `${prop.community}, ` : ''}
                                  {prop.city} · {prop.propertyCode}
                                </div>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle tabular-nums font-semibold text-slate-900 dark:text-white ${TABLE_CELL_BORDER}`}
                              >
                                {formatInrCompact(prop.price)}
                              </td>
                              <td
                                className={`hidden @[640px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <button
                                  type="button"
                                  disabled={Boolean(togglingIds[`${prop._id}:ninetyNineAcres`])}
                                  onClick={() =>
                                    void handleTogglePropertyPortal(prop, 'ninetyNineAcres')
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                    on99
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-400'
                                  }`}
                                >
                                  {on99 ? 'Included' : 'Off'}
                                </button>
                              </td>
                              <td
                                className={`hidden @[760px]:table-cell px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <button
                                  type="button"
                                  disabled={Boolean(togglingIds[`${prop._id}:magicBricks`])}
                                  onClick={() =>
                                    void handleTogglePropertyPortal(prop, 'magicBricks')
                                  }
                                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                                    onMb
                                      ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                                      : 'bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-400'
                                  }`}
                                >
                                  {onMb ? 'Included' : 'Off'}
                                </button>
                              </td>
                              <td
                                className={`px-3 py-2.5 text-center align-middle ${TABLE_CELL_BORDER}`}
                              >
                                <button
                                  type="button"
                                  data-tahoe-tooltip="Generate Branded Brochure"
                                  aria-label="Generate Branded Brochure"
                                  onClick={() => handleOpenGlobalInspector('brochure', prop)}
                                  className="h-7 w-7 rounded-lg inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
                                >
                                  <FileText className="w-3.5 h-3.5" />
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
            isOpen={isRightOpen}
            panelKey={inspectorKey}
            onClose={() => setRightPanel(null)}
            ariaLabel="Growth & Portals Inspector"
            size={rightPanel?.kind === 'portal-connect' ? 'wide' : 'standard'}
            surface="slate"
            workspaceId="broker-os-workspace"
          >
            {rightPanel?.kind === 'portal-connect' && (
              <BrokerPortalsConnectDrawer
                activeTab={drawerTab}
                onTabChange={setDrawerTab}
                config={portalConfig}
                draft={draft}
                onDraftChange={setDraft}
                saving={savingConfig}
                syncing={syncingPortals}
                testingWebhook={testingWebhook}
                rotatingTokens={rotatingTokens}
                lastSyncResults={lastSyncResults}
                onSave={handleSaveConfig}
                onSyncNow={handleSyncNow}
                onTestWebhook={handleTestWebhook}
                onRotateTokens={handleRotateTokens}
                onExportCsv={handleExportCsv}
                onClose={() => setRightPanel(null)}
              />
            )}

            {rightPanel?.kind === 'portal-request' && (
              <form
                onSubmit={handleSubmitPortalRequest}
                className="flex flex-col flex-1 min-h-0 overflow-hidden"
              >
                <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-bold text-slate-900 dark:text-white leading-snug">
                      Request {rightPanel.portalName} API Setup
                    </h3>
                    <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                      Share your account volume so we finalize direct API mapping together
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRightPanel(null)}
                    aria-label="Close portal request panel"
                    className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 px-4 pb-3 overflow-y-auto overscroll-contain space-y-3 text-xs">
                  {reqError && <div className={CALM_BANNER}>{reqError}</div>}

                  <div className={SLATE_CARD}>
                    <div className="flex items-center gap-1.5 font-semibold text-slate-800 dark:text-zinc-100">
                      <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />
                      <span>Use CSV &amp; Webhook Intake Today</span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 leading-relaxed">
                      While direct partner API credentials are provisioned after discovery, you can import leads via Webhook or CSV without losing a single enquiry.
                    </p>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Primary City</label>
                      <input
                        type="text"
                        value={reqCity}
                        onChange={(e) => setReqCity(e.target.value)}
                        placeholder="Mumbai / Bengaluru"
                        className={CP_INPUT}
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Monthly Lead Volume</label>
                      <ReSelect
                        value={reqVolume}
                        onChange={setReqVolume}
                        options={[
                          { value: 'Under 100 / month', label: 'Under 100 / mo' },
                          { value: '100-500 / month', label: '100–500 / mo' },
                          { value: '500-2000 / month', label: '500–2,000 / mo' },
                          { value: '2000+ / month', label: '2,000+ / mo' },
                        ]}
                        ariaLabel="Monthly lead volume"
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Contact Person</label>
                      <input
                        type="text"
                        value={reqContact}
                        onChange={(e) => setReqContact(e.target.value)}
                        placeholder="Rohan Deshmukh"
                        className={CP_INPUT}
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Mobile (+91)</label>
                      <input
                        type="tel"
                        value={reqPhone}
                        onChange={(e) => setReqPhone(e.target.value)}
                        placeholder="98200 44110"
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Portal Account Email (optional)</label>
                    <input
                      type="email"
                      value={reqEmail}
                      onChange={(e) => setReqEmail(e.target.value)}
                      placeholder="desk@youragency.in"
                      className={CP_INPUT}
                    />
                  </div>

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Specific Requirements / Notes</label>
                    <textarea
                      rows={3}
                      value={reqNotes}
                      onChange={(e) => setReqNotes(e.target.value)}
                      placeholder="e.g. We have 3 sub-user accounts on 99acres and need auto round-robin lead routing"
                      className={`${CP_INPUT} resize-none`}
                    />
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
                  <button type="submit" disabled={submittingReq} className={CP_PRIMARY_BTN}>
                    {submittingReq ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <Send className="w-3.5 h-3.5" />
                    )}
                    <span>Submit Request</span>
                  </button>
                </div>
              </form>
            )}

            {(rightPanel?.kind === 'campaign-add' || rightPanel?.kind === 'campaign-edit') && (
              <form
                onSubmit={handleSaveCampaign}
                className="flex flex-col flex-1 min-h-0 overflow-hidden"
              >
                <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
                  <div className="min-w-0">
                    <h3 className="text-[14px] font-bold text-slate-900 dark:text-white leading-snug">
                      {rightPanel.kind === 'campaign-edit' ? 'Edit Campaign' : 'New Campaign'}
                    </h3>
                    <p className="text-[11.5px] text-slate-500 dark:text-zinc-400">
                      Track Indian ₹ ad spend, leads &amp; site visit ROI
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => setRightPanel(null)}
                    aria-label="Close campaign panel"
                    className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex-1 min-h-0 px-4 pb-3 overflow-y-auto overscroll-contain space-y-3 text-xs">
                  {campError && <div className={CALM_BANNER}>{campError}</div>}

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Campaign Name</label>
                    <input
                      type="text"
                      value={campName}
                      onChange={(e) => setCampName(e.target.value)}
                      placeholder="e.g. Worli 3 BHK Festive Launch"
                      className={CP_INPUT}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Channel</label>
                      <ReSelect
                        value={campChannel}
                        onChange={(v) => setCampChannel(v as BrokerCampaignRecord['channel'])}
                        options={[
                          { value: 'Meta Ads (Instagram / FB)', label: 'Meta Ads (IG / FB)' },
                          { value: 'Google Search & YouTube', label: 'Google Search / YT' },
                          { value: '99acres & MagicBricks', label: '99acres / MagicBricks' },
                          { value: 'CP Roadshow & Events', label: 'CP Roadshow / Event' },
                          { value: 'Print & Hoarding', label: 'Print & Hoarding' },
                        ]}
                        ariaLabel="Campaign channel"
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Status</label>
                      <ReSelect
                        value={campStatus}
                        onChange={(v) => setCampStatus(v as BrokerCampaignRecord['status'])}
                        options={[
                          { value: 'Active', label: 'Active' },
                          { value: 'Draft', label: 'Draft' },
                          { value: 'Paused', label: 'Paused' },
                          { value: 'Completed', label: 'Completed' },
                        ]}
                        ariaLabel="Campaign status"
                      />
                    </div>
                  </div>

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Linked Project / Mandate</label>
                    <input
                      type="text"
                      value={campProject}
                      onChange={(e) => setCampProject(e.target.value)}
                      placeholder="e.g. Lodha Park / Prestige Lakeside"
                      className={CP_INPUT}
                    />
                  </div>

                  <div className="grid grid-cols-2 gap-2.5">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Budget (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={campBudget}
                        onChange={(e) => setCampBudget(e.target.value)}
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Spent (₹)</label>
                      <input
                        type="number"
                        min={0}
                        value={campSpent}
                        onChange={(e) => setCampSpent(e.target.value)}
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className="grid grid-cols-3 gap-2">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Leads</label>
                      <input
                        type="number"
                        min={0}
                        value={campLeads}
                        onChange={(e) => setCampLeads(e.target.value)}
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Visits</label>
                      <input
                        type="number"
                        min={0}
                        value={campVisits}
                        onChange={(e) => setCampVisits(e.target.value)}
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Bookings</label>
                      <input
                        type="number"
                        min={0}
                        value={campBookings}
                        onChange={(e) => setCampBookings(e.target.value)}
                        className={`${CP_INPUT} tabular-nums`}
                      />
                    </div>
                  </div>

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>UTM Source Tag (optional)</label>
                    <input
                      type="text"
                      value={campUtm}
                      onChange={(e) => setCampUtm(e.target.value)}
                      placeholder="meta_worli_q4"
                      className={CP_INPUT}
                    />
                  </div>
                </div>

                <div className="px-4 py-3 flex items-center justify-between gap-2 shrink-0">
                  {rightPanel.kind === 'campaign-edit' ? (
                    <button
                      type="button"
                      onClick={(e) => setDeleteCampAnchor(e.currentTarget)}
                      className="inline-flex items-center gap-1.5 h-8 px-2.5 rounded-xl text-xs font-medium text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-500/10 transition cursor-pointer"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                      <span>Delete</span>
                    </button>
                  ) : (
                    <span />
                  )}
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => setRightPanel(null)}
                      className={CP_SECONDARY_BTN}
                    >
                      Cancel
                    </button>
                    <button type="submit" disabled={savingCamp} className={CP_PRIMARY_BTN}>
                      {savingCamp ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Plus className="w-3.5 h-3.5" />
                      )}
                      <span>
                        {rightPanel.kind === 'campaign-edit' ? 'Save Changes' : 'Create Campaign'}
                      </span>
                    </button>
                  </div>
                </div>

                <ReConfirmDialog
                  open={Boolean(deleteCampAnchor)}
                  anchorEl={deleteCampAnchor}
                  title="Delete Campaign"
                  description={`Delete campaign "${campName}"?`}
                  confirmLabel="Delete"
                  destructive
                  loading={deletingCamp}
                  onCancel={() => setDeleteCampAnchor(null)}
                  onConfirm={() => void handleDeleteCampaign()}
                />
              </form>
            )}
          </BrokerSplitInspector>
        </div>
      </div>
    </MotionConfig>
  );
};
