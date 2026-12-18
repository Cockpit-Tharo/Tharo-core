'use client';

import React, { useState } from 'react';
import {
  AlertTriangle,
  CheckCircle2,
  Globe,
  Layers,
  Loader2,
  Megaphone,
  PauseCircle,
  Power,
  ShieldAlert,
} from 'lucide-react';
import { hqFetch } from '@/lib/hqApi';
import {
  AnnouncementSeverity,
  HqWorkspaceRow,
  PlatformDowntimeMode,
  PlatformDowntimeScope,
  PlatformRuntimeConfigData,
  PlatformVerticalStatus,
  VerticalControlEntry,
  VerticalPageCatalogEntry,
} from './hqTypes';

interface Props {
  config: PlatformRuntimeConfigData | null;
  catalog: Record<string, VerticalPageCatalogEntry>;
  verticals: string[];
  workspaces: HqWorkspaceRow[];
  onRefresh: () => Promise<void>;
  onNotice: (msg: string) => void;
}

function toDatetimeLocalValue(iso?: string | null): string {
  if (!iso) return '';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '';
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(
    d.getMinutes()
  )}`;
}

export default function HqDowntimeAndPagesPanel({
  config,
  catalog,
  verticals,
  workspaces,
  onRefresh,
  onNotice,
}: Props) {
  const [subView, setSubView] = useState<'downtime' | 'pages'>('downtime');

  // Downtime state
  const [mode, setMode] = useState<PlatformDowntimeMode>(config?.downtime?.mode || 'operational');
  const [scope, setScope] = useState<PlatformDowntimeScope>(config?.downtime?.scope || 'global');
  const [targetVerticals, setTargetVerticals] = useState<string[]>(config?.downtime?.targetVerticals || []);
  const [targetTenantIds, setTargetTenantIds] = useState<string[]>(config?.downtime?.targetTenantIds || []);
  const [title, setTitle] = useState(config?.downtime?.title || 'Scheduled Maintenance');
  const [message, setMessage] = useState(
    config?.downtime?.message ||
      'We are performing scheduled upgrades to improve performance. Your WhatsApp messages continue safely in the background.'
  );
  const [etaText, setEtaText] = useState(config?.downtime?.etaText || '');
  const [startsAt, setStartsAt] = useState(toDatetimeLocalValue(config?.downtime?.startsAt));
  const [endsAt, setEndsAt] = useState(toDatetimeLocalValue(config?.downtime?.endsAt));
  const [allowFounderBypass, setAllowFounderBypass] = useState(
    config?.downtime?.allowFounderBypass !== false
  );
  const [savingDowntime, setSavingDowntime] = useState(false);
  const [confirmMaintenanceArm, setConfirmMaintenanceArm] = useState(false);

  // Announcement & Pages state
  const [annEnabled, setAnnEnabled] = useState(Boolean(config?.announcement?.enabled));
  const [annSeverity, setAnnSeverity] = useState<AnnouncementSeverity>(
    config?.announcement?.severity || 'info'
  );
  const [annText, setAnnText] = useState(config?.announcement?.text || '');
  const [annLinkLabel, setAnnLinkLabel] = useState(config?.announcement?.linkLabel || '');
  const [annLinkUrl, setAnnLinkUrl] = useState(config?.announcement?.linkUrl || '');
  const [verticalControls, setVerticalControls] = useState<Record<string, VerticalControlEntry>>(
    config?.verticalControls || {}
  );
  const [globalDisabledPages] = useState<string[]>(config?.globalDisabledPages || []);
  const [globalReadOnlyPages] = useState<string[]>(config?.globalReadOnlyPages || []);
  const [activeCatalogVertical, setActiveCatalogVertical] = useState<string>('salon');
  const [savingPages, setSavingPages] = useState(false);

  const persistDowntime = async (overrideMode?: PlatformDowntimeMode) => {
    const nextMode = overrideMode || mode;
    if (nextMode === 'maintenance' && !overrideMode && !confirmMaintenanceArm) {
      setConfirmMaintenanceArm(true);
      return;
    }
    setSavingDowntime(true);
    setConfirmMaintenanceArm(false);
    try {
      const res = await hqFetch<{ success?: boolean; error?: string }>('/platform/downtime', {
        method: 'PUT',
        body: JSON.stringify({
          mode: nextMode,
          scope,
          targetVerticals,
          targetTenantIds,
          title: title.trim() || 'Scheduled Maintenance',
          message: message.trim(),
          etaText: etaText.trim(),
          startsAt: startsAt ? new Date(startsAt).toISOString() : null,
          endsAt: endsAt ? new Date(endsAt).toISOString() : null,
          allowFounderBypass,
        }),
      });
      if (res.ok) {
        onNotice(`Platform downtime updated to ${nextMode.replace('_', ' ')}`);
        await onRefresh();
      } else {
        onNotice(res.data?.error || 'Unable to update downtime settings');
      }
    } finally {
      setSavingDowntime(false);
    }
  };

  const persistPagesAndBanner = async () => {
    setSavingPages(true);
    try {
      const res = await hqFetch<{ success?: boolean; error?: string }>('/platform/pages', {
        method: 'PUT',
        body: JSON.stringify({
          announcement: {
            enabled: annEnabled,
            severity: annSeverity,
            text: annText.trim(),
            linkLabel: annLinkLabel.trim(),
            linkUrl: annLinkUrl.trim(),
            dismissible: true,
          },
          verticalControls,
          globalDisabledPages,
          globalReadOnlyPages,
        }),
      });
      if (res.ok) {
        onNotice('Verticals, page switches, and banner saved');
        await onRefresh();
      } else {
        onNotice(res.data?.error || 'Unable to save page controls');
      }
    } finally {
      setSavingPages(false);
    }
  };

  const getVerticalEntry = (vKey: string): VerticalControlEntry =>
    verticalControls[vKey] || {
      enabled: true,
      status: 'live',
      disabledPages: [],
      readOnlyPages: [],
      maintenanceMessage: '',
    };

  const updateVerticalEntry = (vKey: string, patch: Partial<VerticalControlEntry>) => {
    setVerticalControls((prev) => ({
      ...prev,
      [vKey]: {
        ...getVerticalEntry(vKey),
        ...patch,
      },
    }));
  };

  const toggleVerticalPageState = (vKey: string, pageId: string, stateType: 'operational' | 'read_only' | 'disabled') => {
    const entry = getVerticalEntry(vKey);
    const nextDisabled = entry.disabledPages.filter((p) => p !== pageId);
    const nextReadOnly = entry.readOnlyPages.filter((p) => p !== pageId);
    if (stateType === 'disabled') nextDisabled.push(pageId);
    if (stateType === 'read_only') nextReadOnly.push(pageId);
    updateVerticalEntry(vKey, {
      disabledPages: nextDisabled,
      readOnlyPages: nextReadOnly,
    });
  };

  const currentMode = config?.downtime?.mode || 'operational';
  const catalogPages = catalog[activeCatalogVertical]?.pages || [];

  return (
    <div className="space-y-3">
      {/* Mode Switcher + Quick Status Strip */}
      <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-3">
        <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
          <button
            type="button"
            onClick={() => setSubView('downtime')}
            className={`h-[26px] px-3 rounded-[9px] text-[12px] font-semibold transition-colors cursor-pointer ${
              subView === 'downtime'
                ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                : 'text-[#5c6670] dark:text-[#9ca3af]'
            }`}
          >
            Downtime & Maintenance
          </button>
          <button
            type="button"
            onClick={() => setSubView('pages')}
            className={`h-[26px] px-3 rounded-[9px] text-[12px] font-semibold transition-colors cursor-pointer ${
              subView === 'pages'
                ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                : 'text-[#5c6670] dark:text-[#9ca3af]'
            }`}
          >
            Verticals, Pages & Banner
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <span
            className={`inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl text-[12px] font-semibold ${
              currentMode === 'operational'
                ? 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-300'
                : currentMode === 'banner'
                  ? 'bg-sky-500/10 text-sky-700 dark:text-sky-300'
                  : currentMode === 'read_only'
                    ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                    : 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
            }`}
          >
            {currentMode === 'operational' ? (
              <CheckCircle2 className="h-3.5 w-3.5" />
            ) : currentMode === 'maintenance' ? (
              <ShieldAlert className="h-3.5 w-3.5" />
            ) : (
              <AlertTriangle className="h-3.5 w-3.5" />
            )}
            <span>Live State: {currentMode.replace('_', ' ')}</span>
          </span>

          {currentMode !== 'operational' && (
            <button
              type="button"
              disabled={savingDowntime}
              onClick={() => void persistDowntime('operational')}
              className="h-8 px-3 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white text-[12px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
            >
              <Power className="h-3.5 w-3.5" />
              <span>Restore Operational</span>
            </button>
          )}
        </div>
      </div>

      {subView === 'downtime' && (
        <div className="grid grid-cols-1 lg:grid-cols-3 gap-3">
          {/* Configuration Form */}
          <div className="lg:col-span-2 rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4 space-y-4">
            <div>
              <h2 className="text-[14px] font-semibold">Downtime & Maintenance Controls</h2>
              <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af] mt-0.5">
                Inbound Meta webhooks (`/api/webhook`), `/health`, and `/hq` remain active during all downtime modes so WhatsApp messages never drop
              </p>
            </div>

            {/* 4 Modes */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              {(
                [
                  {
                    id: 'operational',
                    label: 'Operational',
                    desc: 'All workspaces and writes running normally',
                    icon: CheckCircle2,
                  },
                  {
                    id: 'banner',
                    label: 'Banner Notice',
                    desc: 'Show calm advance warning strip; everything stays usable',
                    icon: Megaphone,
                  },
                  {
                    id: 'read_only',
                    label: 'Read-Only Freeze',
                    desc: 'Allow viewing data; pause edits, POS bills & mutations (HTTP 503)',
                    icon: PauseCircle,
                  },
                  {
                    id: 'maintenance',
                    label: 'Full Maintenance',
                    desc: 'Display scheduled maintenance screen across scoped workspaces',
                    icon: ShieldAlert,
                  },
                ] as const
              ).map((item) => {
                const Icon = item.icon;
                const active = mode === item.id;
                return (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => {
                      setMode(item.id);
                      setConfirmMaintenanceArm(false);
                    }}
                    className={`p-3 rounded-xl border text-left transition-colors cursor-pointer ${
                      active
                        ? 'border-[#111827] dark:border-white bg-black/[0.03] dark:bg-white/[0.06]'
                        : 'border-black/[0.08] dark:border-white/[0.08] hover:bg-black/[0.02] dark:hover:bg-white/[0.03]'
                    }`}
                  >
                    <div className="flex items-center gap-2 text-[13px] font-semibold">
                      <Icon className="h-4 w-4 shrink-0" />
                      <span>{item.label}</span>
                    </div>
                    <p className="mt-1 text-[11.5px] text-[#5c6670] dark:text-[#9ca3af] leading-snug">
                      {item.desc}
                    </p>
                  </button>
                );
              })}
            </div>

            {/* Scope Selector */}
            <div className="space-y-2">
              <label className="block text-[12px] font-semibold">Target Scope</label>
              <div className="inline-flex items-center h-8 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
                {(
                  [
                    { id: 'global', label: 'All Platform' },
                    { id: 'verticals', label: 'Specific Verticals' },
                    { id: 'tenants', label: 'Specific Workspaces' },
                  ] as const
                ).map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => setScope(s.id)}
                    className={`h-[26px] px-3 rounded-[9px] text-[12px] font-semibold cursor-pointer ${
                      scope === s.id
                        ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                        : 'text-[#5c6670] dark:text-[#9ca3af]'
                    }`}
                  >
                    {s.label}
                  </button>
                ))}
              </div>

              {scope === 'verticals' && (
                <div className="flex flex-wrap gap-1.5 pt-1">
                  {verticals.map((v) => {
                    const checked = targetVerticals.includes(v);
                    return (
                      <button
                        key={v}
                        type="button"
                        onClick={() =>
                          setTargetVerticals((prev) =>
                            prev.includes(v) ? prev.filter((x) => x !== v) : [...prev, v]
                          )
                        }
                        className={`h-8 px-3 rounded-xl border text-[12px] font-medium cursor-pointer ${
                          checked
                            ? 'border-[#111827] dark:border-white bg-[#111827] dark:bg-white text-white dark:text-[#111827]'
                            : 'border-black/[0.1] dark:border-white/[0.12] text-[#5c6670] dark:text-[#9ca3af]'
                        }`}
                      >
                        {catalog[v]?.label || v}
                      </button>
                    );
                  })}
                </div>
              )}

              {scope === 'tenants' && (
                <div className="max-h-36 overflow-y-auto rounded-xl border border-black/[0.08] dark:border-white/[0.1] p-2 grid grid-cols-1 sm:grid-cols-2 gap-1.5">
                  {workspaces.map((ws) => {
                    const checked = targetTenantIds.includes(ws.tenantId);
                    return (
                      <label
                        key={ws.tenantId}
                        className="flex items-center gap-2 px-2 py-1.5 rounded-lg hover:bg-black/[0.03] dark:hover:bg-white/[0.05] text-[12px] cursor-pointer"
                      >
                        <input
                          type="checkbox"
                          checked={checked}
                          onChange={(e) => {
                            const next = e.target.checked;
                            setTargetTenantIds((prev) =>
                              next ? [...prev, ws.tenantId] : prev.filter((id) => id !== ws.tenantId)
                            );
                          }}
                        />
                        <span className="font-medium truncate">{ws.name}</span>
                        <span className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] ml-auto">
                          {ws.vertical}
                        </span>
                      </label>
                    );
                  })}
                </div>
              )}
            </div>

            {/* Title, Message, Schedule */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-[12px] font-medium mb-1">Title</label>
                <input
                  type="text"
                  value={title}
                  onChange={(e) => setTitle(e.target.value)}
                  className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[13px] outline-none"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium mb-1">Short ETA Label</label>
                <input
                  type="text"
                  value={etaText}
                  onChange={(e) => setEtaText(e.target.value)}
                  placeholder="e.g. Back online around 02:30 IST"
                  className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[13px] outline-none"
                />
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[12px] font-medium mb-1">User-Facing Message</label>
                <textarea
                  rows={2}
                  value={message}
                  onChange={(e) => setMessage(e.target.value)}
                  className="w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 py-2 text-[13px] outline-none"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium mb-1">Starts At (Optional Schedule)</label>
                <input
                  type="datetime-local"
                  value={startsAt}
                  onChange={(e) => setStartsAt(e.target.value)}
                  className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[12px] outline-none tabular-nums"
                />
              </div>
              <div>
                <label className="block text-[12px] font-medium mb-1">Ends At (Auto-Restore)</label>
                <input
                  type="datetime-local"
                  value={endsAt}
                  onChange={(e) => setEndsAt(e.target.value)}
                  className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[12px] outline-none tabular-nums"
                />
              </div>
            </div>

            <div className="flex flex-wrap items-center justify-between gap-3 pt-2 border-t border-black/[0.06] dark:border-white/[0.08]">
              <label className="inline-flex items-center gap-2 text-[12.5px] font-medium cursor-pointer">
                <input
                  type="checkbox"
                  checked={allowFounderBypass}
                  onChange={(e) => setAllowFounderBypass(e.target.checked)}
                />
                <span>Allow Founders & Super Admins to bypass downtime for live verification</span>
              </label>

              <div className="flex items-center gap-2">
                {confirmMaintenanceArm && (
                  <button
                    type="button"
                    onClick={() => setConfirmMaintenanceArm(false)}
                    className="h-9 px-3 rounded-xl border border-black/[0.1] dark:border-white/[0.12] text-[12px] font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="button"
                  disabled={savingDowntime}
                  onClick={() => void persistDowntime()}
                  className={`h-9 px-4 rounded-xl text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer ${
                    confirmMaintenanceArm
                      ? 'bg-rose-600 hover:bg-rose-700 text-white'
                      : 'bg-[#111827] dark:bg-white text-white dark:text-[#111827]'
                  }`}
                >
                  {savingDowntime && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                  <span>
                    {confirmMaintenanceArm ? 'Confirm Full Maintenance Window' : 'Save Downtime Policy'}
                  </span>
                </button>
              </div>
            </div>
          </div>

          {/* Live Customer Preview Card */}
          <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4 flex flex-col justify-between gap-3">
            <div className="space-y-3">
              <div className="flex items-center justify-between">
                <h3 className="text-[13px] font-semibold">Live Client Preview</h3>
                <span className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                  Scope: {scope}
                </span>
              </div>

              {mode === 'operational' ? (
                <div className="rounded-xl border border-emerald-500/25 bg-emerald-500/[0.06] p-3.5 text-[12px] space-y-1">
                  <div className="font-semibold text-emerald-700 dark:text-emerald-300">
                    All Systems Operational
                  </div>
                  <p className="text-[#5c6670] dark:text-[#9ca3af]">
                    No downtime banner or lock screen is displayed to salon staff or clients.
                  </p>
                </div>
              ) : (
                <div
                  className={`rounded-xl border p-3.5 space-y-1.5 text-[12px] ${
                    mode === 'maintenance'
                      ? 'border-rose-500/30 bg-rose-500/[0.07]'
                      : mode === 'read_only'
                        ? 'border-amber-500/30 bg-amber-500/[0.08]'
                        : 'border-sky-500/30 bg-sky-500/[0.07]'
                  }`}
                >
                  <div className="font-semibold text-[13px]">{title || 'Scheduled Maintenance'}</div>
                  <p className="text-[#5c6670] dark:text-[#d1d5db] leading-relaxed">
                    {message || 'Planned upgrade in progress.'}
                  </p>
                  {etaText && <div className="text-[11px] font-medium tabular-nums">{etaText}</div>}
                </div>
              )}
            </div>

            <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] border-t border-black/[0.06] dark:border-white/[0.08] pt-2.5 space-y-1">
              <div>Last updated by: {config?.downtime?.updatedBy || 'System default'}</div>
              <div>
                Founder bypass: {allowFounderBypass ? 'Enabled (Super Admin / HQ)' : 'Disabled'}
              </div>
            </div>
          </div>
        </div>
      )}

      {subView === 'pages' && (
        <div className="space-y-3">
          {/* Announcement Bar Card */}
          <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Megaphone className="h-4 w-4 text-[#5c6670]" />
                <h2 className="text-[14px] font-semibold">Global Top Announcement Bar</h2>
              </div>
              <label className="inline-flex items-center gap-2 text-[12px] font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={annEnabled}
                  onChange={(e) => setAnnEnabled(e.target.checked)}
                />
                <span>Display across app shell</span>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-4 gap-2.5">
              <div>
                <label className="block text-[11px] font-medium text-[#5c6670] mb-1">Severity</label>
                <div className="inline-flex items-center h-9 p-[3px] rounded-xl bg-black/[0.04] dark:bg-white/[0.06] w-full">
                  {(['info', 'warn', 'critical'] as const).map((sev) => (
                    <button
                      key={sev}
                      type="button"
                      onClick={() => setAnnSeverity(sev)}
                      className={`flex-1 h-[30px] rounded-[9px] text-[11.5px] font-semibold capitalize cursor-pointer ${
                        annSeverity === sev
                          ? 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-sm'
                          : 'text-[#5c6670] dark:text-[#9ca3af]'
                      }`}
                    >
                      {sev}
                    </button>
                  ))}
                </div>
              </div>
              <div className="sm:col-span-2">
                <label className="block text-[11px] font-medium text-[#5c6670] mb-1">
                  Announcement Text
                </label>
                <input
                  type="text"
                  value={annText}
                  onChange={(e) => setAnnText(e.target.value)}
                  placeholder="e.g. GST e-Invoice & Monthly Report PDF exporter is now live"
                  className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[12.5px] outline-none"
                />
              </div>
              <div>
                <label className="block text-[11px] font-medium text-[#5c6670] mb-1">
                  Optional Link URL
                </label>
                <input
                  type="text"
                  value={annLinkUrl}
                  onChange={(e) => setAnnLinkUrl(e.target.value)}
                  placeholder="https://tharo.tech/changelog"
                  className="h-9 w-full rounded-xl border border-black/[0.1] dark:border-white/[0.12] bg-transparent px-3 text-[12.5px] outline-none"
                />
              </div>
            </div>
          </div>

          {/* Verticals & Pages Matrix */}
          <div className="rounded-2xl border border-black/[0.08] dark:border-white/[0.1] bg-white/95 dark:bg-[#14161c]/95 p-4 space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2">
                <Layers className="h-4 w-4 text-[#5c6670]" />
                <div>
                  <h2 className="text-[14px] font-semibold">Verticals & Page Modules Matrix</h2>
                  <p className="text-[12px] text-[#5c6670] dark:text-[#9ca3af]">
                    Control which verticals and pages are Operational, Read-Only, or Disabled platform-wide
                  </p>
                </div>
              </div>

              <button
                type="button"
                disabled={savingPages}
                onClick={() => void persistPagesAndBanner()}
                className="h-9 px-4 rounded-xl bg-[#111827] dark:bg-white text-white dark:text-[#111827] text-[12.5px] font-semibold inline-flex items-center gap-1.5 cursor-pointer"
              >
                {savingPages && <Loader2 className="h-3.5 w-3.5 animate-spin" />}
                <span>Save Pages & Banner</span>
              </button>
            </div>

            {/* Vertical Cards */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2.5">
              {verticals.map((vKey) => {
                const entry = getVerticalEntry(vKey);
                const selected = activeCatalogVertical === vKey;
                return (
                  <div
                    key={vKey}
                    onClick={() => setActiveCatalogVertical(vKey)}
                    className={`rounded-xl border p-3 space-y-2 cursor-pointer transition-colors ${
                      selected
                        ? 'border-[#111827] dark:border-white bg-black/[0.02] dark:bg-white/[0.05]'
                        : 'border-black/[0.08] dark:border-white/[0.08]'
                    }`}
                  >
                    <div className="flex items-center justify-between gap-1">
                      <span className="text-[12.5px] font-semibold truncate">
                        {catalog[vKey]?.label || vKey}
                      </span>
                      <input
                        type="checkbox"
                        checked={entry.enabled}
                        onClick={(e) => e.stopPropagation()}
                        onChange={(e) => updateVerticalEntry(vKey, { enabled: e.target.checked })}
                      />
                    </div>
                    <div className="flex flex-wrap gap-1" onClick={(e) => e.stopPropagation()}>
                      {(['live', 'beta', 'maintenance', 'hidden'] as PlatformVerticalStatus[]).map(
                        (st) => (
                          <button
                            key={st}
                            type="button"
                            onClick={() => updateVerticalEntry(vKey, { status: st })}
                            className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold capitalize cursor-pointer ${
                              entry.status === st
                                ? 'bg-[#111827] dark:bg-white text-white dark:text-[#111827]'
                                : 'bg-black/[0.04] dark:bg-white/[0.06] text-[#5c6670] dark:text-[#9ca3af]'
                            }`}
                          >
                            {st}
                          </button>
                        )
                      )}
                    </div>
                    <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af] tabular-nums">
                      {entry.disabledPages.length} disabled · {entry.readOnlyPages.length} read-only
                    </div>
                  </div>
                );
              })}
            </div>

            {/* Per-Page Matrix for Selected Vertical */}
            <div className="pt-2 border-t border-black/[0.06] dark:border-white/[0.08] space-y-2">
              <div className="flex items-center gap-2 text-[12.5px] font-semibold">
                <Globe className="h-3.5 w-3.5 text-[#5c6670]" />
                <span>Pages in {catalog[activeCatalogVertical]?.label || activeCatalogVertical}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-2">
                {catalogPages.map((pg) => {
                  const vEntry = getVerticalEntry(activeCatalogVertical);
                  const isDisabled = vEntry.disabledPages.includes(pg.id);
                  const isReadOnly = !isDisabled && vEntry.readOnlyPages.includes(pg.id);
                  const state: 'operational' | 'read_only' | 'disabled' = isDisabled
                    ? 'disabled'
                    : isReadOnly
                      ? 'read_only'
                      : 'operational';
                  return (
                    <div
                      key={pg.id}
                      className="rounded-xl border border-black/[0.08] dark:border-white/[0.08] px-3 py-2 flex items-center justify-between gap-2"
                    >
                      <div className="min-w-0">
                        <div className="text-[12.5px] font-medium truncate">{pg.label}</div>
                        <div className="text-[11px] text-[#5c6670] dark:text-[#9ca3af]">
                          {pg.category} · {pg.id}
                        </div>
                      </div>
                      <div className="inline-flex items-center p-[2px] rounded-lg bg-black/[0.04] dark:bg-white/[0.06] shrink-0">
                        {(
                          [
                            { id: 'operational', label: 'On' },
                            { id: 'read_only', label: 'Read' },
                            { id: 'disabled', label: 'Off' },
                          ] as const
                        ).map((opt) => (
                          <button
                            key={opt.id}
                            type="button"
                            onClick={() =>
                              toggleVerticalPageState(activeCatalogVertical, pg.id, opt.id)
                            }
                            className={`px-2 py-0.5 rounded-md text-[11px] font-semibold cursor-pointer ${
                              state === opt.id
                                ? opt.id === 'disabled'
                                  ? 'bg-rose-600 text-white'
                                  : opt.id === 'read_only'
                                    ? 'bg-amber-500 text-white'
                                    : 'bg-white dark:bg-[#23262f] text-[#111827] dark:text-white shadow-xs'
                                : 'text-[#5c6670] dark:text-[#9ca3af]'
                            }`}
                          >
                            {opt.label}
                          </button>
                        ))}
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}
