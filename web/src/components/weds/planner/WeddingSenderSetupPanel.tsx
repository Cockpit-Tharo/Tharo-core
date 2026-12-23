'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  ExternalLink,
  KeyRound,
  MessageSquare,
  Phone,
  RefreshCw,
  Send,
  ShieldCheck,
  Smartphone,
  Sparkles,
  Unplug,
  Utensils,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { launchMetaEmbeddedSignupV5 } from '@/lib/metaEmbeddedSignup';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { WEDDING_SENDER_EVENT } from './weddingTopBarShared';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';

interface WeddingSenderSetupPanelProps {
  wedding: any;
  isReadOnly?: boolean;
  onSaved: () => Promise<void> | void;
}

const COEX_PREFLIGHT_ITEMS = [
  {
    id: 'age',
    label: 'WhatsApp Business App number should be active 7–30 days beforehand (avoid brand-new same-day SIMs).',
  },
  {
    id: 'cap',
    label: 'CoEx has a fixed 20 mps throughput ceiling (Tharo paces safely at 15 mps) and group chats do not sync.',
  },
  {
    id: 'limits',
    label: 'Broadcast Lists, Disappearing Messages, View Once, and Live Location turn off in the app; chat header shows phone number unless Business Verified.',
  },
  {
    id: 'heartbeat',
    label: 'Host must open WhatsApp Business App at least once every 13 days; post-wedding disconnect must be done inside WhatsApp Business App → Settings → Account → Business Platform.',
  },
];

