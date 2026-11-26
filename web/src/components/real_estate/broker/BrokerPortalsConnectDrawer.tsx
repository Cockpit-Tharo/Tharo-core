'use client';

import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Check,
  CheckCircle2,
  Copy,
  Download,
  KeyRound,
  RefreshCw,
  Send,
  Webhook,
  X,
} from 'lucide-react';
import type {
  PortalChannelConfig,
  PortalChannelKey,
  PortalIntegrationsConfig,
  PortalPullSyncResult,
} from '@/types/realEstate';
import { ReConfirmDialog } from '../shared/RealEstatePrimitives';
import {
  BrokerSegmentedControl,
  CP_FIELD_CELL,
  CP_INPUT,
  CP_LABEL,
  CP_PRIMARY_BTN,
  CP_SECONDARY_BTN,
} from './BrokerTahoePrimitives';

export type PortalDrawerTab = 'keys' | 'webhooks' | 'guide';

export interface PortalChannelDraft {
  enabled: boolean;
  accountId: string;
  username: string;
  apiKey: string;
  apiSecret: string;
  pullEndpointUrl: string;
  autoAssignRoundRobin: boolean;
  clearApiKey: boolean;
}

export type PortalDraftMap = Record<PortalChannelKey, PortalChannelDraft>;

const PORTAL_CARDS: Array<{
  key: PortalChannelKey;
  title: string;
  subtitle: string;
  accountPlaceholder: string;
}> = [
  {
    key: 'ninetyNineAcres',
    title: '99acres',
    subtitle: 'CRM Pull API, enquiry webhook & XML inventory feed',
    accountPlaceholder: '99acres Account ID',
  },
  {
    key: 'magicBricks',
    title: 'MagicBricks',
    subtitle: 'Lead LeadFlow API, webhook push & XML feed',
    accountPlaceholder: 'MagicBricks Partner ID',
  },
  {
    key: 'housing',
    title: 'Housing.com',
    subtitle: 'Enquiry webhook & email-forwarding relay',
    accountPlaceholder: 'Housing Account ID',
  },
];

export function buildDraftFromConfig(cfg: PortalIntegrationsConfig | null): PortalDraftMap {
  const fromChannel = (ch?: PortalChannelConfig): PortalChannelDraft => ({
    enabled: Boolean(ch?.enabled),
    accountId: ch?.accountId || '',
    username: ch?.username || '',
    apiKey: '',
    apiSecret: '',
    pullEndpointUrl: ch?.pullEndpointUrl || '',
    autoAssignRoundRobin: ch?.autoAssignRoundRobin !== false,
    clearApiKey: false,
  });

  return {
    ninetyNineAcres: fromChannel(cfg?.ninetyNineAcres),
    magicBricks: fromChannel(cfg?.magicBricks),
    housing: fromChannel(cfg?.housing),
  };
}

