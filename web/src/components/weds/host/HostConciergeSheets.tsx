'use client';

import React, { useEffect, useState } from 'react';
import Link from 'next/link';
import {
  BedDouble,
  Building2,
  CalendarDays,
  Car,
  Check,
  Eye,
  HeartPulse,
  Home,
  Info,
  LogOut,
  MessageCircle,
  Palette,
  Phone,
  ShieldCheck,
  Smartphone,
  Sparkles,
  UserPlus,
} from 'lucide-react';
import { GuestBottomSheet } from '../guest/GuestBottomSheet';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { launchMetaEmbeddedSignupV5 } from '@/lib/metaEmbeddedSignup';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { WeddingQrCode } from '@/weds/lib/qrSvg';
import { buildWeddingAbsoluteUrl, buildWeddingHref, buildWeddingPlannerHref } from '@/weds/lib/routing';
import {
  buildHospitalityEntries,
  formatCeremonyTimeRange,
  HospitalityDirectoryEntry,
} from '../shared/consumerHelpers';
import {
  normalizeThemeKey,
  WEDDING_THEME_CATALOG,
} from '@/weds/lib/themeEngine';

function getDeskIcon(cat: HospitalityDirectoryEntry['category']) {
  if (cat === 'hotel') return Building2;
  if (cat === 'transport') return Car;
  if (cat === 'medical') return HeartPulse;
  return Sparkles;
}

/* ============================================================================
 * 1. Center [Planner] Concierge Sheet (Host VIP Gate QR + 1-Tap Directory)
 * ========================================================================== */
interface HostPlannerConciergeSheetProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  host: string;
  wedding: any;
}

