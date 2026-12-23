'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  Activity,
  AlertTriangle,
  Bot,
  Building2,
  CheckCircle2,
  Clock,
  CreditCard,
  Globe,
  ImagePlus,
  MessageSquare,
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
  X,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  WEDDING_COUNTRY_TIMEZONES,
  detectCountryFromTimezone,
  getTimezoneForCountry,
} from '@/weds/lib/weddingSetupConstants';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import {
  WEDDING_SLATE_INPUT_CLASS,
  WeddingTahoeToggle,
  pluralize,
} from './WeddingFormControls';
import { WeddingBillingCheckoutPanel } from './WeddingBillingCheckoutPanel';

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
  <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-semibold bg-amber-500/15 text-amber-800 dark:bg-amber-500/20 dark:text-amber-300 border border-amber-400/35 shrink-0">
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
  if (!notice) return null;
  return (
    <div
      className={`rounded-xl px-3.5 py-2.5 text-xs font-medium flex items-center justify-between gap-2 border ${
        notice.tone === 'error'
          ? 'bg-rose-50/90 dark:bg-rose-950/35 border-rose-200 dark:border-rose-500/30 text-rose-900 dark:text-rose-200'
          : notice.tone === 'info'
          ? 'bg-amber-500/[0.08] dark:bg-amber-500/[0.11] border-amber-500/25 text-amber-900 dark:text-amber-200'
          : 'bg-emerald-50/90 dark:bg-emerald-950/35 border-emerald-200 dark:border-emerald-500/30 text-emerald-950 dark:text-emerald-200'
      }`}
    >
      <span>{notice.text}</span>
      <button type="button" onClick={onDismiss} className="opacity-70 hover:opacity-100 cursor-pointer shrink-0">
        <X className="w-3.5 h-3.5" />
      </button>
    </div>
  );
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
  const [isSuperAdmin, setIsSuperAdmin] = useState(true);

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
      setIsSuperAdmin((res?.user?.agencyRole || 'super_admin') === 'super_admin');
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
              Agency Letterhead Logo (Private R2)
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
            className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-[11px] font-semibold ${
              customDomainStatus === 'verified'
                ? 'bg-emerald-500/15 text-emerald-800 dark:text-emerald-300'
                : customDomainStatus === 'pending_dns'
                ? 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                : 'bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-zinc-300'
            }`}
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
          <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 text-[11px] text-slate-600 dark:text-zinc-300 space-y-1">
            <div className="font-semibold text-slate-800 dark:text-zinc-100">DNS CNAME Record Required</div>
            <p className="font-mono">
              HOST: <span className="text-teal-700 dark:text-teal-300">{customDomain.trim()}</span> → TARGET:{' '}
              <span className="text-teal-700 dark:text-teal-300">cname.weds.tharo.in</span>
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

export function WeddingGovernanceDefaultsSettingsSection() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(true);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);

  const [idRetentionDays, setIdRetentionDays] = useState('10');
  const [galleryRetentionDays, setGalleryRetentionDays] = useState('45');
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

  const loadGovernance = useCallback(async () => {
    setLoading(true);
    try {
      const res = await weddingApiFetch('/planner/agency');
      setIsSuperAdmin((res?.user?.agencyRole || 'super_admin') === 'super_admin');
      const g = res?.agency?.governanceDefaults || {};
      setIdRetentionDays(String(g.defaultIdRetentionDays ?? 10));
      setGalleryRetentionDays(String(g.defaultGalleryRetentionDays ?? 45));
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
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to load governance defaults', tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadGovernance();
  }, [loadGovernance]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setNotice(null);
    try {
      await weddingApiFetch('/planner/agency', {
        method: 'PATCH',
        body: JSON.stringify({
          governanceDefaults: {
            defaultIdRetentionDays: Math.max(1, Math.min(365, Number(idRetentionDays) || 10)),
            defaultGalleryRetentionDays: Math.max(1, Math.min(365, Number(galleryRetentionDays) || 45)),
            whatsappQuietHoursEnabled: quietEnabled,
            whatsappQuietHoursStart: quietStart,
            whatsappQuietHoursEnd: quietEnd,
            requireHostESignBeforeBroadcast: requireESign,
            requireCoPlannerConfirmForHighRisk: requireCoPlannerConfirm,
            defaultHostPermissions: hostPerms,
          },
        }),
      });
      setNotice({ text: 'Saved Governance Defaults for newly created weddings.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Failed to save governance defaults', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  if (loading) {
    return (
      <div className="p-6 flex items-center justify-center gap-2 text-xs text-slate-500 dark:text-zinc-400">
        <RefreshCw className="w-4 h-4 animate-spin text-teal-600" />
        <span>Loading Agency Governance Defaults</span>
      </div>
    );
  }

  return (
    <form data-wedding-surface="true" onSubmit={handleSave} className="space-y-4">
      <SectionNoticeBanner notice={notice} onDismiss={() => setNotice(null)} />

      <div
        data-settings-anchor="wedding-governance-retention"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div>
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
              <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
              <span>Retention, Quiet Hours &amp; Approval Guardrails</span>
            </h4>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Inherited automatically by every new wedding created under this agency
            </p>
          </div>
          {isSuperAdmin && (
            <button
              type="submit"
              disabled={saving}
              className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50 shrink-0"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving' : 'Save Governance'}</span>
            </button>
          )}
        </div>

        <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">
              Default Guest ID Proof Auto-Purge (Days Post-Wedding)
            </span>
            <input
              type="number"
              min={1}
              max={365}
              disabled={!isSuperAdmin}
              value={idRetentionDays}
              onChange={(e) => setIdRetentionDays(e.target.value)}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
          <label className="flex flex-col gap-1">
            <span className="font-semibold text-slate-700 dark:text-zinc-300">
              Default Gallery &amp; Keepsake ZIP Window (Days)
            </span>
            <input
              type="number"
              min={1}
              max={365}
              disabled={!isSuperAdmin}
              value={galleryRetentionDays}
              onChange={(e) => setGalleryRetentionDays(e.target.value)}
              className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
            />
          </label>
        </div>

        <div className="pt-3 border-t border-slate-200/70 dark:border-white/[0.08] space-y-3">
          <WeddingTahoeToggle
            disabled={!isSuperAdmin}
            checked={quietEnabled}
            onChange={setQuietEnabled}
            label="WhatsApp Quiet Hours / DND Window"
            description="Suppress non-urgent RSVP nudges & marketing reminders overnight in the wedding's local venue timezone."
          />

          {quietEnabled && (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs pl-1">
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Quiet Hours Start (Venue Clock)</span>
                <SalonSelect
                  disabled={!isSuperAdmin}
                  value={quietStart}
                  onChange={(e) => setQuietStart(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs tabular-nums text-slate-900 dark:text-white"
                >
                  {HALF_HOUR_OPTIONS.map((opt) => (
                    <option key={opt.value} value={opt.value}>
                      {opt.label}
                    </option>
                  ))}
                </SalonSelect>
              </label>
              <label className="flex flex-col gap-1">
                <span className="font-semibold text-slate-700 dark:text-zinc-300">Quiet Hours End (Venue Clock)</span>
                <SalonSelect
                  disabled={!isSuperAdmin}
                  value={quietEnd}
                  onChange={(e) => setQuietEnd(e.target.value)}
                  className="w-full h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs tabular-nums text-slate-900 dark:text-white"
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
            label="Mandatory Host E-Sign Before First Invite Broadcast"
            description="Require family host digital proof confirmation before launching formal save-the-date blasts."
          />

          <WeddingTahoeToggle
            disabled={!isSuperAdmin}
            checked={requireCoPlannerConfirm}
            onChange={setRequireCoPlannerConfirm}
            label="Co-Planner Confirmation for Venue Swaps & Live Blasts"
            description="Require secondary confirmation prompt before pushing emergency venue changes to guests."
          />
        </div>
      </div>

      <div
        data-settings-anchor="wedding-governance-hosts"
        className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3"
      >
        <div>
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Default Family Host Portal Permissions (New Weddings)</span>
          </h4>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            New weddings inherit these boundaries; Lead Planners can override per wedding anytime under Setup → Team &amp; Hosts.
          </p>
        </div>
        <div className="space-y-2">
          <WeddingTahoeToggle
            compact
            disabled={!isSuperAdmin}
            checked={hostPerms.canApproveThemes}
            onChange={(v) => setHostPerms((p) => ({ ...p, canApproveThemes: v }))}
            label="Approve Theme & Invite Proof (E-Sign)"
            description="Default ON — lets parents confirm theme aesthetics and stationery proof."
          />
          <WeddingTahoeToggle
            compact
            disabled={!isSuperAdmin}
            checked={hostPerms.canManageGuestRequests}
            onChange={(v) => setHostPerms((p) => ({ ...p, canManageGuestRequests: v }))}
            label="Suggest & Approve +1 Family Requests"
            description="Default ON — parents can review +1 requests and submit new households."
          />
          <WeddingTahoeToggle
            compact
            disabled={!isSuperAdmin}
            checked={hostPerms.canModerateMoments}
            onChange={(v) => setHostPerms((p) => ({ ...p, canModerateMoments: v }))}
            label="Moderate Guest Photos & Blessings"
            description="Default ON — hide or approve Guest Cam posts cleanly."
          />
          <WeddingTahoeToggle
            compact
            disabled={!isSuperAdmin}
            checked={hostPerms.canOverrideCeremonies}
            onChange={(v) => setHostPerms((p) => ({ ...p, canOverrideCeremonies: v }))}
            label="Live Delays & Venue Switch Control"
            description="Default OFF (Read-Only) — toggle ON only if hosts should trigger live timeline shifts."
          />
          <WeddingTahoeToggle
            compact
            disabled={!isSuperAdmin}
            checked={hostPerms.canSendBroadcasts}
            onChange={(v) => setHostPerms((p) => ({ ...p, canSendBroadcasts: v }))}
            label="Send WhatsApp Broadcasts & Reminders"
            description="Default OFF (Read-Only) — prevents hosts from blasting hundreds of guests unintentionally."
          />
        </div>
      </div>
    </form>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 3. WEDDING BILLING, EVENT CREDITS & META SPEND LEDGER
// ─────────────────────────────────────────────────────────────────────────────

const PLAN_OPTIONS: Array<{
  planType: 'single_event' | 'season_pack' | 'pro_agency' | 'custom_plan';
  label: string;
  creditsNote: string;
  guestCeiling: string;
}> = [
  {
    planType: 'single_event',
    label: 'Single Event',
    creditsNote: '+1 Event Credit',
    guestCeiling: 'Up to 350 guests',
  },
  {
    planType: 'season_pack',
    label: 'Season Pack',
    creditsNote: '+5 Event Credits',
    guestCeiling: 'Up to 600 guests',
  },
  {
    planType: 'pro_agency',
    label: 'Pro Agency',
    creditsNote: '+15 Event Credits · 100 Active',
    guestCeiling: 'Up to 2,500 guests',
  },
  {
    planType: 'custom_plan',
    label: 'Custom Pack',
    creditsNote: 'Flexible Event Credits',
    guestCeiling: 'Custom ceiling',
  },
];

export function WeddingBillingCreditsSettingsSection() {
  const [loading, setLoading] = useState(true);
  const [busyPlan, setBusyPlan] = useState<string | null>(null);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);
  const [ledgerData, setLedgerData] = useState<any>(null);
  const [customEventsCount, setCustomEventsCount] = useState('3');
  const [customMaxGuests, setCustomMaxGuests] = useState('500');

  const isProd = process.env.NODE_ENV === 'production';

  const loadBilling = useCallback(async () => {
    setLoading(true);
    try {
      const res = await weddingApiFetch('/planner/agency/billing-ledger');
      setLedgerData(res);
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to load wedding billing ledger', tone: 'error' });
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void loadBilling();
  }, [loadBilling]);

  const handlePlanAction = async (payload: {
    action: 'select_plan' | 'add_custom_events' | 'dev_topup';
    planType?: string;
    customEventsCount?: number;
    maxGuestsPerWedding?: number;
  }) => {
    setBusyPlan(payload.planType || payload.action);
    setNotice(null);
    try {
      await weddingApiFetch('/planner/agency/plan', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      await loadBilling();
      setNotice({ text: 'Agency Event Credits & plan limits updated.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to update agency plan', tone: 'error' });
    } finally {
      setBusyPlan(null);
    }
  };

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
          <span className="inline-flex items-center px-2.5 py-1 rounded-full text-[11px] font-semibold bg-teal-600/12 text-teal-800 dark:bg-teal-500/20 dark:text-teal-300 capitalize">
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

        {/* Live Cashfree v2026-01-01 Checkout, INR Plans, Per-Wedding Add-Ons & GST Tax Invoices */}
        <WeddingBillingCheckoutPanel onEntitledChange={loadBilling} />

        {/* Non-Production Dev / Sandbox Provisioning */}
        {!isProd && (
          <div className="rounded-xl border border-slate-200/85 dark:border-white/10 bg-slate-50/85 dark:bg-[#17181b] p-3.5 space-y-2.5">
            <div className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
              Dev / Sandbox Entitlement Provisioning (Non-Production Only)
            </div>
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-2">
              {PLAN_OPTIONS.map((plan) => (
                <button
                  key={plan.planType}
                  type="button"
                  disabled={busyPlan !== null}
                  onClick={() =>
                    void handlePlanAction({
                      action: 'select_plan',
                      planType: plan.planType,
                      ...(plan.planType === 'custom_plan'
                        ? {
                            customEventsCount: Number(customEventsCount) || 3,
                            maxGuestsPerWedding: Number(customMaxGuests) || 500,
                          }
                        : {}),
                    })
                  }
                  className={`p-2.5 rounded-xl border text-left transition cursor-pointer ${
                    ent.planType === plan.planType
                      ? 'border-teal-600 dark:border-teal-400 bg-teal-50/80 dark:bg-teal-950/35'
                      : 'border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#14151a] hover:border-teal-500/50'
                  }`}
                >
                  <div className="text-xs font-semibold text-slate-900 dark:text-white">{plan.label}</div>
                  <div className="text-[10.5px] text-teal-700 dark:text-teal-300 font-medium mt-0.5">{plan.creditsNote}</div>
                  <div className="text-[10px] text-slate-500 dark:text-zinc-400 mt-0.5">{plan.guestCeiling}</div>
                </button>
              ))}
            </div>
            <div className="flex flex-wrap items-end gap-2">
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300">Add Credits</span>
                <input
                  type="number"
                  min={1}
                  max={100}
                  value={customEventsCount}
                  onChange={(e) => setCustomEventsCount(e.target.value)}
                  className="w-24 h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs tabular-nums"
                />
              </label>
              <label className="flex flex-col gap-1">
                <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300">Guests / Event</span>
                <input
                  type="number"
                  min={100}
                  max={10000}
                  value={customMaxGuests}
                  onChange={(e) => setCustomMaxGuests(e.target.value)}
                  className="w-28 h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs tabular-nums"
                />
              </label>
              <button
                type="button"
                disabled={busyPlan !== null}
                onClick={() =>
                  void handlePlanAction({
                    action: 'add_custom_events',
                    customEventsCount: Number(customEventsCount) || 1,
                    maxGuestsPerWedding: Number(customMaxGuests) || 500,
                  })
                }
                className="h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {busyPlan === 'add_custom_events' ? 'Adding' : '+ Add Credits'}
              </button>
            </div>
          </div>
        )}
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

        <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/90 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/[0.08]">
                <th className="px-3 py-2 text-left font-semibold text-[11px]">Date</th>
                <th className="px-3 py-2 text-left font-semibold text-[11px]">Event / Note</th>
                <th className="px-3 py-2 text-right font-semibold text-[11px]">Delta</th>
                <th className="px-3 py-2 text-right font-semibold text-[11px]">Balance After</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06] tabular-nums">
              {creditLedger.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-5 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No credit transactions recorded yet
                  </td>
                </tr>
              ) : (
                creditLedger.slice(0, 20).map((entry: any) => (
                  <tr key={entry.entryId || `${entry.createdAt}-${entry.type}`}>
                    <td className="px-3 py-2 text-[11px] text-slate-500 dark:text-zinc-400 whitespace-nowrap">
                      {entry.createdAt ? new Date(entry.createdAt).toLocaleString('en-IN') : '—'}
                    </td>
                    <td className="px-3 py-2 text-slate-800 dark:text-zinc-200">{entry.note}</td>
                    <td
                      className={`px-3 py-2 text-right font-semibold ${
                        Number(entry.deltaCredits) >= 0
                          ? 'text-emerald-700 dark:text-emerald-400'
                          : 'text-rose-700 dark:text-rose-400'
                      }`}
                    >
                      {Number(entry.deltaCredits) > 0 ? `+${entry.deltaCredits}` : entry.deltaCredits}
                    </td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-900 dark:text-white">
                      {entry.balanceAfter}
                    </td>
                  </tr>
                ))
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

        <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/90 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/[0.08]">
                <th className="px-3 py-2 text-left font-semibold text-[11px]">Wedding</th>
                <th className="px-3 py-2 text-right font-semibold text-[11px]">Marketing</th>
                <th className="px-3 py-2 text-right font-semibold text-[11px]">Utility</th>
                <th className="px-3 py-2 text-right font-semibold text-[11px]">24h Service</th>
                <th className="px-3 py-2 text-right font-semibold text-[11px]">Failed</th>
                <th className="px-3 py-2 text-right font-semibold text-[11px]">Est. Spend</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06] tabular-nums">
              {perWeddingMetaSpend.length === 0 ? (
                <tr>
                  <td colSpan={6} className="px-3 py-5 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No WhatsApp dispatch jobs recorded yet
                  </td>
                </tr>
              ) : (
                perWeddingMetaSpend.map((w: any) => (
                  <tr key={w.weddingId}>
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">
                      {w.weddingTitle}
                      {w.isDemo && (
                        <span className="ml-1.5 text-[10px] px-1.5 py-0.5 rounded bg-slate-200/70 dark:bg-white/10 text-slate-600 dark:text-zinc-300">
                          Demo
                        </span>
                      )}
                    </td>
                    <td className="px-3 py-2 text-right text-slate-700 dark:text-zinc-300">{w.marketingSent}</td>
                    <td className="px-3 py-2 text-right text-slate-700 dark:text-zinc-300">{w.utilitySent}</td>
                    <td className="px-3 py-2 text-right text-slate-700 dark:text-zinc-300">{w.serviceSent}</td>
                    <td className="px-3 py-2 text-right text-rose-600 dark:text-rose-400">{w.failedCount}</td>
                    <td className="px-3 py-2 text-right font-semibold text-slate-900 dark:text-white">
                      ₹{Number(w.estimatedMetaInr || 0).toFixed(2)}
                    </td>
                  </tr>
                ))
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
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(true);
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
      setNotice({ text: 'Saved WABA Collision, Template & Retry compliance controls.', tone: 'success' });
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
              <span>Shared-WABA Collision, Retry &amp; Template Fallback Policy</span>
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
            <span>WABA Pool, 7-Day Queue Health &amp; Webhooks</span>
          </h4>
          <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-white/10 text-slate-700 dark:text-zinc-200">
            {waba.mode === 'agency_waba' ? 'Agency Custom WABA' : 'Platform Shared Line'} · {pool.length} Pool {pluralize(pool.length, 'Line')}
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
                      className={`px-2 py-0.5 rounded-full font-semibold ${
                        wh.isActive && wh.failureCount === 0
                          ? 'bg-emerald-500/15 text-emerald-700 dark:text-emerald-300'
                          : 'bg-amber-500/15 text-amber-800 dark:text-amber-300'
                      }`}
                    >
                      {wh.isActive ? `Healthy · ${wh.failureCount} fails` : 'Paused'}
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
          {selectedPipoWeddingId && (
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
                checked={pipoConciergeEnabled}
                onChange={setPipoConciergeEnabled}
                label="24×7 Guest Concierge"
              />
              <WeddingTahoeToggle
                checked={pipoAllowRsvp}
                onChange={setPipoAllowRsvp}
                label="In-Chat RSVP Updates"
              />
              <WeddingTahoeToggle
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

        <div className="overflow-x-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08]">
          <table className="w-full text-xs border-collapse">
            <thead>
              <tr className="bg-slate-50/90 dark:bg-white/[0.04] text-slate-600 dark:text-zinc-400 border-b border-slate-200/80 dark:border-white/[0.08]">
                <th className="px-3 py-2 text-left font-semibold text-[11px]">Household</th>
                <th className="px-3 py-2 text-left font-semibold text-[11px]">Wedding</th>
                <th className="px-3 py-2 text-left font-semibold text-[11px]">Phone</th>
                <th className="px-3 py-2 text-right font-semibold text-[11px]">Opted Out</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-200/70 dark:divide-white/[0.06] tabular-nums">
              {filteredOptOuts.length === 0 ? (
                <tr>
                  <td colSpan={4} className="px-3 py-5 text-center text-xs text-slate-500 dark:text-zinc-400">
                    No opted-out households recorded across your weddings
                  </td>
                </tr>
              ) : (
                filteredOptOuts.map((o) => (
                  <tr key={o.householdId}>
                    <td className="px-3 py-2 font-medium text-slate-900 dark:text-white">{o.householdName}</td>
                    <td className="px-3 py-2 text-slate-600 dark:text-zinc-300">{o.weddingTitle}</td>
                    <td className="px-3 py-2 font-mono text-slate-600 dark:text-zinc-300">{o.phoneE164 || '—'}</td>
                    <td className="px-3 py-2 text-right text-slate-500 dark:text-zinc-400">
                      {o.updatedAt ? new Date(o.updatedAt).toLocaleDateString('en-IN') : '—'}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      </div>
    </form>
  );
}

// ─────────────────────────────────────────────────────────────────────────────
// 5. DIETARY, BEVERAGE & INVITE TIER CATALOGS
// ─────────────────────────────────────────────────────────────────────────────

export function WeddingCatalogsSettingsSection() {
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [isSuperAdmin, setIsSuperAdmin] = useState(true);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' | 'info' } | null>(null);

  const [dietaryOptions, setDietaryOptions] = useState<any[]>([]);
  const [beverageOptions, setBeverageOptions] = useState<any[]>([]);
  const [defaultInviteTiers, setDefaultInviteTiers] = useState<any[]>([]);
  const [rsvpQuestionPresets, setRsvpQuestionPresets] = useState<any[]>([]);

  const [newDietLabel, setNewDietLabel] = useState('');
  const [newDietJain, setNewDietJain] = useState(false);
  const [newBeverageLabel, setNewBeverageLabel] = useState('');
  const [newTierLabel, setNewTierLabel] = useState('');
  const [newTierScope, setNewTierScope] = useState<'individual' | 'couple' | 'sahparivar' | 'named_only'>('sahparivar');
  const [newTierCap, setNewTierCap] = useState('4');
  const [newQuestionLabel, setNewQuestionLabel] = useState('');

  const loadCatalogs = useCallback(async () => {
    setLoading(true);
    try {
      const res = await weddingApiFetch('/planner/agency');
      setIsSuperAdmin((res?.user?.agencyRole || 'super_admin') === 'super_admin');
      const cat = res?.agency?.catalogs || {};
      setDietaryOptions(Array.isArray(cat.dietaryOptions) ? cat.dietaryOptions : []);
      setBeverageOptions(Array.isArray(cat.beverageOptions) ? cat.beverageOptions : []);
      setDefaultInviteTiers(Array.isArray(cat.defaultInviteTiers) ? cat.defaultInviteTiers : []);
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
            defaultInviteTiers,
            rsvpQuestionPresets,
          },
        }),
      });
      const cat = res?.agency?.catalogs || {};
      if (Array.isArray(cat.dietaryOptions)) setDietaryOptions(cat.dietaryOptions);
      if (Array.isArray(cat.beverageOptions)) setBeverageOptions(cat.beverageOptions);
      if (Array.isArray(cat.defaultInviteTiers)) setDefaultInviteTiers(cat.defaultInviteTiers);
      if (Array.isArray(cat.rsvpQuestionPresets)) setRsvpQuestionPresets(cat.rsvpQuestionPresets);
      setNotice({ text: 'Saved Agency Dietary, Beverage & Invite Tier catalogs.', tone: 'success' });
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
          <div className="space-y-1.5">
            {dietaryOptions.map((d, idx) => (
              <div
                key={d.key || idx}
                className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!isSuperAdmin}
                    checked={d.enabled !== false}
                    onChange={(e) =>
                      setDietaryOptions((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item))
                      )
                    }
                    className="rounded accent-teal-600 cursor-pointer"
                  />
                  <span className="font-medium text-slate-900 dark:text-white truncate">{d.label}</span>
                  {d.isChauviharEarlyMeal && (
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-amber-500/15 text-amber-800 dark:text-amber-300 font-semibold">
                      Jain / Early
                    </span>
                  )}
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => setDietaryOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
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
                        isChauviharEarlyMeal: newDietJain,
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
              <label className="inline-flex items-center gap-2 text-[11px] text-slate-600 dark:text-zinc-300 cursor-pointer">
                <input
                  type="checkbox"
                  checked={newDietJain}
                  onChange={(e) => setNewDietJain(e.target.checked)}
                  className="rounded accent-teal-600"
                />
                <span>Flag as Jain / Early Sunset Chauvihar meal for caterer split</span>
              </label>
            </div>
          )}
        </div>

        <div className="p-4 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Wine className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Beverage &amp; Bar Catalog</span>
          </h4>
          <div className="space-y-1.5">
            {beverageOptions.map((b, idx) => (
              <div
                key={b.key || idx}
                className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!isSuperAdmin}
                    checked={b.enabled !== false}
                    onChange={(e) =>
                      setBeverageOptions((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item))
                      )
                    }
                    className="rounded accent-teal-600 cursor-pointer"
                  />
                  <span className="font-medium text-slate-900 dark:text-white truncate">{b.label}</span>
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => setBeverageOptions((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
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

      {/* Default Invite Tier Templates & RSVP Question Presets */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
        <div
          data-settings-anchor="wedding-catalogs-tiers"
          className="p-4 rounded-2xl bg-white dark:bg-[#14151a]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3"
        >
          <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-2">
            <Tag className="w-4 h-4 text-teal-600 dark:text-teal-400" />
            <span>Default Invite Tier Templates</span>
          </h4>
          <div className="space-y-1.5">
            {defaultInviteTiers.map((tier, idx) => (
              <div
                key={tier.tierId || idx}
                className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0">
                  <div className="font-semibold text-slate-900 dark:text-white">{tier.label}</div>
                  <div className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                    Scope: {tier.defaultInviteScope} · Cap {tier.defaultSeatCap} · {String(tier.vipTier || 'standard').toUpperCase()}
                  </div>
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => setDefaultInviteTiers((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer shrink-0"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
          {isSuperAdmin && (
            <div className="grid grid-cols-1 sm:grid-cols-[1fr_115px_72px_auto] gap-2 pt-1">
              <input
                type="text"
                value={newTierLabel}
                onChange={(e) => setNewTierLabel(e.target.value)}
                placeholder="Tier name"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
              <SalonSelect
                value={newTierScope}
                onChange={(e) => setNewTierScope(e.target.value as any)}
                className="h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2 text-base md:text-xs text-slate-900 dark:text-white"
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
                value={newTierScope === 'individual' ? '1' : newTierScope === 'couple' ? '2' : newTierCap}
                disabled={newTierScope === 'individual' || newTierScope === 'couple'}
                onChange={(e) => setNewTierCap(e.target.value)}
                className={`${WEDDING_SLATE_INPUT_CLASS} tabular-nums`}
              />
              <button
                type="button"
                onClick={() => {
                  const label = newTierLabel.trim();
                  if (!label) return;
                  const cap =
                    newTierScope === 'individual'
                      ? 1
                      : newTierScope === 'couple'
                      ? 2
                      : Math.max(1, Math.min(30, Number(newTierCap) || 4));
                  setDefaultInviteTiers((prev) => [
                    ...prev,
                    {
                      tierId: `tier_${Date.now()}`,
                      label,
                      defaultInviteScope: newTierScope,
                      defaultSeatCap: cap,
                      vipTier: 'standard',
                    },
                  ]);
                  setNewTierLabel('');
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
          <div className="space-y-1.5">
            {rsvpQuestionPresets.map((q, idx) => (
              <div
                key={q.key || idx}
                className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 px-3 py-2 flex items-center justify-between gap-2 text-xs"
              >
                <div className="min-w-0 flex items-center gap-2">
                  <input
                    type="checkbox"
                    disabled={!isSuperAdmin}
                    checked={q.enabled !== false}
                    onChange={(e) =>
                      setRsvpQuestionPresets((prev) =>
                        prev.map((item, i) => (i === idx ? { ...item, enabled: e.target.checked } : item))
                      )
                    }
                    className="rounded accent-teal-600 cursor-pointer"
                  />
                  <span className="font-medium text-slate-900 dark:text-white truncate">{q.label}</span>
                </div>
                {isSuperAdmin && (
                  <button
                    type="button"
                    onClick={() => setRsvpQuestionPresets((prev) => prev.filter((_, i) => i !== idx))}
                    className="p-1 text-slate-400 hover:text-rose-600 cursor-pointer"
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
