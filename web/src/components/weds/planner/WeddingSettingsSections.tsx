'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Building2,
  Check,
  CheckCircle2,
  Clock,
  Copy,
  CreditCard,
  FileCheck2,
  Globe,
  ImagePlus,
  MessageSquare,
  Minus,
  Pencil,
  Plus,
  Receipt,
  RefreshCw,
  Save,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Tag,
  Trash2,
  Upload,
  Utensils,
  Wallet,
  Wine,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { copyTextSafe } from '@/weds/lib/routing';
import {
  WEDDING_COUNTRY_TIMEZONES,
  detectCountryFromTimezone,
  getTimezoneForCountry,
} from '@/weds/lib/weddingSetupConstants';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import {
  useWeddingRowExpandState,
  WeddingExpandableCell,
  WeddingFoldedColumnBlock,
  WeddingMetaPipeRow,
  WeddingRowExpandButton,
} from './WeddingCompactListRow';
import {
  WEDDING_SLATE_INPUT_CLASS,
  WeddingTahoeToggle,
  pluralize,
} from './WeddingFormControls';
import { WeddingBillingCheckoutPanel } from './WeddingBillingCheckoutPanel';
import { WeddingNoticeToast } from './WeddingNoticeToast';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { getWeddingStatusClass } from './WeddingStatusTheme';

const INDIAN_GST_STATE_OPTIONS: ReadonlyArray<{ code: string; name: string }> = [
  { code: '01', name: '01 — Jammu & Kashmir' },
  { code: '02', name: '02 — Himachal Pradesh' },
  { code: '03', name: '03 — Punjab' },
  { code: '04', name: '04 — Chandigarh' },
  { code: '05', name: '05 — Uttarakhand' },
  { code: '06', name: '06 — Haryana' },
  { code: '07', name: '07 — Delhi' },
  { code: '08', name: '08 — Rajasthan' },
  { code: '09', name: '09 — Uttar Pradesh' },
  { code: '10', name: '10 — Bihar' },
  { code: '18', name: '18 — Assam' },
  { code: '19', name: '19 — West Bengal' },
  { code: '20', name: '20 — Jharkhand' },
  { code: '21', name: '21 — Odisha' },
  { code: '22', name: '22 — Chhattisgarh' },
  { code: '23', name: '23 — Madhya Pradesh' },
  { code: '24', name: '24 — Gujarat' },
  { code: '27', name: '27 — Maharashtra' },
  { code: '29', name: '29 — Karnataka' },
  { code: '30', name: '30 — Goa' },
  { code: '32', name: '32 — Kerala' },
  { code: '33', name: '33 — Tamil Nadu' },
  { code: '36', name: '36 — Telangana' },
  { code: '37', name: '37 — Andhra Pradesh' },
];

/**
 * Used strictly on unbuilt live payment gateway execution (online Cashfree checkout).
 */
export const WeddingComingSoonBadge: React.FC<{ label?: string }> = ({ label = 'Coming Soon' }) => (
  <span className={`${getWeddingStatusClass('amber')} !text-[10px] shrink-0`}>
    {label}
  </span>
);

function SectionNoticeBanner({
  notice,
  onDismiss,
}: {
  notice: { text: string; tone: 'success' | 'error' | 'info' } | null;
  onDismiss: () => void;
}) {
  return <WeddingNoticeToast notice={notice} onDismiss={onDismiss} />;
}

function buildHalfHourTimeOptions(): Array<{ value: string; label: string }> {
  const opts: Array<{ value: string; label: string }> = [];
  for (let h = 0; h < 24; h += 1) {
    for (const m of [0, 30]) {
      const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
      const h12 = h % 12 === 0 ? 12 : h % 12;
      const ampm = h < 12 ? 'AM' : 'PM';
      opts.push({ value, label: `${h12}:${String(m).padStart(2, '0')} ${ampm}` });
    }
  }
  return opts;
}

const HALF_HOUR_OPTIONS = buildHalfHourTimeOptions();

// ─────────────────────────────────────────────────────────────────────────────
// 1. AGENCY IDENTITY & WHITE-LABELING (GET/PATCH /planner/agency + R2 Logo)
// ─────────────────────────────────────────────────────────────────────────────