export function HostPlannerConciergeSheet({
  open,
  onClose,
  slug,
  host,
  wedding,
}: HostPlannerConciergeSheetProps) {
  const { t } = useWeddingLocale();
  const coupleTitle = `${wedding?.coupleNames?.partner1 || ''} & ${wedding?.coupleNames?.partner2 || ''}`.trim();
  const qrValue = buildWeddingAbsoluteUrl(slug, 'host', host);
  const directoryEntries = buildHospitalityEntries(wedding, `${coupleTitle} (Host)`);

  return (
    <GuestBottomSheet
      open={open}
      onClose={onClose}
      title={t('title_planner_concierge')}
      subtitle={t('sub_planner_concierge')}
      maxWidth="md"
    >
      <section className="rounded-[24px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 p-4 sm:p-5 flex flex-col items-center text-center gap-3.5">
        <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-[11px] font-semibold uppercase tracking-[0.16em] bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]">
          <ShieldCheck className="w-3.5 h-3.5 shrink-0" />
          <span>{t('badge_host_vip_pass')}</span>
        </span>
        <h4 className="weds-editorial-heading text-xl font-semibold text-[color:var(--wed-ink)]">
          {coupleTitle || wedding?.title}
        </h4>
        <div className="rounded-2xl bg-white p-3 shadow-sm border border-black/10">
          <WeddingQrCode
            value={qrValue}
            size={152}
            fgColor="#18181b"
            bgColor="#ffffff"
            ariaLabel={`VIP Host Gate QR Pass for ${coupleTitle}`}
          />
        </div>
        <p className="text-xs text-[color:var(--wed-muted-ink)]">
          {t('label_priority_vip_access')}
        </p>
      </section>

      <section className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-muted-ink)] px-1">
          {t('label_direct_contacts')}
        </p>

        {directoryEntries.length === 0 ? (
          <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 text-center text-sm text-[color:var(--wed-muted-ink)]">
            {t('msg_no_helpdesk_host')}
          </div>
        ) : (
          <div className="space-y-2.5">
            {directoryEntries.map((entry) => {
              const Icon = getDeskIcon(entry.category);
              const label = entry.category === 'planner' ? t('nav_planner_short') : entry.label;
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-3.5 flex flex-col gap-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[color:var(--wed-ink)] leading-snug">
                        {label}
                      </p>
                      <p className="text-xs text-[color:var(--wed-muted-ink)] leading-snug mt-0.5">
                        {entry.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={entry.telHref}
                      className="min-h-[44px] px-3 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('cta_call')}</span>
                    </a>
                    <a
                      href={entry.whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] px-3 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>{t('cta_whatsapp')}</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </GuestBottomSheet>
  );
}

/* ============================================================================
 * 2. Top-Right "My Pass & Info" Sheet (Host VIP QR + Personal Schedule + Sign Out)
 * ========================================================================== */
interface HostMyPassSheetProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  host: string;
  weddingId?: string | null;
  wedding: any;
  ceremonies: any[];
  senderStatus?: {
    mode?: string;
    label?: string;
    brandName?: string;
    displayPhoneNumber?: string | null;
    connectionMode?: string;
    coExEnabled?: boolean;
    metaAppId?: string | null;
    metaConfigId?: string | null;
  } | null;
  onRefreshDashboard?: () => Promise<void> | void;
  isPlannerPreview: boolean;
  canEditHostSettings?: boolean;
  onSignOut: () => Promise<void>;
}

export function HostMyPassSheet({
  open,
  onClose,
  slug,
  host,
  weddingId,
  wedding,
  ceremonies,
  senderStatus,
  onRefreshDashboard,
  isPlannerPreview,
  canEditHostSettings = true,
  onSignOut,
}: HostMyPassSheetProps) {
  const { t } = useWeddingLocale();
  const [signingOut, setSigningOut] = useState(false);
  const [connectingWa, setConnectingWa] = useState(false);
  const [waNotice, setWaNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const coupleTitle = `${wedding?.coupleNames?.partner1 || ''} & ${wedding?.coupleNames?.partner2 || ''}`.trim();
  const [senderLabel, setSenderLabel] = useState(() => coupleTitle || wedding?.title || 'Wedding Host');
  const qrValue = buildWeddingAbsoluteUrl(slug, 'host', host);

  const handleConnectHostWhatsapp = async () => {
    if (!weddingId || isPlannerPreview) return;
    if (!senderStatus?.metaAppId || !senderStatus?.metaConfigId) {
      setWaNotice({
        type: 'error',
        text: 'Meta Embedded Signup is not configured yet on this server. Ask your wedding planner to connect or enable Meta keys.',
      });
      return;
    }
    setConnectingWa(true);
    setWaNotice(null);
    try {
      const { code, sessionMeta } = await launchMetaEmbeddedSignupV5({
        metaAppId: senderStatus.metaAppId,
        metaConfigId: senderStatus.metaConfigId,
      });
      await weddingApiFetch(`/host/weddings/${encodeURIComponent(weddingId)}/embedded-signup`, {
        method: 'POST',
        body: JSON.stringify({
          code,
          label: senderLabel.trim() || coupleTitle || wedding?.title || 'Wedding Host',
          brandName: senderLabel.trim() || coupleTitle || wedding?.title || 'Wedding Host',
          sessionMeta,
        }),
      });
      await onRefreshDashboard?.();
      setWaNotice({
        type: 'success',
        text: 'Your WhatsApp Business App number is now linked for this wedding. Update your Display Name or DP anytime directly inside WhatsApp Business on your phone.',
      });
    } catch (err: unknown) {
      setWaNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Unable to connect WhatsApp number',
      });
    } finally {
      setConnectingWa(false);
    }
  };

  const upcoming = ceremonies.slice(0, 3);

  return (
    <GuestBottomSheet
      open={open}
      onClose={onClose}
      title={t('label_my_pass_info')}
      subtitle={`${coupleTitle || wedding?.title} · ${t('label_family_host_lounge')}`}
      maxWidth="md"
    >
      {/* VIP QR Pass */}
      <section className="rounded-[24px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 p-4 flex items-center gap-4">
        <div className="rounded-xl bg-white p-2 border border-black/10 shrink-0">
          <WeddingQrCode
            value={qrValue}
            size={84}
            fgColor="#18181b"
            bgColor="#ffffff"
            ariaLabel="Host VIP Pass QR"
          />
        </div>
        <div className="min-w-0 space-y-1">
          <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[10px] font-bold uppercase tracking-wider bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]">
            {t('badge_vip_host_pass')}
          </span>
          <p className="weds-editorial-heading text-lg font-semibold leading-snug truncate">
            {coupleTitle || wedding?.title}
          </p>
          <p className="text-xs text-[color:var(--wed-muted-ink)] truncate">
            {[wedding?.venueName, wedding?.venueCity].filter(Boolean).join(' · ')}
          </p>
        </div>
      </section>

      {/* Personal Upcoming Schedule */}
      {upcoming.length > 0 && (
        <section className="rounded-[22px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-2.5">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-primary)]">
            <CalendarDays className="w-4 h-4 shrink-0" />
            <span>{t('label_upcoming_ceremonies')}</span>
          </div>
          <div className="space-y-2">
            {upcoming.map((c) => {
              const fmt = formatCeremonyTimeRange(c.startTime, c.endTime, c.delayMinutes || 0, venueTz);
              return (
                <div
                  key={String(c._id)}
                  className="rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 px-3.5 py-2.5 flex items-center justify-between gap-2"
                >
                  <div className="min-w-0">
                    <p className="text-sm font-semibold text-[color:var(--wed-ink)] truncate">{c.title}</p>
                    <p className="text-xs text-[color:var(--wed-muted-ink)] truncate">
                      {c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName}
                    </p>
                  </div>
                  <span className="text-xs font-medium text-[color:var(--wed-primary)] weds-tabular shrink-0">
                    {fmt.shortDate} · {fmt.startLabel}
                  </span>
                </div>
              );
            })}
          </div>
        </section>
      )}

      {/* WhatsApp Sender Number (Host Own Name & DP via CoEx) */}
      <section className="rounded-[22px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 space-y-2.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2 text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-primary)]">
            <Smartphone className="w-4 h-4 shrink-0" />
            <span>{t('label_wa_sender_title')}</span>
          </div>
          {senderStatus?.displayPhoneNumber && (
            <span className="text-[11px] font-mono text-[color:var(--wed-muted-ink)] weds-tabular">
              {senderStatus.displayPhoneNumber}
            </span>
          )}
        </div>

        <p className="text-xs text-[color:var(--wed-muted-ink)]">
          {senderStatus?.displayPhoneNumber
            ? `Invites currently send from "${senderStatus.label || senderStatus.brandName || coupleTitle}" (${senderStatus.displayPhoneNumber}). With CoEx, edit your Display Name & DP directly inside WhatsApp Business App on your phone.`
            : 'Scan QR with your WhatsApp Business App so automated invites and reminders come from your own phone number, Name & DP.'}
        </p>

        {waNotice && (
          <div
            className={`px-3 py-2 rounded-xl text-xs border ${
              waNotice.type === 'success'
                ? 'bg-[color:var(--wed-badge-ok-bg)] border-[color:var(--wed-badge-ok-ink)]/25 text-[color:var(--wed-badge-ok-ink)]'
                : 'bg-[color:var(--wed-badge-danger-bg)] border-[color:var(--wed-badge-danger-ink)]/25 text-[color:var(--wed-badge-danger-ink)]'
            }`}
          >
            {waNotice.text}
          </div>
        )}

        {!isPlannerPreview && weddingId && canEditHostSettings ? (
          <div className="space-y-2 pt-1">
            <div className="rounded-xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 p-2.5 text-[11px] text-[color:var(--wed-muted-ink)] space-y-0.5">
              <div className="font-semibold text-[color:var(--wed-ink)] flex items-center gap-1.5">
                <Info className="w-3.5 h-3.5 shrink-0 text-[color:var(--wed-primary)]" />
                <span>{t('msg_before_meta_qr')}</span>
              </div>
              <ul className="list-disc pl-4 space-y-0.5">
                <li>Use an updated, active WhatsApp Business App on your phone.</li>
                <li>Ensure <strong>Settings &gt; Account &gt; Business Platform</strong> is not linked elsewhere.</li>
              </ul>
            </div>

            <input
              type="text"
              value={senderLabel}
              onChange={(e) => setSenderLabel(e.target.value)}
              placeholder="Display Label (e.g. Ananya & Kabir)"
              className="w-full min-h-[44px] px-3.5 rounded-xl border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-bg)] text-base sm:text-sm text-[color:var(--wed-ink)]"
            />
            <button
              type="button"
              disabled={connectingWa || !senderStatus?.metaAppId || !senderStatus?.metaConfigId}
              onClick={() => void handleConnectHostWhatsapp()}
              className="w-full min-h-[44px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
            >
              <Smartphone className="w-3.5 h-3.5 shrink-0" />
              <span>{connectingWa ? t('label_sending') : senderStatus?.displayPhoneNumber ? t('label_switch_relink_wa') : t('cta_connect_whatsapp')}</span>
            </button>
          </div>
        ) : !isPlannerPreview && !canEditHostSettings ? (
          <p className="text-xs font-medium text-[color:var(--wed-muted-ink)] pt-1">
            {t('msg_managed_by_planner')}
          </p>
        ) : null}
      </section>

      {/* Calm Quick Views & Sign Out */}
      <div className="space-y-2.5 pt-1">
        <Link
          href={buildWeddingHref(host, slug, 'home')}
          className="w-full min-h-[46px] px-4 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2"
        >
          <Eye className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
          <span>{t('cta_preview_as_guest')}</span>
        </Link>

        {isPlannerPreview ? (
          <a
            href={buildWeddingPlannerHref(host, slug)}
            className="w-full min-h-[46px] px-4 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2"
          >
            <Home className="w-4 h-4 shrink-0" />
            <span>{t('cta_return_planner')}</span>
          </a>
        ) : (
          <button
            type="button"
            disabled={signingOut}
            onClick={async () => {
              setSigningOut(true);
              try {
                await onSignOut();
              } finally {
                setSigningOut(false);
              }
            }}
            className="w-full min-h-[46px] px-4 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
          >
            <LogOut className="w-4 h-4 shrink-0" />
            <span>{signingOut ? `${t('label_signing_out')}...` : t('label_sign_out')}</span>
          </button>
        )}
      </div>
    </GuestBottomSheet>
  );
}

