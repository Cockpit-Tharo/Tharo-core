'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Database, Loader2, RotateCcw, Sparkles, Trash2 } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';

export const WEDDING_DEMO_UPDATED_EVENT = 'tharo:wedding-demo-updated';

export interface WeddingDemoStatus {
  demoModeAvailable: boolean;
  permissionDenied: boolean;
  errorText: string | null;
  hasDemoWedding: boolean;
  demoWedding: {
    _id: string;
    title?: string;
    coupleNames?: string;
    subdomainSlug?: string;
  } | null;
}

function readDemoModeAvailable(payload: any): boolean {
  if (typeof payload?.demoModeAvailable === 'boolean') return payload.demoModeAvailable;
  if (typeof payload?.demoVisibility?.demoModeAvailable === 'boolean') {
    return payload.demoVisibility.demoModeAvailable;
  }
  return false;
}

export function useWeddingDemoStatus(enabled: boolean) {
  const [status, setStatus] = useState<WeddingDemoStatus | null>(null);
  const [loading, setLoading] = useState(enabled);

  const refresh = useCallback(async () => {
    if (!enabled) return;
    setLoading(true);
    try {
      const agencyRes = await weddingApiFetch<any>('/planner/agency');
      const envAvailable = readDemoModeAvailable(agencyRes);
      if (!envAvailable) {
        setStatus({
          demoModeAvailable: false,
          permissionDenied: false,
          errorText: null,
          hasDemoWedding: false,
          demoWedding: null,
        });
        return;
      }

      const roleFromAgency = String(agencyRes?.user?.agencyRole || '').toLowerCase();
      if (roleFromAgency && roleFromAgency !== 'super_admin') {
        setStatus({
          demoModeAvailable: true,
          permissionDenied: true,
          errorText: null,
          hasDemoWedding: false,
          demoWedding: null,
        });
        return;
      }

      const res = await weddingApiFetch<any>('/planner/demo?readonly=1');
      const demoAvailable = readDemoModeAvailable(res);
      setStatus({
        demoModeAvailable: demoAvailable,
        permissionDenied: false,
        errorText: null,
        hasDemoWedding: Boolean(res?.wedding),
        demoWedding: res?.wedding
          ? {
              _id: String(res.wedding._id),
              title: res.wedding.title,
              coupleNames:
                typeof res.wedding.coupleNames === 'string'
                  ? res.wedding.coupleNames
                  : res.wedding.coupleNames?.partner1 && res.wedding.coupleNames?.partner2
                  ? `${res.wedding.coupleNames.partner1} & ${res.wedding.coupleNames.partner2}`
                  : undefined,
              subdomainSlug: res.wedding.subdomainSlug,
            }
          : null,
      });
    } catch (err: any) {
      if (err?.code === 'DEMO_DISABLED_IN_PRODUCTION') {
        setStatus({
          demoModeAvailable: false,
          permissionDenied: false,
          errorText: null,
          hasDemoWedding: false,
          demoWedding: null,
        });
      } else if (err?.status === 403) {
        setStatus({
          demoModeAvailable: true,
          permissionDenied: true,
          errorText: null,
          hasDemoWedding: false,
          demoWedding: null,
        });
      } else {
        setStatus({
          demoModeAvailable: false,
          permissionDenied: false,
          errorText: err?.message || 'Unable to check demo workspace status.',
          hasDemoWedding: false,
          demoWedding: null,
        });
      }
    } finally {
      setLoading(false);
    }
  }, [enabled]);

  useEffect(() => {
    if (!enabled) return;
    void refresh();
  }, [enabled, refresh]);

  return { status, loading, refresh };
}

interface WeddingDemoDataPanelProps {
  role?: string | null;
  compact?: boolean;
  onActionComplete?: () => void;
}

