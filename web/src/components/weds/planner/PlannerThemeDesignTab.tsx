'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  Check,
  CheckCircle2,
  ImagePlus,
  MapPin,
  Palette,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CeremonyPhaseKey,
  COMMUNITY_TONE_RECOMMENDATIONS,
  computeHexContrastRatio,
  getThemeTokensForPhase,
  normalizeThemeKey,
  VENUE_SETTING_OPTIONS,
  WEDDING_THEME_CATALOG,
  WeddingVenueSetting,
} from '@/weds/lib/themeEngine';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { ThemeMobilePreviewFrame } from '../themes/ThemeMobilePreviewFrame';
import { SalonKpiCard, SalonKpiStrip } from '@/components/salon/shared/SalonKpiStrip';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { WEDDING_SLATE_INPUT_CLASS } from './WeddingFormControls';
import {
  PlannerCoupleStoryDraft,
  PlannerCoupleStoryEditor,
} from './PlannerCoupleStoryEditor';

interface PlannerThemeDesignTabProps {
  wedding: any;
  themes?: any[];
  tonePacks: any[];
  showKpiWidgets?: boolean;
  onPublished: () => Promise<void> | void;
}

const PREVIEW_PHASES: Array<{ key: CeremonyPhaseKey; label: string }> = [
  { key: 'pre_wedding', label: 'Cover' },
  { key: 'haldi', label: 'Haldi' },
  { key: 'mehendi', label: 'Mehendi' },
  { key: 'sangeet', label: 'Sangeet' },
  { key: 'pheras', label: 'Pheras' },
  { key: 'reception', label: 'Reception' },
  { key: 'post_wedding', label: 'Memories' },
];