/* ============================================================================
 * 3. "+ Request VIP / Special Note" Sheet (Submits to Planner Host Requests)
 * ========================================================================== */
interface HostRequestVipSheetProps {
  open: boolean;
  onClose: () => void;
  onSubmit: (payload: {
    householdName: string;
    primaryPhoneE164: string;
    side: 'bride' | 'groom' | 'both' | 'vip';
    estimatedSeats: number;
    notes: string;
  }) => Promise<void>;
  submitting: boolean;
  error: string | null;
}

export function HostRequestVipSheet({
  open,
  onClose,
  onSubmit,
  submitting,
  error,
}: HostRequestVipSheetProps) {
  const { t } = useWeddingLocale();
  const [name, setName] = useState('');
  const [phone, setPhone] = useState('');
  const [side, setSide] = useState<'bride' | 'groom' | 'both' | 'vip'>('vip');
  const [seats, setSeats] = useState(2);
  const [notes, setNotes] = useState('');

  useEffect(() => {
    if (!open) return;
    setName('');
    setPhone('');
    setSide('vip');
    setSeats(2);
    setNotes('');
  }, [open]);

  const hasUnsavedChanges = Boolean(name.trim() || phone.trim() || notes.trim());

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    await onSubmit({
      householdName: name.trim(),
      primaryPhoneE164: phone.trim(),
      side,
      estimatedSeats: seats,
      notes: notes.trim(),
    });
  };

  return (
    <GuestBottomSheet
      open={open}
      onClose={onClose}
      hasUnsavedChanges={hasUnsavedChanges}
      title={t('title_vip_request')}
      subtitle={t('sub_vip_request')}
      maxWidth="md"
    >
      <form onSubmit={handleSubmit} className="space-y-3.5">
        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
            {t('label_vip_guest_name')}
          </span>
          <input
            type="text"
            required
            value={name}
            onChange={(e) => setName(e.target.value)}
            placeholder="e.g. Dr. Mehta & Family"
            className="w-full min-h-[44px] rounded-xl px-3.5 text-base bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
          />
        </label>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              {t('label_whatsapp_number')}
            </span>
            <input
              type="tel"
              required
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="+91 98XXXXXXXX"
              className="w-full min-h-[44px] rounded-xl px-3.5 text-base bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)] weds-tabular"
            />
          </label>

          <label className="block space-y-1">
            <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
              {t('label_guests_count')}
            </span>
            <input
              type="number"
              min={1}
              max={20}
              value={seats}
              onChange={(e) => setSeats(Math.max(1, Number(e.target.value) || 1))}
              className="w-full min-h-[44px] rounded-xl px-3.5 text-base bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)] weds-tabular"
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)] block">{t('label_side_priority')}</span>
          <div className="flex flex-wrap gap-2">
            {(
              [
                { key: 'vip', label: 'VIP' },
                { key: 'bride', label: 'Bride Side' },
                { key: 'groom', label: 'Groom Side' },
                { key: 'both', label: 'Common' },
              ] as const
            ).map((opt) => (
              <button
                key={opt.key}
                type="button"
                onClick={() => setSide(opt.key)}
                className={`min-h-[44px] px-4 rounded-full text-xs font-semibold border cursor-pointer ${side === opt.key
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                  : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                  }`}
              >
                {opt.label}
              </button>
            ))}
          </div>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
            {t('label_note_for_planner')}
          </span>
          <textarea
            rows={3}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="e.g. Ground-floor suite near lift, early check-in around 10 AM"
            className="w-full rounded-xl p-3.5 text-base bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
          />
        </label>

        {error && (
          <p className="rounded-xl px-3 py-2 text-xs font-semibold bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)]">
            {error}
          </p>
        )}

        <button
          type="submit"
          disabled={submitting}
          className="w-full min-h-[46px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <UserPlus className="w-4 h-4 shrink-0" />
          <span>{submitting ? t('label_sending') : t('cta_send_vip_planner')}</span>
        </button>
      </form>
    </GuestBottomSheet>
  );
}