function resolveDisplayUrl(rawUrl: string): string {
  if (!rawUrl) return '';
  if (/^https?:\/\//i.test(rawUrl)) return rawUrl;
  if (typeof window !== 'undefined') {
    return `${window.location.origin}${rawUrl.startsWith('/') ? '' : '/'}${rawUrl}`;
  }
  return rawUrl;
}

function getSyncBadge(ch?: PortalChannelConfig): { label: string; className: string } {
  if (!ch?.enabled) {
    return {
      label: 'Paused',
      className:
        'bg-slate-200/70 text-slate-600 dark:bg-white/[0.08] dark:text-zinc-400',
    };
  }
  if (ch.lastSyncStatus === 'ok') {
    return {
      label: 'Synced',
      className:
        'bg-emerald-500/12 text-emerald-700 dark:bg-emerald-500/20 dark:text-emerald-300',
    };
  }
  if (ch.lastSyncStatus === 'error') {
    return {
      label: 'Attention',
      className:
        'bg-rose-500/12 text-rose-700 dark:bg-rose-500/20 dark:text-rose-300',
    };
  }
  if (ch.hasApiKey) {
    return {
      label: 'Key Saved',
      className:
        'bg-teal-500/12 text-teal-700 dark:bg-teal-500/20 dark:text-teal-300',
    };
  }
  return {
    label: 'Awaiting Key',
    className:
      'bg-amber-500/12 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300',
  };
}

interface BrokerPortalsConnectDrawerProps {
  activeTab: PortalDrawerTab;
  onTabChange: (tab: PortalDrawerTab) => void;
  config: PortalIntegrationsConfig | null;
  draft: PortalDraftMap;
  onDraftChange: React.Dispatch<React.SetStateAction<PortalDraftMap>>;
  saving: boolean;
  syncing: boolean;
  testingWebhook: boolean;
  rotatingTokens: boolean;
  lastSyncResults: PortalPullSyncResult[];
  onSave: () => Promise<void>;
  onSyncNow: () => Promise<void>;
  onTestWebhook: (portal: PortalChannelKey) => Promise<void>;
  onRotateTokens: () => Promise<void>;
  onExportCsv: () => Promise<void>;
  onClose: () => void;
}

export const BrokerPortalsConnectDrawer: React.FC<BrokerPortalsConnectDrawerProps> = ({
  activeTab,
  onTabChange,
  config,
  draft,
  onDraftChange,
  saving,
  syncing,
  testingWebhook,
  rotatingTokens,
  lastSyncResults,
  onSave,
  onSyncNow,
  onTestWebhook,
  onRotateTokens,
  onExportCsv,
  onClose,
}) => {
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [testPortal, setTestPortal] = useState<PortalChannelKey>('ninetyNineAcres');
  const [confirmAnchorEl, setConfirmAnchorEl] = useState<HTMLElement | null>(null);

  const handleCopy = async (key: string, value: string) => {
    if (!value) return;
    try {
      await navigator.clipboard.writeText(value);
      setCopiedKey(key);
      window.setTimeout(() => {
        setCopiedKey((prev) => (prev === key ? null : prev));
      }, 1800);
    } catch {
      // Clipboard blocked in non-secure context; keep silent
    }
  };

  const updateChannel = (key: PortalChannelKey, patch: Partial<PortalChannelDraft>) => {
    onDraftChange((prev) => ({
      ...prev,
      [key]: { ...prev[key], ...patch },
    }));
  };

  const tabOptions = useMemo(
    () => [
      { value: 'keys' as const, label: 'API Keys' },
      { value: 'webhooks' as const, label: 'Webhooks & XML' },
      { value: 'guide' as const, label: 'Setup Guide' },
    ],
    []
  );

  const webhookRows = useMemo(
    () => [
      {
        id: 'wh-99',
        label: '99acres Webhook URL',
        url: resolveDisplayUrl(config?.webhookUrls?.ninetyNineAcres || ''),
      },
      {
        id: 'wh-mb',
        label: 'MagicBricks Webhook URL',
        url: resolveDisplayUrl(config?.webhookUrls?.magicBricks || ''),
      },
      {
        id: 'wh-ho',
        label: 'Housing.com Webhook URL',
        url: resolveDisplayUrl(config?.webhookUrls?.housing || ''),
      },
    ],
    [config]
  );

  const xmlFeedRows = useMemo(
    () => [
      {
        id: 'xml-99',
        label: '99acres XML Feed',
        url: resolveDisplayUrl(config?.xmlFeedUrls?.ninetyNineAcres || ''),
        count: config?.syndicatedCounts?.ninetyNineAcres ?? 0,
      },
      {
        id: 'xml-mb',
        label: 'MagicBricks XML Feed',
        url: resolveDisplayUrl(config?.xmlFeedUrls?.magicBricks || ''),
        count: config?.syndicatedCounts?.magicBricks ?? 0,
      },
      {
        id: 'xml-all',
        label: 'Unified Inventory XML Feed',
        url: resolveDisplayUrl(config?.xmlFeedUrls?.all || ''),
        count: config?.syndicatedCounts?.totalActive ?? 0,
      },
    ],
    [config]
  );

  return (
    <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
      {/* Seamless borderless slate header */}
      <div className="px-4 pt-3.5 pb-2 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
            Portal Connections &amp; Feeds
          </h3>
          <p className="text-[11.5px] text-slate-600 dark:text-zinc-400 whitespace-normal break-words leading-snug">
            API credentials, instant lead webhooks &amp; XML syndication
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close portal connections panel"
          className="h-8 w-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-white hover:bg-white/70 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      {/* Tab switcher */}
      <div className="px-4 pb-2.5 shrink-0">
        <BrokerSegmentedControl
          layoutId="portals-drawer-tabs"
          options={tabOptions}
          value={activeTab}
          onChange={onTabChange}
          ariaLabel="Portal connection sections"
          compact={false}
          className="w-full"
        />
      </div>

      {/* Scrollable body */}
      <div className="flex-1 min-h-0 px-4 pb-3 overflow-y-auto overscroll-contain space-y-3 text-xs">
        {activeTab === 'keys' && (
          <>
            {PORTAL_CARDS.map((card) => {
              const serverCfg = config?.[card.key];
              const local = draft[card.key];
              const badge = getSyncBadge(serverCfg);
              return (
                <div
                  key={card.key}
                  className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span className="text-[13px] font-bold text-slate-900 dark:text-white">
                          {card.title}
                        </span>
                        <span
                          className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold whitespace-nowrap ${badge.className}`}
                        >
                          {badge.label}
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 whitespace-normal break-words leading-snug mt-0.5">
                        {card.subtitle}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => updateChannel(card.key, { enabled: !local.enabled })}
                      className={`h-7 px-2.5 rounded-xl text-[11px] font-semibold border transition cursor-pointer shrink-0 ${
                        local.enabled
                          ? 'bg-emerald-600 text-white border-emerald-600'
                          : 'bg-white/90 text-slate-600 border-slate-200 dark:bg-white/[0.06] dark:text-zinc-300 dark:border-white/10'
                      }`}
                    >
                      {local.enabled ? 'Enabled' : 'Paused'}
                    </button>
                  </div>

                  <div className="grid grid-cols-2 gap-2">
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>Account ID</label>
                      <input
                        type="text"
                        value={local.accountId}
                        onChange={(e) => updateChannel(card.key, { accountId: e.target.value })}
                        placeholder={card.accountPlaceholder}
                        className={CP_INPUT}
                      />
                    </div>
                    <div className={CP_FIELD_CELL}>
                      <label className={CP_LABEL}>CRM Username</label>
                      <input
                        type="text"
                        value={local.username}
                        onChange={(e) => updateChannel(card.key, { username: e.target.value })}
                        placeholder="Portal login username"
                        className={CP_INPUT}
                      />
                    </div>
                  </div>

                  <div className={CP_FIELD_CELL}>
                    <div className="flex items-center justify-between gap-2 mb-1">
                      <label className="text-[11.5px] font-medium text-slate-600 dark:text-zinc-400">
                        API Key / Token
                      </label>
                      {serverCfg?.hasApiKey && !local.clearApiKey && (
                        <button
                          type="button"
                          onClick={() => updateChannel(card.key, { clearApiKey: true, apiKey: '' })}
                          className="text-[10.5px] font-medium text-rose-600 hover:text-rose-500 cursor-pointer"
                        >
                          Clear stored ({serverCfg.apiKeyMasked})
                        </button>
                      )}
                    </div>
                    <input
                      type="password"
                      value={local.apiKey}
                      onChange={(e) =>
                        updateChannel(card.key, { apiKey: e.target.value, clearApiKey: false })
                      }
                      placeholder={
                        local.clearApiKey
                          ? 'Stored key will be removed on Save'
                          : serverCfg?.hasApiKey
                          ? `Saved (${serverCfg.apiKeyMasked}) — enter new key to replace`
                          : 'Paste API key when issued by portal'
                      }
                      className={CP_INPUT}
                    />
                  </div>

                  <div className={CP_FIELD_CELL}>
                    <label className={CP_LABEL}>Pull API URL (Optional)</label>
                    <input
                      type="url"
                      value={local.pullEndpointUrl}
                      onChange={(e) =>
                        updateChannel(card.key, { pullEndpointUrl: e.target.value })
                      }
                      placeholder="https://api.portal.in/leads (from CRM kit)"
                      className={CP_INPUT}
                    />
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-0.5 text-[11px] text-slate-600 dark:text-zinc-400">
                    <label className="inline-flex items-center gap-1.5 cursor-pointer select-none">
                      <input
                        type="checkbox"
                        checked={local.autoAssignRoundRobin}
                        onChange={(e) =>
                          updateChannel(card.key, { autoAssignRoundRobin: e.target.checked })
                        }
                        className="rounded border-slate-300 text-emerald-600 focus:ring-0"
                      />
                      <span>Round-robin auto-assign</span>
                    </label>
                    <span className="font-semibold tabular-nums text-slate-700 dark:text-zinc-300">
                      {serverCfg?.leadsImportedCount ?? 0} leads captured
                    </span>
                  </div>

                  {serverCfg?.lastSyncMessage && (
                    <div className="px-2.5 py-1.5 rounded-lg bg-slate-100/80 dark:bg-white/[0.04] text-[11px] text-slate-600 dark:text-zinc-300 whitespace-normal break-words leading-snug">
                      {serverCfg.lastSyncMessage}
                    </div>
                  )}
                </div>
              );
            })}

            {lastSyncResults.length > 0 && (
              <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-1.5">
                <div className="text-[11.5px] font-bold text-slate-900 dark:text-white">
                  Latest Sync Diagnostic
                </div>
                {lastSyncResults.map((res) => (
                  <div
                    key={res.portal}
                    className="text-[11px] text-slate-600 dark:text-zinc-300 flex items-start justify-between gap-2"
                  >
                    <span className="font-semibold shrink-0">{res.displayName}</span>
                    <span className="text-right whitespace-normal break-words leading-snug">
                      {res.message}
                    </span>
                  </div>
                ))}
              </div>
            )}
          </>
        )}

        {activeTab === 'webhooks' && (
          <>
            <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-slate-900 dark:text-white">
                <Webhook className="w-3.5 h-3.5 text-emerald-600" />
                <span>Inbound Lead Webhooks</span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                Paste these tenant-authenticated endpoints into your portal dashboard, Zapier, or Make relay. Matching leads deduplicate automatically.
              </p>

              <div className="space-y-2">
                {webhookRows.map((row) => (
                  <div
                    key={row.id}
                    className="p-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-200">
                        {row.label}
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(row.id, row.url)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                      >
                        {copiedKey === row.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="text-[10.5px] font-mono text-slate-500 dark:text-zinc-400 break-all">
                      {row.url || 'Provisioning webhook endpoint'}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-1 flex items-center gap-2">
                <div className="flex-1 grid grid-cols-3 gap-1">
                  {(['ninetyNineAcres', 'magicBricks', 'housing'] as PortalChannelKey[]).map((pk) => (
                    <button
                      key={pk}
                      type="button"
                      onClick={() => setTestPortal(pk)}
                      className={`h-7 rounded-lg text-[10.5px] font-semibold border cursor-pointer transition ${
                        testPortal === pk
                          ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-900 dark:border-white'
                          : 'bg-white/80 text-slate-600 border-slate-200 dark:bg-white/[0.05] dark:text-zinc-300 dark:border-white/10'
                      }`}
                    >
                      {pk === 'ninetyNineAcres'
                        ? '99acres'
                        : pk === 'magicBricks'
                        ? 'MagicBricks'
                        : 'Housing'}
                    </button>
                  ))}
                </div>
                <button
                  type="button"
                  disabled={testingWebhook}
                  onClick={() => void onTestWebhook(testPortal)}
                  className={CP_SECONDARY_BTN}
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{testingWebhook ? 'Testing' : 'Test Lead'}</span>
                </button>
              </div>
            </div>

            <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <div className="flex items-center gap-1.5 text-[12px] font-bold text-slate-900 dark:text-white">
                  <KeyRound className="w-3.5 h-3.5 text-teal-600" />
                  <span>Outbound XML Feeds</span>
                </div>
                <button
                  type="button"
                  onClick={() => void onExportCsv()}
                  className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-slate-100 hover:bg-slate-200/70 dark:bg-white/10 dark:hover:bg-white/15 text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                >
                  <Download className="w-3 h-3" />
                  <span>Export CSV</span>
                </button>
              </div>

              <div className="space-y-2">
                {xmlFeedRows.map((row) => (
                  <div
                    key={row.id}
                    className="p-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 space-y-1"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-200">
                        {row.label}{' '}
                        <span className="text-slate-500 dark:text-zinc-400 tabular-nums font-normal">
                          ({row.count} live)
                        </span>
                      </span>
                      <button
                        type="button"
                        onClick={() => void handleCopy(row.id, row.url)}
                        className="inline-flex items-center gap-1 px-2 py-1 rounded-lg bg-white dark:bg-white/10 border border-slate-200/80 dark:border-white/10 text-[10.5px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
                      >
                        {copiedKey === row.id ? (
                          <>
                            <Check className="w-3 h-3 text-emerald-600" />
                            <span>Copied</span>
                          </>
                        ) : (
                          <>
                            <Copy className="w-3 h-3" />
                            <span>Copy</span>
                          </>
                        )}
                      </button>
                    </div>
                    <div className="text-[10.5px] font-mono text-slate-500 dark:text-zinc-400 break-all">
                      {row.url || 'Provisioning XML feed'}
                    </div>
                  </div>
                ))}
              </div>

              <div className="pt-1 flex items-center justify-between gap-2">
                <span className="text-[11px] text-slate-500 dark:text-zinc-400">
                  Rotate tokens if a webhook or feed URL is shared accidentally
                </span>
                <button
                  type="button"
                  disabled={rotatingTokens}
                  onClick={(e) => setConfirmAnchorEl(e.currentTarget)}
                  className={CP_SECONDARY_BTN}
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${rotatingTokens ? 'animate-spin' : ''}`} />
                  <span>Rotate Tokens</span>
                </button>
              </div>
            </div>
          </>
        )}

        {activeTab === 'guide' && (
          <div className="space-y-2.5">
            <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2">
              <div className="flex items-center gap-1.5 text-[12px] font-bold text-slate-900 dark:text-white">
                <BookOpen className="w-3.5 h-3.5 text-emerald-600" />
                <span>Start Today Without API Keys</span>
              </div>
              <ol className="list-decimal list-inside space-y-1.5 text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                <li>
                  Toggle <span className="font-semibold text-slate-800 dark:text-white">99acres</span> and{' '}
                  <span className="font-semibold text-slate-800 dark:text-white">MagicBricks</span> directly on each property card to mark live listings.
                </li>
                <li>
                  Click <span className="font-semibold text-slate-800 dark:text-white">Export CSV</span> in the toolbar to download your portal-formatted spreadsheet for instant manual bulk upload.
                </li>
                <li>
                  Open <span className="font-semibold text-slate-800 dark:text-white">Webhooks &amp; XML</span>, click <span className="font-semibold text-slate-800 dark:text-white">Test Lead</span> to verify instant lead capture + round-robin routing into Clients.
                </li>
              </ol>
            </div>

            <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2">
              <div className="text-[12px] font-bold text-slate-900 dark:text-white">
                Request Official API Keys Later
              </div>
              <ul className="space-y-1.5 text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed">
                <li>
                  <span className="font-semibold text-slate-800 dark:text-white">99acres:</span> Ask your 99acres Account Manager for CRM Lead Pull API credentials (<code className="text-[10.5px]">username</code>, <code className="text-[10.5px]">accountId</code>, <code className="text-[10.5px]">apiKey</code>) and whitelist your 99acres XML Feed URL.
                </li>
                <li>
                  <span className="font-semibold text-slate-800 dark:text-white">MagicBricks:</span> Enable LeadFlow CRM API or webhook push with your MagicBricks Relationship Manager, then paste credentials under the API Keys tab.
                </li>
                <li>
                  <span className="font-semibold text-slate-800 dark:text-white">Housing.com:</span> Connect Housing webhook push or email-forwarding automation (Zapier / Make) to the Housing Webhook URL.
                </li>
              </ul>
            </div>

            <div className="p-3 rounded-xl bg-white/75 dark:bg-white/[0.04] border border-slate-200/80 dark:border-white/10 text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
              Full technical documentation, curl examples, and webhook field aliases live in{' '}
              <code className="text-[10.5px] font-semibold text-slate-800 dark:text-zinc-200">
                docs/REAL_ESTATE_PORTALS_INTEGRATION.md
              </code>
              .
            </div>
          </div>
        )}
      </div>

      {/* Seamless borderless slate footer */}
      {activeTab === 'keys' && (
        <div className="px-4 py-3 !bg-transparent !border-t-0 flex items-center justify-end gap-2 shrink-0">
          <button
            type="button"
            disabled={syncing || saving}
            onClick={() => void onSyncNow()}
            className={CP_SECONDARY_BTN}
          >
            <RefreshCw className={`w-3.5 h-3.5 ${syncing ? 'animate-spin' : ''}`} />
            <span>{syncing ? 'Syncing' : 'Sync Now'}</span>
          </button>
          <button
            type="button"
            disabled={saving}
            onClick={() => void onSave()}
            className={CP_PRIMARY_BTN}
          >
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving' : 'Save Connections'}</span>
          </button>
        </div>
      )}

      <ReConfirmDialog
        open={Boolean(confirmAnchorEl)}
        title="Rotate Portal Secret Tokens"
        description="Existing Webhook URLs and XML Feed links will immediately stop authenticating until you update them inside connected portals."
        confirmLabel="Rotate Tokens"
        destructive
        loading={rotatingTokens}
        anchorEl={confirmAnchorEl}
        onConfirm={() => {
          setConfirmAnchorEl(null);
          void onRotateTokens();
        }}
        onCancel={() => setConfirmAnchorEl(null)}
      />
    </div>
  );
};