export function WeddingSenderSetupPanel({
  wedding,
  isReadOnly = false,
  onSaved,
}: WeddingSenderSetupPanelProps) {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [launchingMeta, setLaunchingMeta] = useState<'cloud_api' | 'coex' | null>(null);
  const [senderData, setSenderData] = useState<any>(null);
  const [wabaConfig, setWabaConfig] = useState<any>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);

  // Mode 2 Pure Cloud API fields
  const [selectedPoolEntryId, setSelectedPoolEntryId] = useState<string>('');
  const [dpAbout, setDpAbout] = useState('');
  const [dpDescription, setDpDescription] = useState('');
  const [dpPictureUrl, setDpPictureUrl] = useState('');
  const [displayNameInput, setDisplayNameInput] = useState('');
  const [activatePin, setActivatePin] = useState('');
  const [detachConfirmOpen, setDetachConfirmOpen] = useState(false);
  const detachBtnRef = useRef<HTMLButtonElement | null>(null);

  // Mode 3 CoEx mandatory 4-checkbox pre-flight checklist
  const [coexChecklist, setCoexChecklist] = useState<Record<string, boolean>>({});

  // Daily Host Digest & Vendor Snapshots
  const [digestEnabled, setDigestEnabled] = useState(false);
  const [digestTime, setDigestTime] = useState('20:00');
  const [digestLastSent, setDigestLastSent] = useState<string | null>(null);
  const [catererPhone, setCatererPhone] = useState('');
  const [catererT24, setCatererT24] = useState(false);
  const [catererT6, setCatererT6] = useState(false);
  const [hotelSnap, setHotelSnap] = useState(false);
  const [galleryOptInCount, setGalleryOptInCount] = useState(0);

  // Phase 8.3: Pipo 24x7 Guest WhatsApp Concierge
  const [pipoEnabled, setPipoEnabled] = useState(Boolean(wedding?.pipoConfig?.conciergeEnabled));
  const [pipoCulturalTone, setPipoCulturalTone] = useState<string>(
    String(wedding?.pipoConfig?.culturalTone || 'warm_en')
  );
  const [pipoAllowRsvpUpdates, setPipoAllowRsvpUpdates] = useState(
    wedding?.pipoConfig?.allowGuestRsvpUpdates !== false
  );
  const [pipoQuietHours, setPipoQuietHours] = useState(
    Boolean(wedding?.pipoConfig?.quietHoursEnabled)
  );

  const coupleShort = useMemo(() => {
    const p1 = String(wedding?.coupleNames?.partner1 || '').trim().split(' ')[0];
    const p2 = String(wedding?.coupleNames?.partner2 || '').trim().split(' ')[0];
    if (p1 && p2) return `${p1} & ${p2}`.slice(0, 28);
    return String(wedding?.title || 'Celebration').slice(0, 28);
  }, [wedding?.coupleNames?.partner1, wedding?.coupleNames?.partner2, wedding?.title]);

  const agencyShort = useMemo(() => {
    const raw = String(wabaConfig?.brandName || 'Tharo').replace(/[^A-Za-z0-9 ]+/g, '').trim();
    return raw.split(/\s+/).slice(0, 2).join('') || 'Studio';
  }, [wabaConfig?.brandName]);

  const suggestedDisplayName = `${coupleShort} by${agencyShort}`;

  const loadStatus = useCallback(
    async (refresh = false) => {
      if (!wedding?._id) return;
      try {
        const res = await weddingApiFetch<any>(
          `/planner/weddings/${encodeURIComponent(wedding._id)}/sender-status${refresh ? '?refresh=1' : ''}`
        );
        const s = res?.sender || null;
        setSenderData(s);
        setWabaConfig(res?.wabaConfig || null);
        setDpAbout(s?.businessProfile?.about || '');
        setDpDescription(s?.businessProfile?.description || '');
        setDpPictureUrl(s?.businessProfile?.profilePictureUrl || '');
        setDisplayNameInput(s?.pendingDisplayName || s?.verifiedName || suggestedDisplayName);
        setDigestEnabled(Boolean(res?.dailyHostDigestEnabled));
        setDigestTime(res?.dailyHostDigestTime || '20:00');
        setDigestLastSent(res?.dailyHostDigestLastSentDateKey || null);
        setCatererPhone(res?.vendorSnapshots?.catererPhoneE164 || '');
        setCatererT24(Boolean(res?.vendorSnapshots?.catererT24Enabled));
        setCatererT6(Boolean(res?.vendorSnapshots?.catererT6Enabled));
        setHotelSnap(Boolean(res?.vendorSnapshots?.hotelDeskSnapshotsEnabled));
        setGalleryOptInCount(Number(res?.galleryOptInCount || 0));
        if (res?.pipoConfig) {
          setPipoEnabled(Boolean(res.pipoConfig.conciergeEnabled));
          setPipoCulturalTone(String(res.pipoConfig.culturalTone || 'warm_en'));
          setPipoAllowRsvpUpdates(res.pipoConfig.allowGuestRsvpUpdates !== false);
          setPipoQuietHours(Boolean(res.pipoConfig.quietHoursEnabled));
        }
      } catch (err: any) {
        setNotice({ text: err?.message || 'Unable to load WhatsApp sender status.', tone: 'error' });
      } finally {
        setLoading(false);
      }
    },
    [wedding?._id, suggestedDisplayName]
  );

  useEffect(() => {
    setLoading(true);
    void loadStatus(false);
  }, [loadStatus]);

  useEffect(() => {
    const onSenderChanged = () => {
      void loadStatus(false);
    };
    window.addEventListener(WEDDING_SENDER_EVENT, onSenderChanged);
    return () => window.removeEventListener(WEDDING_SENDER_EVENT, onSenderChanged);
  }, [loadStatus]);

  const notifySync = async () => {
    if (typeof window !== 'undefined') window.dispatchEvent(new Event(WEDDING_SENDER_EVENT));
    await loadStatus(false);
    await onSaved();
  };

  const activeSenderMode: 'agency_default' | 'dedicated_cloud_api' | 'host_coex' =
    senderData?.senderMode || 'agency_default';
  const portfolioLimit = String(senderData?.portfolioMessagingLimit || wabaConfig?.portfolioMessagingLimit || 'TIER_250');
  const portfolioNum = Number(senderData?.portfolioNumericLimit || 250);
  const serviceUsed = Number(senderData?.monthlyServiceReplyCount || 0);
  const serviceLimit = Number(senderData?.monthlyFreeServiceLimit || 1000);
  const servicePct = Math.min(100, Math.round((serviceUsed / Math.max(1, serviceLimit)) * 100));
  const poolSims: any[] = Array.isArray(wabaConfig?.wabaPool)
    ? wabaConfig.wabaPool.filter((p: any) => p.senderMode !== 'host_coex')
    : [];
  const allCoexChecked = COEX_PREFLIGHT_ITEMS.every((item) => Boolean(coexChecklist[item.id]));

  const handleUseAgencyDefault = async () => {
    if (isReadOnly) return;
    setSaving(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/waba-override`, {
        method: 'PATCH',
        body: JSON.stringify({ useAgencyDefault: true, senderMode: 'agency_default' }),
      });
      setNotice({ text: 'Switched to Mode 1 — Planner Agency Number.', tone: 'success' });
      await notifySync();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to switch sender mode.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleAssignPoolSim = async () => {
    if (isReadOnly || !selectedPoolEntryId) return;
    setSaving(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/waba-override`, {
        method: 'PATCH',
        body: JSON.stringify({
          useAgencyDefault: false,
          senderMode: 'dedicated_cloud_api',
          wabaEntryId: selectedPoolEntryId,
          coExEnabled: false,
        }),
      });
      setNotice({ text: 'Assigned Pure Cloud API SIM to this wedding.', tone: 'success' });
      await notifySync();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Failed to assign SIM.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleLaunchEmbedded = async (targetMode: 'cloud_api' | 'coex') => {
    if (isReadOnly) return;
    if (targetMode === 'coex' && !allCoexChecked) {
      setNotice({ text: 'Please confirm all 4 CoEx pre-flight safeguards first.', tone: 'error' });
      return;
    }
    if (!wabaConfig?.metaAppId || !wabaConfig?.metaConfigId) {
      setNotice({
        text: 'Configure META_APP_ID, META_APP_SECRET & META_EMBEDDED_SIGNUP_CONFIG_ID on Kernel OS to launch Meta Embedded Signup v5.',
        tone: 'error',
      });
      return;
    }
    setLaunchingMeta(targetMode);
    setNotice(null);
    try {
      const { code, sessionMeta } = await launchMetaEmbeddedSignupV5({
        metaAppId: wabaConfig.metaAppId,
        metaConfigId: wabaConfig.metaConfigId,
      });
      await weddingApiFetch('/planner/embedded-signup', {
        method: 'POST',
        body: JSON.stringify({
          code,
          label: targetMode === 'coex' ? `${coupleShort} Live Phone` : suggestedDisplayName,
          weddingId: String(wedding._id),
          sessionMeta,
        }),
      });
      setNotice({
        text:
          targetMode === 'coex'
            ? 'Connected Host Live Phone via Meta CoEx v5 (15 mps safety cap active).'
            : 'Connected Dedicated Branded SIM via Meta Cloud API v5.',
        tone: 'success',
      });
      await notifySync();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Meta Embedded Signup failed.', tone: 'error' });
    } finally {
      setLaunchingMeta(null);
    }
  };

  const handleSaveCloudProfile = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch<any>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/sender-profile`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            about: dpAbout.trim(),
            description: dpDescription.trim(),
            profilePictureUrl: dpPictureUrl.trim() || undefined,
          }),
        }
      );
      setNotice({
        text: res?.syncedWithMeta
          ? 'Couple DP & Bio synced to WhatsApp Cloud API.'
          : 'Couple profile saved on wedding sender.',
        tone: 'success',
      });
      await notifySync();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to update Couple DP & Bio.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSubmitDisplayName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || !displayNameInput.trim()) return;
    setSaving(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/sender-display-name`,
        {
          method: 'PATCH',
          body: JSON.stringify({ displayName: displayNameInput.trim() }),
        }
      );
      setNotice({
        text: `Display Name "${displayNameInput.trim()}" submitted for Meta review.`,
        tone: 'success',
      });
      await notifySync();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Failed to submit display name.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleActivateApprovedName = async (e: React.FormEvent) => {
    e.preventDefault();
    if (isReadOnly || activatePin.length !== 6) return;
    setSaving(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch<any>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/sender-activate-name`,
        {
          method: 'POST',
          body: JSON.stringify({ pin: activatePin }),
        }
      );
      setActivatePin('');
      setNotice({
        text: `Activated display name "${res?.verifiedName || ''}" via /register.`,
        tone: 'success',
      });
      await notifySync();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Activation failed.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleDetachToPool = async () => {
    if (isReadOnly) return;
    setSaving(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/waba-override`, {
        method: 'PATCH',
        body: JSON.stringify({ detachToPool: true }),
      });
      setDetachConfirmOpen(false);
      setNotice({
        text: 'Dedicated SIM detached & returned to Agency WABA Pool cleanly.',
        tone: 'success',
      });
      await notifySync();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to detach SIM.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveHostDigest = async () => {
    if (isReadOnly) return;
    setSaving(true);
    setNotice(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/host-digest`, {
        method: 'PATCH',
        body: JSON.stringify({
          dailyHostDigestEnabled: digestEnabled,
          dailyHostDigestTime: digestTime,
        }),
      });
      setNotice({ text: 'Daily Host Digest schedule updated.', tone: 'success' });
      await onSaved();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to save digest settings.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSendDigestNow = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch<any>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/host-digest/send-now`,
        { method: 'POST', body: JSON.stringify({ force: true }) }
      );
      setNotice({
        text:
          Number(res?.digestsQueued || 0) > 0
            ? `Sent ${res.digestsQueued} side-isolated Host Digest message(s).`
            : `Skipped digest (${res?.skippedZeroDelta || 0} side(s) had zero changes or no phone).`,
        tone: 'info',
      });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to send Host Digest.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveVendorConfig = async () => {
    if (isReadOnly) return;
    setSaving(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/vendor-snapshots/config`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            catererPhoneE164: catererPhone.trim(),
            catererT24Enabled: catererT24,
            catererT6Enabled: catererT6,
            hotelDeskSnapshotsEnabled: hotelSnap,
          }),
        }
      );
      setNotice({ text: 'Vendor Snapshot triggers saved.', tone: 'success' });
      await onSaved();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to save vendor snapshot config.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSendVendorSnapshot = async (target: 'caterer_t24' | 'hotel_desk_t24') => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch<any>(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/vendor-snapshots/send`,
        {
          method: 'POST',
          body: JSON.stringify({
            target,
            phoneE164: catererPhone.trim() || undefined,
          }),
        }
      );
      setNotice({
        text: `Queued zero-PII ${target === 'hotel_desk_t24' ? 'Hotel Desk' : 'Caterer'} snapshot.`,
        tone: 'success',
      });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to dispatch vendor snapshot.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePipoConfig = async () => {
    if (isReadOnly) return;
    setSaving(true);
    setNotice(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/pipo/config`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            conciergeEnabled: pipoEnabled,
            culturalTone: pipoCulturalTone,
            allowGuestRsvpUpdates: pipoAllowRsvpUpdates,
            quietHoursEnabled: pipoQuietHours,
          }),
        }
      );
      setNotice({ text: 'Saved Pipo AI Guest Concierge settings.', tone: 'success' });
      await notifySync();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to save Pipo Concierge settings.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-salon-mint-selects="true" className="space-y-4">
      {notice && (
        <div
          className={`rounded-xl px-3.5 py-2 text-xs font-medium border flex items-center justify-between gap-2 ${
            notice.tone === 'error'
              ? 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200'
              : notice.tone === 'success'
              ? 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-950 dark:text-emerald-200'
              : 'bg-amber-50/90 dark:bg-amber-950/35 border-amber-200 dark:border-amber-500/30 text-amber-950 dark:text-amber-200'
          }`}
        >
          <span>{notice.text}</span>
          <button
            type="button"
            onClick={() => setNotice(null)}
            className="text-xs font-semibold hover:underline cursor-pointer shrink-0"
          >
            Dismiss
          </button>
        </div>
      )}

      {senderData?.connectionStatus === 'offboarded_reconnecting' && (
        <div className="rounded-2xl border border-rose-300/80 dark:border-rose-500/40 bg-rose-50/95 dark:bg-rose-950/45 p-3.5 flex items-start gap-2.5">
          <AlertTriangle className="w-4 h-4 text-rose-600 dark:text-rose-300 shrink-0 mt-0.5" />
          <div className="text-xs text-rose-900 dark:text-rose-100 space-y-0.5">
            <p className="font-semibold">WhatsApp Sender Offboarded — Queued Reminders Paused</p>
            <p className="opacity-90">
              Meta reported ACCOUNT_OFFBOARDED. Scheduled reminders remain safely paused until the number reconnects.
            </p>
          </div>
        </div>
      )}

      {/* Portfolio Bar */}
      <section className="salon-tahoe-grid-card rounded-2xl p-4 flex flex-wrap items-center justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2">
            <Building2 className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
              Verified Business Portfolio Sender Architecture
            </h4>
            <span
              className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold tabular-nums ${
                portfolioNum >= 2000
                  ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-500/15 dark:text-emerald-300'
                  : 'bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300'
              }`}
            >
              {portfolioNum >= 2000 ? `Verified (${portfolioLimit})` : `Unverified (${portfolioLimit} / 250 cap)`}
            </span>
          </div>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            All 3 sender modes operate inside your Event Planner Business Portfolio for full compliance, template control, and instant household routing.
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadStatus(true)}
          disabled={loading}
          className="min-h-[44px] sm:min-h-[34px] px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#17181b] text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          <span>Sync Portfolio Limit</span>
        </button>
      </section>

      {/* 3-Tier Cards Grid */}
      <div className="grid grid-cols-1 xl:grid-cols-3 gap-3 items-stretch">
        {/* MODE 1 — Planner Agency Number */}
        <article
          className={`salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3 border ${
            activeSenderMode === 'agency_default'
              ? 'ring-2 ring-teal-600/80 dark:ring-[#80ef80]/70 border-teal-500/40'
              : 'border-slate-200/80 dark:border-white/10'
          }`}
        >
          <div className="space-y-2.5">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  Mode 1 · Included / Default
                </span>
                <h5 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                  Planner Agency Number
                </h5>
              </div>
              {activeSenderMode === 'agency_default' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200">
                  Active
                </span>
              )}
            </div>
            <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed">
              Sends cleanly from your agency WABA with guest-only household lookup and reply-quote isolation across concurrent weddings.
            </p>
            <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08] p-2.5 space-y-1.5 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-zinc-400">Active Line</span>
                <span className="font-semibold text-slate-900 dark:text-white tabular-nums truncate">
                  {wabaConfig?.displayPhoneNumber || 'Wedding Invite (Shared)'}
                </span>
              </div>
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-zinc-400">Free 24h Service Replies</span>
                <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                  {serviceUsed.toLocaleString()} / {serviceLimit.toLocaleString()}
                </span>
              </div>
              <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-white/10 overflow-hidden">
                <div className="h-full bg-teal-600 dark:bg-[#80ef80]" style={{ width: `${servicePct}%` }} />
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isReadOnly || saving || activeSenderMode === 'agency_default'}
            onClick={handleUseAgencyDefault}
            className="min-h-[44px] sm:min-h-[36px] w-full px-3 rounded-xl bg-slate-900 dark:bg-white/10 hover:bg-slate-800 dark:hover:bg-white/15 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {activeSenderMode === 'agency_default' ? 'Currently Using Mode 1' : 'Switch to Mode 1'}
          </button>
        </article>

        {/* MODE 2 — Dedicated Branded SIM via Pure Cloud API */}
        <article
          className={`salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3 border ${
            activeSenderMode === 'dedicated_cloud_api'
              ? 'ring-2 ring-teal-600/80 dark:ring-[#80ef80]/70 border-teal-500/40'
              : 'border-slate-200/80 dark:border-white/10'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300">
                  Mode 2 · Recommended Add-On
                </span>
                <h5 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                  Dedicated Branded SIM (Pure Cloud API)
                </h5>
              </div>
              {activeSenderMode === 'dedicated_cloud_api' && (
                <span className="px-2 py-0.5 rounded-full text-[10px] font-bold bg-teal-50 text-teal-800 dark:bg-teal-500/20 dark:text-teal-200">
                  Active
                </span>
              )}
            </div>
            <p className="text-[11.5px] text-slate-600 dark:text-zinc-300 leading-relaxed">
              Fresh SIM directly on Cloud API (up to 80 mps, zero phone app required) with Couple DP, Bio, Display Name &amp; fresh 1,000 free replies/month.
            </p>

            {poolSims.length > 0 && (
              <div className="flex items-center gap-1.5">
                <div className="flex-1 min-w-0">
                  <SalonSelect
                    aria-label="Assign Cloud API SIM from WABA Pool"
                    value={selectedPoolEntryId}
                    onValueChange={setSelectedPoolEntryId}
                    disabled={isReadOnly || saving}
                    className={WEDDING_SLATE_INPUT_CLASS}
                  >
                    <option value="">Select Agency Pool SIM...</option>
                    {poolSims.map((sim: any) => (
                      <option key={sim.entryId} value={sim.entryId}>
                        {sim.label} ({sim.displayPhoneNumber})
                      </option>
                    ))}
                  </SalonSelect>
                </div>
                <button
                  type="button"
                  disabled={isReadOnly || saving || !selectedPoolEntryId}
                  onClick={handleAssignPoolSim}
                  className="min-h-[44px] sm:min-h-[34px] px-3 rounded-xl bg-teal-700 text-white text-xs font-semibold shrink-0 disabled:opacity-45 cursor-pointer"
                >
                  Assign
                </button>
              </div>
            )}

            <button
              type="button"
              disabled={isReadOnly || launchingMeta !== null}
              onClick={() => void handleLaunchEmbedded('cloud_api')}
              className="min-h-[44px] sm:min-h-[36px] w-full px-3 rounded-xl border border-teal-600/35 bg-teal-50/80 dark:bg-teal-500/10 text-teal-800 dark:text-teal-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span>{launchingMeta === 'cloud_api' ? 'Connecting...' : 'Onboard Fresh SIM (Meta v5)'}</span>
            </button>

            {activeSenderMode === 'dedicated_cloud_api' && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2.5">
                <form onSubmit={handleSubmitDisplayName} className="space-y-1.5">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                      Display Name
                    </span>
                    {senderData?.newNameStatus && (
                      <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-50 text-amber-800 dark:bg-amber-500/15 dark:text-amber-300">
                        {senderData.newNameStatus}
                      </span>
                    )}
                  </div>
                  <div className="flex items-center gap-1.5">
                    <input
                      type="text"
                      value={displayNameInput}
                      onChange={(e) => setDisplayNameInput(e.target.value)}
                      placeholder={suggestedDisplayName}
                      className={WEDDING_SLATE_INPUT_CLASS}
                    />
                    <button
                      type="submit"
                      disabled={isReadOnly || saving || !displayNameInput.trim()}
                      className="min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg bg-slate-900 dark:bg-white/15 text-white text-[11px] font-semibold cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      Submit
                    </button>
                  </div>
                </form>

                {(senderData?.pendingDisplayName || senderData?.newNameStatus === 'APPROVED') && (
                  <form onSubmit={handleActivateApprovedName} className="flex items-center gap-1.5">
                    <input
                      type="password"
                      inputMode="numeric"
                      maxLength={6}
                      value={activatePin}
                      onChange={(e) => setActivatePin(e.target.value.replace(/\D/g, '').slice(0, 6))}
                      placeholder="6-digit /register PIN"
                      className={WEDDING_SLATE_INPUT_CLASS}
                    />
                    <button
                      type="submit"
                      disabled={isReadOnly || saving || activatePin.length !== 6}
                      className="min-h-[44px] sm:min-h-[32px] px-2.5 rounded-lg bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1 shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      <KeyRound className="w-3 h-3" />
                      <span>Activate Name</span>
                    </button>
                  </form>
                )}

                <form onSubmit={handleSaveCloudProfile} className="space-y-1.5">
                  <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300 block">
                    Couple WhatsApp Bio &amp; Profile
                  </span>
                  <input
                    type="text"
                    maxLength={139}
                    value={dpAbout}
                    onChange={(e) => setDpAbout(e.target.value)}
                    placeholder="Celebrating Aanya & Dev · Nov 24–26"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                  <input
                    type="url"
                    value={dpPictureUrl}
                    onChange={(e) => setDpPictureUrl(e.target.value)}
                    placeholder="Couple Monogram Image URL (https://...)"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                  <button
                    type="submit"
                    disabled={isReadOnly || saving}
                    className="min-h-[44px] sm:min-h-[32px] w-full rounded-lg border border-slate-200 dark:border-white/15 bg-white dark:bg-[#17181b] text-[11px] font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer"
                  >
                    Update Couple DP &amp; Bio
                  </button>
                </form>

                <div className="pt-1">
                  <button
                    ref={detachBtnRef}
                    type="button"
                    disabled={isReadOnly || saving}
                    onClick={() => setDetachConfirmOpen(true)}
                    className="min-h-[44px] sm:min-h-[34px] w-full rounded-xl border border-rose-300/70 dark:border-rose-500/35 bg-rose-50/80 dark:bg-rose-950/35 text-rose-800 dark:text-rose-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer"
                  >
                    <Unplug className="w-3.5 h-3.5" />
                    <span>1-Click Post-Wedding Detach &amp; Reset</span>
                  </button>
                  <TahoeConfirmPopover
                    open={detachConfirmOpen}
                    anchorEl={detachBtnRef.current}
                    title="Detach SIM back to Agency Pool?"
                    description="This resets the wedding back to your Agency Default line and returns this SIM cleanly to your reusable WABA Pool."
                    confirmLabel="Detach to Pool"
                    tone="danger"
                    isBusy={saving}
                    onConfirm={handleDetachToPool}
                    onCancel={() => setDetachConfirmOpen(false)}
                  />
                </div>
              </div>
            )}
          </div>
        </article>

        {/* MODE 3 — Dedicated Host Live Phone via Meta CoEx */}
        <article
          className={`salon-tahoe-grid-card rounded-2xl p-4 flex flex-col justify-between gap-3 border ${
            activeSenderMode === 'host_coex'
              ? 'ring-2 ring-amber-500/80 border-amber-500/40'
              : 'border-slate-200/80 dark:border-white/10'
          }`}
        >
          <div className="space-y-3">
            <div className="flex items-start justify-between gap-2">
              <div>
                <span className="text-[10.5px] font-semibold uppercase tracking-wider text-amber-700 dark:text-amber-300">
                  Mode 3 · Optional CoEx Phone App
                </span>
                <h5 className="text-sm font-semibold text-slate-900 dark:text-white mt-0.5">
                  Dedicated Host Live Phone (Meta CoEx)
                </h5>
              </div>
              {activeSenderMode === 'host_coex' && (
                <span
                  className={`px-2 py-0.5 rounded-full text-[10px] font-bold ${
                    senderData?.coexHeartbeatLevel === 'urgent'
                      ? 'bg-rose-100 text-rose-800 dark:bg-rose-500/20 dark:text-rose-200'
                      : senderData?.coexHeartbeatLevel === 'warning'
                      ? 'bg-amber-100 text-amber-800 dark:bg-amber-500/20 dark:text-amber-200'
                      : 'bg-emerald-100 text-emerald-800 dark:bg-emerald-500/20 dark:text-emerald-200'
                  }`}
                >
                  {senderData?.coexDaysSinceActivity ?? 0}d / 13d App Active
                </span>
              )}
            </div>

            <div className="rounded-xl bg-amber-50/75 dark:bg-amber-950/30 border border-amber-200/80 dark:border-amber-500/25 p-2.5 space-y-2">
              <p className="text-[11px] font-semibold text-amber-950 dark:text-amber-100">
                Mandatory 4-Point CoEx Pre-Flight Checklist:
              </p>
              <div className="space-y-1.5">
                {COEX_PREFLIGHT_ITEMS.map((item) => {
                  const checked = Boolean(coexChecklist[item.id]);
                  return (
                    <button
                      key={item.id}
                      type="button"
                      disabled={isReadOnly}
                      onClick={() =>
                        setCoexChecklist((prev) => ({ ...prev, [item.id]: !prev[item.id] }))
                      }
                      aria-pressed={checked}
                      className="min-h-[44px] sm:min-h-[32px] w-full text-left flex items-start gap-2 p-1.5 rounded-lg hover:bg-black/5 dark:hover:bg-white/5 cursor-pointer"
                    >
                      <span
                        className={`mt-0.5 w-4 h-4 rounded border flex items-center justify-center shrink-0 ${
                          checked
                            ? 'bg-teal-700 border-teal-700 text-white'
                            : 'border-slate-400 dark:border-zinc-500 bg-white dark:bg-[#17181b]'
                        }`}
                      >
                        {checked && <Check className="w-3 h-3" />}
                      </span>
                      <span className="text-[11px] text-slate-800 dark:text-zinc-200 leading-snug">
                        {item.label}
                      </span>
                    </button>
                  );
                })}
              </div>
            </div>
          </div>

          <button
            type="button"
            disabled={isReadOnly || launchingMeta !== null || !allCoexChecked}
            onClick={() => void handleLaunchEmbedded('coex')}
            className="min-h-[44px] sm:min-h-[36px] w-full px-3 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Smartphone className="w-3.5 h-3.5 shrink-0" />
            <span>
              {launchingMeta === 'coex'
                ? 'Connecting CoEx...'
                : allCoexChecked
                ? 'Launch Meta CoEx v5 (15 mps Safe)'
                : 'Check all 4 items to launch CoEx'}
            </span>
          </button>
        </article>
      </div>

      {/* Role 2 Daily 8 PM Host Digest + Role 5 Vendor Snapshots */}
      <div className="grid grid-cols-1 xl:grid-cols-2 gap-3">
        <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <MessageSquare className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Daily 8 PM Host WhatsApp Digest</span>
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Side-isolated summary of confirmed RSVPs, regrets, pending +1 requests &amp; photo queue. Automatically skips quiet days with zero changes.
              </p>
            </div>
            {digestLastSent && (
              <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-zinc-300 shrink-0 tabular-nums">
                Last: {digestLastSent}
              </span>
            )}
          </div>

          <WeddingTahoeToggle
            checked={digestEnabled}
            onChange={setDigestEnabled}
            label="Enable Automated Daily Host Digest"
            description="Sends once per evening in the venue timezone only when counters change."
          />

          <div className="flex flex-wrap items-center gap-2">
            <label className="flex items-center gap-2 text-xs text-slate-700 dark:text-zinc-300">
              <span className="font-semibold text-[11px]">Venue Send Time:</span>
              <input
                type="time"
                value={digestTime}
                onChange={(e) => setDigestTime(e.target.value)}
                className="h-9 md:h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-base md:text-xs text-slate-900 dark:text-white tabular-nums"
              />
            </label>
            <button
              type="button"
              disabled={isReadOnly || saving}
              onClick={handleSaveHostDigest}
              className="min-h-[44px] sm:min-h-[32px] px-3 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Save Digest Schedule
            </button>
            <button
              type="button"
              disabled={isReadOnly || saving}
              onClick={handleSendDigestNow}
              className="min-h-[44px] sm:min-h-[32px] px-3 rounded-xl border border-slate-200/85 dark:border-white/15 bg-white dark:bg-[#17181b] text-xs font-semibold text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer"
            >
              <Send className="w-3 h-3" />
              <span>Send Now</span>
            </button>
          </div>
        </section>

        <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
          <div className="flex items-start justify-between gap-2">
            <div>
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
                <Utensils className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Automated Vendor Snapshots (Caterer &amp; Hotel)</span>
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
                Zero-PII aggregate meal counts (Veg / Jain / Chauvihar) &amp; hotel room check-in sheet triggers. Table QR Gallery opt-ins: {galleryOptInCount}.
              </p>
            </div>
          </div>

          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Vendor / Caterer WhatsApp Phone
            </span>
            <input
              type="tel"
              value={catererPhone}
              onChange={(e) => setCatererPhone(e.target.value)}
              placeholder="+91 98200 12345"
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>

          <div className="flex flex-wrap gap-3 text-xs">
            <WeddingTahoeToggle
              checked={catererT24}
              onChange={setCatererT24}
              label="T-24h Caterer Snapshot"
            />
            <WeddingTahoeToggle
              checked={catererT6}
              onChange={setCatererT6}
              label="T-6h Caterer Update"
            />
            <WeddingTahoeToggle
              checked={hotelSnap}
              onChange={setHotelSnap}
              label="T-24h Hotel Desk Snapshot"
            />
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              disabled={isReadOnly || saving}
              onClick={handleSaveVendorConfig}
              className="min-h-[44px] sm:min-h-[32px] px-3 rounded-xl bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
            >
              Save Vendor Config
            </button>
            <button
              type="button"
              disabled={isReadOnly || saving || !catererPhone.trim()}
              onClick={() => void handleSendVendorSnapshot('caterer_t24')}
              className="min-h-[44px] sm:min-h-[32px] px-3 rounded-xl border border-slate-200/85 dark:border-white/15 bg-white dark:bg-[#17181b] text-xs font-semibold text-slate-800 dark:text-zinc-200 cursor-pointer disabled:opacity-45"
            >
              Test Caterer Snapshot
            </button>
            <button
              type="button"
              disabled={isReadOnly || saving || !catererPhone.trim()}
              onClick={() => void handleSendVendorSnapshot('hotel_desk_t24')}
              className="min-h-[44px] sm:min-h-[32px] px-3 rounded-xl border border-slate-200/85 dark:border-white/15 bg-white dark:bg-[#17181b] text-xs font-semibold text-slate-800 dark:text-zinc-200 cursor-pointer disabled:opacity-45"
            >
              Test Hotel Snapshot
            </button>
          </div>
        </section>
      </div>

      {/* Phase 8.3: Pipo 24x7 Guest WhatsApp Concierge */}
      <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
        <div className="flex flex-wrap items-start justify-between gap-2">
          <div>
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <Bot className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span>Pipo AI Concierge (24×7 Guest WhatsApp)</span>
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Answers invited-ceremony schedule, venue map, published room &amp; pickup questions within 24h windows. Strictly silent in Human mode — zero auto-resume timers.
            </p>
          </div>
          <span
            className={`px-2 py-0.5 rounded-full text-[10px] font-semibold shrink-0 ${
              pipoEnabled
                ? 'bg-[#008069] text-white dark:bg-[#80ef80] dark:text-slate-950'
                : 'bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-zinc-300'
            }`}
          >
            {pipoEnabled ? 'Pipo 24×7 Ready' : 'Concierge Paused'}
          </span>
        </div>

        <WeddingTahoeToggle
          checked={pipoEnabled}
          onChange={setPipoEnabled}
          label="Enable 24×7 Guest WhatsApp AI Concierge"
          description="Manual replies in Chats or WhatsApp Business App immediately switch that family thread to Human permanently until you re-enable Pipo."
        />

        <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
          <label className="block space-y-1">
            <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Cultural Greeting &amp; Reply Tone
            </span>
            <SalonSelect
              disabled={isReadOnly}
              value={pipoCulturalTone}
              onChange={(e) => setPipoCulturalTone(e.target.value)}
              className="w-full h-9 rounded-xl bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-3 text-base md:text-xs"
            >
              <option value="warm_en">Warm English (Namaste)</option>
              <option value="marwari_en">Marwari Hospitality (Khamma Ghani)</option>
              <option value="jain_en">Jain Samaj (Jai Jinendra)</option>
              <option value="gujarati_en">Gujarati (Jai Shri Krishna)</option>
              <option value="punjabi_en">Punjabi (Sat Sri Akal)</option>
              <option value="hi">Hindi Devanagari (नमस्ते)</option>
            </SalonSelect>
          </label>
          <div className="space-y-2 pt-1">
            <WeddingTahoeToggle
              checked={pipoAllowRsvpUpdates}
              onChange={setPipoAllowRsvpUpdates}
              label="Allow Bounded In-Chat RSVP Updates"
            />
            <WeddingTahoeToggle
              checked={pipoQuietHours}
              onChange={setPipoQuietHours}
              label="Respect Venue Quiet Hours (10 PM – 7 AM)"
            />
          </div>
        </div>

        <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
          <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
            Privacy Lock: Never discloses uninvited private ceremonies or unpublished/draft room numbers.
          </p>
          <button
            type="button"
            disabled={isReadOnly || saving}
            onClick={handleSavePipoConfig}
            className="min-h-[44px] sm:min-h-[34px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving' : 'Save Pipo Concierge'}
          </button>
        </div>
      </section>
    </div>
  );
}