/* ============================================================================
 * 4. "Request Early Check-in / Room Note" Sheet
 * ========================================================================== */
interface HostRoomNoteSheetProps {
  target: {
    roomId?: string;
    householdName: string;
    roomLabel?: string;
    existingNote?: string;
  } | null;
  onClose: () => void;
  onSave: (note: string) => Promise<void>;
  saving: boolean;
}

export function HostRoomNoteSheet({ target, onClose, onSave, saving }: HostRoomNoteSheetProps) {
  const { t } = useWeddingLocale();
  const [note, setNote] = useState('');
  const defaultNote = target?.existingNote || 'Early check-in requested for this family';

  useEffect(() => {
    if (!target) return;
    setNote(target.existingNote || 'Early check-in requested for this family');
  }, [target]);

  if (!target) return null;

  const hasUnsavedChanges = note.trim() !== defaultNote.trim();

  return (
    <GuestBottomSheet
      open={Boolean(target)}
      onClose={onClose}
      hasUnsavedChanges={hasUnsavedChanges}
      title={t('title_room_note')}
      subtitle={`${target.householdName}${target.roomLabel ? ` · ${target.roomLabel}` : ''}`}
      maxWidth="md"
    >
      <div className="space-y-3.5">
        <div className="flex flex-wrap gap-2">
          {[
            'Early check-in requested',
            'Near lift / elder friendly',
            'Adjoining room with family',
            'Welcome hamper + extra bed',
          ].map((preset) => (
            <button
              key={preset}
              type="button"
              onClick={() => setNote(preset)}
              className="min-h-[44px] px-3.5 rounded-full text-xs font-semibold bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)] cursor-pointer"
            >
              {preset}
            </button>
          ))}
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
            {t('label_note_for_planner')}
          </span>
          <textarea
            rows={3}
            maxLength={240}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Write a calm note for the hospitality team"
            className="w-full rounded-xl p-3.5 text-base bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
          />
        </label>

        <button
          type="button"
          disabled={saving || !note.trim()}
          onClick={() => onSave(note.trim())}
          className="w-full min-h-[46px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
        >
          <BedDouble className="w-4 h-4 shrink-0" />
          <span>{saving ? t('label_sending') : t('cta_send_room_note')}</span>
        </button>
      </div>
    </GuestBottomSheet>
  );
}