export function WeddingAgencyIdentitySettingsSection() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [uploadingLogo, setUploadingLogo] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [copiedDnsField, setCopiedDnsField] = useState<'host' | 'target' | null>(null);

  const [name, setName] = useState('');
  const [legalName, setLegalName] = useState('');
  const [gstin, setGstin] = useState('');
  const [billingStateCode, setBillingStateCode] = useState('');
  const [billingAddress, setBillingAddress] = useState('');
  const [brandAccentHex, setBrandAccentHex] = useState('#0F766E');
  const [brandLogoStorageKey, setBrandLogoStorageKey] = useState('');
  const [brandLogoPreviewUrl, setBrandLogoPreviewUrl] = useState('');
  const [defaultWhatsappFooter, setDefaultWhatsappFooter] = useState('');
  const [customDomain, setCustomDomain] = useState('');
  const [customDomainStatus, setCustomDomainStatus] = useState<'unconfigured' | 'pending_dns' | 'verified'>('unconfigured');
  const [defaultCountry, setDefaultCountry] = useState('IN');
  const [defaultTimezone, setDefaultTimezone] = useState('Asia/Kolkata');

  const logoInputRef = useRef<HTMLInputElement | null>(null);
  const objectUrlRef = useRef<string | null>(null);

  const loadAgency = useCallback(async () => {
    setLoading(true);
    try {
      const res = await weddingApiFetch('/planner/agency');
      const ag = res?.agency || {};
      setIsSuperAdmin(res?.user?.agencyRole === 'super_admin');
      setName(String(ag.name || ''));
      setLegalName(String(ag.legalName || ''));
      setGstin(String(ag.gstin || ''));
      setBillingStateCode(String(ag.billingStateCode || ''));
      setBillingAddress(String(ag.billingAddress || ''));
      setBrandAccentHex(String(ag.brandAccentHex || '#0F766E'));
      setBrandLogoStorageKey(String(ag.brandLogoStorageKey || ''));
      setBrandLogoPreviewUrl(String(ag.brandLogoSignedUrl || ag.brandLogoUrl || ''));
      setDefaultWhatsappFooter(String(ag.defaultWhatsappFooter || ''));
      setCustomDomain(String(ag.customDomain || ''));
      setCustomDomainStatus(
        ag.customDomainStatus === 'verified' || ag.customDomainStatus === 'pending_dns'
          ? ag.customDomainStatus
          : ag.customDomain
          ? 'pending_dns'
          : 'unconfigured'
      );
      setDefaultCountry(detectCountryFromTimezone(ag.defaultTimezone, ag.defaultCountry || 'IN'));
      setDefaultTimezone(String(ag.defaultTimezone || 'Asia/Kolkata'));
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to load agency settings', tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadAgency();
    return () => {
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
    };
  }, [loadAgency]);

  const handleUploadLogo = async (file: File | null) => {
    if (!file) return;
    setUploadingLogo(true);
    setNotice(null);
    try {
      const mimeType = file.type || 'image/webp';
      const uploadMeta = await weddingApiFetch('/planner/agency/logo/upload-url', {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name || 'agency-logo.webp',
          mimeType,
          fileSizeBytes: file.size,
        }),
      });
      const putRes = await fetch(uploadMeta.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Could not upload letterhead logo to storage.');
      }
      if (objectUrlRef.current) URL.revokeObjectURL(objectUrlRef.current);
      const localUrl = URL.createObjectURL(file);
      objectUrlRef.current = localUrl;
      setBrandLogoStorageKey(uploadMeta.storageKey);
      setBrandLogoPreviewUrl(localUrl);
      setNotice({ text: 'Letterhead logo staged — click Save Agency Identity to persist.', tone: 'info' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Logo upload failed', tone: 'error' });
    } finally {
      setUploadingLogo(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim()) {
      setNotice({ text: 'Agency display name is required.', tone: 'error' });
      return;
    }
    setSaving(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch('/planner/agency', {
        method: 'PATCH',
        body: JSON.stringify({
          name: name.trim(),
          legalName: legalName.trim(),
          gstin: gstin.trim(),
          billingStateCode: billingStateCode.trim(),
          billingAddress: billingAddress.trim(),
          brandAccentHex: brandAccentHex.trim(),
          brandLogoStorageKey: brandLogoStorageKey.trim(),
          defaultWhatsappFooter: defaultWhatsappFooter.trim(),
          customDomain: customDomain.trim(),
          defaultCountry: defaultCountry === 'CUSTOM' ? 'CUSTOM' : defaultCountry,
          defaultTimezone: defaultTimezone.trim() || 'Asia/Kolkata',
        }),
      });
      const saved = res?.agency || {};
      if (saved.customDomainStatus) setCustomDomainStatus(saved.customDomainStatus);
      if (saved.brandLogoSignedUrl) setBrandLogoPreviewUrl(saved.brandLogoSignedUrl);
      if (typeof window !== 'undefined' && saved.name) {
        window.localStorage.setItem('tharo_wedding_agency_name', String(saved.name));
        window.dispatchEvent(
          new CustomEvent('tharo:wedding-agency-updated', { detail: { name: String(saved.name) } })
        );
      }
      setNotice({ text: 'Saved Agency Identity & White-Label settings.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Failed to save agency identity', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
        <span>Loading Agency Identity</span>
      </div>
    );
  }

  return (
    <form data-wedding-surface="true" onSubmit={handleSave} className="space-y-4">
      <SectionNoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {!isSuperAdmin && (
        <div className="rounded-xl px-3.5 py-2.5 text-xs font-medium bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 text-amber-900 dark:text-amber-200">
          Read-only view: Only the Agency Super Admin can modify organization branding and white-label domains.
        </div>
      )}

      <div
        data-settings-anchor="wedding-agency-identity"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Building2 className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Agency Profile &amp; Legal Identity</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Synced across Wedding Planner OS, guest portals, letterhead exports, and tax records
            </p>
          </div>
          {isSuperAdmin && (
            <button
              type="submit"
              disabled={saving}
              className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving' : 'Save Agency Identity'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Agency Display Name</span>
            <input
              type="text"
              required
              disabled={!isSuperAdmin}
              value={name}
              onChange={(e) => setName(e.target.value)}
              placeholder="e.g. Royal Knot & Co."
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Registered Legal Entity Name</span>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={legalName}
              onChange={(e) => setLegalName(e.target.value)}
              placeholder="e.g. Royal Knot Hospitality Pvt. Ltd."
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">GSTIN (Optional)</span>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={gstin}
              onChange={(e) => setGstin(e.target.value.toUpperCase())}
              placeholder="27AAACR5055K1Z5"
              maxLength={15}
              className={`${WEDDING_SLATE_INPUT_CLASS} font-mono uppercase`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Billing State (GST Supply)</span>
            <SalonSelect
              disabled={!isSuperAdmin}
              value={billingStateCode}
              onChange={(e) => setBillingStateCode(e.target.value)}
              className="w-full min-h-[44px] md:min-h-0 h-11 md:h-9 rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
            >
              <option value="">Select Indian GST State (Inter-State default)</option>
              {INDIAN_GST_STATE_OPTIONS.map((st) => (
                <option key={st.code} value={st.code}>
                  {st.name}
                </option>
              ))}
            </SalonSelect>
          </label>
          <label className="flex flex-col gap-1 sm:col-span-2">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Registered Billing Address (For Tax Invoices)</span>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={billingAddress}
              onChange={(e) => setBillingAddress(e.target.value)}
              placeholder="e.g. 402 Lotus Corporate Park, Goregaon East, Mumbai 400063"
              maxLength={300}
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Brand Accent Hex</span>
            <div className="flex items-center gap-2">
              <span
                className="w-9 h-9 rounded-xl border border-slate-200/80 dark:border-white/15 shrink-0"
                style={{ backgroundColor: /^#[0-9a-fA-F]{3,8}$/.test(brandAccentHex) ? brandAccentHex : '#0F766E' }}
              />
              <input
                type="text"
                disabled={!isSuperAdmin}
                value={brandAccentHex}
                onChange={(e) => setBrandAccentHex(e.target.value)}
                placeholder="#0F766E"
                className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
              />
            </div>
          </label>
        </div>

        {/* Letterhead Logo R2 Uploader + WhatsApp Footer */}
        <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <div className="space-y-2">
            <span className="block font-semibold text-slate-700 dark:text-zinc-300">
              Agency Letterhead Logo
            </span>
            <input
              ref={logoInputRef}
              type="file"
              accept="image/webp,image/png,image/jpeg"
              className="hidden"
              onChange={(e) => {
                const f = e.target.files?.[0] || null;
                e.target.value = '';
                void handleUploadLogo(f);
              }}
            />
            <div className="flex items-center gap-3">
              <div className="w-12 h-12 rounded-xl border border-slate-200/85 dark:border-white/12 bg-slate-50 dark:bg-[#17181b] flex items-center justify-center overflow-hidden shrink-0">
                {brandLogoPreviewUrl ? (
                  // eslint-disable-next-line @next/next/no-img-element
                  <img src={brandLogoPreviewUrl} alt="Agency logo" className="w-full h-full object-contain p-1" />
                ) : (
                  <ImagePlus className="w-5 h-5 text-slate-400" />
                )}
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isSuperAdmin && (
                  <button
                    type="button"
                    disabled={uploadingLogo}
                    onClick={() => logoInputRef.current?.click()}
                    className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    <Upload className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                    <span>{uploadingLogo ? 'Uploading' : brandLogoStorageKey ? 'Replace Logo' : 'Upload Logo'}</span>
                  </button>
                )}
                {isSuperAdmin && brandLogoStorageKey && (
                  <button
                    type="button"
                    onClick={() => {
                      setBrandLogoStorageKey('');
                      setBrandLogoPreviewUrl('');
                    }}
                    className="h-8 px-2.5 rounded-xl text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-500/15 text-xs font-semibold cursor-pointer"
                  >
                    Remove
                  </button>
                )}
              </div>
            </div>
          </div>

          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">
              Default WhatsApp Footer Signature
            </span>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={defaultWhatsappFooter}
              onChange={(e) => setDefaultWhatsappFooter(e.target.value)}
              placeholder="e.g. Hospitality Desk · Royal Knot Celebrations"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              Appended cleanly to planner-initiated broadcasts and portal notices
            </span>
          </label>
        </div>
      </div>

      {/* White-Label Custom Domain & Default Geography */}
      <div
        data-settings-anchor="wedding-whitelabel-domain"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Globe className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>White-Label Portal Domain &amp; Default Clock</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Serve Guest &amp; Host portals under your agency hostname with default timezone inheritance
            </p>
          </div>
          <span
            className={`${getWeddingStatusClass(
              customDomainStatus === 'verified'
                ? 'emerald'
                : customDomainStatus === 'pending_dns'
                ? 'amber'
                : 'neutral'
            )} !text-[11px]`}
          >
            {customDomainStatus === 'verified'
              ? 'DNS & SSL Verified'
              : customDomainStatus === 'pending_dns'
              ? 'Pending CNAME DNS'
              : 'Not Configured'}
          </span>
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Custom Subdomain</span>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={customDomain}
              onChange={(e) => setCustomDomain(e.target.value)}
              placeholder="weds.youragency.com"
              className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Default Country</span>
            <SalonSelect
              disabled={!isSuperAdmin}
              value={defaultCountry}
              onChange={(e) => {
                const nextCode = e.target.value;
                setDefaultCountry(nextCode);
                if (nextCode !== 'CUSTOM') {
                  setDefaultTimezone(getTimezoneForCountry(nextCode, defaultTimezone));
                }
              }}
              className="w-full h-9 rounded-xl bg-white/95 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-xs text-slate-900 dark:text-white"
            >
              {WEDDING_COUNTRY_TIMEZONES.map((c) => (
                <option key={c.code} value={c.code}>
                  {c.label}
                </option>
              ))}
            </SalonSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Default Venue Timezone</span>
            <input
              type="text"
              disabled={!isSuperAdmin}
              value={defaultTimezone}
              onChange={(e) => setDefaultTimezone(e.target.value)}
              placeholder="Asia/Kolkata"
              className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
            />
          </label>
        </div>

        {customDomain.trim() && (
          <div className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 text-[11px] text-slate-600 dark:text-zinc-300 space-y-2">
            <div className="font-semibold text-slate-800 dark:text-zinc-100">
              Manual DNS CNAME Record Required
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
              <div className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
                <span className="font-mono truncate">
                  <span className="text-slate-400 mr-1">HOST:</span>
                  <span className="text-teal-700 dark:text-teal-300">{customDomain.trim()}</span>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextSafe(customDomain.trim());
                    if (ok) {
                      setCopiedDnsField('host');
                      window.setTimeout(() => setCopiedDnsField(null), 1600);
                    }
                  }}
                  aria-label="Copy CNAME host"
                  className="tahoe-touch-target w-7 h-7 rounded-md hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {copiedDnsField === 'host' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                  )}
                </button>
              </div>
              <div className="flex items-center justify-between gap-2 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 px-2.5 py-1.5">
                <span className="font-mono truncate">
                  <span className="text-slate-400 mr-1">TARGET:</span>
                  <span className="text-teal-700 dark:text-teal-300">cname.weds.tharo.in</span>
                </span>
                <button
                  type="button"
                  onClick={async () => {
                    const ok = await copyTextSafe('cname.weds.tharo.in');
                    if (ok) {
                      setCopiedDnsField('target');
                      window.setTimeout(() => setCopiedDnsField(null), 1600);
                    }
                  }}
                  aria-label="Copy CNAME target"
                  className="tahoe-touch-target w-7 h-7 rounded-md hover:bg-slate-100 dark:hover:bg-white/10 flex items-center justify-center shrink-0 cursor-pointer"
                >
                  {copiedDnsField === 'target' ? (
                    <Check className="w-3.5 h-3.5 text-emerald-600" />
                  ) : (
                    <Copy className="w-3.5 h-3.5 text-slate-500" />
                  )}
                </button>
              </div>
            </div>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Add this CNAME record at your domain registrar. DNS propagation typically finishes within 15 minutes to 24 hours.
            </p>
          </div>
        )}
      </div>
    </form>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 2. AGENCY GOVERNANCE DEFAULTS (Inherited by New Weddings)
// ─────────────────────────────────────────────────────────────────────────────

export function WeddingOperationsDefaultsSettingsSection() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [savingTiming, setSavingTiming] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);

  const [idRetentionDays, setIdRetentionDays] = useState('10');
  const [quietEnabled, setQuietEnabled] = useState(true);
  const [quietStart, setQuietStart] = useState('22:00');
  const [quietEnd, setQuietEnd] = useState('07:00');
  const [requireESign, setRequireESign] = useState(false);
  const [requireCoPlannerConfirm, setRequireCoPlannerConfirm] = useState(false);
  const [hostPerms, setHostPerms] = useState({
    canApproveThemes: true,
    canManageGuestRequests: true,
    canModerateMoments: true,
    canOverrideCeremonies: false,
    canSendBroadcasts: false,
  });

  // Active wedding timing defaults (not yet on Agency schema)
  const [weddings, setWeddings] = useState<any[]>([]);
  const [activeWeddingId, setActiveWeddingId] = useState('');
  const [prepLeadMin, setPrepLeadMin] = useState('60');
  const [transitLeadMin, setTransitLeadMin] = useState('45');
  const [minEventMin, setMinEventMin] = useState('60');
  const [checkInTime, setCheckInTime] = useState('14:00');
  const [checkOutTime, setCheckOutTime] = useState('11:00');

  const syncTimingFromWedding = useCallback((w: any | null) => {
    const cfg = w?.rsvpConfig || {};
    setPrepLeadMin(String(cfg.prepReminderLeadMinutes ?? 60));
    setTransitLeadMin(String(cfg.transitBufferMinutes ?? 45));
    setMinEventMin(String(cfg.minAttendanceWindowMinutes ?? 60));
    const inH = String(Math.max(0, Math.min(23, Number(cfg.hotelCheckInHour ?? 14)))).padStart(2, '0');
    const inM = Number(cfg.hotelCheckInMinute ?? 0) >= 30 ? '30' : '00';
    const outH = String(Math.max(0, Math.min(23, Number(cfg.hotelCheckOutHour ?? 11)))).padStart(2, '0');
    const outM = Number(cfg.hotelCheckOutMinute ?? 0) >= 30 ? '30' : '00';
    setCheckInTime(`${inH}:${inM}`);
    setCheckOutTime(`${outH}:${outM}`);
  }, []);

  const loadGovernance = useCallback(async () => {
    setLoading(true);
    try {
      const [res, wedRes] = await Promise.all([
        weddingApiFetch('/planner/agency'),
        weddingApiFetch('/planner/weddings').catch(() => ({ weddings: [] })),
      ]);
      setIsSuperAdmin(res?.user?.agencyRole === 'super_admin');
      const g = res?.agency?.governanceDefaults || {};
      setIdRetentionDays(String(g.defaultIdRetentionDays ?? 10));
      setQuietEnabled(g.whatsappQuietHoursEnabled !== false);
      setQuietStart(String(g.whatsappQuietHoursStart || '22:00'));
      setQuietEnd(String(g.whatsappQuietHoursEnd || '07:00'));
      setRequireESign(Boolean(g.requireHostESignBeforeBroadcast));
      setRequireCoPlannerConfirm(Boolean(g.requireCoPlannerConfirmForHighRisk));
      setHostPerms({
        canApproveThemes: g.defaultHostPermissions?.canApproveThemes !== false,
        canManageGuestRequests: g.defaultHostPermissions?.canManageGuestRequests !== false,
        canModerateMoments: g.defaultHostPermissions?.canModerateMoments !== false,
        canOverrideCeremonies: Boolean(g.defaultHostPermissions?.canOverrideCeremonies),
        canSendBroadcasts: Boolean(g.defaultHostPermissions?.canSendBroadcasts),
      });
      const list: any[] = Array.isArray(wedRes?.weddings) ? wedRes.weddings : [];
      setWeddings(list);
      const prefId =
        typeof window !== 'undefined' ? window.localStorage.getItem('tharo_wedding_active_id') || '' : '';
      const active = list.find((w) => String(w._id) === prefId) || list[0] || null;
      if (active) {
        setActiveWeddingId(String(active._id));
        syncTimingFromWedding(active);
      }
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to load operations defaults', tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, [syncTimingFromWedding]);

  useEffect(() => {
    void loadGovernance();
  }, [loadGovernance]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!isSuperAdmin) return;
    setSaving(true);
    setNotice(null);
    try {
      const clampedRetention = Math.max(1, Math.min(90, Math.round(Number(idRetentionDays) || 10)));
      setIdRetentionDays(String(clampedRetention));
      await weddingApiFetch('/planner/agency', {
        method: 'PATCH',
        body: JSON.stringify({
          governanceDefaults: {
            defaultIdRetentionDays: clampedRetention,
            whatsappQuietHoursEnabled: quietEnabled,
            whatsappQuietHoursStart: quietStart,
            whatsappQuietHoursEnd: quietEnd,
            requireHostESignBeforeBroadcast: requireESign,
            requireCoPlannerConfirmForHighRisk: requireCoPlannerConfirm,
            defaultHostPermissions: hostPerms,
          },
        }),
      });
      setNotice({ text: 'Saved studio operations defaults for new weddings.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Failed to save operations defaults', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSaveActiveTiming = async () => {
    if (!activeWeddingId) return;
    setSavingTiming(true);
    setNotice(null);
    try {
      const prepVal = Math.max(15, Math.min(360, Math.round(Number(prepLeadMin) || 60)));
      const transitVal = Math.max(0, Math.min(360, Math.round(Number(transitLeadMin) || 45)));
      const minVal = Math.max(0, Math.min(180, Math.round(Number(minEventMin) || 60)));
      const [inH, inM] = checkInTime.split(':').map((n) => Number(n));
      const [outH, outM] = checkOutTime.split(':').map((n) => Number(n));
      setPrepLeadMin(String(prepVal));
      setTransitLeadMin(String(transitVal));
      setMinEventMin(String(minVal));
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(activeWeddingId)}/invite-config`, {
        method: 'PATCH',
        body: JSON.stringify({
          rsvpConfig: {
            prepReminderLeadMinutes: prepVal,
            transitBufferMinutes: transitVal,
            minAttendanceWindowMinutes: minVal,
            hotelCheckInHour: Number.isFinite(inH) ? Math.max(0, Math.min(23, inH)) : 14,
            hotelCheckInMinute: Number.isFinite(inM) && inM >= 30 ? 30 : 0,
            hotelCheckOutHour: Number.isFinite(outH) ? Math.max(0, Math.min(23, outH)) : 11,
            hotelCheckOutMinute: Number.isFinite(outM) && outM >= 30 ? 30 : 0,
          },
        }),
      });
      setWeddings((prev) =>
        prev.map((w) =>
          String(w._id) === activeWeddingId
            ? {
                ...w,
                rsvpConfig: {
                  ...(w.rsvpConfig || {}),
                  prepReminderLeadMinutes: prepVal,
                  transitBufferMinutes: transitVal,
                  minAttendanceWindowMinutes: minVal,
                  hotelCheckInHour: Number.isFinite(inH) ? inH : 14,
                  hotelCheckInMinute: Number.isFinite(inM) && inM >= 30 ? 30 : 0,
                  hotelCheckOutHour: Number.isFinite(outH) ? outH : 11,
                  hotelCheckOutMinute: Number.isFinite(outM) && outM >= 30 ? 30 : 0,
                },
              }
            : w
        )
      );
      setNotice({ text: 'Saved Active Wedding Timing defaults.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to save Active Wedding Timing.', tone: 'error' });
    } finally {
      setSavingTiming(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
        <span>Loading Operations &amp; Timing Defaults</span>
      </div>
    );
  }

  return (
    <form data-wedding-surface="true" onSubmit={handleSave} className="space-y-4">
      <SectionNoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {!isSuperAdmin && (
        <div className="rounded-xl px-3.5 py-2.5 text-xs font-medium bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border border-amber-500/25 text-amber-900 dark:text-amber-200">
          Read-only view: Only the studio owner (Super Admin) can change studio-wide defaults.
        </div>
      )}

      <div
        data-settings-anchor="wedding-governance-retention"
        className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Quiet Hours, ID Default &amp; Approval Checks</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Applied automatically to every new wedding created under this studio
            </p>
          </div>
          {isSuperAdmin && (
            <button
              type="submit"
              disabled={saving}
              className="tahoe-touch-target h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving' : 'Save Defaults'}</span>
            </button>
          )}
        </div>

        <div className="max-w-xs text-xs">
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">
              Default Guest ID Auto-Delete (Days Post-Wedding)
            </span>
            <input
              type="number"
              min={1}
              max={90}
              disabled={!isSuperAdmin}
              value={idRetentionDays}
              onChange={(e) => setIdRetentionDays(e.target.value)}
              onBlur={() => setIdRetentionDays(String(Math.max(1, Math.min(90, Math.round(Number(idRetentionDays) || 10)))))}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
        </div>

        <div className="pt-3 border-t border-slate-200/70 dark:border-white/10 space-y-3">
          <WeddingTahoeToggle
            disabled={!isSuperAdmin}
            checked={quietEnabled}
            onChange={setQuietEnabled}
            label="WhatsApp Quiet Hours"
            description="Pause non-urgent RSVP reminders overnight in each wedding’s local timezone."
          />

          {quietEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pl-1">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Quiet Hours Start</span>
                <SalonSelect
                  disabled={!isSuperAdmin}
                  value={quietStart}
                  onChange={(e) => setQuietStart(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs tabular-nums text-slate-900 dark:text-white"
                >
                  {HALF_HOUR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </SalonSelect>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Quiet Hours End</span>
                <SalonSelect
                  disabled={!isSuperAdmin}
                  value={quietEnd}
                  onChange={(e) => setQuietEnd(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs tabular-nums text-slate-900 dark:text-white"
                >
                  {HALF_HOUR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </SalonSelect>
              </label>
            </div>
          )}

          <WeddingTahoeToggle
            disabled={!isSuperAdmin}
            checked={requireESign}
            onChange={setRequireESign}
            label="Require Host Sign-Off Before First Invite Broadcast"
            description="Ask family hosts to confirm invite details before launching formal broadcasts."
          />

          <WeddingTahoeToggle
            disabled={!isSuperAdmin}
            checked={requireCoPlannerConfirm}
            onChange={setRequireCoPlannerConfirm}
            label="Extra Confirmation for Venue Swaps"
            description="Show a secondary confirmation prompt before notifying guests about venue changes."
          />
        </div>
      </div>

      {/* Active Wedding Timing (explicitly scoped since Agency schema lacks timing defaults) */}
      <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 space-y-4">
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
              Active Wedding Timing
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Saved directly to the selected wedding. Studio-wide timing defaults for all future weddings are not yet stored on the agency record.
            </p>
          </div>
          {weddings.length > 0 && (
            <button
              type="button"
              disabled={!isSuperAdmin || savingTiming}
              onClick={() => void handleSaveActiveTiming()}
              className="tahoe-touch-target h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingTiming ? 'Saving' : 'Save Wedding Timing'}</span>
            </button>
          )}
        </div>

        {weddings.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Create a wedding first to configure hotel check-in/out and travel lead timings.
          </p>
        ) : (
          <div className="space-y-3 text-xs">
            <label className="flex flex-col gap-1 max-w-md">
              <span className="font-semibold text-slate-700 dark:text-zinc-300">Active Wedding</span>
              <SalonSelect
                value={activeWeddingId}
                onChange={(e) => {
                  const id = e.target.value;
                  setActiveWeddingId(id);
                  syncTimingFromWedding(weddings.find((w) => String(w._id) === id) || null);
                }}
                className="w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
              >
                {weddings.map((w) => (
                  <option key={String(w._id)} value={String(w._id)}>
                    {w.title}
                  </option>
                ))}
              </SalonSelect>
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Prep Reminder (Min)</span>
                <input
                  type="number"
                  min={15}
                  max={360}
                  disabled={!isSuperAdmin}
                  value={prepLeadMin}
                  onChange={(e) => setPrepLeadMin(e.target.value)}
                  onBlur={() => setPrepLeadMin(String(Math.max(15, Math.min(360, Math.round(Number(prepLeadMin) || 60)))))}
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Travel Lead Time (Min)</span>
                <input
                  type="number"
                  min={0}
                  max={360}
                  disabled={!isSuperAdmin}
                  value={transitLeadMin}
                  onChange={(e) => setTransitLeadMin(e.target.value)}
                  onBlur={() => setTransitLeadMin(String(Math.max(0, Math.min(360, Math.round(Number(transitLeadMin) || 45)))))}
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Min Event Window (Min)</span>
                <input
                  type="number"
                  min={0}
                  max={180}
                  disabled={!isSuperAdmin}
                  value={minEventMin}
                  onChange={(e) => setMinEventMin(e.target.value)}
                  onBlur={() => setMinEventMin(String(Math.max(0, Math.min(180, Math.round(Number(minEventMin) || 60)))))}
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Hotel Check-In</span>
                <input
                  type="time"
                  disabled={!isSuperAdmin}
                  value={checkInTime}
                  onChange={(e) => setCheckInTime(e.target.value)}
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Hotel Check-Out</span>
                <input
                  type="time"
                  disabled={!isSuperAdmin}
                  value={checkOutTime}
                  onChange={(e) => setCheckOutTime(e.target.value)}
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
            </div>
          </div>
        )}
      </div>

      <div
        data-settings-anchor="wedding-governance-hosts"
        className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 space-y-3"
      >
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>New-Wedding Host Action Defaults</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Legacy 5 action defaults stored on the studio record. Configure the 21 per-tab read-only visibility toggles inside each wedding under Portals → Host Portal.
          </p>
        </div>
        <div className="space-y-2">
          <WeddingTahoeToggle
            compact
            disabled={!isSuperAdmin}
            checked={hostPerms.canApproveThemes}
            onChange={(v) => setHostPerms((p) => ({ ...p, canApproveThemes: v }))}
            label="Approve Invite Proof"
            description="Let hosts confirm theme aesthetics and invitation copy."
          />
          <WeddingTahoeToggle
            compact
            disabled={!isSuperAdmin}
            checked={hostPerms.canManageGuestRequests}
            onChange={(v) => setHostPerms((p) => ({ ...p, canManageGuestRequests: v }))}
            label="Suggest New Families (+1)"
            description="Let hosts submit additional family requests for review."
          />
          <WeddingTahoeToggle
            compact
            disabled={!isSuperAdmin}
            checked={hostPerms.canOverrideCeremonies}
            onChange={(v) => setHostPerms((p) => ({ ...p, canOverrideCeremonies: v }))}
            label="Live Delays & Venue Switch Control"
            description="Default OFF — turn on only if hosts should adjust timings."
          />
          <WeddingTahoeToggle
            compact
            disabled={!isSuperAdmin}
            checked={hostPerms.canSendBroadcasts}
            onChange={(v) => setHostPerms((p) => ({ ...p, canSendBroadcasts: v }))}
            label="Send WhatsApp Broadcasts"
            description="Default OFF — prevents unintended mass messages."
          />
        </div>
      </div>
    </form>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. WEDDING BILLING, EVENT CREDITS & META SPEND LEDGER
// ─────────────────────────────────────────────────────────────────────────────

export function WeddingBillingCreditsSettingsSection() {
  const ledgerExpand = useWeddingRowExpandState();
  const spendExpand = useWeddingRowExpandState();
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [isDevMode, setIsDevMode] = useState(false);
  const [planBusy, setPlanBusy] = useState(false);
  const [customEventsInput, setCustomEventsInput] = useState<string>('3');
  const [customGuestCap, setCustomGuestCap] = useState<number>(500);
  const [planConfirm, setPlanConfirm] = useState<{
    anchorEl: HTMLElement | null;
    title: string;
    description: string;
    confirmLabel: string;
    payload: {
      action: 'select_plan' | 'add_custom_events' | 'dev_topup';
      planType?: string;
      customEventsCount?: number;
      maxGuestsPerWedding?: number;
    };
    successLabel: string;
  } | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);
  const [ledgerData, setLedgerData] = useState<any>(null);

  const customEventsCount = Math.min(100, Math.max(1, Math.floor(Number(customEventsInput) || 1)));

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const [res, agRes] = await Promise.all([
        weddingApiFetch('/planner/agency/billing-ledger'),
        weddingApiFetch('/planner/agency').catch(() => null),
      ]);
      setLedgerData(res);
      setIsSuperAdmin(agRes?.user?.agencyRole === 'super_admin');
      setIsDevMode(Boolean(agRes?.isDevMode));
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to load wedding billing ledger', tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  const handlePlanControlUpdate = async (
    payload: {
      action: 'select_plan' | 'add_custom_events' | 'dev_topup';
      planType?: string;
      customEventsCount?: number;
      maxGuestsPerWedding?: number;
    },
    successLabel: string
  ) => {
    setPlanBusy(true);
    try {
      await weddingApiFetch('/planner/agency/plan', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      setNotice({ text: successLabel, tone: 'success' });
      await loadBilling();
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('tharo:wedding-agency-updated'));
        window.dispatchEvent(new Event('tharo:wedding-billing-updated'));
      }
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to update wedding plan or credits', tone: 'error' });
    } finally {
      setPlanBusy(false);
    }
  };

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
        <span>Loading Event Credits &amp; Meta Spend Ledger</span>
      </div>
    );
  }

  const ent = ledgerData?.entitlements || {};
  const creditLedger: any[] = ledgerData?.creditLedger || [];
  const perWeddingMetaSpend: any[] = ledgerData?.perWeddingMetaSpend || [];
  const totals = ledgerData?.totals || {
    marketingSent: 0,
    utilitySent: 0,
    authSent: 0,
    serviceSent: 0,
    failedCount: 0,
    estimatedMetaInr: 0,
  };

  return (
    <div data-wedding-surface="true" className="space-y-4">
      <SectionNoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* Current Plan & Credits Overview */}
      <div
        data-settings-anchor="wedding-billing-credits"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Agency Plan &amp; Event Credits</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              1 credit creates 1 non-demo wedding workspace. Demo sandbox weddings never consume credits.
            </p>
          </div>
          <span className={`${getWeddingStatusClass('teal')} !text-[11px] capitalize`}>
            {String(ent.planType || 'free_sandbox').replace(/_/g, ' ')}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums">
          <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Event Credits Left</div>
            <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {Number(ent.eventCreditsRemaining ?? 0)}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Active Weddings</div>
            <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {Number(ledgerData?.activeWeddingsCount ?? 0)}
              {Number(ent.maxActiveWeddings || 0) > 0 ? ` / ${ent.maxActiveWeddings}` : ''}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Guest Limit / Event</div>
            <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              {Number(ent.maxGuestsPerWedding ?? 250).toLocaleString('en-IN')}
            </div>
          </div>
          <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Est. Meta Spend</div>
            <div className="text-lg font-bold text-slate-900 dark:text-white mt-0.5">
              ₹{Number(totals.estimatedMetaInr || 0).toLocaleString('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
            </div>
          </div>
        </div>

        {/* Live Checkout, INR Plans, Per-Wedding Add-Ons & GST Tax Invoices */}
        <WeddingBillingCheckoutPanel isSuperAdmin={isSuperAdmin} onEntitledChange={loadBilling} />

        {/* Migrated Super-Admin Plan & Customized Event Credits Builder + Non-Prod Dev Controls */}
        {isSuperAdmin && isDevMode && process.env.NODE_ENV !== 'production' && (
          <div className="pt-3 border-t border-slate-200/80 dark:border-white/10 space-y-3">
            <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-teal-500/25 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h5 className="text-xs font-semibold text-teal-800 dark:text-teal-300 flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5" />
                    <span>Dev Studio Credit &amp; Plan Simulation</span>
                  </h5>
                  <p className="text-[11px] text-slate-600 dark:text-zinc-400 mt-0.5">
                    Grant instant dev credits, activate plans without checkout, or top up custom wedding events.
                  </p>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  <button
                    type="button"
                    disabled={planBusy}
                    onClick={() =>
                      void handlePlanControlUpdate(
                        { action: 'dev_topup' },
                        'Granted Dev Studio +10 event credits (Pro Agency capacity).'
                      )
                    }
                    className="tahoe-touch-target relative h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Grant +10 Dev Credits
                  </button>
                  <button
                    type="button"
                    disabled={planBusy}
                    onClick={() =>
                      void handlePlanControlUpdate(
                        { action: 'select_plan', planType: 'single_event', customEventsCount: 1 },
                        'Switched to 1-Event Plan with 1 Wedding Credit (test mode).'
                      )
                    }
                    className="tahoe-touch-target relative h-8 px-3 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer disabled:opacity-50"
                  >
                    Test 1-Event (1 Credit)
                  </button>
                </div>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-3 gap-2 pt-1">
                {[
                  {
                    key: 'single_event',
                    name: '1-Event Plan',
                    credits: '+1 Credit',
                    meta: 'Up to 350 guests',
                  },
                  {
                    key: 'season_pack',
                    name: 'Season Pack (5)',
                    credits: '+5 Credits',
                    meta: 'Up to 600 guests',
                  },
                  {
                    key: 'pro_agency',
                    name: 'Agency Pro (15)',
                    credits: '+15 Credits',
                    meta: 'Up to 2,500 guests',
                  },
                ].map((p) => (
                  <div
                    key={p.key}
                    className="rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-2.5 flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">{p.name}</p>
                      <WeddingMetaPipeRow
                        as="p"
                        className="text-[10.5px] text-slate-500 dark:text-zinc-400"
                        segments={[p.credits, p.meta]}
                      />
                    </div>
                    <button
                      type="button"
                      disabled={planBusy}
                      onClick={(e) =>
                        setPlanConfirm({
                          anchorEl: e.currentTarget,
                          title: `Activate ${p.name}?`,
                          description: `Updates agency entitlements (${p.credits} | ${p.meta}).`,
                          confirmLabel: 'Confirm Plan',
                          payload: { action: 'select_plan', planType: p.key },
                          successLabel: `Activated ${p.name} (${p.credits}).`,
                        })
                      }
                      className="h-7 px-2.5 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-[11px] font-semibold shrink-0 cursor-pointer disabled:opacity-50"
                    >
                      Apply
                    </button>
                  </div>
                ))}
              </div>

              <div className="rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-3 flex flex-wrap items-center justify-between gap-2.5">
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setCustomEventsInput(String(Math.max(1, customEventsCount - 1)))}
                    aria-label="Decrease custom events"
                    className="w-8 h-8 rounded-lg salon-tahoe-control-pill flex items-center justify-center cursor-pointer"
                  >
                    <Minus className="w-3.5 h-3.5" />
                  </button>
                  <input
                    type="number"
                    min={1}
                    max={100}
                    value={customEventsInput}
                    onChange={(e) => setCustomEventsInput(e.target.value)}
                    onBlur={() => setCustomEventsInput(String(customEventsCount))}
                    className="w-16 h-8 text-center rounded-lg bg-slate-50 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/15 text-base md:text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
                  />
                  <button
                    type="button"
                    onClick={() => setCustomEventsInput(String(Math.min(100, customEventsCount + 1)))}
                    aria-label="Increase custom events"
                    className="w-8 h-8 rounded-lg salon-tahoe-control-pill flex items-center justify-center cursor-pointer"
                  >
                    <Plus className="w-3.5 h-3.5" />
                  </button>
                  {[1, 3, 5, 10].map((presetQty) => (
                    <button
                      key={presetQty}
                      type="button"
                      onClick={() => setCustomEventsInput(String(presetQty))}
                      className={`px-2 py-1 rounded-md text-[11px] font-semibold tabular-nums cursor-pointer ${
                        customEventsCount === presetQty
                          ? 'bg-teal-700 dark:bg-teal-600 text-white'
                          : 'bg-slate-100 dark:bg-[#1c1c22] text-slate-700 dark:text-zinc-200'
                      }`}
                    >
                      +{presetQty}
                    </button>
                  ))}
                </div>

                <div className="flex items-center gap-2 ml-auto">
                  <SalonSelect
                    aria-label="Custom Event Guest Capacity Tier"
                    value={String(customGuestCap)}
                    onChange={(e) => setCustomGuestCap(Number(e.target.value))}
                    className="h-8 w-36 rounded-lg bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/15 px-2 text-base md:text-xs tabular-nums"
                  >
                    <option value="250">250 Guests</option>
                    <option value="500">500 Guests</option>
                    <option value="1000">1,000 Guests</option>
                    <option value="2500">2,500 Guests</option>
                  </SalonSelect>
                  <button
                    type="button"
                    disabled={planBusy}
                    onClick={(e) =>
                      setPlanConfirm({
                        anchorEl: e.currentTarget,
                        title: `Add +${customEventsCount} custom ${pluralize(customEventsCount, 'event')}?`,
                        description: `Adds ${customEventsCount} event credits capped at ${customGuestCap.toLocaleString('en-IN')} guests per wedding.`,
                        confirmLabel: `Add +${customEventsCount}`,
                        payload: {
                          action: 'add_custom_events',
                          customEventsCount,
                          maxGuestsPerWedding: customGuestCap,
                        },
                        successLabel: `Added +${customEventsCount} custom wedding ${pluralize(customEventsCount, 'credit')} (${customGuestCap} guest cap).`,
                      })
                    }
                    className="tahoe-touch-target relative h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer tabular-nums disabled:opacity-50"
                  >
                    Add +{customEventsCount} Custom {pluralize(customEventsCount, 'Event')}
                  </button>
                </div>
              </div>
            </div>
            <TahoeConfirmPopover
              open={Boolean(planConfirm)}
              anchorEl={planConfirm?.anchorEl}
              title={planConfirm?.title || ''}
              description={planConfirm?.description}
              confirmLabel={planConfirm?.confirmLabel || 'Confirm'}
              tone="primary"
              isBusy={planBusy}
              onConfirm={async () => {
                if (!planConfirm) return;
                const c = planConfirm;
                setPlanConfirm(null);
                await handlePlanControlUpdate(c.payload, c.successLabel);
              }}
              onCancel={() => setPlanConfirm(null)}
            />
          </div>
        )}
      </div>

      {/* Honest AI Usage Notice */}
      <div className="p-4 rounded-2xl bg-slate-50/70 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 space-y-1">
        <h4 className="font-semibold text-xs text-slate-900 dark:text-white flex items-center gap-1.5">
          <Sparkles className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <span>AI Usage Spend Summary</span>
        </h4>
        <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 leading-relaxed">
          Live per-wedding AI usage spend (ticket scanning, contact cleanup, and concierge queries) will appear here once the summary API endpoint is connected.
        </p>
      </div>

      {/* Credit Consumption & Refund Audit Log */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
        <div className="flex items-center justify-between gap-2">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Receipt className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Event Credit Consumption &amp; Refund Ledger</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Immutable agency credit audit log across creations, refunds, and upgrades
            </p>
          </div>
          <button
            type="button"
            onClick={() => void loadBilling()}
            className="h-8 px-2.5 rounded-xl salon-tahoe-control-pill text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer"
          >
            <RefreshCw className="w-3 h-3" />
            <span>Refresh</span>
          </button>
        </div>

        {/* Mobile cards */}
        <div className="sm:hidden space-y-2">
          {creditLedger.length === 0 ? (
            <div className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-4 text-center text-xs text-slate-500 dark:text-zinc-400">
              No credit transactions recorded yet
            </div>
          ) : (
            creditLedger.slice(0, 20).map((entry: any) => (
              <div
                key={entry.entryId || `${entry.createdAt}-${entry.type}`}
                className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 text-xs space-y-1 tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white truncate">{entry.note}</span>
                  <span
                    className={`font-bold shrink-0 ${
                      Number(entry.deltaCredits) >= 0
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-rose-700 dark:text-rose-400'
                    }`}
                  >
                    {Number(entry.deltaCredits) > 0 ? `+${entry.deltaCredits}` : entry.deltaCredits}
                  </span>
                </div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-zinc-400">
                  <span>{entry.createdAt ? new Date(entry.createdAt).toLocaleDateString('en-IN') : '—'}</span>
                  <span>Balance: {entry.balanceAfter}</span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="@container hidden sm:block overflow-x-hidden rounded-xl border border-slate-200/80 dark:border-white/10">
          <table className="w-full table-fixed text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#17181b] text-slate-600 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/10">
                <th className="hidden @[620px]:table-cell w-[156px] px-3 py-2 text-left font-semibold text-[11px]">Date</th>
                <th className="px-3 py-2 text-left font-semibold text-[11px]">Event / Note</th>
                <th className="w-[82px] px-3 py-2 text-right font-semibold text-[11px]">Delta</th>
                <th className="hidden @[520px]:table-cell w-[108px] px-3 py-2 text-right font-semibold text-[11px]">Balance After</th>
                <th className="w-[44px] px-2 py-2 text-center font-semibold text-[11px]" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06] tabular-nums">
              {creditLedger.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-5 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No credit transactions recorded yet
                  </td>
                </tr>
              ) : (
                creditLedger.slice(0, 20).map((entry: any) => {
                  const rowKey = String(entry.entryId || `${entry.createdAt}-${entry.type}`);
                  const isExpanded = ledgerExpand.isRowExpanded(rowKey);
                  const canExpand = ledgerExpand.canRowExpand(rowKey);
                  const tdAlign = isExpanded ? 'align-top' : 'align-middle';
                  const dateLabel = entry.createdAt ? new Date(entry.createdAt).toLocaleString('en-IN') : '—';
                  return (
                    <tr key={rowKey}>
                      <td className={`hidden @[620px]:table-cell px-3 py-2 ${tdAlign} text-[11px] text-slate-500 dark:text-zinc-400 whitespace-nowrap`}>
                        {dateLabel}
                      </td>
                      <td className={`px-3 py-2 ${tdAlign} text-slate-800 dark:text-zinc-200 min-w-0`}>
                        <WeddingExpandableCell
                          rowKey={rowKey}
                          expanded={isExpanded}
                          onCanExpandChange={ledgerExpand.reportCanExpand}
                        >
                          <div className="whitespace-normal break-words">{entry.note}</div>
                          <WeddingFoldedColumnBlock
                            className="mt-0.5"
                            entries={[
                              {
                                columnLabel: 'Date',
                                visibleWhenClass: '@[620px]:hidden',
                                className: 'text-[10.5px] text-slate-500 dark:text-zinc-400 tabular-nums',
                                content: dateLabel,
                              },
                              {
                                columnLabel: 'Balance After',
                                visibleWhenClass: '@[520px]:hidden',
                                className: 'text-[10.5px] text-slate-600 dark:text-zinc-300 tabular-nums',
                                content: String(entry.balanceAfter),
                              },
                            ]}
                          />
                        </WeddingExpandableCell>
                      </td>
                      <td
                        className={`px-3 py-2 ${tdAlign} text-right font-semibold ${
                          Number(entry.deltaCredits) >= 0
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : 'text-rose-700 dark:text-rose-400'
                        }`}
                      >
                        {Number(entry.deltaCredits) > 0 ? `+${entry.deltaCredits}` : entry.deltaCredits}
                      </td>
                      <td className={`hidden @[520px]:table-cell px-3 py-2 ${tdAlign} text-right font-semibold text-slate-900 dark:text-white`}>
                        {entry.balanceAfter}
                      </td>
                      <td className={`px-2 py-2 ${tdAlign} text-center`}>
                        <WeddingRowExpandButton
                          expanded={isExpanded}
                          canExpand={canExpand}
                          onToggle={() => ledgerExpand.toggleRowExpand(rowKey)}
                          rowLabel={entry.note}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>

      {/* Per-Wedding Meta WhatsApp Spend Breakdown */}
      <div
        data-settings-anchor="wedding-meta-spend"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3"
      >
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
            <span>Per-Wedding Meta WhatsApp Usage &amp; Estimated Spend</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Estimated Meta conversation costs per wedding (Marketing ≈ ₹0.88, Utility ≈ ₹0.12, Service 24h Window ₹0.00)
          </p>
        </div>

        {/* Mobile cards */}
        <div className="sm:hidden space-y-2">
          {perWeddingMetaSpend.length === 0 ? (
            <div className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-4 text-center text-xs text-slate-500 dark:text-zinc-400">
              No WhatsApp dispatch jobs recorded yet
            </div>
          ) : (
            perWeddingMetaSpend.map((w: any) => (
              <div
                key={w.weddingId}
                className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 text-xs space-y-1.5 tabular-nums"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-semibold text-slate-900 dark:text-white truncate">{w.weddingTitle}</span>
                  <span className="font-bold text-slate-900 dark:text-white shrink-0">
                    ₹{Number(w.estimatedMetaInr || 0).toFixed(2)}
                  </span>
                </div>
                <div className="flex flex-wrap gap-x-3 gap-y-0.5 text-[11px] text-slate-500 dark:text-zinc-400">
                  <span>Mkt: {w.marketingSent}</span>
                  <span>Util: {w.utilitySent}</span>
                  <span>24h: {w.serviceSent}</span>
                  <span className="text-rose-600 dark:text-rose-400">Fail: {w.failedCount}</span>
                </div>
              </div>
            ))
          )}
        </div>

        <div className="@container hidden sm:block overflow-x-hidden rounded-xl border border-slate-200/80 dark:border-white/10">
          <table className="w-full table-fixed text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#17181b] text-slate-600 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/10">
                <th className="px-3 py-2 text-left font-semibold text-[11px]">Wedding</th>
                <th className="hidden @[560px]:table-cell w-[86px] px-2 py-2 text-right font-semibold text-[11px]">Marketing</th>
                <th className="hidden @[640px]:table-cell w-[72px] px-2 py-2 text-right font-semibold text-[11px]">Utility</th>
                <th className="hidden @[720px]:table-cell w-[92px] px-2 py-2 text-right font-semibold text-[11px]">24h Service</th>
                <th className="hidden @[500px]:table-cell w-[66px] px-2 py-2 text-right font-semibold text-[11px]">Failed</th>
                <th className="w-[92px] px-3 py-2 text-right font-semibold text-[11px]">Est. Spend</th>
                <th className="w-[44px] px-2 py-2 text-center font-semibold text-[11px]" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06] tabular-nums">
              {perWeddingMetaSpend.length === 0 ? (
                <tr>
                  <td colSpan={7} className="px-3 py-5 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No WhatsApp dispatch jobs recorded yet
                  </td>
                </tr>
              ) : (
                perWeddingMetaSpend.map((w: any) => {
                  const rowKey = String(w.weddingId);
                  const isExpanded = spendExpand.isRowExpanded(rowKey);
                  const canExpand = spendExpand.canRowExpand(rowKey);
                  const tdAlign = isExpanded ? 'align-top' : 'align-middle';
                  return (
                    <tr key={rowKey}>
                      <td className={`px-3 py-2 ${tdAlign} font-medium text-slate-900 dark:text-white min-w-0`}>
                        <WeddingExpandableCell
                          rowKey={rowKey}
                          expanded={isExpanded}
                          onCanExpandChange={spendExpand.reportCanExpand}
                        >
                          <div className="whitespace-normal break-words">
                            {w.weddingTitle}
                            {w.isDemo && (
                              <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-zinc-300">
                                Demo
                              </span>
                            )}
                          </div>
                          <WeddingFoldedColumnBlock
                            className="mt-0.5"
                            entries={[
                              {
                                columnLabel: 'Usage',
                                visibleWhenClass: '@[720px]:hidden',
                                className: 'text-[10.5px] font-normal text-slate-500 dark:text-zinc-400 tabular-nums',
                                content: (
                                  <WeddingMetaPipeRow
                                    as="span"
                                    segments={[
                                      <span key="mkt" className="@[560px]:hidden">Mkt: {w.marketingSent}</span>,
                                      <span key="util" className="@[640px]:hidden">Util: {w.utilitySent}</span>,
                                      <span key="svc">24h: {w.serviceSent}</span>,
                                      <span key="fail" className="@[500px]:hidden text-rose-600 dark:text-rose-400">
                                        Fail: {w.failedCount}
                                      </span>,
                                    ]}
                                  />
                                ),
                              },
                            ]}
                          />
                        </WeddingExpandableCell>
                      </td>
                      <td className={`hidden @[560px]:table-cell px-2 py-2 ${tdAlign} text-right text-slate-700 dark:text-zinc-300`}>{w.marketingSent}</td>
                      <td className={`hidden @[640px]:table-cell px-2 py-2 ${tdAlign} text-right text-slate-700 dark:text-zinc-300`}>{w.utilitySent}</td>
                      <td className={`hidden @[720px]:table-cell px-2 py-2 ${tdAlign} text-right text-slate-700 dark:text-zinc-300`}>{w.serviceSent}</td>
                      <td className={`hidden @[500px]:table-cell px-2 py-2 ${tdAlign} text-right text-rose-600 dark:text-rose-400`}>{w.failedCount}</td>
                      <td className={`px-3 py-2 ${tdAlign} text-right font-semibold text-slate-900 dark:text-white`}>
                        ₹{Number(w.estimatedMetaInr || 0).toFixed(2)}
                      </td>
                      <td className={`px-2 py-2 ${tdAlign} text-center`}>
                        <WeddingRowExpandButton
                          expanded={isExpanded}
                          canExpand={canExpand}
                          onToggle={() => spendExpand.toggleRowExpand(rowKey)}
                          rowLabel={w.weddingTitle}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 4. WHATSAPP & WABA COMPLIANCE CONTROLS
// ─────────────────────────────────────────────────────────────────────────────

export function WeddingWabaComplianceSettingsSection() {
  const optOutExpand = useWeddingRowExpandState();
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);
  const [statusData, setStatusData] = useState<any>(null);
  const [collisionPolicy, setCollisionPolicy] = useState<'tag_unassigned' | 'route_latest_active' | 'route_first_match'>('tag_unassigned');
  const [fallbackLocale, setFallbackLocale] = useState('en');
  const [maxRetryAttempts, setMaxRetryAttempts] = useState('3');
  const [retryBackoffMinutes, setRetryBackoffMinutes] = useState('5');
  const [optOutQuery, setOptOutQuery] = useState('');
  const [pipoWeddings, setPipoWeddings] = useState<any[]>([]);
  const [selectedPipoWeddingId, setSelectedPipoWeddingId] = useState<string>('');
  const [pipoConciergeEnabled, setPipoConciergeEnabled] = useState(false);
  const [pipoTone, setPipoTone] = useState('warm_en');
  const [pipoAllowRsvp, setPipoAllowRsvp] = useState(true);
  const [pipoQuietHours, setPipoQuietHours] = useState(false);
  const [savingPipo, setSavingPipo] = useState(false);

  const loadCompliance = useCallback(async () => {
    setLoading(true);
    try {
      const [agencyRes, compRes, wedRes] = await Promise.all([
        weddingApiFetch('/planner/agency'),
        weddingApiFetch('/planner/agency/compliance-status'),
        weddingApiFetch('/planner/weddings').catch(() => ({ weddings: [] })),
      ]);
      const allWeds: any[] = Array.isArray(wedRes?.weddings) ? wedRes.weddings : [];
      setPipoWeddings(allWeds);
      const preferredId =
        typeof window !== 'undefined'
          ? window.localStorage.getItem('tharo_wedding_active_id') || ''
          : '';
      const activeWed =
        allWeds.find((w) => String(w._id) === preferredId) || allWeds[0] || null;
      if (activeWed) {
        setSelectedPipoWeddingId(String(activeWed._id));
        const pc = activeWed.pipoConfig || {};
        setPipoConciergeEnabled(Boolean(pc.conciergeEnabled));
        setPipoTone(String(pc.culturalTone || 'warm_en'));
        setPipoAllowRsvp(pc.allowGuestRsvpUpdates !== false);
        setPipoQuietHours(Boolean(pc.quietHoursEnabled));
      }
      setIsSuperAdmin((agencyRes?.user?.agencyRole || 'super_admin') === 'super_admin');
      setStatusData(compRes);
      const wc = compRes?.wabaCompliance || {};
      setCollisionPolicy(
        wc.sharedWabaCollisionPolicy === 'route_latest_active' || wc.sharedWabaCollisionPolicy === 'route_first_match'
          ? wc.sharedWabaCollisionPolicy
          : 'tag_unassigned'
      );
      setFallbackLocale(String(wc.defaultFallbackTemplateLocale || 'en'));
      setMaxRetryAttempts(String(wc.maxRetryAttempts ?? 3));
      setRetryBackoffMinutes(String(wc.retryBackoffMinutes ?? 5));
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to load WhatsApp compliance status', tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCompliance();
  }, [loadCompliance]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await weddingApiFetch('/planner/agency', {
        method: 'PATCH',
        body: JSON.stringify({
          wabaCompliance: {
            sharedWabaCollisionPolicy: collisionPolicy,
            defaultFallbackTemplateLocale: fallbackLocale,
            maxRetryAttempts: Math.max(1, Math.min(5, Number(maxRetryAttempts) || 3)),
            retryBackoffMinutes: Math.max(1, Math.min(60, Number(retryBackoffMinutes) || 5)),
          },
        }),
      });
      setNotice({ text: 'Saved WhatsApp routing, template fallback, and retry rules.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to save compliance policy', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const handleSavePipoSettings = async () => {
    if (!selectedPipoWeddingId) return;
    setSavingPipo(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(selectedPipoWeddingId)}/pipo/config`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            conciergeEnabled: pipoConciergeEnabled,
            culturalTone: pipoTone,
            allowGuestRsvpUpdates: pipoAllowRsvp,
            quietHoursEnabled: pipoQuietHours,
          }),
        }
      );
      setPipoWeddings((prev) =>
        prev.map((w) =>
          String(w._id) === selectedPipoWeddingId
            ? { ...w, pipoConfig: res?.pipoConfig || w.pipoConfig }
            : w
        )
      );
      setNotice({ text: 'Saved Pipo AI 24×7 Guest Concierge policy.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to save Pipo Concierge settings', tone: 'error' });
    } finally {
      setSavingPipo(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
        <span>Loading WhatsApp &amp; WABA Compliance</span>
      </div>
    );
  }

  const waba = statusData?.wabaConfig || {};
  const pool: any[] = statusData?.wabaPool || [];
  const webhooks: any[] = statusData?.webhooks || [];
  const health = statusData?.deliveryHealth7d || {};
  const optOuts: any[] = statusData?.optOutRegistry || [];
  const q = optOutQuery.trim().toLowerCase();
  const filteredOptOuts = q
    ? optOuts.filter(
        (o) =>
          String(o.householdName || '').toLowerCase().includes(q) ||
          String(o.phoneE164 || '').toLowerCase().includes(q) ||
          String(o.weddingTitle || '').toLowerCase().includes(q)
      )
    : optOuts;

  return (
    <form data-wedding-surface="true" onSubmit={handleSave} className="space-y-4">
      <SectionNoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {/* WABA Compliance Policies */}
      <div
        data-settings-anchor="wedding-waba-compliance"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <MessageSquare className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Shared Number Routing, Fallback &amp; Retry Policy</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Controls how ambiguous multi-wedding replies and transient Meta API errors are handled
            </p>
          </div>
          {isSuperAdmin && (
            <button
              type="submit"
              disabled={saving}
              className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving' : 'Save Policy'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">
              Shared-Line Multi-Wedding Inbound Collision Policy
            </span>
            <SalonSelect
              disabled={!isSuperAdmin}
              value={collisionPolicy}
              onChange={(e) => setCollisionPolicy(e.target.value as any)}
              className="w-full h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
            >
              <option value="tag_unassigned">Flag for Tagging (Recommended — zero cross-wedding leaks)</option>
              <option value="route_latest_active">Route to Latest Active Wedding Household</option>
              <option value="route_first_match">Route to First Matching Household</option>
            </SalonSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">
              Default Fallback Meta Template Language
            </span>
            <SalonSelect
              disabled={!isSuperAdmin}
              value={fallbackLocale}
              onChange={(e) => setFallbackLocale(e.target.value)}
              className="w-full h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
            >
              <option value="en">English (en)</option>
              <option value="hi">Hindi (hi)</option>
            </SalonSelect>
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Max Delivery Retry Attempts</span>
            <input
              type="number"
              min={1}
              max={5}
              disabled={!isSuperAdmin}
              value={maxRetryAttempts}
              onChange={(e) => setMaxRetryAttempts(e.target.value)}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">Retry Backoff Interval (Minutes)</span>
            <input
              type="number"
              min={1}
              max={60}
              disabled={!isSuperAdmin}
              value={retryBackoffMinutes}
              onChange={(e) => setRetryBackoffMinutes(e.target.value)}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
        </div>
      </div>

      {/* Live WABA Health, Delivery Metrics & Webhook Registry */}
      <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
        <div className="flex items-center justify-between gap-2">
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Activity className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Number Pool, 7-Day Queue Health &amp; Endpoints</span>
          </h4>
          <span className={`${getWeddingStatusClass('neutral')} !text-[11px]`}>
            {waba.mode === 'agency_waba' ? 'Agency Custom WABA' : 'Platform Shared Line'} | {pool.length} Pool {pluralize(pool.length, 'Line')}
          </span>
        </div>

        <div className="grid grid-cols-2 sm:grid-cols-4 gap-2.5 tabular-nums text-xs">
          <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Sent (7d)</div>
            <div className="text-base font-bold text-emerald-700 dark:text-emerald-400 mt-0.5">{Number(health.sent || 0)}</div>
          </div>
          <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Queued</div>
            <div className="text-base font-bold text-slate-900 dark:text-white mt-0.5">{Number(health.queued || 0)}</div>
          </div>
          <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Retried Jobs</div>
            <div className="text-base font-bold text-amber-700 dark:text-amber-300 mt-0.5">{Number(health.retriedCount || 0)}</div>
          </div>
          <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3">
            <div className="text-[11px] text-slate-500 dark:text-zinc-400">Failed (7d)</div>
            <div className="text-base font-bold text-rose-600 dark:text-rose-400 mt-0.5">{Number(health.failed || 0)}</div>
          </div>
        </div>

        <div className="space-y-2">
          <div className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
            Webhook Endpoints ({webhooks.length})
          </div>
          {webhooks.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              No external webhooks configured. Manage developer webhooks inside Connectors.
            </p>
          ) : (
            <div className="space-y-1.5">
              {webhooks.map((wh) => (
                <div
                  key={wh._id}
                  className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 px-3 py-2 flex flex-wrap items-center justify-between gap-2 text-xs"
                >
                  <div className="min-w-0">
                    <div className="font-semibold text-slate-900 dark:text-white">{wh.name}</div>
                    <div className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate max-w-[360px]">
                      {wh.targetUrl}
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[11px]">
                    <span
                      className={`${getWeddingStatusClass(
                        wh.isActive && wh.failureCount === 0 ? 'emerald' : 'amber'
                      )} !text-[11px]`}
                    >
                      {wh.isActive ? `Healthy | ${wh.failureCount} fails` : 'Paused'}
                    </span>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Pipo 24x7 Guest Concierge Policy */}
      <div
        data-settings-anchor="wedding-pipo-concierge"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex flex-wrap items-start justify-between gap-3">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Bot className="w-4 h-4 text-teal-600 dark:text-teal-400" />
              <span>Pipo AI Concierge (24×7 Guest WhatsApp)</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              100% Manual Handover policy: replying manually switches that household to Human permanently with zero auto-resume timers.
            </p>
          </div>
          {selectedPipoWeddingId && isSuperAdmin && (
            <button
              type="button"
              disabled={savingPipo}
              onClick={() => void handleSavePipoSettings()}
              className="min-h-[44px] sm:min-h-[32px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{savingPipo ? 'Saving' : 'Save Concierge'}</span>
            </button>
          )}
        </div>

        {pipoWeddings.length === 0 ? (
          <p className="text-xs text-slate-500 dark:text-zinc-400">
            Create a wedding first to configure per-wedding Pipo WhatsApp Guest Concierge controls.
          </p>
        ) : (
          <div className="space-y-3 text-xs">
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Wedding</span>
                <SalonSelect
                  value={selectedPipoWeddingId}
                  onChange={(e) => {
                    const nextId = e.target.value;
                    setSelectedPipoWeddingId(nextId);
                    const match = pipoWeddings.find((w) => String(w._id) === nextId);
                    const pc = match?.pipoConfig || {};
                    setPipoConciergeEnabled(Boolean(pc.conciergeEnabled));
                    setPipoTone(String(pc.culturalTone || 'warm_en'));
                    setPipoAllowRsvp(pc.allowGuestRsvpUpdates !== false);
                    setPipoQuietHours(Boolean(pc.quietHoursEnabled));
                  }}
                  className="w-full h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
                >
                  {pipoWeddings.map((w) => (
                    <option key={String(w._id)} value={String(w._id)}>
                      {w.title}
                    </option>
                  ))}
                </SalonSelect>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Cultural Tone</span>
                <SalonSelect
                  value={pipoTone}
                  onChange={(e) => setPipoTone(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
                >
                  <option value="warm_en">Warm English (Namaste)</option>
                  <option value="marwari_en">Marwari Hospitality (Khamma Ghani)</option>
                  <option value="jain_en">Jain Samaj (Jai Jinendra)</option>
                  <option value="gujarati_en">Gujarati (Jai Shri Krishna)</option>
                  <option value="punjabi_en">Punjabi (Sat Sri Akal)</option>
                  <option value="hi">Hindi Devanagari (नमस्ते)</option>
                </SalonSelect>
              </label>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
              <WeddingTahoeToggle
                disabled={!isSuperAdmin}
                checked={pipoConciergeEnabled}
                onChange={setPipoConciergeEnabled}
                label="24×7 Guest Concierge"
              />
              <WeddingTahoeToggle
                disabled={!isSuperAdmin}
                checked={pipoAllowRsvp}
                onChange={setPipoAllowRsvp}
                label="In-Chat RSVP Updates"
              />
              <WeddingTahoeToggle
                disabled={!isSuperAdmin}
                checked={pipoQuietHours}
                onChange={setPipoQuietHours}
                label="Venue Quiet Hours"
              />
            </div>
          </div>
        )}
      </div>

      {/* Agency WhatsApp Opt-Out Registry */}
      <div
        data-settings-anchor="wedding-waba-optouts"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3"
      >
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-rose-600 dark:text-rose-400" />
              <span>WhatsApp Opt-Out Registry ({optOuts.length})</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Households muted or opted out of WhatsApp broadcasts are automatically suppressed during dispatch
            </p>
          </div>
          <div className="relative w-full sm:w-56">
            <Search className="w-3.5 h-3.5 text-slate-400 absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
            <input
              type="text"
              value={optOutQuery}
              onChange={(e) => setOptOutQuery(e.target.value)}
              placeholder="Filter household or phone"
              className={`${WEDDING_SLATE_INPUT_CLASS} h-8 pl-8`}
            />
          </div>
        </div>

        <div className="@container overflow-x-hidden rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <table className="w-full table-fixed text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50 dark:bg-[#17181b] text-slate-600 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/10">
                <th className="px-3 py-2 text-left font-semibold text-[11px]">Household</th>
                <th className="hidden @[600px]:table-cell w-[26%] px-3 py-2 text-left font-semibold text-[11px]">Wedding</th>
                <th className="hidden @[500px]:table-cell w-[144px] px-3 py-2 text-left font-semibold text-[11px]">Phone</th>
                <th className="w-[104px] px-3 py-2 text-right font-semibold text-[11px]">Opted Out</th>
                <th className="w-[44px] px-2 py-2 text-center font-semibold text-[11px]" />
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06] tabular-nums">
              {filteredOptOuts.length === 0 ? (
                <tr>
                  <td colSpan={5} className="px-3 py-5 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No opted-out households recorded across your weddings
                  </td>
                </tr>
              ) : (
                filteredOptOuts.map((o) => {
                  const rowKey = String(o.householdId);
                  const isExpanded = optOutExpand.isRowExpanded(rowKey);
                  const canExpand = optOutExpand.canRowExpand(rowKey);
                  const tdAlign = isExpanded ? 'align-top' : 'align-middle';
                  return (
                    <tr key={rowKey}>
                      <td className={`px-3 py-2 ${tdAlign} font-medium text-slate-900 dark:text-white min-w-0`}>
                        <WeddingExpandableCell
                          rowKey={rowKey}
                          expanded={isExpanded}
                          onCanExpandChange={optOutExpand.reportCanExpand}
                        >
                          <div className="whitespace-normal break-words">{o.householdName}</div>
                          <WeddingFoldedColumnBlock
                            className="mt-0.5"
                            entries={[
                              {
                                columnLabel: 'Wedding',
                                visibleWhenClass: '@[600px]:hidden',
                                className: 'font-normal text-[10.5px] text-slate-600 dark:text-zinc-300',
                                content: o.weddingTitle,
                              },
                              {
                                columnLabel: 'Phone',
                                visibleWhenClass: '@[500px]:hidden',
                                className: 'font-normal font-mono text-[10.5px] text-slate-500 dark:text-zinc-400',
                                content: o.phoneE164 || '—',
                              },
                            ]}
                          />
                        </WeddingExpandableCell>
                      </td>
                      <td className={`hidden @[600px]:table-cell px-3 py-2 ${tdAlign} text-slate-600 dark:text-zinc-300 whitespace-normal break-words`}>
                        {o.weddingTitle}
                      </td>
                      <td className={`hidden @[500px]:table-cell px-3 py-2 ${tdAlign} font-mono text-slate-600 dark:text-zinc-300 whitespace-normal break-all`}>
                        {o.phoneE164 || '—'}
                      </td>
                      <td className={`px-3 py-2 ${tdAlign} text-right text-slate-500 dark:text-zinc-400`}>
                        {o.updatedAt ? new Date(o.updatedAt).toLocaleDateString('en-IN') : '—'}
                      </td>
                      <td className={`px-2 py-2 ${tdAlign} text-center`}>
                        <WeddingRowExpandButton
                          expanded={isExpanded}
                          canExpand={canExpand}
                          onToggle={() => optOutExpand.toggleRowExpand(rowKey)}
                          rowLabel={o.householdName}
                        />
                      </td>
                    </tr>
                  );
                })
              )}
            </tbody>
          </table>
        </div>
      </div>
    </form>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. DIETARY, BEVERAGE & FUNCTION GROUP CATALOGS
// ─────────────────────────────────────────────────────────────────────────────

export function WeddingCatalogsSettingsSection() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);

  const [dietaryOptions, setDietaryOptions] = useState<any[]>([]);
  const [beverageOptions, setBeverageOptions] = useState<any[]>([]);
  const [defaultFunctionGroups, setDefaultFunctionGroups] = useState<any[]>([]);
  const [rsvpQuestionPresets, setRsvpQuestionPresets] = useState<any[]>([]);

  const [newDietLabel, setNewDietLabel] = useState('');
  const [newDietJain, setNewDietJain] = useState(false);
  const [newBeverageLabel, setNewBeverageLabel] = useState('');
  const [newGroupLabel, setNewGroupLabel] = useState('');
  const [newGroupScope, setNewGroupScope] = useState<'individual' | 'couple' | 'sahparivar' | 'named_only'>('sahparivar');
  const [newGroupCap, setNewGroupCap] = useState('4');
  const [newQuestionLabel, setNewQuestionLabel] = useState('');

  const loadCatalogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await weddingApiFetch('/planner/agency');
      setIsSuperAdmin(res?.user?.agencyRole === 'super_admin');
      const cat = res?.agency?.catalogs || {};
      setDietaryOptions(Array.isArray(cat.dietaryOptions) ? cat.dietaryOptions : []);
      setBeverageOptions(Array.isArray(cat.beverageOptions) ? cat.beverageOptions : []);
      const rawGroups = Array.isArray(cat.defaultFunctionGroups)
        ? cat.defaultFunctionGroups
        : Array.isArray(cat.defaultInviteTiers)
        ? cat.defaultInviteTiers
        : [];
      setDefaultFunctionGroups(
        rawGroups.map((g: any) => ({
          ...g,
          groupId: String(g?.groupId || g?.tierId || ''),
        }))
      );
      setRsvpQuestionPresets(Array.isArray(cat.rsvpQuestionPresets) ? cat.rsvpQuestionPresets : []);
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to load agency catalogs', tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadCatalogs();
  }, [loadCatalogs]);

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch('/planner/agency', {
        method: 'PATCH',
        body: JSON.stringify({
          catalogs: {
            dietaryOptions,
            beverageOptions,
            defaultFunctionGroups,
            rsvpQuestionPresets,
          },
        }),
      });
      const cat = res?.agency?.catalogs || {};
      if (Array.isArray(cat.dietaryOptions)) setDietaryOptions(cat.dietaryOptions);
      if (Array.isArray(cat.beverageOptions)) setBeverageOptions(cat.beverageOptions);
      if (Array.isArray(cat.defaultFunctionGroups)) {
        setDefaultFunctionGroups(cat.defaultFunctionGroups);
      } else if (Array.isArray(cat.defaultInviteTiers)) {
        setDefaultFunctionGroups(
          cat.defaultInviteTiers.map((g: any) => ({
            ...g,
            groupId: String(g?.groupId || g?.tierId || ''),
          }))
        );
      }
      if (Array.isArray(cat.rsvpQuestionPresets)) setRsvpQuestionPresets(cat.rsvpQuestionPresets);
      setNotice({ text: 'Saved Agency Dietary, Beverage & Function Group catalogs.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to save catalogs', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
        <span>Loading Reusable Agency Catalogs</span>
      </div>
    );
  }

  return (
    <div data-wedding-surface="true" className="space-y-4">
      <SectionNoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="text-xs text-slate-500 dark:text-zinc-400">
          Reusable agency presets inherited when creating new weddings with Custom dietary setup.
        </p>
        {isSuperAdmin && (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleSave()}
            className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Save className="w-3.5 h-3.5" />
            <span>{saving ? 'Saving' : 'Save All Catalogs'}</span>
          </button>
        )}
      </div>

      {/* Dietary & Beverage Catalog */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          data-settings-anchor="wedding-catalogs-dietary"
          className="p-4 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3"
        >
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Utensils className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Dietary Tag Catalog</span>
          </h4>
          <div className="space-y-2">
            {dietaryOptions.map((d, idx) => (
              <div
                key={d.key || idx}
                className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 p-2.5 space-y-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    disabled={!isSuperAdmin}
                    value={String(d.label || '')}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDietaryOptions((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                      );
                    }}
                    className={`${WEDDING_SLATE_INPUT_CLASS} h-8 flex-1`}
                  />
                  {isSuperAdmin && (
                    <button
                      type="button"
                      aria-label={`Remove ${d.label || 'dietary tag'}`}
                      onClick={() => setDietaryOptions((prev) => prev.filter((_, i) => i !== idx))}
                      className="tahoe-touch-target w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <WeddingTahoeToggle
                  compact
                  disabled={!isSuperAdmin}
                  checked={d.enabled !== false}
                  onChange={(v) =>
                    setDietaryOptions((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, enabled: v } : item))
                    )
                  }
                  label="Enabled"
                />
              </div>
            ))}
          </div>
          {isSuperAdmin && (
            <div className="space-y-2 pt-1">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newDietLabel}
                  onChange={(e) => setNewDietLabel(e.target.value)}
                  placeholder="e.g. Swaminarayan / Satvik"
                  className={WEDDING_SLATE_INPUT_CLASS}
                />
                <button
                  type="button"
                  onClick={() => {
                    const label = newDietLabel.trim();
                    if (!label) return;
                    setDietaryOptions((prev) => [
                      ...prev,
                      {
                        key: `diet_${Date.now()}`,
                        label,
                        enabled: true,
                      },
                    ]);
                    setNewDietLabel('');
                    setNewDietJain(false);
                  }}
                  className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>Add</span>
                </button>
              </div>
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Wine className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Beverage &amp; Bar Catalog</span>
          </h4>
          <div className="space-y-2">
            {beverageOptions.map((b, idx) => (
              <div
                key={b.key || idx}
                className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 p-2.5 flex items-center gap-2 text-xs"
              >
                <input
                  type="text"
                  disabled={!isSuperAdmin}
                  value={String(b.label || '')}
                  onChange={(e) => {
                    const val = e.target.value;
                    setBeverageOptions((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                    );
                  }}
                  className={`${WEDDING_SLATE_INPUT_CLASS} h-8 flex-1`}
                />
                <WeddingTahoeToggle
                  compact
                  disabled={!isSuperAdmin}
                  checked={b.enabled !== false}
                  onChange={(v) =>
                    setBeverageOptions((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, enabled: v } : item))
                    )
                  }
                  label=""
                />
                {isSuperAdmin && (
                  <button
                    type="button"
                    aria-label={`Remove ${b.label || 'drink option'}`}
                    onClick={() => setBeverageOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="tahoe-touch-target w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {isSuperAdmin && (
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={newBeverageLabel}
                onChange={(e) => setNewBeverageLabel(e.target.value)}
                placeholder="e.g. Zero-Proof Botanicals"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
              <button
                type="button"
                onClick={() => {
                  const label = newBeverageLabel.trim();
                  if (!label) return;
                  setBeverageOptions((prev) => [
                    ...prev,
                    { key: `bev_${Date.now()}`, label, enabled: true },
                  ]);
                  setNewBeverageLabel('');
                }}
                className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Default Function Group Templates & RSVP Question Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          data-settings-anchor="wedding-catalogs-tiers"
          className="p-4 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3"
        >
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Tag className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Default Function Group Templates</span>
          </h4>
          <div className="space-y-2">
            {defaultFunctionGroups.map((group, idx) => (
              <div
                key={group.groupId || group.tierId || idx}
                className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 p-2.5 space-y-2 text-xs"
              >
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    disabled={!isSuperAdmin}
                    value={String(group.label || '')}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDefaultFunctionGroups((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                      );
                    }}
                    className={`${WEDDING_SLATE_INPUT_CLASS} h-8 flex-1`}
                  />
                  {isSuperAdmin && (
                    <button
                      type="button"
                      aria-label={`Remove ${group.label || 'group'}`}
                      onClick={() => setDefaultFunctionGroups((prev) => prev.filter((_, i) => i !== idx))}
                      className="tahoe-touch-target w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  )}
                </div>
                <div className="grid grid-cols-2 gap-2">
                  <SalonSelect
                    disabled={!isSuperAdmin}
                    value={group.defaultInviteScope || 'sahparivar'}
                    onChange={(e) => {
                      const scope = e.target.value;
                      setDefaultFunctionGroups((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                defaultInviteScope: scope,
                                defaultSeatCap:
                                  scope === 'individual' ? 1 : scope === 'couple' ? 2 : item.defaultSeatCap || 4,
                              }
                            : item
                        )
                      );
                    }}
                    className="h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-[11px]"
                  >
                    <option value="sahparivar">Sahparivar</option>
                    <option value="couple">Couple</option>
                    <option value="individual">Individual</option>
                    <option value="named_only">Named Only</option>
                  </SalonSelect>
                  <input
                    type="number"
                    min={1}
                    max={30}
                    disabled={
                      !isSuperAdmin ||
                      group.defaultInviteScope === 'individual' ||
                      group.defaultInviteScope === 'couple'
                    }
                    value={String(group.defaultSeatCap ?? 4)}
                    onChange={(e) => {
                      const val = e.target.value;
                      setDefaultFunctionGroups((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, defaultSeatCap: val } : item))
                      );
                    }}
                    onBlur={() =>
                      setDefaultFunctionGroups((prev) =>
                        prev.map((item, i) =>
                          i === idx
                            ? {
                                ...item,
                                defaultSeatCap: Math.max(1, Math.min(30, Math.round(Number(item.defaultSeatCap) || 4))),
                              }
                            : item
                        )
                      )
                    }
                    aria-label={`Seat cap for ${group.label || 'group'}`}
                    className={`${WEDDING_SLATE_INPUT_CLASS} h-8 tabular-nums`}
                  />
                </div>
              </div>
            ))}
          </div>
          {isSuperAdmin && (
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_130px_76px_auto] gap-2 pt-1">
              <input
                type="text"
                value={newGroupLabel}
                onChange={(e) => setNewGroupLabel(e.target.value)}
                placeholder="Function group name"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
              <SalonSelect
                value={newGroupScope}
                onChange={(e) => setNewGroupScope(e.target.value as any)}
                className="h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-xs text-slate-900 dark:text-white"
              >
                <option value="sahparivar">Sahparivar</option>
                <option value="couple">Couple (2)</option>
                <option value="individual">Individual (1)</option>
                <option value="named_only">Named Only</option>
              </SalonSelect>
              <input
                type="number"
                min={1}
                max={30}
                value={newGroupScope === 'individual' ? '1' : newGroupScope === 'couple' ? '2' : newGroupCap}
                disabled={newGroupScope === 'individual' || newGroupScope === 'couple'}
                onChange={(e) => setNewGroupCap(e.target.value)}
                onBlur={() => setNewGroupCap(String(Math.max(1, Math.min(30, Math.round(Number(newGroupCap) || 4)))))}
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
              <button
                type="button"
                onClick={() => {
                  const label = newGroupLabel.trim();
                  if (!label) return;
                  const cap =
                    newGroupScope === 'individual'
                      ? 1
                      : newGroupScope === 'couple'
                      ? 2
                      : Math.max(1, Math.min(30, Number(newGroupCap) || 4));
                  setDefaultFunctionGroups((prev) => [
                    ...prev,
                    {
                      groupId: `fg_${Date.now()}`,
                      label,
                      defaultInviteScope: newGroupScope,
                      defaultSeatCap: cap,
                    },
                  ]);
                  setNewGroupLabel('');
                }}
                className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center justify-center gap-1 cursor-pointer"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Custom RSVP Question Presets</span>
          </h4>
          <div className="space-y-2">
            {rsvpQuestionPresets.map((q, idx) => (
              <div
                key={q.key || idx}
                className="rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 p-2.5 flex items-center gap-2 text-xs"
              >
                <input
                  type="text"
                  disabled={!isSuperAdmin}
                  value={String(q.label || '')}
                  onChange={(e) => {
                    const val = e.target.value;
                    setRsvpQuestionPresets((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, label: val } : item))
                    );
                  }}
                  className={`${WEDDING_SLATE_INPUT_CLASS} h-8 flex-1`}
                />
                <WeddingTahoeToggle
                  compact
                  disabled={!isSuperAdmin}
                  checked={q.enabled !== false}
                  onChange={(v) =>
                    setRsvpQuestionPresets((prev) =>
                      prev.map((item, i) => (i === idx ? { ...item, enabled: v } : item))
                    )
                  }
                  label=""
                />
                {isSuperAdmin && (
                  <button
                    type="button"
                    aria-label={`Remove ${q.label || 'question'}`}
                    onClick={() => setRsvpQuestionPresets((prev) => prev.filter((_, i) => i !== idx))}
                    className="tahoe-touch-target w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 flex items-center justify-center cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {isSuperAdmin && (
            <div className="flex gap-2 pt-1">
              <input
                type="text"
                value={newQuestionLabel}
                onChange={(e) => setNewQuestionLabel(e.target.value)}
                placeholder="e.g. Airport Concierge Needed"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
              <button
                type="button"
                onClick={() => {
                  const label = newQuestionLabel.trim();
                  if (!label) return;
                  setRsvpQuestionPresets((prev) => [
                    ...prev,
                    { key: `q_${Date.now()}`, label, enabled: true },
                  ]);
                  setNewQuestionLabel('');
                }}
                className="h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1 cursor-pointer shrink-0"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>Add</span>
              </button>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 6. PRIVACY, GUEST ID AUTO-DELETE & PERMITS VAULT
// ─────────────────────────────────────────────────────────────────────────────

interface PermitRow {
  id: string;
  permitType: string;
  referenceNo?: string;
  validUntil?: string | null;
  cutoffTime?: string;
  notes?: string;
}

export function WeddingPrivacyPermitsSettingsSection() {
  const [loading, setLoading] = useState(true);
  const [isSuperAdmin, setIsSuperAdmin] = useState(false);
  const [weddings, setWeddings] = useState<any[]>([]);
  const [selectedWeddingId, setSelectedWeddingId] = useState('');
  const [idRetentionDays, setIdRetentionDays] = useState('10');
  const [scheduledPurgeDate, setScheduledPurgeDate] = useState<string | null>(null);
  const [savingRetention, setSavingRetention] = useState(false);
  const [permits, setPermits] = useState<PermitRow[]>([]);
  const [loadingPermits, setLoadingPermits] = useState(false);
  const [busyPermitId, setBusyPermitId] = useState<string | null>(null);
  const [editingPermitId, setEditingPermitId] = useState<string | null>(null);
  const [permitForm, setPermitForm] = useState({
    permitType: '',
    referenceNo: '',
    validUntil: '',
    cutoffTime: '',
    notes: '',
  });
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);

  const loadPermitsForWedding = useCallback(async (weddingId: string) => {
    if (!weddingId) {
      setPermits([]);
      return;
    }
    setLoadingPermits(true);
    try {
      const res = await weddingApiFetch(`/planner/weddings/${encodeURIComponent(weddingId)}/permits`);
      setPermits(Array.isArray(res?.permits) ? res.permits : []);
    } catch {
      setPermits([]);
    } finally {
      setLoadingPermits(false);
    }
  }, []);

  const syncWedding = useCallback(
    (w: any | null) => {
      if (!w) return;
      setIdRetentionDays(String(w.idRetentionDays ?? 10));
      setScheduledPurgeDate(w.retentionState?.idPurgeScheduledFor || null);
      void loadPermitsForWedding(String(w._id));
    },
    [loadPermitsForWedding]
  );

  useEffect(() => {
    let active = true;
    setLoading(true);
    Promise.all([
      weddingApiFetch('/planner/agency').catch(() => null),
      weddingApiFetch('/planner/weddings').catch(() => ({ weddings: [] })),
    ])
      .then(([agRes, wedRes]) => {
        if (!active) return;
        setIsSuperAdmin(agRes?.user?.agencyRole === 'super_admin');
        const list: any[] = Array.isArray(wedRes?.weddings) ? wedRes.weddings : [];
        setWeddings(list);
        const prefId =
          typeof window !== 'undefined' ? window.localStorage.getItem('tharo_wedding_active_id') || '' : '';
        const picked = list.find((w) => String(w._id) === prefId) || list[0] || null;
        if (picked) {
          setSelectedWeddingId(String(picked._id));
          syncWedding(picked);
        }
      })
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [syncWedding]);

  const handleSaveRetention = async () => {
    if (!selectedWeddingId) return;
    const clamped = Math.max(1, Math.min(90, Math.round(Number(idRetentionDays) || 10)));
    setIdRetentionDays(String(clamped));
    setSavingRetention(true);
    setNotice(null);
    try {
      const res = await weddingApiFetch(`/planner/weddings/${encodeURIComponent(selectedWeddingId)}/retention`, {
        method: 'PATCH',
        body: JSON.stringify({ idRetentionDays: clamped }),
      });
      setScheduledPurgeDate(res?.retentionState?.idPurgeScheduledFor || null);
      setWeddings((prev) =>
        prev.map((w) =>
          String(w._id) === selectedWeddingId
            ? { ...w, idRetentionDays: clamped, retentionState: res?.retentionState || w.retentionState }
            : w
        )
      );
      setNotice({ text: `Guest ID auto-delete updated to ${clamped} days after the wedding.`, tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to update ID retention policy.', tone: 'error' });
    } finally {
      setSavingRetention(false);
    }
  };

  const resetPermitForm = () => {
    setEditingPermitId(null);
    setPermitForm({ permitType: '', referenceNo: '', validUntil: '', cutoffTime: '', notes: '' });
  };

  const handleSavePermit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!selectedWeddingId || !permitForm.permitType.trim()) {
      setNotice({ text: 'Permit type is required.', tone: 'error' });
      return;
    }
    setBusyPermitId(editingPermitId || 'new');
    setNotice(null);
    try {
      const payload = {
        permitType: permitForm.permitType.trim(),
        referenceNo: permitForm.referenceNo.trim(),
        validUntil: permitForm.validUntil ? permitForm.validUntil : null,
        cutoffTime: permitForm.cutoffTime.trim(),
        notes: permitForm.notes.trim(),
      };
      const res = editingPermitId
        ? await weddingApiFetch(
            `/planner/weddings/${encodeURIComponent(selectedWeddingId)}/permits/${encodeURIComponent(editingPermitId)}`,
            { method: 'PATCH', body: JSON.stringify(payload) }
          )
        : await weddingApiFetch(`/planner/weddings/${encodeURIComponent(selectedWeddingId)}/permits`, {
            method: 'POST',
            body: JSON.stringify(payload),
          });
      setPermits(Array.isArray(res?.permits) ? res.permits : permits);
      resetPermitForm();
      setNotice({ text: editingPermitId ? 'Permit updated.' : 'Permit added.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to save permit.', tone: 'error' });
    } finally {
      setBusyPermitId(null);
    }
  };

  const handleDeletePermit = async (permitId: string) => {
    if (!selectedWeddingId) return;
    setBusyPermitId(`del-${permitId}`);
    setNotice(null);
    try {
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(selectedWeddingId)}/permits/${encodeURIComponent(permitId)}`,
        { method: 'DELETE' }
      );
      setPermits(Array.isArray(res?.permits) ? res.permits : permits.filter((p) => p.id !== permitId));
      if (editingPermitId === permitId) resetPermitForm();
      setNotice({ text: 'Permit removed.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to delete permit.', tone: 'error' });
    } finally {
      setBusyPermitId(null);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
        <span>Loading Privacy &amp; Permits</span>
      </div>
    );
  }

  return (
    <div data-wedding-surface="true" className="space-y-4">
      <SectionNoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      {weddings.length === 0 ? (
        <div className="p-6 rounded-2xl bg-slate-50 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 text-xs text-slate-500 dark:text-zinc-400 text-center">
          Create a wedding first to manage Guest ID auto-delete schedules and venue permits.
        </div>
      ) : (
        <>
          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 space-y-4">
            <div className="flex flex-wrap items-start justify-between gap-3">
              <div>
                <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                  <FileCheck2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                  <span>Guest ID Auto-Delete Window</span>
                </h4>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Automatically deletes uploaded guest ID proof images after the wedding ends.
                </p>
              </div>
              <button
                type="button"
                disabled={savingRetention || !isSuperAdmin}
                onClick={() => void handleSaveRetention()}
                className="tahoe-touch-target h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Save className="w-3.5 h-3.5" />
                <span>{savingRetention ? 'Saving' : 'Save Window'}</span>
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Wedding</span>
                <SalonSelect
                  value={selectedWeddingId}
                  onChange={(e) => {
                    const id = e.target.value;
                    setSelectedWeddingId(id);
                    resetPermitForm();
                    syncWedding(weddings.find((w) => String(w._id) === id) || null);
                  }}
                  className="w-full h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs text-slate-900 dark:text-white"
                >
                  {weddings.map((w) => (
                    <option key={String(w._id)} value={String(w._id)}>
                      {w.title}
                    </option>
                  ))}
                </SalonSelect>
              </label>

              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">
                  Guest ID Auto-Delete (Days After Wedding)
                </span>
                <input
                  type="number"
                  min={1}
                  max={90}
                  disabled={!isSuperAdmin}
                  value={idRetentionDays}
                  onChange={(e) => setIdRetentionDays(e.target.value)}
                  onBlur={() => setIdRetentionDays(String(Math.max(1, Math.min(90, Math.round(Number(idRetentionDays) || 10)))))}
                  className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
                />
              </label>
            </div>

            {scheduledPurgeDate && (
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Scheduled auto-delete date:{' '}
                <strong className="text-slate-800 dark:text-zinc-200">
                  {new Date(scheduledPurgeDate).toLocaleDateString('en-IN', {
                    day: '2-digit',
                    month: 'short',
                    year: 'numeric',
                  })}
                </strong>
              </p>
            )}
          </div>

          <div className="p-4 sm:p-5 rounded-2xl bg-slate-50/70 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 space-y-4">
            <div>
              <h4 className="font-semibold text-sm text-slate-900 dark:text-white">
                Venue Permits &amp; Compliance Log
              </h4>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Keep track of sound, liquor, fireworks, or drone permissions and cutoff times in one place.
              </p>
            </div>

            <form
              onSubmit={handleSavePermit}
              className="rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3.5 space-y-2.5 text-xs"
            >
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2.5">
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600 dark:text-zinc-300">Permit Type</span>
                  <input
                    required
                    type="text"
                    value={permitForm.permitType}
                    onChange={(e) => setPermitForm((p) => ({ ...p, permitType: e.target.value }))}
                    placeholder="e.g. Sound / Liquor License"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600 dark:text-zinc-300">Reference No.</span>
                  <input
                    type="text"
                    value={permitForm.referenceNo}
                    onChange={(e) => setPermitForm((p) => ({ ...p, referenceNo: e.target.value }))}
                    placeholder="Optional"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600 dark:text-zinc-300">Valid Until</span>
                  <input
                    type="date"
                    value={permitForm.validUntil}
                    onChange={(e) => setPermitForm((p) => ({ ...p, validUntil: e.target.value }))}
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="flex flex-col gap-1">
                  <span className="font-semibold text-slate-600 dark:text-zinc-300">Cutoff Time</span>
                  <input
                    type="text"
                    value={permitForm.cutoffTime}
                    onChange={(e) => setPermitForm((p) => ({ ...p, cutoffTime: e.target.value }))}
                    placeholder="e.g. 10:00 PM"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              </div>
              <div className="flex flex-wrap items-end gap-2">
                <label className="flex flex-col gap-1 flex-1 min-w-[200px]">
                  <span className="font-semibold text-slate-600 dark:text-zinc-300">Notes</span>
                  <input
                    type="text"
                    value={permitForm.notes}
                    onChange={(e) => setPermitForm((p) => ({ ...p, notes: e.target.value }))}
                    placeholder="Optional remarks for on-ground desk"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                {editingPermitId && (
                  <button
                    type="button"
                    onClick={resetPermitForm}
                    className="tahoe-touch-target h-9 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold cursor-pointer"
                  >
                    Cancel
                  </button>
                )}
                <button
                  type="submit"
                  disabled={Boolean(busyPermitId)}
                  className="tahoe-touch-target h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Plus className="w-3.5 h-3.5" />
                  <span>{editingPermitId ? 'Update Permit' : 'Add Permit'}</span>
                </button>
              </div>
            </form>

            {loadingPermits ? (
              <div className="text-xs text-slate-500 dark:text-zinc-400">Loading permits…</div>
            ) : permits.length === 0 ? (
              <div className="rounded-xl border border-dashed border-slate-300 dark:border-white/15 bg-white dark:bg-[#17181b] p-4 text-center text-xs text-slate-500 dark:text-zinc-400">
                No permits recorded for this wedding yet.
              </div>
            ) : (
              <div className="space-y-2">
                {permits.map((p) => (
                  <div
                    key={p.id}
                    className="rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 flex flex-wrap items-start justify-between gap-2 text-xs"
                  >
                    <div className="min-w-0 space-y-0.5">
                      <div className="font-semibold text-slate-900 dark:text-white">
                        {p.permitType}
                        {p.referenceNo ? (
                          <span className="ml-2 font-mono text-[11px] font-normal text-slate-500 dark:text-zinc-400">
                            #{p.referenceNo}
                          </span>
                        ) : null}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-zinc-400 flex flex-wrap gap-x-3 gap-y-0.5">
                        {p.validUntil && (
                          <span>Valid until {new Date(p.validUntil).toLocaleDateString('en-IN')}</span>
                        )}
                        {p.cutoffTime && <span>Cutoff: {p.cutoffTime}</span>}
                        {p.notes && <span>{p.notes}</span>}
                      </div>
                    </div>
                    <div className="flex items-center gap-1.5 shrink-0">
                      <button
                        type="button"
                        onClick={() => {
                          setEditingPermitId(p.id);
                          setPermitForm({
                            permitType: p.permitType || '',
                            referenceNo: p.referenceNo || '',
                            validUntil: p.validUntil ? String(p.validUntil).slice(0, 10) : '',
                            cutoffTime: p.cutoffTime || '',
                            notes: p.notes || '',
                          });
                        }}
                        aria-label={`Edit ${p.permitType}`}
                        className="tahoe-touch-target w-8 h-8 rounded-lg salon-tahoe-control-pill flex items-center justify-center cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5 text-slate-600 dark:text-zinc-300" />
                      </button>
                      <button
                        type="button"
                        disabled={busyPermitId === `del-${p.id}`}
                        onClick={() => void handleDeletePermit(p.id)}
                        aria-label={`Delete ${p.permitType}`}
                        className="tahoe-touch-target w-8 h-8 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/35 flex items-center justify-center cursor-pointer disabled:opacity-45"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