export function PlannerThemeDesignTab({
  wedding,
  themes = [],
  tonePacks,
  showKpiWidgets = true,
  onPublished,
}: PlannerThemeDesignTabProps) {
  const [tonePackKey, setTonePackKey] = useState<string>(wedding.tonePackKey || 'pack_marwari_roman');
  const [themeKey, setThemeKey] = useState<string>(wedding.themePresetKey || 'royal_rajasthani');
  const [inviteCardMode, setInviteCardMode] = useState<'layered_theme' | 'full_custom_designer'>(
    wedding.inviteCardMode === 'full_custom_designer' ? 'full_custom_designer' : 'layered_theme'
  );
  const [sacredCrest, setSacredCrest] = useState<string>(
    wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader || ''
  );
  const [venueCity, setVenueCity] = useState<string>(wedding.venueCity || 'Udaipur');
  const [venueSetting, setVenueSetting] = useState<WeddingVenueSetting>(
    wedding.venueSetting || 'city_banquet'
  );
  const [customCrestUrl, setCustomCrestUrl] = useState<string>(wedding.customCrestUrl || '');
  const [customCoverBannerUrl, setCustomCoverBannerUrl] = useState<string>(
    wedding.customCoverBannerUrl || ''
  );
  const [backdropWebpKey, setBackdropWebpKey] = useState<string>(wedding.backdropWebpKey || '');
  const [backdropPreviewUrl, setBackdropPreviewUrl] = useState<string>(wedding.backdropWebpUrl || '');
  const [archFrameWebpKey, setArchFrameWebpKey] = useState<string>(wedding.archFrameWebpKey || '');
  const [archFramePreviewUrl, setArchFramePreviewUrl] = useState<string>(wedding.archFrameWebpUrl || '');
  const [crestWebpKey, setCrestWebpKey] = useState<string>(wedding.crestWebpKey || '');
  const [crestPreviewUrl, setCrestPreviewUrl] = useState<string>(wedding.crestWebpUrl || '');
  const [uploadingSlot, setUploadingSlot] = useState<'backdrop' | 'arch_frame' | 'crest' | null>(null);
  const [overridePrimary, setOverridePrimary] = useState<string>(
    wedding.customPaletteOverrides?.primary || ''
  );
  const [overrideAccent, setOverrideAccent] = useState<string>(
    wedding.customPaletteOverrides?.accent || ''
  );
  const [overrideBackground, setOverrideBackground] = useState<string>(
    wedding.customPaletteOverrides?.background || ''
  );
  const [overrideInk, setOverrideInk] = useState<string>(
    wedding.customPaletteOverrides?.ink || ''
  );
  const [previewPhase, setPreviewPhase] = useState<CeremonyPhaseKey>('pre_wedding');
  const [previewSeal, setPreviewSeal] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [decliningHostReq, setDecliningHostReq] = useState(false);
  const [lowContrastAnchorEl, setLowContrastAnchorEl] = useState<HTMLElement | null>(null);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [storyPreviewDraft, setStoryPreviewDraft] = useState<PlannerCoupleStoryDraft | null>(
    wedding?.coupleStory || null
  );

  const backdropFileRef = useRef<HTMLInputElement | null>(null);
  const archFrameFileRef = useRef<HTMLInputElement | null>(null);
  const crestFileRef = useRef<HTMLInputElement | null>(null);
  const objectUrlsRef = useRef<Record<'backdrop' | 'arch_frame' | 'crest', string | null>>({
    backdrop: null,
    arch_frame: null,
    crest: null,
  });

  useEffect(() => {
    const urls = objectUrlsRef.current;
    return () => {
      Object.values(urls).forEach((u) => {
        if (u) URL.revokeObjectURL(u);
      });
    };
  }, []);

  useEffect(() => {
    setTonePackKey(wedding.tonePackKey || 'pack_marwari_roman');
    setThemeKey(wedding.themePresetKey || 'royal_rajasthani');
    setInviteCardMode(
      wedding.inviteCardMode === 'full_custom_designer' ? 'full_custom_designer' : 'layered_theme'
    );
    setSacredCrest(wedding.sacredCrest || wedding.toneCopy?.default?.blessingHeader || '');
    setVenueCity(wedding.venueCity || 'Udaipur');
    setVenueSetting(wedding.venueSetting || 'city_banquet');
    setCustomCrestUrl(wedding.customCrestUrl || '');
    setCustomCoverBannerUrl(wedding.customCoverBannerUrl || '');
    setBackdropWebpKey(wedding.backdropWebpKey || '');
    setBackdropPreviewUrl(wedding.backdropWebpUrl || '');
    setArchFrameWebpKey(wedding.archFrameWebpKey || '');
    setArchFramePreviewUrl(wedding.archFrameWebpUrl || '');
    setCrestWebpKey(wedding.crestWebpKey || '');
    setCrestPreviewUrl(wedding.crestWebpUrl || '');
    setOverridePrimary(wedding.customPaletteOverrides?.primary || '');
    setOverrideAccent(wedding.customPaletteOverrides?.accent || '');
    setOverrideBackground(wedding.customPaletteOverrides?.background || '');
    setOverrideInk(wedding.customPaletteOverrides?.ink || '');
    setFeedback(null);
    setError(null);
  }, [wedding?._id, wedding?.updatedAt]);

  const customDbThemes = useMemo(() => {
    const builtInKeys = new Set<string>([
      ...WEDDING_THEME_CATALOG.map((t) => t.key),
      'classic_nikah_anand',
      'pastel_floral',
    ]);
    return themes.filter((t: any) => t?.presetKey && !builtInKeys.has(String(t.presetKey).toLowerCase()));
  }, [themes]);

  const activeOverrides = useMemo(() => {
    const out: Record<string, string> = {};
    if (/^#[0-9a-fA-F]{3,8}$/.test(overridePrimary.trim())) out.primary = overridePrimary.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(overrideAccent.trim())) out.accent = overrideAccent.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(overrideBackground.trim())) out.background = overrideBackground.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(overrideInk.trim())) out.ink = overrideInk.trim();
    return Object.keys(out).length > 0 ? out : null;
  }, [overridePrimary, overrideAccent, overrideBackground, overrideInk]);

  const basePreviewTokens = useMemo(
    () => getThemeTokensForPhase(themeKey, 'pre_wedding'),
    [themeKey]
  );

  const contrastMetrics = useMemo(() => {
    const bg = activeOverrides?.background || basePreviewTokens.background;
    const ink = activeOverrides?.ink || basePreviewTokens.ink;
    const ratio = computeHexContrastRatio(bg, ink);
    return {
      ratio,
      passesAa: ratio === null ? true : ratio >= 4.5,
    };
  }, [activeOverrides, basePreviewTokens]);

  const hostESignApproved = Boolean(wedding.eSignApproval?.approved);
  const hostESignApprovedBy = wedding.eSignApproval?.approvedByName || 'Family Host';

  const handleUploadArtwork = async (slot: 'backdrop' | 'arch_frame' | 'crest', file: File | null) => {
    if (!file) return;
    setUploadingSlot(slot);
    setError(null);
    setFeedback(null);
    try {
      const mimeType = file.type || 'image/webp';
      const uploadMeta = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/theme-artwork/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            slot: slot === 'backdrop' && inviteCardMode === 'full_custom_designer' ? 'custom_card' : slot,
            fileName: file.name,
            mimeType,
            fileSizeBytes: file.size,
          }),
        }
      );
      const putRes = await fetch(uploadMeta.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      });
      if (!putRes.ok) {
        throw new Error('Could not upload artwork to secure storage.');
      }
      if (objectUrlsRef.current[slot]) {
        URL.revokeObjectURL(objectUrlsRef.current[slot]!);
      }
      const localUrl = URL.createObjectURL(file);
      objectUrlsRef.current[slot] = localUrl;
      if (slot === 'backdrop') {
        setBackdropWebpKey(uploadMeta.storageKey);
        setBackdropPreviewUrl(localUrl);
      } else if (slot === 'arch_frame') {
        setArchFrameWebpKey(uploadMeta.storageKey);
        setArchFramePreviewUrl(localUrl);
      } else {
        setCrestWebpKey(uploadMeta.storageKey);
        setCrestPreviewUrl(localUrl);
      }
      setFeedback(
        slot === 'backdrop'
          ? 'Backdrop artwork uploaded — click Publish Theme Live to apply it to Guest & Host covers'
          : slot === 'arch_frame'
          ? 'Arch frame overlay uploaded — click Publish Theme Live to apply it to the 3-layer cover'
          : 'Monogram crest uploaded — click Publish Theme Live to save'
      );
    } catch (err: any) {
      setError(err?.message || 'Artwork upload failed.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const pendingHostReq =
    wedding.hostDesignRequest && wedding.hostDesignRequest.status === 'pending'
      ? wedding.hostDesignRequest
      : null;

  const activeThemeMeta = useMemo(
    () => WEDDING_THEME_CATALOG.find((t) => t.key === themeKey),
    [themeKey]
  );

  const dateRangeLabel = useMemo(() => {
    try {
      const s = new Date(wedding.startDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
      });
      const e = new Date(wedding.endDate).toLocaleDateString('en-IN', {
        day: 'numeric',
        month: 'short',
        year: 'numeric',
      });
      return `${s} – ${e}`;
    } catch {
      return 'Upcoming Celebration';
    }
  }, [wedding.startDate, wedding.endDate]);

  const handleToneChange = (nextPackKey: string) => {
    setTonePackKey(nextPackKey);
    const packFromDb = tonePacks.find((p) => p.packKey === nextPackKey);
    const rec = COMMUNITY_TONE_RECOMMENDATIONS[nextPackKey];
    const suggestedTheme = packFromDb?.recommendedThemeKey || rec?.themeKey;
    const suggestedCrest =
      packFromDb?.recommendedSacredCrest || packFromDb?.phrases?.blessingHeader || rec?.sacredCrest;
    if (suggestedTheme) setThemeKey(normalizeThemeKey(suggestedTheme));
    if (suggestedCrest !== undefined) setSacredCrest(suggestedCrest);
    setFeedback('Auto-suggested matching tradition theme and sacred crest — override freely below');
  };

  const handleDeclineHostRequest = async () => {
    setDecliningHostReq(true);
    setError(null);
    setFeedback(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/host-design-request/decline`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setFeedback('Declined family host theme request — keeping current planner theme live.');
      await onPublished();
    } catch (err: any) {
      setError(err?.message || 'Unable to decline host design request');
    } finally {
      setDecliningHostReq(false);
    }
  };

  const handlePublish = async (overridePayload?: {
    themePresetKey?: string;
    sacredCrest?: string;
    venueSetting?: WeddingVenueSetting;
    approveHostRequest?: boolean;
  }) => {
    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/theme-design`, {
        method: 'PATCH',
        body: JSON.stringify({
          themePresetKey: overridePayload?.themePresetKey || themeKey,
          inviteCardMode,
          tonePackKey,
          sacredCrest:
            overridePayload?.sacredCrest !== undefined ? overridePayload.sacredCrest : sacredCrest,
          venueCity: venueCity.trim() || wedding.venueCity,
          venueSetting: overridePayload?.venueSetting || venueSetting,
          customCrestUrl: customCrestUrl.trim(),
          customCoverBannerUrl: customCoverBannerUrl.trim(),
          backdropWebpKey: backdropWebpKey.trim(),
          archFrameWebpKey: archFrameWebpKey.trim(),
          crestWebpKey: crestWebpKey.trim(),
          customPaletteOverrides: activeOverrides,
          approveHostRequest: Boolean(overridePayload?.approveHostRequest),
        }),
      });
      setFeedback('Theme, sacred crest, and destination horizon published live to Guest and Host portals');
      await onPublished();
    } catch (err: any) {
      setError(err?.message || 'Failed to publish theme changes');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <SalonKpiStrip visible={showKpiWidgets} columns={4}>
        <SalonKpiCard
          label="Active Theme"
          value={activeThemeMeta?.name || themeKey}
          subtext={activeThemeMeta?.tradition || 'Custom atelier preset'}
          tone="teal"
        />
        <SalonKpiCard
          label="Library Themes"
          value={WEDDING_THEME_CATALOG.length + customDbThemes.length}
          subtext="Cultural invitation styles"
          tone="purple"
        />
        <SalonKpiCard
          label="Destination Horizon"
          value={venueCity || wedding.venueCity}
          subtext={VENUE_SETTING_OPTIONS.find((o) => o.key === venueSetting)?.label || venueSetting}
          tone="blue"
        />
        <SalonKpiCard
          label="Host Approval"
          value={
            pendingHostReq
              ? 'Change Requested'
              : hostESignApproved
              ? 'Confirmed'
              : 'Awaiting Host'
          }
          subtext={
            pendingHostReq
              ? `From ${pendingHostReq.requestedByName || 'Host'}`
              : hostESignApproved
              ? `Signed by ${hostESignApprovedBy}`
              : 'Host can confirm in Host Lounge'
          }
          tone={pendingHostReq ? 'amber' : hostESignApproved ? 'teal' : 'neutral'}
        />
      </SalonKpiStrip>

      <div className="flex-1 min-h-0 overflow-y-auto scrollbar-none space-y-3 pb-24 lg:pb-2">
        {pendingHostReq && (
          <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] dark:bg-amber-500/[0.11] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
            <div className="flex items-start gap-2.5">
              <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
              <div className="text-xs text-amber-950 dark:text-amber-200 space-y-0.5">
                <p className="font-semibold">
                  Host Design Request Pending Approval ({pendingHostReq.requestedByName || 'Family Host'})
                </p>
                <p className="text-amber-900/90 dark:text-amber-200/85">
                  Requested theme: <span className="font-semibold">{pendingHostReq.themeKey}</span> ·
                  Setting: <span className="font-semibold">{pendingHostReq.venueSetting}</span>
                  {pendingHostReq.sacredCrest ? ` · Crest: "${pendingHostReq.sacredCrest}"` : ''}
                  {pendingHostReq.note ? ` — "${pendingHostReq.note}"` : ''}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => {
                  if (pendingHostReq.themeKey) setThemeKey(normalizeThemeKey(pendingHostReq.themeKey));
                  if (pendingHostReq.sacredCrest !== undefined) setSacredCrest(pendingHostReq.sacredCrest);
                  if (pendingHostReq.venueSetting) setVenueSetting(pendingHostReq.venueSetting);
                }}
                className="h-8 px-3 rounded-xl border border-amber-400/70 dark:border-amber-500/35 bg-white dark:bg-white/10 text-xs font-semibold text-amber-950 dark:text-white cursor-pointer"
              >
                Load in Preview
              </button>
              <button
                type="button"
                data-wedding-mutating="true"
                disabled={saving || decliningHostReq}
                onClick={() => void handleDeclineHostRequest()}
                className="h-8 px-3 rounded-xl border border-rose-300/80 dark:border-rose-500/35 bg-white dark:bg-rose-950/30 text-rose-700 dark:text-rose-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                {decliningHostReq ? 'Declining' : 'Decline Request'}
              </button>
              <button
                type="button"
                data-wedding-mutating="true"
                disabled={saving || decliningHostReq}
                onClick={() =>
                  handlePublish({
                    themePresetKey: pendingHostReq.themeKey || themeKey,
                    sacredCrest: pendingHostReq.sacredCrest,
                    venueSetting: pendingHostReq.venueSetting || venueSetting,
                    approveHostRequest: true,
                  })
                }
                className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
              >
                Approve &amp; Publish
              </button>
            </div>
          </div>
        )}

        <div className="grid grid-cols-1 xl:grid-cols-[minmax(0,1fr)_340px] gap-3 items-start">
          <div className="space-y-3">
            {/* Religion / Community Tone Pack & Sacred Crest */}
            <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Religion, Community Tone &amp; Sacred Crest
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Selecting a tradition auto-suggests its matching Shaadi theme and crest
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Community / Religion Preset
                  </span>
                  <SalonSelect
                    value={tonePackKey}
                    onChange={(e) => handleToneChange(e.target.value)}
                    className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/82 dark:bg-[#17181b] px-3 text-base md:text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {(tonePacks.length > 0
                      ? tonePacks
                      : Object.keys(COMMUNITY_TONE_RECOMMENDATIONS).map((k) => ({
                          packKey: k,
                          name: k.replace(/^pack_/, '').replace(/_/g, ' '),
                        }))
                    ).map((pack: any) => (
                      <option key={pack.packKey} value={pack.packKey}>
                        {pack.name}
                      </option>
                    ))}
                  </SalonSelect>
                </label>

                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Sacred Header Crest / Emblem Text
                  </span>
                  <input
                    type="text"
                    value={sacredCrest}
                    onChange={(e) => setSacredCrest(e.target.value)}
                    placeholder="e.g. || Shree Ganeshay Namah || or leave blank"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              </div>
            </section>

            {/* Religion & Tradition Themes Grid */}
            <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
              <div className="flex items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Palette className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                    {WEDDING_THEME_CATALOG.length + customDbThemes.length} Craft-Engineered Shaadi Themes
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Guests download 0 KB of unused themes while ceremony colors shift across Haldi, Mehendi, Sangeet, and Pheras
                  </p>
                </div>
                <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                  {WEDDING_THEME_CATALOG.length + customDbThemes.length} themes
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-2.5">
                {WEDDING_THEME_CATALOG.map((item) => {
                  const skin = item.ceremonySkins.pre_wedding;
                  const selected = themeKey === item.key;
                  return (
                    <button
                      key={item.key}
                      type="button"
                      onClick={() => {
                        setThemeKey(item.key);
                        if (!sacredCrest.trim()) setSacredCrest(item.defaultSacredCrest);
                      }}
                      className={`text-left rounded-xl p-3 border transition cursor-pointer flex flex-col justify-between gap-2 ${
                        selected
                          ? 'border-teal-600 dark:border-teal-400 ring-1 ring-teal-500/25 bg-teal-50/40 dark:bg-teal-500/10'
                          : 'border-slate-200/85 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] hover:border-slate-300 dark:hover:border-white/15'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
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
                          </div>
                          {selected && (
                            <span className="w-5 h-5 rounded-full bg-teal-700 text-white flex items-center justify-center">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                          {item.name}
                        </p>
                        <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                          {item.tradition}
                        </p>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                        {item.subtitle}
                      </p>
                    </button>
                  );
                })}
                {customDbThemes.map((item: any) => {
                  const skin = item.ceremonySkins?.pre_wedding || {};
                  const selected = themeKey === item.presetKey;
                  return (
                    <button
                      key={item.presetKey}
                      type="button"
                      onClick={() => {
                        setThemeKey(item.presetKey);
                        if (item.defaultCrest) setSacredCrest(item.defaultCrest);
                      }}
                      className={`text-left rounded-xl p-3 border transition cursor-pointer flex flex-col justify-between gap-2 ${
                        selected
                          ? 'border-teal-600 dark:border-teal-400 ring-1 ring-teal-500/25 bg-teal-50/40 dark:bg-teal-500/10'
                          : 'border-slate-200/85 dark:border-white/[0.08] bg-white dark:bg-white/[0.03] hover:border-slate-300 dark:hover:border-white/15'
                      }`}
                    >
                      <div className="space-y-1.5">
                        <div className="flex items-center justify-between gap-2">
                          <div className="flex items-center gap-1">
                            <span className="w-4 h-4 rounded-full border border-black/15" style={{ backgroundColor: skin.background || '#fff' }} />
                            <span className="w-4 h-4 rounded-full border border-black/15" style={{ backgroundColor: skin.primary || '#111' }} />
                            <span className="w-4 h-4 rounded-full border border-black/15" style={{ backgroundColor: skin.accent || '#b45309' }} />
                          </div>
                          {selected && (
                            <span className="w-5 h-5 rounded-full bg-teal-700 text-white flex items-center justify-center">
                              <Check className="w-3 h-3" />
                            </span>
                          )}
                        </div>
                        <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                          {item.name}
                        </p>
                        <p className="text-[11px] font-medium text-teal-700 dark:text-teal-300">
                          {item.religionTag || 'Atelier Custom Theme'}
                        </p>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                        {item.description}
                      </p>
                    </button>
                  );
                })}
              </div>
            </section>

            {/* Invitation Card Format, Private R2 Artwork & WCAG Palette Overrides */}
            <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div>
                  <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                    Invitation Card Mode, Artwork &amp; Palette
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                    Use a 3-layer luxury theme card or upload a full-bleed custom designer invite (.webp, .png, .jpg)
                  </p>
                </div>
                <SalonSegmentedControl
                  layoutId="wedding-invite-card-mode"
                  ariaLabel="Invitation card mode"
                  value={inviteCardMode}
                  onChange={(v) => setInviteCardMode(v as 'layered_theme' | 'full_custom_designer')}
                  options={[
                    { value: 'layered_theme', label: 'Layered Theme Card' },
                    { value: 'full_custom_designer', label: 'Full Custom Designer Card' },
                  ]}
                />
              </div>

              <div className={`grid grid-cols-1 gap-3 ${inviteCardMode === 'layered_theme' ? 'sm:grid-cols-2 lg:grid-cols-3' : 'sm:grid-cols-2'}`}>
                {/* Direct R2 Upload 1: Backdrop or Full Custom Designer Card */}
                <div className="rounded-xl border border-slate-200/85 dark:border-white/10 bg-slate-50/80 dark:bg-[#17181b] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                      {inviteCardMode === 'full_custom_designer'
                        ? 'Custom Designer Invite Card'
                        : 'Layer 1 · Backdrop Artwork'}
                    </span>
                    {(backdropWebpKey || backdropPreviewUrl || customCoverBannerUrl) && (
                      <button
                        type="button"
                        data-wedding-mutating="true"
                        onClick={() => {
                          setBackdropWebpKey('');
                          setBackdropPreviewUrl('');
                          setCustomCoverBannerUrl('');
                        }}
                        className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    {inviteCardMode === 'full_custom_designer'
                      ? 'Full-bleed portrait invite image (.webp, .png, .jpg)'
                      : 'Subtle paper or palace texture behind the invite card'}
                  </p>
                  <input
                    ref={backdropFileRef}
                    type="file"
                    accept="image/webp,image/png,image/jpeg"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = '';
                      void handleUploadArtwork('backdrop', f);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-wedding-mutating="true"
                      disabled={uploadingSlot !== null}
                      onClick={() => backdropFileRef.current?.click()}
                      className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>
                        {uploadingSlot === 'backdrop'
                          ? 'Uploading'
                          : backdropWebpKey
                          ? 'Replace Image'
                          : 'Upload Artwork'}
                      </span>
                    </button>
                    {backdropWebpKey && (
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Private R2</span>
                      </span>
                    )}
                  </div>
                </div>

                {/* Direct R2 Upload 2: Optional Arch / Ornamental Frame Overlay (Layered Mode Only) */}
                {inviteCardMode === 'layered_theme' && (
                  <div className="rounded-xl border border-slate-200/85 dark:border-white/10 bg-slate-50/80 dark:bg-[#17181b] p-3 space-y-2">
                    <div className="flex items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                        Layer 2 · Arch Frame Overlay
                      </span>
                      {(archFrameWebpKey || archFramePreviewUrl) && (
                        <button
                          type="button"
                          data-wedding-mutating="true"
                          onClick={() => {
                            setArchFrameWebpKey('');
                            setArchFramePreviewUrl('');
                          }}
                          className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                        >
                          <Trash2 className="w-3 h-3" />
                          <span>Remove</span>
                        </button>
                      )}
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                      Transparent jharokha, floral arch, or border (.webp / .png)
                    </p>
                    <input
                      ref={archFrameFileRef}
                      type="file"
                      accept="image/webp,image/png"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        e.target.value = '';
                        void handleUploadArtwork('arch_frame', f);
                      }}
                    />
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        data-wedding-mutating="true"
                        disabled={uploadingSlot !== null}
                        onClick={() => archFrameFileRef.current?.click()}
                        className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                      >
                        <ImagePlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                        <span>
                          {uploadingSlot === 'arch_frame'
                            ? 'Uploading'
                            : archFrameWebpKey
                            ? 'Replace Frame'
                            : 'Upload Frame'}
                        </span>
                      </button>
                      {archFrameWebpKey && (
                        <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                          <span>Private R2</span>
                        </span>
                      )}
                    </div>
                  </div>
                )}

                {/* Direct R2 Upload 3: Couple Monogram Crest */}
                <div className="rounded-xl border border-slate-200/85 dark:border-white/10 bg-slate-50/80 dark:bg-[#17181b] p-3 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                      {inviteCardMode === 'layered_theme'
                        ? 'Layer 3 · Monogram Crest'
                        : 'Couple Monogram Crest'}
                    </span>
                    {(crestWebpKey || crestPreviewUrl || customCrestUrl) && (
                      <button
                        type="button"
                        data-wedding-mutating="true"
                        onClick={() => {
                          setCrestWebpKey('');
                          setCrestPreviewUrl('');
                          setCustomCrestUrl('');
                        }}
                        className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                        <span>Remove</span>
                      </button>
                    )}
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                    Transparent couple emblem or initials logo (.webp / .png)
                  </p>
                  <input
                    ref={crestFileRef}
                    type="file"
                    accept="image/webp,image/png,image/jpeg"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      e.target.value = '';
                      void handleUploadArtwork('crest', f);
                    }}
                  />
                  <div className="flex flex-wrap items-center gap-2">
                    <button
                      type="button"
                      data-wedding-mutating="true"
                      disabled={uploadingSlot !== null}
                      onClick={() => crestFileRef.current?.click()}
                      className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <ImagePlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span>
                        {uploadingSlot === 'crest'
                          ? 'Uploading'
                          : crestWebpKey
                          ? 'Replace Crest'
                          : 'Upload Crest'}
                      </span>
                    </button>
                    {crestWebpKey && (
                      <span className="text-[11px] font-medium text-emerald-700 dark:text-emerald-300 inline-flex items-center gap-1">
                        <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        <span>Private R2</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* Palette Hex Overrides + Live WCAG AA Elder Readability Indicator */}
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Optional Custom Palette Overrides
                  </span>
                  {contrastMetrics.ratio !== null && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${
                        contrastMetrics.passesAa
                          ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30'
                          : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-500/30'
                      }`}
                    >
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      <span>
                        {contrastMetrics.passesAa
                          ? `WCAG AA Readable (${contrastMetrics.ratio}:1)`
                          : `Low Contrast (${contrastMetrics.ratio}:1 — min 4.5:1)`}
                      </span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                      Primary Hex
                    </span>
                    <input
                      type="text"
                      value={overridePrimary}
                      onChange={(e) => setOverridePrimary(e.target.value)}
                      placeholder="e.g. #8B1E2B"
                      className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                      Accent Metallic
                    </span>
                    <input
                      type="text"
                      value={overrideAccent}
                      onChange={(e) => setOverrideAccent(e.target.value)}
                      placeholder="e.g. #C68B2C"
                      className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                      Background Hex
                    </span>
                    <input
                      type="text"
                      value={overrideBackground}
                      onChange={(e) => setOverrideBackground(e.target.value)}
                      placeholder="e.g. #FAF5EC"
                      className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
                    />
                  </label>
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                      Text Ink Hex
                    </span>
                    <input
                      type="text"
                      value={overrideInk}
                      onChange={(e) => setOverrideInk(e.target.value)}
                      placeholder="e.g. #1E1412"
                      className={`${WEDDING_SLATE_INPUT_CLASS} font-mono`}
                    />
                  </label>
                </div>
              </div>
            </section>

            {/* Know the Couple Story & Indian Family Tree Editor */}
            <PlannerCoupleStoryEditor
              wedding={wedding}
              onSaved={onPublished}
              onPreviewChange={setStoryPreviewDraft}
            />

            {/* Destination Place Settings */}
            <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
              <div>
                <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                  Destination City &amp; Place Horizon Setting
                </h3>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Displays a tailored destination city and venue setting stamp on every Guest and Host invitation cover
                </p>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Destination City
                  </span>
                  <input
                    type="text"
                    value={venueCity}
                    onChange={(e) => setVenueCity(e.target.value)}
                    placeholder="e.g. Udaipur, Goa, Jaipur, Rishikesh"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Venue Setting
                  </span>
                  <SalonSelect
                    value={venueSetting}
                    onChange={(e) => setVenueSetting(e.target.value as WeddingVenueSetting)}
                    className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/82 dark:bg-[#17181b] px-3 text-base md:text-xs font-medium text-slate-900 dark:text-white"
                  >
                    {VENUE_SETTING_OPTIONS.map((opt) => (
                      <option key={opt.key} value={opt.key}>
                        {opt.label} — {opt.subtitle}
                      </option>
                    ))}
                  </SalonSelect>
                </label>
              </div>

              {feedback && (
                <p className="text-xs font-medium text-emerald-900 dark:text-emerald-200 bg-emerald-50/90 dark:bg-emerald-950/35 border border-emerald-200/80 dark:border-emerald-500/25 rounded-xl px-3 py-2">
                  {feedback}
                </p>
              )}
              {error && (
                <p className="text-xs font-medium text-rose-800 dark:text-rose-200 bg-rose-50/90 dark:bg-rose-950/35 border border-rose-200/80 dark:border-rose-500/25 rounded-xl px-3 py-2">
                  {error}
                </p>
              )}

              <div className="flex flex-wrap items-center justify-end gap-2 pt-1">
                <button
                  type="button"
                  data-wedding-mutating="true"
                  disabled={saving}
                  onClick={(e) => {
                    if (contrastMetrics.ratio !== null && !contrastMetrics.passesAa) {
                      setLowContrastAnchorEl(e.currentTarget);
                      return;
                    }
                    void handlePublish();
                  }}
                  className="h-9 px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-2 disabled:opacity-60 cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{saving ? 'Publishing' : 'Publish Theme'}</span>
                </button>
              </div>
            </section>
          </div>

          <TahoeConfirmPopover
            open={Boolean(lowContrastAnchorEl)}
            anchorEl={lowContrastAnchorEl}
            title={`Low contrast ratio (${contrastMetrics.ratio ?? '—'}:1)`}
            description="Text contrast against the background is below WCAG AA (4.5:1) and may be difficult for elder guests to read. Publish anyway?"
            confirmLabel="Publish Anyway"
            tone="warning"
            isBusy={saving}
            onCancel={() => setLowContrastAnchorEl(null)}
            onConfirm={() => {
              setLowContrastAnchorEl(null);
              void handlePublish();
            }}
          />

          {/* Right Live Mobile Phone Preview Slate Panel */}
          <aside className="rounded-2xl bg-[#eef1f6]/95 dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 p-4 space-y-3 xl:sticky xl:top-0 xl:max-h-[calc(100vh-116px)] xl:overflow-y-auto scrollbar-none">
            <div className="space-y-0.5">
              <h4 className="text-xs font-semibold text-slate-900 dark:text-white">
                Guest Phone Preview
              </h4>
              <p className="text-[11px] text-slate-500 dark:text-zinc-400">
                Switch ceremony phases to verify automatic color transitions
              </p>
            </div>

            <div className="flex flex-wrap gap-1.5">
              <button
                type="button"
                onClick={() => setPreviewSeal((v) => !v)}
                className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                  previewSeal
                    ? 'bg-teal-700 text-white'
                    : 'bg-white/90 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                }`}
              >
                Wax Seal
              </button>
              {PREVIEW_PHASES.map((p) => (
                <button
                  key={p.key}
                  type="button"
                  onClick={() => {
                    setPreviewSeal(false);
                    setPreviewPhase(p.key);
                  }}
                  className={`px-2.5 py-1 rounded-lg text-[11px] font-semibold transition cursor-pointer ${
                    !previewSeal && previewPhase === p.key
                      ? 'bg-teal-700 text-white'
                      : 'bg-white/90 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <ThemeMobilePreviewFrame
              themeKey={themeKey}
              phase={previewPhase}
              partner1={wedding.coupleNames?.partner1 || 'Bride'}
              partner2={wedding.coupleNames?.partner2 || 'Groom'}
              venueCity={venueCity || wedding.venueCity || 'Udaipur'}
              venueSetting={venueSetting}
              sacredCrest={sacredCrest}
              dateRangeLabel={dateRangeLabel}
              inviteCardMode={inviteCardMode}
              backdropArtworkUrl={backdropPreviewUrl || customCoverBannerUrl.trim() || undefined}
              archFrameArtworkUrl={archFramePreviewUrl || undefined}
              customCrestUrl={crestPreviewUrl || customCrestUrl.trim() || undefined}
              customPaletteOverrides={activeOverrides}
              previewEnvelopeSeal={previewSeal}
              onBreakPreviewSeal={() => setPreviewSeal(false)}
              coupleStoryPreview={
                storyPreviewDraft
                  ? {
                      enabled: storyPreviewDraft.enabled,
                      headline: storyPreviewDraft.headline,
                      milestoneCount: storyPreviewDraft.milestones.length,
                      peopleCount: storyPreviewDraft.keyPeople.length,
                    }
                  : null
              }
            />
          </aside>
        </div>
      </div>
    </div>
  );
}