/* ============================================================================
 * 5. Calm Theme Selection & 1-Tap Confirmation Sheet
 * ========================================================================== */
interface HostThemeConfirmSheetProps {
  open: boolean;
  onClose: () => void;
  currentThemeKey: string;
  onConfirmTheme: (themeKey: string) => Promise<void>;
  saving: boolean;
}

export function HostThemeConfirmSheet({
  open,
  onClose,
  currentThemeKey,
  onConfirmTheme,
  saving,
}: HostThemeConfirmSheetProps) {
  const { t } = useWeddingLocale();
  const [picked, setPicked] = useState(() => normalizeThemeKey(currentThemeKey));

  useEffect(() => {
    if (open) setPicked(normalizeThemeKey(currentThemeKey));
  }, [open, currentThemeKey]);

  return (
    <GuestBottomSheet
      open={open}
      onClose={onClose}
      title={t('label_invite_theme_design')}
      subtitle={t('sub_select_confirm_theme')}
      maxWidth="lg"
    >
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        {WEDDING_THEME_CATALOG.map((theme) => {
          const skin = theme.ceremonySkins.pre_wedding;
          const selected = picked === theme.key;
          return (
            <button
              key={theme.key}
              type="button"
              onClick={() => setPicked(theme.key)}
              className={`rounded-2xl p-3.5 text-left border transition cursor-pointer flex items-center justify-between gap-3 ${selected
                ? 'border-[color:var(--wed-primary)] bg-[color:var(--wed-primary)]/10'
                : 'border-[color:var(--wed-accent)]/25 bg-[color:var(--wed-surface)]'
                }`}
            >
              <div className="min-w-0 space-y-0.5">
                <p className="text-sm font-semibold text-[color:var(--wed-ink)] truncate">
                  {theme.name}
                </p>
                <p className="text-xs text-[color:var(--wed-muted-ink)] truncate">{theme.tradition}</p>
              </div>
              <div className="flex items-center gap-1 shrink-0">
                <span
                  className="w-4 h-4 rounded-full border border-black/15"
                  style={{ backgroundColor: skin.background }}
                />
                <span
                  className="w-4 h-4 rounded-full border border-black/15"
                  style={{ backgroundColor: skin.primary }}
                />
                <span
                  className="w-4 h-4 rounded-full border border-black/15"
                  style={{ backgroundColor: skin.accent }}
                />
                {selected && <Check className="w-4 h-4 text-[color:var(--wed-primary)] ml-1" />}
              </div>
            </button>
          );
        })}
      </div>

      <button
        type="button"
        disabled={saving}
        onClick={() => onConfirmTheme(picked)}
        className="w-full min-h-[46px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        <Palette className="w-4 h-4 shrink-0" />
        <span>{saving ? t('label_saving') : t('cta_confirm_apply_theme')}</span>
      </button>
    </GuestBottomSheet>
  );
}