export const WeddingDemoDataPanel: React.FC<WeddingDemoDataPanelProps> = ({
  role,
  compact = false,
  onActionComplete,
}) => {
  const { status, loading, refresh } = useWeddingDemoStatus(true);
  const [busyAction, setBusyAction] = useState<'load' | 'reset' | 'clear' | null>(null);
  const [notice, setNotice] = useState<{ kind: 'ok' | 'err'; text: string } | null>(null);
  const [confirmAction, setConfirmAction] = useState<'reset' | 'clear' | null>(null);
  const [confirmAnchorEl, setConfirmAnchorEl] = useState<HTMLElement | null>(null);

  const isSuperAdmin = !status?.permissionDenied && (!role || role === 'super_admin');

  if (!status || (loading && !status.errorText)) {
    return (
      <div className="space-y-2 p-1" role="status" aria-label="Checking demo workspace">
        <div className="h-12 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] animate-pulse" />
        <div className="h-9 rounded-xl bg-slate-200/70 dark:bg-white/[0.06] animate-pulse" />
      </div>
    );
  }

  if (status.errorText) {
    return (
      <div className="space-y-2 px-1 py-1.5">
        <p className="text-[11.5px] text-rose-700 dark:text-rose-300 leading-snug">
          {status.errorText}
        </p>
        <button
          type="button"
          onClick={() => void refresh()}
          className="w-full min-h-[44px] lg:min-h-[34px] px-3 rounded-xl bg-slate-900/6 hover:bg-slate-900/10 dark:bg-white/10 dark:hover:bg-white/15 text-slate-900 dark:text-zinc-100 text-xs font-semibold cursor-pointer"
        >
          Retry
        </button>
      </div>
    );
  }

  if (!status.demoModeAvailable) {
    return (
      <div className="px-2.5 py-2 text-[11.5px] text-slate-500 dark:text-zinc-400 leading-snug">
        Demo data controls are only enabled in sandbox/development environments.
      </div>
    );
  }

  if (status.permissionDenied) {
    return (
      <div className="px-2.5 py-2 text-[11.5px] text-amber-700 dark:text-amber-300 leading-snug">
        Super Admin access required to load, reset, or clear demo data.
      </div>
    );
  }

  const runAction = async (action: 'load' | 'reset' | 'clear') => {
    if (busyAction || !isSuperAdmin) return;
    setBusyAction(action);
    setNotice(null);
    setConfirmAction(null);
    try {
      let res: any = null;
      if (action === 'load') {
        res = await weddingApiFetch('/planner/demo/load', { method: 'POST' });
        setNotice({ kind: 'ok', text: 'Demo wedding loaded (isolated from real weddings).' });
      } else if (action === 'reset') {
        res = await weddingApiFetch('/planner/demo/reset', { method: 'POST' });
        setNotice({ kind: 'ok', text: 'Demo wedding reset to clean defaults.' });
      } else {
        await weddingApiFetch('/planner/demo', { method: 'DELETE' });
        setNotice({ kind: 'ok', text: 'Demo wedding & sample records cleared.' });
      }
      await refresh();
      window.dispatchEvent(
        new CustomEvent(WEDDING_DEMO_UPDATED_EVENT, {
          detail: {
            action,
            weddingId: res?.wedding?._id ? String(res.wedding._id) : null,
          },
        })
      );
      onActionComplete?.();
    } catch (err: any) {
      setNotice({
        kind: 'err',
        text: err?.message || 'Unable to update demo wedding data.',
      });
    } finally {
      setBusyAction(null);
    }
  };

  return (
    <div className={compact ? 'space-y-2' : 'space-y-2.5'}>
      <div className="rounded-xl bg-slate-100/85 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 p-2.5 space-y-1">
        <div className="flex items-center gap-1.5 text-[11.5px] font-semibold text-slate-900 dark:text-zinc-100">
          <Database className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
          <span>Event Planner Sandbox</span>
        </div>
        <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
          {status.hasDemoWedding
            ? `Active: ${status.demoWedding?.coupleNames || status.demoWedding?.title || 'Demo Wedding'}`
            : 'No demo wedding loaded. Real client weddings are never touched.'}
        </p>
      </div>

      {!isSuperAdmin && (
        <p className="px-1 text-[11px] text-amber-700 dark:text-amber-300">
          Super Admin access required to load, reset, or clear demo data.
        </p>
      )}

      {notice && (
        <p
          role="status"
          className={`px-2 py-1.5 rounded-lg text-[11px] font-medium ${
            notice.kind === 'ok'
              ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300'
              : 'bg-rose-500/12 text-rose-800 dark:text-rose-300'
          }`}
        >
          {notice.text}
        </p>
      )}

      <div className="space-y-1.5">
        <button
          type="button"
          disabled={Boolean(busyAction) || !isSuperAdmin}
          data-testid="wedding-demo-load-btn"
          onClick={() => void runAction('load')}
          className="w-full min-h-[44px] lg:min-h-[36px] px-3 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
        >
          {busyAction === 'load' ? (
            <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
          ) : (
            <Sparkles className="w-3.5 h-3.5 shrink-0" />
          )}
          <span>{status.hasDemoWedding ? 'Reload Demo Data' : 'Load Demo Data'}</span>
        </button>

        {status.hasDemoWedding && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              disabled={Boolean(busyAction) || !isSuperAdmin}
              data-testid="wedding-demo-reset-btn"
              onClick={(e) => {
                setConfirmAnchorEl(e.currentTarget);
                setConfirmAction('reset');
              }}
              className="min-h-[44px] lg:min-h-[36px] px-2.5 rounded-xl bg-amber-500/14 hover:bg-amber-500/22 border border-amber-500/30 text-amber-900 dark:text-amber-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {busyAction === 'reset' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Reset</span>
            </button>

            <button
              type="button"
              disabled={Boolean(busyAction) || !isSuperAdmin}
              data-testid="wedding-demo-clear-btn"
              onClick={(e) => {
                setConfirmAnchorEl(e.currentTarget);
                setConfirmAction('clear');
              }}
              className="min-h-[44px] lg:min-h-[36px] px-2.5 rounded-xl bg-rose-500/12 hover:bg-rose-500/20 border border-rose-500/30 text-rose-800 dark:text-rose-200 text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50"
            >
              {busyAction === 'clear' ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
              ) : (
                <Trash2 className="w-3.5 h-3.5 shrink-0" />
              )}
              <span>Clear</span>
            </button>
          </div>
        )}
      </div>

      <TahoeConfirmPopover
        open={confirmAction !== null}
        title={confirmAction === 'reset' ? 'Reset Demo Data?' : 'Clear Demo Data?'}
        description={
          confirmAction === 'reset'
            ? 'Rebuilds the sample wedding, 5 ceremonies, 40 families, 16 rooms, and 6 pickups. Real client weddings stay untouched.'
            : 'Deletes the demo wedding and all its sample records from your agency. Real client weddings stay untouched.'
        }
        confirmLabel={confirmAction === 'reset' ? 'Reset Demo Data' : 'Clear Demo Data'}
        tone={confirmAction === 'clear' ? 'danger' : 'warning'}
        isBusy={Boolean(busyAction)}
        anchorEl={confirmAnchorEl}
        onCancel={() => {
          setConfirmAction(null);
          setConfirmAnchorEl(null);
        }}
        onConfirm={() => {
          if (confirmAction) void runAction(confirmAction);
        }}
      />
    </div>
  );
};
