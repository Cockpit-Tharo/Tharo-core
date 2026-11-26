'use client';

import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import {
  Building2,
  CheckCircle2,
  Download,
  Globe,
  Link2,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { apiClient, getAuthToken, getStoredTenantId } from '@/lib/api';
import type {
  PortalChannelKey,
  PortalIntegrationsConfig,
  PortalPullSyncResult,
  RealEstateProperty,
} from '@/types/realEstate';
import { formatCompactMoney } from '../shared/realEstateUtils';
import { ReEmptyState, ReToastBanner, useReToast } from '../shared/RealEstatePrimitives';
import { useBrokerInspector } from './BrokerInspectorContext';
import {
  BrokerToolbarBar,
  BrokerToolbarPrimaryButton,
  BrokerToolbarSearch,
} from './BrokerFilterPrimitives';
import {
  BrokerPortalsConnectDrawer,
  type PortalDraftMap,
  type PortalDrawerTab,
  buildDraftFromConfig,
} from './BrokerPortalsConnectDrawer';
import {
  BrokerIconButton,
  BrokerKpiCard,
  BrokerKpiStrip,
  BrokerSegmentedControl,
  BrokerSplitInspector,
  CP_SECONDARY_BTN,
} from './BrokerTahoePrimitives';

type PortalFeedFilter = 'all' | '99acres' | 'magicbricks';

interface BrokerMarketingViewProps {
  showKpiWidgets?: boolean;
}

export const BrokerMarketingView: React.FC<BrokerMarketingViewProps> = ({
  showKpiWidgets = true,
}) => {
  const [properties, setProperties] = useState<RealEstateProperty[]>([]);
  const [portalConfig, setPortalConfig] = useState<PortalIntegrationsConfig | null>(null);
  const [draft, setDraft] = useState<PortalDraftMap>(() => buildDraftFromConfig(null));
  const [loading, setLoading] = useState(true);
  const [portalFilter, setPortalFilter] = useState<PortalFeedFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [portalDrawerOpen, setPortalDrawerOpen] = useState(false);
  const [drawerTab, setDrawerTab] = useState<PortalDrawerTab>('keys');
  const [togglingIds, setTogglingIds] = useState<Record<string, boolean>>({});
  const [savingConfig, setSavingConfig] = useState(false);
  const [syncingPortals, setSyncingPortals] = useState(false);
  const [testingWebhook, setTestingWebhook] = useState(false);
  const [rotatingTokens, setRotatingTokens] = useState(false);
  const [exportingCsv, setExportingCsv] = useState(false);
  const [lastSyncResults, setLastSyncResults] = useState<PortalPullSyncResult[]>([]);

  const { activePanel, openInspector, closeInspector } = useBrokerInspector();
  const { toast, showToast, clearToast } = useReToast();

  const isPortalDrawerOpen = portalDrawerOpen && activePanel === null;

  const fetchData = useCallback(async () => {
    try {
      setLoading(true);
      const [propsRes, cfgRes] = await Promise.all([
        apiClient<{ properties?: RealEstateProperty[] }>('/api/real-estate/properties'),
        apiClient<{ config?: PortalIntegrationsConfig }>('/api/real-estate/cp/portals/config').catch(
          () => ({ config: undefined })
        ),
      ]);
      if (propsRes?.properties) {
        setProperties(propsRes.properties);
      }
      if (cfgRes?.config) {
        setPortalConfig(cfgRes.config);
        setDraft(buildDraftFromConfig(cfgRes.config));
      }
    } catch {
      showToast('Unable to load portal inventory right now.', 'error');
    } finally {
      setLoading(false);
    }
  }, [showToast]);

  useEffect(() => {
    void Promise.resolve().then(() => fetchData());
  }, [fetchData]);

  const openPortalDrawer = (tab: PortalDrawerTab = 'keys') => {
    closeInspector();
    setDrawerTab(tab);
    setPortalDrawerOpen(true);
  };

  const handleOpenGlobalInspector = (panel: 'parser' | 'brochure', prop?: RealEstateProperty) => {
    setPortalDrawerOpen(false);
    openInspector(panel, prop ? { property: prop } : undefined);
  };

  const portalMetrics = useMemo(() => {
    const activeListings = properties.filter((p) => !p.isPublicHidden);
    const ninetyNine = activeListings.filter((p) => p.portalSyndication?.ninetyNineAcres).length;
    const magicBricks = activeListings.filter((p) => p.portalSyndication?.magicBricks).length;
    const totalImportedLeads =
      (portalConfig?.ninetyNineAcres?.leadsImportedCount || 0) +
      (portalConfig?.magicBricks?.leadsImportedCount || 0) +
      (portalConfig?.housing?.leadsImportedCount || 0);
    const configuredKeysCount = [
      portalConfig?.ninetyNineAcres,
      portalConfig?.magicBricks,
      portalConfig?.housing,
    ].filter((c) => c?.hasApiKey).length;

    return {
      ninetyNine,
      magicBricks,
      total: activeListings.length,
      totalImportedLeads,
      configuredKeysCount,
    };
  }, [properties, portalConfig]);

  const filteredProperties = useMemo(() => {
    const needle = searchQuery.trim().toLowerCase();
    return properties
      .filter((prop) => !prop.isPublicHidden)
      .filter((prop) => {
        if (portalFilter === '99acres') return Boolean(prop.portalSyndication?.ninetyNineAcres);
        if (portalFilter === 'magicbricks') return Boolean(prop.portalSyndication?.magicBricks);
        return true;
      })
      .filter((prop) => {
        if (!needle) return true;
        return `${prop.title} ${prop.city} ${prop.community} ${prop.propertyCode} ${prop.permitNumber || ''}`
          .toLowerCase()
          .includes(needle);
      });
  }, [properties, portalFilter, searchQuery]);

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
          ? {
              ...item,
              portalSyndication: {
                ...item.portalSyndication,
                [field]: nextValue,
              },
            }
          : item
      )
    );

    try {
      const res = await apiClient<{ property?: RealEstateProperty }>(
        `/api/real-estate/properties/${prop._id}`,
        {
          method: 'PUT',
          body: JSON.stringify({
            portalSyndication: {
              [field]: nextValue,
            },
          }),
        }
      );
      if (res?.property) {
        setProperties((prev) =>
          prev.map((item) => (item._id === prop._id ? res.property! : item))
        );
      }
      const portalLabel = field === 'ninetyNineAcres' ? '99acres' : 'MagicBricks';
      showToast(
        `${prop.propertyCode || prop.title} ${nextValue ? 'enabled on' : 'removed from'} ${portalLabel}.`,
        'success'
      );
    } catch (err) {
      // Revert optimistic update cleanly
      setProperties((prev) =>
        prev.map((item) =>
          item._id === prop._id
            ? {
                ...item,
                portalSyndication: {
                  ...item.portalSyndication,
                  [field]: prevValue,
                },
              }
            : item
        )
      );
      showToast(
        err instanceof Error ? err.message : 'Could not update portal syndication.',
        'error'
      );
    } finally {
      setTogglingIds((prev) => ({ ...prev, [toggleKey]: false }));
    }
  };

  const handleSaveConfig = async () => {
    try {
      setSavingConfig(true);
      const res = await apiClient<{ config: PortalIntegrationsConfig }>(
        '/api/real-estate/cp/portals/config',
        {
          method: 'PUT',
          body: JSON.stringify(draft),
        }
      );
      if (res?.config) {
        setPortalConfig(res.config);
        setDraft(buildDraftFromConfig(res.config));
      }
      showToast('Portal API settings saved cleanly.', 'success');
    } catch (err) {
      showToast(
        err instanceof Error ? err.message : 'Unable to save portal credentials.',
        'error'
      );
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
      const syncedTotal = (res?.results || []).reduce((sum, r) => sum + r.createdCount, 0);
      showToast(
        syncedTotal > 0
          ? `Imported ${syncedTotal} new lead${syncedTotal === 1 ? '' : 's'} from portals.`
          : 'Portal connection status checked cleanly.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Portal sync failed.', 'error');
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
      if (res?.config) {
        setPortalConfig(res.config);
      }
      showToast(
        res?.deduplicated
          ? 'Test webhook merged into existing portal lead.'
          : 'Test portal lead created in Clients with round-robin routing.',
        'success'
      );
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Webhook test failed.', 'error');
    } finally {
      setTestingWebhook(false);
    }
  };

  const handleRotateTokens = async () => {
    try {
      setRotatingTokens(true);
      const res = await apiClient<{ config: PortalIntegrationsConfig }>(
        '/api/real-estate/cp/portals/config',
        {
          method: 'PUT',
          body: JSON.stringify({ rotateTokens: true }),
        }
      );
      if (res?.config) {
        setPortalConfig(res.config);
      }
      showToast('Webhook and XML feed security tokens rotated.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'Unable to rotate tokens.', 'error');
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
      if (!response.ok) {
        throw new Error('Could not export portal listings CSV.');
      }
      const blob = await response.blob();
      const blobUrl = URL.createObjectURL(blob);
      const anchor = document.createElement('a');
      anchor.href = blobUrl;
      anchor.download = `tharo-portals-${portalFilter}-${new Date().toISOString().slice(0, 10)}.csv`;
      document.body.appendChild(anchor);
      anchor.click();
      anchor.remove();
      URL.revokeObjectURL(blobUrl);
      showToast('Portal CSV inventory downloaded.', 'success');
    } catch (err) {
      showToast(err instanceof Error ? err.message : 'CSV export failed.', 'error');
    } finally {
      setExportingCsv(false);
    }
  };

  const feedOptions = useMemo(
    () => [
      { value: 'all' as const, label: 'All Listings' },
      { value: '99acres' as const, label: '99acres' },
      { value: 'magicbricks' as const, label: 'MagicBricks' },
    ],
    []
  );

  return (
    <MotionConfig reducedMotion="user">
      <div className="space-y-3 lg:space-y-0 flex-1 min-h-0 flex flex-col lg:overflow-hidden">
        <ReToastBanner toast={toast} onClose={clearToast} />

        <BrokerKpiStrip visible={showKpiWidgets}>
          <BrokerKpiCard
            label="99acres Live"
            value={`${portalMetrics.ninetyNine} / ${portalMetrics.total}`}
            subtext="Properties syndicated to 99acres XML"
            valueClassName="text-emerald-600 dark:text-emerald-400"
            onClick={() => setPortalFilter('99acres')}
          />
          <BrokerKpiCard
            label="MagicBricks Live"
            value={`${portalMetrics.magicBricks} / ${portalMetrics.total}`}
            subtext="Properties syndicated to MagicBricks XML"
            valueClassName="text-teal-600 dark:text-teal-400"
            onClick={() => setPortalFilter('magicbricks')}
          />
          <BrokerKpiCard
            label="Portal Leads Captured"
            value={portalMetrics.totalImportedLeads}
            subtext="Ingested via webhooks & API pull"
          />
          <BrokerKpiCard
            label="Portal Connectivity"
            value={
              portalMetrics.configuredKeysCount > 0
                ? `${portalMetrics.configuredKeysCount} / 3 Keys`
                : 'XML & Webhooks Ready'
            }
            subtext="Manage credentials & test lead capture"
            onClick={() => openPortalDrawer('keys')}
          />
        </BrokerKpiStrip>

        <div className="relative flex items-start lg:items-stretch lg:flex-1 lg:min-h-0 lg:overflow-hidden w-full min-w-0">
          <div className="flex-1 min-w-0 w-full @container space-y-3 lg:space-y-0 lg:flex lg:flex-col lg:min-h-0 lg:overflow-hidden lg:gap-3">
            <BrokerToolbarBar nowrap className="shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <BrokerSegmentedControl
                  layoutId="portals-feed-switcher"
                  options={feedOptions}
                  value={portalFilter}
                  onChange={setPortalFilter}
                  ariaLabel="Filter listings by portal"
                  equalWidth={false}
                  compact={false}
                />
                <BrokerToolbarSearch
                  value={searchQuery}
                  onChange={setSearchQuery}
                  placeholder="Search listings, localities, codes"
                  surface="toolbar"
                  enableSlashShortcut={false}
                  className="flex-1 min-w-[140px] @[520px]:min-w-[180px] @[760px]:min-w-[210px] max-w-[320px]"
                />
              </div>

              <div className="flex items-center gap-2 shrink-0 ml-auto">
                <button
                  type="button"
                  disabled={exportingCsv}
                  onClick={() => void handleExportCsv()}
                  className={`${CP_SECONDARY_BTN} hidden @[640px]:inline-flex`}
                >
                  <Download className="w-3.5 h-3.5" />
                  <span>{exportingCsv ? 'Exporting' : 'Export CSV'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleOpenGlobalInspector('parser')}
                  className={`${CP_SECONDARY_BTN} hidden @[760px]:inline-flex`}
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Parse WhatsApp</span>
                </button>
                <BrokerIconButton
                  label="Refresh Portal Inventory"
                  onClick={() => void fetchData()}
                  disabled={loading}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                </BrokerIconButton>
                {!isPortalDrawerOpen && (
                  <BrokerToolbarPrimaryButton
                    icon={<Link2 className="w-3.5 h-3.5" />}
                    label="Connect Portals"
                    mobileLabel="Portals"
                    onClick={() => openPortalDrawer('keys')}
                  />
                )}
              </div>
            </BrokerToolbarBar>

            <div className="flex-1 min-h-0 flex flex-col rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/85 dark:bg-[#14151a]/90 backdrop-blur-xl shadow-2xs overflow-hidden">
              <div className="px-4 py-2.5 border-b border-slate-200/70 dark:border-white/[0.06] bg-slate-50/55 dark:bg-white/[0.02] flex items-center justify-between gap-3 shrink-0">
                <span className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                  Portal Syndication &amp; Collateral
                </span>
                <div className="flex items-center gap-2 shrink-0">
                  <button
                    type="button"
                    onClick={() => openPortalDrawer('webhooks')}
                    className="text-[11.5px] font-semibold text-emerald-700 hover:text-emerald-600 dark:text-emerald-400 cursor-pointer whitespace-nowrap"
                  >
                    Webhooks &amp; XML URLs
                  </button>
                  <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums whitespace-nowrap">
                    {filteredProperties.length}{' '}
                    {filteredProperties.length === 1 ? 'listing' : 'listings'}
                  </span>
                </div>
              </div>

              <div className="flex-1 min-h-0 p-4 overflow-y-auto @container">
                {loading && properties.length === 0 ? (
                  <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[920px]:grid-cols-3 gap-3.5">
                    {Array.from({ length: 6 }).map((_, idx) => (
                      <div
                        key={idx}
                        className="h-44 rounded-2xl border border-slate-200/70 dark:border-white/10 bg-slate-100/70 dark:bg-white/[0.03] animate-pulse"
                      />
                    ))}
                  </div>
                ) : filteredProperties.length === 0 ? (
                  <ReEmptyState
                    icon={<Globe className="w-5 h-5" />}
                    title="No active portal listings match this filter"
                    description="Enable 99acres or MagicBricks syndication on properties or switch to All Listings."
                  />
                ) : (
                  <div className="grid grid-cols-1 @[540px]:grid-cols-2 @[920px]:grid-cols-3 gap-3.5">
                    {filteredProperties.map((prop) => {
                      const on99 = Boolean(prop.portalSyndication?.ninetyNineAcres);
                      const onMb = Boolean(prop.portalSyndication?.magicBricks);
                      const busy99 = Boolean(togglingIds[`${prop._id}:ninetyNineAcres`]);
                      const busyMb = Boolean(togglingIds[`${prop._id}:magicBricks`]);

                      return (
                        <div
                          key={prop._id}
                          className="p-3.5 rounded-2xl bg-white/90 dark:bg-zinc-900/55 border border-slate-200/80 dark:border-white/10 shadow-2xs flex flex-col gap-3"
                        >
                          <div className="flex items-start justify-between gap-2.5">
                            <div className="min-w-0">
                              <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums whitespace-normal break-words leading-snug">
                                {prop.propertyCode}
                                {prop.permitNumber ? ` · RERA ${prop.permitNumber}` : ''}
                              </div>
                              <h4 className="text-[13px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug mt-0.5">
                                {prop.title}
                              </h4>
                              <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
                                {prop.community}, {prop.city}
                              </p>
                            </div>
                            <span className="text-xs font-bold text-slate-900 dark:text-white tabular-nums shrink-0">
                              {formatCompactMoney(prop.price, prop.currency)}
                            </span>
                          </div>

                          <div className="flex items-center gap-2 flex-wrap">
                            <button
                              type="button"
                              disabled={busy99}
                              onClick={() => void handleTogglePropertyPortal(prop, 'ninetyNineAcres')}
                              className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                                on99
                                  ? 'bg-emerald-500/12 border-emerald-500/40 text-emerald-700 dark:text-emerald-300'
                                  : 'bg-slate-50 border-slate-200/80 text-slate-600 hover:bg-slate-100 dark:bg-white/[0.04] dark:border-white/10 dark:text-zinc-400'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>99acres</span>
                            </button>

                            <button
                              type="button"
                              disabled={busyMb}
                              onClick={() => void handleTogglePropertyPortal(prop, 'magicBricks')}
                              className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer ${
                                onMb
                                  ? 'bg-teal-500/12 border-teal-500/40 text-teal-700 dark:text-teal-300'
                                  : 'bg-slate-50 border-slate-200/80 text-slate-600 hover:bg-slate-100 dark:bg-white/[0.04] dark:border-white/10 dark:text-zinc-400'
                              }`}
                            >
                              <CheckCircle2 className="w-3 h-3" />
                              <span>MagicBricks</span>
                            </button>
                          </div>

                          <div className="mt-auto pt-2.5 border-t border-slate-200/70 dark:border-white/[0.07] flex items-center justify-between gap-2">
                            <button
                              type="button"
                              onClick={() => handleOpenGlobalInspector('brochure', prop)}
                              className="inline-flex items-center gap-1.5 text-[11.5px] font-semibold text-emerald-700 hover:text-emerald-600 dark:text-emerald-400 cursor-pointer"
                            >
                              <Building2 className="w-3.5 h-3.5" />
                              <span>Branded Flyer</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => openPortalDrawer('webhooks')}
                              className="inline-flex items-center gap-1 text-[11px] font-medium text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white cursor-pointer"
                            >
                              <Link2 className="w-3 h-3" />
                              <span>Feed URL</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          </div>

          <BrokerSplitInspector
            isOpen={isPortalDrawerOpen}
            panelKey={`portals-${drawerTab}`}
            onClose={() => setPortalDrawerOpen(false)}
            ariaLabel="Portal Connections Inspector"
            size="wide"
            surface="slate"
          >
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
              onClose={() => setPortalDrawerOpen(false)}
            />
          </BrokerSplitInspector>
        </div>
      </div>
    </MotionConfig>
  );
};
