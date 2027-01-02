'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  AlertCircle,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Copy,
  ExternalLink,
  Film,
  GripVertical,
  Heart,
  ImagePlus,
  Layers,
  LayoutTemplate,
  MapPin,
  MessageSquareText,
  RefreshCw,
  Save,
  ScrollText,
  Send,
  ShieldCheck,
  Sparkles,
  Trash2,
} from 'lucide-react';
import {
  CeremonyPhaseKey,
  COMMUNITY_TONE_RECOMMENDATIONS,
  computeHexContrastRatio,
  getThemeCatalogEntry,
  getThemeTokensForPhase,
  LEGACY_BUILTIN_THEME_KEYS,
  normalizeThemeKey,
  ROYAL_AANGAN_STORY_PALETTES,
  VENUE_SETTING_OPTIONS,
  WeddingVenueSetting,
} from '@/weds/lib/themeEngine';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { readWeddingFunctionGroupsClient } from '@/weds/lib/functionGroups';
import {
  reorderListItems,
  resolveFrontendSectionNotes,
  type FrontendSectionNoteConfig,
  type FrontendSectionNoteKey,
} from '@/weds/lib/rsvpFieldPolicy';
import { CANVA_STARTER_TEMPLATES, CANVA_UPLOAD_MICRO_GUIDE } from '@/weds/lib/canvaStarterTemplates';
import { ThemeMobilePreviewFrame } from '../themes/ThemeMobilePreviewFrame';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WEDDING_SLATE_INPUT_CLASS } from './WeddingFormControls';
import { WeddingNoticeToast } from './WeddingNoticeToast';
import previewGlassStyles from './WeddingPreviewCanvasGlass.module.css';
import {
  WeddingSectionScrollRail,
  type WeddingScrollRailSection,
} from './WeddingSectionScrollRail';
import { openWeddingPreviewTab } from '@/weds/lib/weddingLifecycle';
import {
  formatWeddingSideParentsLine,
  getWeddingParentSides,
} from '../shared/consumerHelpers';
import {
  InviteHeroVideoUploader,
  type InviteHeroVideoDraft,
} from './InviteHeroVideoUploader';
import {
  InviteHeroDeckUploader,
  type InviteHeroSlideDraft,
} from './InviteHeroDeckUploader';
import {
  InviteHeroOverridesPanel,
  type InviteHeroOverrideDraft,
} from './InviteHeroOverridesPanel';
import { InviteHeroMobilePreviewFrame } from './InviteHeroMobilePreviewFrame';
import {
  WeddingLiveSyncPill,
  type SharedPhoneStageSlots,
} from './WeddingSharedPhoneStage';
import {
  PlannerCoupleStoryDraft,
  PlannerCoupleStoryEditor,
} from './PlannerCoupleStoryEditor';
import {
  hydrateRoyalHaveliMediaDraft,
  PlannerRoyalHaveliStudioPanel,
  serializeRoyalHaveliMediaDraft,
  type RoyalHaveliMediaDraft,
} from './PlannerRoyalHaveliStudioPanel';
import {
  hydrateRoyalHaveliEtiquetteDraft,
  PlannerRoyalHaveliEtiquettePanel,
  type RoyalHaveliEtiquetteDraft,
} from './PlannerRoyalHaveliEtiquettePanel';
import {
  RoyalHaveliInteractivePreview,
  type PreviewCeremonyDraft,
  type RoyalHaveliEditorSectionId,
} from './RoyalHaveliInteractivePreview';

interface PlannerThemeDesignTabProps {
  wedding: any;
  ceremonies?: any[];
  themes?: any[];
  tonePacks: any[];
  isRefreshing?: boolean;
  headerWidgetSlot?: HTMLDivElement | null;
  rightPreviewSlot?: HTMLDivElement | null;
  sharedPhoneStage?: SharedPhoneStageSlots | null;
  isFullHeightRightSlot?: boolean;
  liveSyncEnabled?: boolean;
  onToggleLiveSync?: () => void;
  onRefresh?: () => Promise<void> | void;
  onPublished: () => Promise<void> | void;
}

const THEME_QUESTIONNAIRE_SECTIONS: WeddingScrollRailSection[] = [
  { id: 'theme-sec-format', indexLabel: '01', title: 'Invitation Format', shortLabel: 'Format', tier: 'major' },
  { id: 'theme-sec-overrides', indexLabel: '02', title: 'Function Group Overrides', shortLabel: 'Overrides' },
  { id: 'theme-sec-themes', indexLabel: '03', title: 'Starter Web Themes', shortLabel: 'Themes', tier: 'major' },
  { id: 'theme-sec-tone', indexLabel: '04', title: 'Tone & Sacred Crest', shortLabel: 'Crest' },
  { id: 'rh-editor-couple', indexLabel: '05', title: 'Couple & Families', shortLabel: 'Couple', tier: 'major' },
  { id: 'theme-sec-destination', indexLabel: '06', title: 'Destination & Venue', shortLabel: 'Venue' },
  { id: 'theme-sec-artwork', indexLabel: '07', title: 'Artwork & Palette', shortLabel: 'Palette', tier: 'major' },
  { id: 'rh-editor-story-copy', indexLabel: '08', title: 'Story & Shehnai Prelude', shortLabel: 'Prelude' },
  { id: 'theme-sec-couple-story', indexLabel: '09', title: 'Couple Story & Family Tree', shortLabel: 'Story', tier: 'major' },
  { id: 'rh-editor-ceremonies', indexLabel: '10', title: 'Ceremony Event Cards', shortLabel: 'Ceremonies', tier: 'major' },
  { id: 'rh-editor-studio', indexLabel: '11', title: 'Photos & Audio Studio', shortLabel: 'Media' },
  { id: 'rh-editor-etiquette', indexLabel: '12', title: 'Lineage & Etiquette', shortLabel: 'Lineage', tier: 'major' },
  { id: 'theme-sec-guest-notes', indexLabel: '13', title: 'Guest Note Boxes', shortLabel: 'Notes', tier: 'major' },
];

const THEME_SECTION_ID_SET = new Set(THEME_QUESTIONNAIRE_SECTIONS.map((s) => s.id));
const THEME_SECTION_SELECTOR = THEME_QUESTIONNAIRE_SECTIONS.map((s) => `#${s.id}`).join(',');
const DEFAULT_THEME_SECTION_ORDER = THEME_QUESTIONNAIRE_SECTIONS.map((s) => s.id);
const THEME_SECTION_META_MAP = Object.fromEntries(
  THEME_QUESTIONNAIRE_SECTIONS.map((s) => [s.id, s])
) as Record<string, WeddingScrollRailSection>;

function resolveThemeSectionOrder(raw: unknown): string[] {
  const seen = new Set<string>();
  const out: string[] = [];
  if (Array.isArray(raw)) {
    for (const item of raw) {
      const id = String(item || '').trim();
      if (THEME_SECTION_ID_SET.has(id) && !seen.has(id)) {
        seen.add(id);
        out.push(id);
      }
    }
  }
  for (const fallbackId of DEFAULT_THEME_SECTION_ORDER) {
    if (!seen.has(fallbackId)) {
      seen.add(fallbackId);
      out.push(fallbackId);
    }
  }
  return out;
}

function readStoredDesignSectionOrder(weddingId?: string): string[] {
  if (typeof window === 'undefined' || !weddingId) return [...DEFAULT_THEME_SECTION_ORDER];
  try {
    const raw = window.localStorage.getItem(`tharo:weds:design-section-order:${weddingId}`);
    if (!raw) return [...DEFAULT_THEME_SECTION_ORDER];
    return resolveThemeSectionOrder(JSON.parse(raw));
  } catch {
    return [...DEFAULT_THEME_SECTION_ORDER];
  }
}

const RH_EDITOR_SECTION_ID_SET = new Set<RoyalHaveliEditorSectionId>([
  'rh-editor-couple',
  'rh-editor-story-copy',
  'rh-editor-ceremonies',
  'rh-editor-studio',
  'rh-editor-audio',
  'rh-editor-etiquette',
]);

const PREVIEW_PHASES: Array<{ key: CeremonyPhaseKey; label: string }> = [
  { key: 'pre_wedding', label: 'Cover' },
  { key: 'haldi', label: 'Haldi' },
  { key: 'mehendi', label: 'Mehendi' },
  { key: 'sangeet', label: 'Sangeet' },
  { key: 'pheras', label: 'Pheras' },
  { key: 'reception', label: 'Reception' },
  { key: 'post_wedding', label: 'Closing' },
];

const STARTER_WEB_THEME_KEYS = ['royal_haveli', 'minimal_ivory'] as const;
const STARTER_WEB_THEME_SET = new Set<string>(STARTER_WEB_THEME_KEYS);

function resolvePlannerThemeKey(rawKey?: string | null): string {
  return normalizeThemeKey(rawKey || 'royal_haveli');
}

function hydrateHeroVideoDraft(raw: any): InviteHeroVideoDraft | null {
  if (!raw || !raw.storageKey) return null;
  return {
    storageKey: String(raw.storageKey),
    posterStorageKey: String(raw.posterStorageKey || ''),
    mimeType: 'video/mp4',
    sizeBytes: Number(raw.sizeBytes || 0),
    durationSec: typeof raw.durationSec === 'number' ? raw.durationSec : undefined,
    width: typeof raw.width === 'number' ? raw.width : undefined,
    height: typeof raw.height === 'number' ? raw.height : undefined,
    aspectRatio:
      raw.aspectRatio === '4:5' || raw.aspectRatio === '16:9' ? raw.aspectRatio : '9:16',
    hasAudio: raw.hasAudio !== false,
    deliveryMode: raw.deliveryMode === 'hls_r2' ? 'hls_r2' : 'progressive_mp4',
    posterPreviewUrl: raw.posterUrl ? String(raw.posterUrl) : undefined,
  };
}

function hydrateHeroSlidesDraft(rawSlides: any): InviteHeroSlideDraft[] {
  if (!Array.isArray(rawSlides)) return [];
  return rawSlides
    .filter((s: any) => s && s.storageKey)
    .map((s: any, idx: number) => ({
      id: String(s.id || `slide_${idx}`),
      order: Number(s.order ?? idx),
      storageKey: String(s.storageKey),
      mimeType: String(s.mimeType || 'image/webp'),
      width: typeof s.width === 'number' ? s.width : undefined,
      height: typeof s.height === 'number' ? s.height : undefined,
      sizeBytes: typeof s.sizeBytes === 'number' ? s.sizeBytes : undefined,
      scope:
        s.scope === 'cover' || s.scope === 'ceremony' || s.scope === 'closing'
          ? s.scope
          : 'all',
      ceremonyId: s.ceremonyId ? String(s.ceremonyId) : null,
      altText: s.altText ? String(s.altText) : undefined,
      previewUrl: s.url ? String(s.url) : undefined,
    }))
    .sort((a, b) => a.order - b.order);
}

function hydrateHeroOverridesDraft(rawOverrides: any): InviteHeroOverrideDraft[] {
  if (!Array.isArray(rawOverrides)) return [];
  return rawOverrides
    .filter((ov: any) => ov && ov.targetId)
    .map((ov: any, idx: number) => ({
      id: String(ov.id || `ov_${idx}`),
      targetType:
        ov.targetType === 'function_group' || ov.targetType === 'invite_tier'
          ? 'function_group'
          : 'guest_group',
      targetId: String(ov.targetId),
      priority: Number(ov.priority ?? idx + 1),
      heroMode: ov.heroMode === 'video' ? 'video' : 'image_carousel',
      video: hydrateHeroVideoDraft(ov.video),
      slides: hydrateHeroSlidesDraft(ov.slides),
    }));
}

function stripVideoDraft(v: InviteHeroVideoDraft | null) {
  if (!v || !v.storageKey) return null;
  return {
    storageKey: v.storageKey,
    posterStorageKey: v.posterStorageKey || '',
    mimeType: 'video/mp4' as const,
    sizeBytes: v.sizeBytes,
    ...(v.durationSec !== undefined ? { durationSec: v.durationSec } : {}),
    ...(v.width !== undefined ? { width: v.width } : {}),
    ...(v.height !== undefined ? { height: v.height } : {}),
    aspectRatio: v.aspectRatio,
    hasAudio: v.hasAudio,
    deliveryMode: v.deliveryMode || 'progressive_mp4',
  };
}

function stripSlidesDraft(slides: InviteHeroSlideDraft[]) {
  return slides.map((s, idx) => ({
    id: s.id,
    order: idx,
    storageKey: s.storageKey,
    mimeType: s.mimeType || 'image/webp',
    ...(s.width !== undefined ? { width: s.width } : {}),
    ...(s.height !== undefined ? { height: s.height } : {}),
    ...(s.sizeBytes !== undefined ? { sizeBytes: s.sizeBytes } : {}),
    scope: s.scope,
    ceremonyId: s.scope === 'ceremony' ? s.ceremonyId || null : null,
    ...(s.altText ? { altText: s.altText } : {}),
  }));
}

export function PlannerThemeDesignTab({
  wedding,
  ceremonies = [],
  themes = [],
  tonePacks,
  isRefreshing = false,
  headerWidgetSlot = null,
  rightPreviewSlot = null,
  sharedPhoneStage = null,
  isFullHeightRightSlot = false,
  liveSyncEnabled,
  onToggleLiveSync,
  onRefresh,
  onPublished,
}: PlannerThemeDesignTabProps) {
  const [localLiveSyncEnabled, setLocalLiveSyncEnabled] = useState<boolean>(true);
  const effectiveLiveSync = liveSyncEnabled ?? localLiveSyncEnabled;
  const handleToggleLiveSync = useCallback(() => {
    if (onToggleLiveSync) {
      onToggleLiveSync();
    } else {
      setLocalLiveSyncEnabled((prev) => !prev);
    }
  }, [onToggleLiveSync]);
  const [localRefreshing, setLocalRefreshing] = useState(false);
  const [previewSyncVersion, setPreviewSyncVersion] = useState(0);
  const splitGridRef = useRef<HTMLDivElement | null>(null);
  const questionnaireScrollRef = useRef<HTMLDivElement | null>(null);
  const jumpHighlightTimerRef = useRef<number | null>(null);
  const [jumpedSectionId, setJumpedSectionId] = useState<string | null>(null);
  const [isSplitDesktop, setIsSplitDesktop] = useState<boolean>(true);
  const useEmbeddedSharedStage = Boolean(isFullHeightRightSlot && sharedPhoneStage);
  const useFullHeightExternalSlot = Boolean(
    isFullHeightRightSlot && (sharedPhoneStage || rightPreviewSlot)
  );

  useEffect(() => {
    const el = splitGridRef.current;
    if (!el || typeof ResizeObserver === 'undefined') return;
    const updateSplit = () => {
      const w = el.getBoundingClientRect().width;
      if (w > 0) setIsSplitDesktop(w >= 740);
    };
    updateSplit();
    const obs = new ResizeObserver(updateSplit);
    obs.observe(el);
    return () => obs.disconnect();
  }, [useFullHeightExternalSlot]);

  useEffect(() => {
    return () => {
      if (jumpHighlightTimerRef.current && typeof window !== 'undefined') {
        window.clearTimeout(jumpHighlightTimerRef.current);
      }
    };
  }, []);
  const [inviteHeroMode, setInviteHeroMode] = useState<'video' | 'image_carousel' | 'web_theme'>(() => {
    if (wedding.inviteHeroMode === 'video' || wedding.inviteHeroMode === 'image_carousel' || wedding.inviteHeroMode === 'web_theme') {
      return wedding.inviteHeroMode;
    }
    if (wedding.inviteCardMode === 'full_custom_designer' && wedding.customInviteMedia?.status === 'published') {
      return wedding.customInviteMedia?.mediaType === 'video' ? 'video' : 'image_carousel';
    }
    return 'web_theme';
  });
  const [heroVideoDraft, setHeroVideoDraft] = useState<InviteHeroVideoDraft | null>(() =>
    hydrateHeroVideoDraft(wedding.inviteHeroVideo)
  );
  const [heroSlidesDraft, setHeroSlidesDraft] = useState<InviteHeroSlideDraft[]>(() =>
    hydrateHeroSlidesDraft(wedding.inviteHeroSlides)
  );
  const [heroOverridesDraft, setHeroOverridesDraft] = useState<InviteHeroOverrideDraft[]>(() =>
    hydrateHeroOverridesDraft(wedding.inviteHeroOverrides)
  );
  const [guestGroups, setGuestGroups] = useState<Array<{ _id: string; name: string }>>([]);
  const [copyStatus, setCopyStatus] = useState<'idle' | 'copied' | 'error'>('idle');
  const [publishingHostDraft, setPublishingHostDraft] = useState(false);

  const [tonePackKey, setTonePackKey] = useState<string>(wedding.tonePackKey || 'pack_marwari_roman');
  const [themeKey, setThemeKey] = useState<string>(() =>
    resolvePlannerThemeKey(wedding.themePresetKey)
  );
  const [partner1, setPartner1] = useState<string>(wedding.coupleNames?.partner1 || '');
  const [partner2, setPartner2] = useState<string>(wedding.coupleNames?.partner2 || '');
  const [brideFather, setBrideFather] = useState<string>(
    () => getWeddingParentSides(wedding).brideFather
  );
  const [brideMother, setBrideMother] = useState<string>(
    () => getWeddingParentSides(wedding).brideMother
  );
  const [groomFather, setGroomFather] = useState<string>(
    () => getWeddingParentSides(wedding).groomFather
  );
  const [groomMother, setGroomMother] = useState<string>(
    () => getWeddingParentSides(wedding).groomMother
  );
  const [etiquetteDraft, setEtiquetteDraft] = useState<RoyalHaveliEtiquetteDraft>(() =>
    hydrateRoyalHaveliEtiquetteDraft(wedding)
  );
  const [sectionNotesDraft, setSectionNotesDraft] = useState<
    Record<FrontendSectionNoteKey, FrontendSectionNoteConfig>
  >(() => resolveFrontendSectionNotes(wedding?.rsvpConfig));
  useEffect(() => {
    setSectionNotesDraft(resolveFrontendSectionNotes(wedding?.rsvpConfig));
  }, [wedding?._id, wedding?.rsvpConfig?.sectionNotes, wedding?.rsvpConfig?.askFoodAllergies]);

  // Planner workspace convenience only (saved per browser; never affects live guest preview).
  const [designSectionOrder, setDesignSectionOrder] = useState<string[]>(() =>
    readStoredDesignSectionOrder(String(wedding?._id || ''))
  );
  const designSectionOrderRef = useRef<string[]>(designSectionOrder);
  designSectionOrderRef.current = designSectionOrder;
  const pendingFollowIdRef = useRef<string | null>(null);
  const [draggingSectionIdx, setDraggingSectionIdx] = useState<number | null>(null);
  const [dragOverSectionIdx, setDragOverSectionIdx] = useState<number | null>(null);
  const [collapsedSections, setCollapsedSections] = useState<Record<string, boolean>>(() => ({
    'theme-sec-overrides': !Array.isArray(wedding?.inviteHeroOverrides) || wedding.inviteHeroOverrides.length === 0,
    'theme-sec-couple-story': !Boolean(wedding?.coupleStory?.enabled),
    'rh-editor-studio': Boolean(
      wedding?.themePresetKey &&
        wedding.themePresetKey !== 'royal_haveli' &&
        wedding.themePresetKey !== 'royal_aangan_story'
    ),
  }));

  useEffect(() => {
    const wid = String(wedding?._id || '');
    setDesignSectionOrder(readStoredDesignSectionOrder(wid));
    setCollapsedSections({
      'theme-sec-overrides': !Array.isArray(wedding?.inviteHeroOverrides) || wedding.inviteHeroOverrides.length === 0,
      'theme-sec-couple-story': !Boolean(wedding?.coupleStory?.enabled),
      'rh-editor-studio': Boolean(
        wedding?.themePresetKey &&
          wedding.themePresetKey !== 'royal_haveli' &&
          wedding.themePresetKey !== 'royal_aangan_story'
      ),
    });
  }, [wedding?._id]);

  useEffect(() => {
    const targetId = pendingFollowIdRef.current;
    if (!targetId) return;
    pendingFollowIdRef.current = null;
    pulseSectionHighlight(targetId);
    if (typeof window === 'undefined') return;
    const rafId = window.requestAnimationFrame(() => {
      const container = questionnaireScrollRef.current;
      const el = document.getElementById(targetId);
      if (!container || !el) return;
      const maxScroll = Math.max(0, container.scrollHeight - container.clientHeight);
      if (maxScroll <= 0) return;
      const cRect = container.getBoundingClientRect();
      const eRect = el.getBoundingClientRect();
      if (eRect.top >= cRect.top + 4 && eRect.top <= cRect.bottom - 56) return;
      const nextTop = Math.min(
        maxScroll,
        Math.max(0, eRect.top - cRect.top + container.scrollTop - 10)
      );
      const reduced = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
      container.scrollTo({ top: nextTop, behavior: reduced ? 'auto' : 'smooth' });
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [designSectionOrder]);

  const toggleSectionCollapsed = useCallback((secId: string) => {
    setCollapsedSections((prev) => ({ ...prev, [secId]: !prev[secId] }));
  }, []);

  const moveDesignSection = useCallback(
    (fromIdx: number, toIdx: number) => {
      const cur = resolveThemeSectionOrder(designSectionOrderRef.current);
      if (
        fromIdx === toIdx ||
        fromIdx < 0 ||
        toIdx < 0 ||
        fromIdx >= cur.length ||
        toIdx >= cur.length
      ) {
        return;
      }
      const movedId = cur[fromIdx];
      const next = reorderListItems(cur, fromIdx, toIdx);
      designSectionOrderRef.current = next;
      pendingFollowIdRef.current = movedId;
      setDesignSectionOrder(next);
      if (typeof window !== 'undefined' && wedding?._id) {
        try {
          window.localStorage.setItem(
            `tharo:weds:design-section-order:${String(wedding._id)}`,
            JSON.stringify(next)
          );
        } catch {
          // ignore storage quota / private mode
        }
      }
    },
    [wedding?._id]
  );

  const areAllDesignSectionsCollapsed = useMemo(
    () => designSectionOrder.every((id) => Boolean(collapsedSections[id])),
    [designSectionOrder, collapsedSections]
  );
  const [ceremoniesDraft, setCeremoniesDraft] = useState<PreviewCeremonyDraft[]>(() =>
    (ceremonies || []).map((c: any) => ({
      _id: String(c._id),
      title: String(c.title || ''),
      phaseKey: c.phaseKey,
      startTime: c.startTime,
      endTime: c.endTime,
      venueName: String(c.venueName || ''),
      fullAddress: String(c.fullAddress || ''),
      dressCode: String(c.dressCode || ''),
      programNotes: String(c.programNotes || ''),
      poeticSubtitle: String(c.poeticSubtitle || ''),
      layoutStyle: c.layoutStyle === 'silk_scroll' ? 'silk_scroll' : 'arch',
      subRituals: Array.isArray(c.subRituals) ? c.subRituals : [],
      mediaUrls: Array.isArray(c.mediaUrls) ? c.mediaUrls : [],
    }))
  );
  const [selectedCeremonyId, setSelectedCeremonyId] = useState<string>(() =>
    ceremonies[0]?._id ? String(ceremonies[0]._id) : ''
  );
  const [dirtyCeremonyIds, setDirtyCeremonyIds] = useState<Record<string, boolean>>({});
  const [savingCeremonyId, setSavingCeremonyId] = useState<string | null>(null);
  const [activeEditorSection, setActiveEditorSection] =
    useState<RoyalHaveliEditorSectionId | null>(null);
  const [previewScrollRequest, setPreviewScrollRequest] = useState<{
    sectionId: string;
    ceremonyId?: string;
    seq: number;
  } | null>(null);
  const lastManualSyncRef = useRef<{ key: string; at: number }>({ key: '', at: 0 });

  useEffect(() => {
    if (!effectiveLiveSync) {
      setPreviewScrollRequest(null);
    }
  }, [effectiveLiveSync]);

  const emitManualPreviewScroll = (sectionId: string, ceremonyId?: string) => {
    if (!effectiveLiveSync) return;
    const key = ceremonyId ? `${sectionId}:${ceremonyId}` : sectionId;
    const now = Date.now();
    if (lastManualSyncRef.current.key === key && now - lastManualSyncRef.current.at < 140) {
      return;
    }
    lastManualSyncRef.current = { key, at: now };
    if (RH_EDITOR_SECTION_ID_SET.has(sectionId as RoyalHaveliEditorSectionId)) {
      setActiveEditorSection(sectionId as RoyalHaveliEditorSectionId);
    }
    setPreviewScrollRequest((prev) => ({
      sectionId,
      ...(ceremonyId ? { ceremonyId } : {}),
      seq: (prev?.seq || 0) + 1,
    }));
  };
  const [studioForceOpenKey, setStudioForceOpenKey] = useState(0);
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
  const [overrideSurface, setOverrideSurface] = useState<string>(
    wedding.customPaletteOverrides?.surface || ''
  );
  const [overrideInk, setOverrideInk] = useState<string>(
    wedding.customPaletteOverrides?.ink || ''
  );
  const [overrideMutedInk, setOverrideMutedInk] = useState<string>(
    wedding.customPaletteOverrides?.mutedInk || ''
  );
  const [previewPhase, setPreviewPhase] = useState<CeremonyPhaseKey>('pre_wedding');
  const [previewSeal, setPreviewSeal] = useState<boolean>(false);
  const [saving, setSaving] = useState(false);
  const [decliningHostReq, setDecliningHostReq] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [storyPreviewDraft, setStoryPreviewDraft] = useState<PlannerCoupleStoryDraft | null>(
    wedding?.coupleStory || null
  );
  const [royalHaveliMediaDraft, setRoyalHaveliMediaDraft] = useState<RoyalHaveliMediaDraft>(() =>
    hydrateRoyalHaveliMediaDraft(wedding)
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
    setInviteHeroMode(() => {
      if (wedding.inviteHeroMode === 'video' || wedding.inviteHeroMode === 'image_carousel' || wedding.inviteHeroMode === 'web_theme') {
        return wedding.inviteHeroMode;
      }
      if (wedding.inviteCardMode === 'full_custom_designer' && wedding.customInviteMedia?.status === 'published') {
        return wedding.customInviteMedia?.mediaType === 'video' ? 'video' : 'image_carousel';
      }
      return 'web_theme';
    });
    setHeroVideoDraft(hydrateHeroVideoDraft(wedding.inviteHeroVideo));
    setHeroSlidesDraft(hydrateHeroSlidesDraft(wedding.inviteHeroSlides));
    setHeroOverridesDraft(hydrateHeroOverridesDraft(wedding.inviteHeroOverrides));
    setTonePackKey(wedding.tonePackKey || 'pack_marwari_roman');
    setThemeKey(resolvePlannerThemeKey(wedding.themePresetKey));
    setPartner1(wedding.coupleNames?.partner1 || '');
    setPartner2(wedding.coupleNames?.partner2 || '');
    const parentSides = getWeddingParentSides(wedding);
    setBrideFather(parentSides.brideFather);
    setBrideMother(parentSides.brideMother);
    setGroomFather(parentSides.groomFather);
    setGroomMother(parentSides.groomMother);
    setEtiquetteDraft(hydrateRoyalHaveliEtiquetteDraft(wedding));
    setRoyalHaveliMediaDraft(hydrateRoyalHaveliMediaDraft(wedding));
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
    setOverrideSurface(wedding.customPaletteOverrides?.surface || '');
    setOverrideInk(wedding.customPaletteOverrides?.ink || '');
    setOverrideMutedInk(wedding.customPaletteOverrides?.mutedInk || '');
    setFeedback(null);
    setError(null);
    // Reset drafts strictly when switching weddings so unrelated saves never wipe unsaved edits
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wedding?._id]);

  useEffect(() => {
    if (!wedding?._id) {
      setGuestGroups([]);
      return;
    }
    let cancelled = false;
    weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/groups`)
      .then((res) => {
        if (!cancelled && Array.isArray(res?.groups)) {
          setGuestGroups(res.groups.map((g: any) => ({ _id: String(g._id), name: String(g.name || 'Group') })));
        }
      })
      .catch(() => {
        if (!cancelled) setGuestGroups([]);
      });
    return () => {
      cancelled = true;
    };
  }, [wedding?._id]);

  const starterThemes = useMemo(
    () => STARTER_WEB_THEME_KEYS.map((k) => getThemeCatalogEntry(k)),
    []
  );
  const savedLegacyThemeKey = useMemo(() => {
    const k = normalizeThemeKey(wedding?.themePresetKey || 'royal_haveli');
    return STARTER_WEB_THEME_SET.has(k) ? null : k;
  }, [wedding?.themePresetKey]);
  const savedLegacyThemeMeta = useMemo(
    () => (savedLegacyThemeKey ? getThemeCatalogEntry(savedLegacyThemeKey) : null),
    [savedLegacyThemeKey]
  );

  const functionGroupsList = useMemo(
    () =>
      readWeddingFunctionGroupsClient(wedding).map((t) => ({
        groupId: t.groupId,
        label: t.label,
      })),
    [wedding]
  );

  const publicInviteUrl = useMemo(() => {
    if (!wedding?.subdomainSlug) return '';
    if (typeof window === 'undefined') return `/weds/${wedding.subdomainSlug}`;
    return `${window.location.origin}/weds/${encodeURIComponent(wedding.subdomainSlug)}`;
  }, [wedding?.subdomainSlug]);

  const handleCopyPublicInviteLink = async () => {
    if (!publicInviteUrl) return;
    try {
      await navigator.clipboard.writeText(publicInviteUrl);
      setCopyStatus('copied');
      window.setTimeout(() => setCopyStatus('idle'), 2200);
    } catch {
      setCopyStatus('error');
      window.setTimeout(() => setCopyStatus('idle'), 2800);
    }
  };

  const handlePublishHostDraft = async () => {
    setPublishingHostDraft(true);
    setError(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/invite-media/publish`,
        { method: 'POST', body: JSON.stringify({}) }
      );
      setFeedback('Published the Family Host custom invite draft live.');
      await onPublished();
    } catch (err: any) {
      setError(err?.message || 'Unable to publish host invite draft.');
    } finally {
      setPublishingHostDraft(false);
    }
  };

  useEffect(() => {
    const mapped: PreviewCeremonyDraft[] = (ceremonies || []).map((c: any) => ({
      _id: String(c._id),
      title: String(c.title || ''),
      phaseKey: c.phaseKey,
      startTime: c.startTime,
      endTime: c.endTime,
      venueName: String(c.venueName || ''),
      fullAddress: String(c.fullAddress || ''),
      dressCode: String(c.dressCode || ''),
      programNotes: String(c.programNotes || ''),
      poeticSubtitle: String(c.poeticSubtitle || ''),
      layoutStyle: c.layoutStyle === 'silk_scroll' ? 'silk_scroll' : 'arch',
      subRituals: Array.isArray(c.subRituals) ? c.subRituals : [],
      mediaUrls: Array.isArray(c.mediaUrls) ? c.mediaUrls : [],
    }));
    setCeremoniesDraft(mapped);
    setDirtyCeremonyIds({});
    setSelectedCeremonyId((prev) =>
      prev && mapped.some((c) => c._id === prev) ? prev : mapped[0]?._id || ''
    );
  }, [wedding?._id, ceremonies]);

  const customDbThemes = useMemo(() => {
    const builtInKeys = new Set<string>([
      ...STARTER_WEB_THEME_KEYS,
      ...LEGACY_BUILTIN_THEME_KEYS,
    ]);
    return themes.filter((t: any) => t?.presetKey && !builtInKeys.has(String(t.presetKey).toLowerCase()));
  }, [themes]);

  const activeOverrides = useMemo(() => {
    const out: Record<string, string> = {};
    if (/^#[0-9a-fA-F]{3,8}$/.test(overridePrimary.trim())) out.primary = overridePrimary.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(overrideAccent.trim())) out.accent = overrideAccent.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(overrideBackground.trim())) out.background = overrideBackground.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(overrideSurface.trim())) out.surface = overrideSurface.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(overrideInk.trim())) out.ink = overrideInk.trim();
    if (/^#[0-9a-fA-F]{3,8}$/.test(overrideMutedInk.trim())) out.mutedInk = overrideMutedInk.trim();
    return Object.keys(out).length > 0 ? out : null;
  }, [overridePrimary, overrideAccent, overrideBackground, overrideSurface, overrideInk, overrideMutedInk]);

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

  const activeThemeMeta = useMemo(() => getThemeCatalogEntry(themeKey), [themeKey]);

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
    if (suggestedTheme) setThemeKey(resolvePlannerThemeKey(suggestedTheme));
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

  const selectedCeremony = useMemo(
    () =>
      ceremoniesDraft.find((c) => c._id === selectedCeremonyId) || ceremoniesDraft[0] || null,
    [ceremoniesDraft, selectedCeremonyId]
  );

  const updateSelectedCeremonyField = (patch: Partial<PreviewCeremonyDraft>) => {
    if (!selectedCeremony) return;
    const id = selectedCeremony._id;
    setCeremoniesDraft((prev) =>
      prev.map((c) => (c._id === id ? { ...c, ...patch } : c))
    );
    setDirtyCeremonyIds((prev) => ({ ...prev, [id]: true }));
  };

  const handleSaveCeremony = async (cer: PreviewCeremonyDraft) => {
    setSavingCeremonyId(cer._id);
    setError(null);
    try {
      await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/${encodeURIComponent(cer._id)}`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            title: cer.title.trim() || cer.title,
            poeticSubtitle: cer.poeticSubtitle || '',
            venueName: cer.venueName || '',
            fullAddress: cer.fullAddress || '',
            dressCode: cer.dressCode || '',
            programNotes: cer.programNotes || '',
            layoutStyle: cer.layoutStyle || 'arch',
          }),
        }
      );
      setDirtyCeremonyIds((prev) => {
        const next = { ...prev };
        delete next[cer._id];
        return next;
      });
      setFeedback(`Updated "${cer.title}" live on the invitation!`);
      await onPublished();
    } catch (err: any) {
      setError(err?.message || 'Unable to update ceremony details');
    } finally {
      setSavingCeremonyId(null);
    }
  };

  const pulseSectionHighlight = (sectionId: string) => {
    setJumpedSectionId(sectionId);
    if (typeof window !== 'undefined') {
      if (jumpHighlightTimerRef.current) window.clearTimeout(jumpHighlightTimerRef.current);
      jumpHighlightTimerRef.current = window.setTimeout(() => {
        setJumpedSectionId((prev) => (prev === sectionId ? null : prev));
      }, 1400);
    }
  };

  const handleSelectPreviewSection = (
    sectionId: RoyalHaveliEditorSectionId,
    ceremonyId?: string
  ) => {
    if (!effectiveLiveSync) return;
    setActiveEditorSection(sectionId);
    setCollapsedSections((prev) => (prev[sectionId] ? { ...prev, [sectionId]: false } : prev));
    pulseSectionHighlight(sectionId);
    if (ceremonyId) setSelectedCeremonyId(ceremonyId);
    if (sectionId === 'rh-editor-studio' || sectionId === 'rh-editor-audio') {
      setStudioForceOpenKey((k) => k + 1);
    }
    window.setTimeout(() => {
      const target = document.getElementById(sectionId);
      const container = questionnaireScrollRef.current;
      if (target && container && container.scrollHeight > container.clientHeight + 8) {
        const elRect = target.getBoundingClientRect();
        const cRect = container.getBoundingClientRect();
        const targetTop = Math.max(0, elRect.top - cRect.top + container.scrollTop - 8);
        container.scrollTo({ top: targetTop, behavior: 'smooth' });
      } else {
        target?.scrollIntoView({ behavior: 'smooth', block: 'center' });
      }
    }, 60);
  };

  const highlightSection = (sectionId: string) =>
    activeEditorSection === sectionId || jumpedSectionId === sectionId
      ? '!border-zinc-950/55 dark:!border-white/56 bg-white dark:bg-[#202227] shadow-[inset_0_0_0_0.25px_rgba(9,9,11,0.2),0_8px_20px_-10px_rgba(9,9,11,0.16)] dark:shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.22),0_10px_24px_-12px_rgba(0,0,0,0.65)]'
      : '';

  const handlePublish = async (overridePayload?: {
    themePresetKey?: string;
    sacredCrest?: string;
    venueSetting?: WeddingVenueSetting;
    approveHostRequest?: boolean;
  }) => {
    if (
      inviteHeroMode === 'web_theme' &&
      contrastMetrics.ratio !== null &&
      !contrastMetrics.passesAa
    ) {
      setError(
        `Text contrast is too low (${contrastMetrics.ratio}:1). Adjust Background or Text Ink to at least 4.5:1 before publishing.`
      );
      return;
    }

    setSaving(true);
    setError(null);
    setFeedback(null);
    try {
      const dirtyIds = Object.keys(dirtyCeremonyIds).filter((id) => dirtyCeremonyIds[id]);
      if (dirtyIds.length > 0) {
        await Promise.all(
          dirtyIds.map((id) => {
            const cer = ceremoniesDraft.find((c) => c._id === id);
            if (!cer) return Promise.resolve();
            return weddingApiFetch(
              `/planner/weddings/${encodeURIComponent(wedding._id)}/ceremonies/${encodeURIComponent(id)}`,
              {
                method: 'PATCH',
                body: JSON.stringify({
                  title: cer.title.trim() || cer.title,
                  poeticSubtitle: cer.poeticSubtitle || '',
                  venueName: cer.venueName || '',
                  fullAddress: cer.fullAddress || '',
                  dressCode: cer.dressCode || '',
                  programNotes: cer.programNotes || '',
                  layoutStyle: cer.layoutStyle || 'arch',
                }),
              }
            );
          })
        );
      }

      const savedParents = getWeddingParentSides(wedding);
      const coupleChanged =
        partner1.trim() !== String(wedding.coupleNames?.partner1 || '').trim() ||
        partner2.trim() !== String(wedding.coupleNames?.partner2 || '').trim() ||
        brideFather.trim() !== savedParents.brideFather ||
        brideMother.trim() !== savedParents.brideMother ||
        groomFather.trim() !== savedParents.groomFather ||
        groomMother.trim() !== savedParents.groomMother;

      if (coupleChanged) {
        await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}`, {
          method: 'PATCH',
          body: JSON.stringify({
            ...(partner1.trim() ? { partner1: partner1.trim() } : {}),
            ...(partner2.trim() ? { partner2: partner2.trim() } : {}),
            parentsNames: {
              brideFather: brideFather.trim(),
              brideMother: brideMother.trim(),
              groomFather: groomFather.trim(),
              groomMother: groomMother.trim(),
              ...(!brideFather.trim() && !brideMother.trim() && wedding.parentsNames?.brideParents
                ? { brideParents: wedding.parentsNames.brideParents }
                : {}),
              ...(!groomFather.trim() && !groomMother.trim() && wedding.parentsNames?.groomParents
                ? { groomParents: wedding.parentsNames.groomParents }
                : {}),
            },
          }),
        });
      }

      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/invite-hero`, {
        method: 'PATCH',
        body: JSON.stringify({
          inviteHeroMode,
          inviteHeroVideo: stripVideoDraft(heroVideoDraft),
          inviteHeroSlides: stripSlidesDraft(heroSlidesDraft),
          inviteHeroOverrides: heroOverridesDraft
            .filter((ov) => Boolean(ov.targetId))
            .map((ov, idx) => ({
              id: ov.id,
              targetType: ov.targetType === 'invite_tier' ? 'function_group' : ov.targetType,
              targetId: ov.targetId,
              priority: ov.priority || idx + 1,
              heroMode: ov.heroMode,
              video: ov.heroMode === 'video' ? stripVideoDraft(ov.video) : null,
              slides: ov.heroMode === 'image_carousel' ? stripSlidesDraft(ov.slides) : [],
            })),
        }),
      });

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
          royalHaveliMedia: serializeRoyalHaveliMediaDraft(royalHaveliMediaDraft),
          royalHaveliEtiquette: etiquetteDraft,
          sectionNotes: sectionNotesDraft,
          customPaletteOverrides: activeOverrides,
          approveHostRequest: Boolean(overridePayload?.approveHostRequest),
        }),
      });
      setDirtyCeremonyIds({});
      setFeedback('Invite format, design, story copy, and event cards published live.');
      await onPublished();
    } catch (err: any) {
      setError(err?.message || 'Failed to publish theme changes');
    } finally {
      setSaving(false);
    }
  };

  const previewCeremonies = useMemo(() => {
    const privacyById = new Map<string, boolean>();
    for (const raw of ceremonies || []) {
      if (raw?._id) privacyById.set(String(raw._id), Boolean(raw.isPrivate));
    }
    return ceremoniesDraft.map((c) => ({
      ...c,
      isPrivate: privacyById.get(String(c._id)) ?? false,
    }));
  }, [ceremonies, ceremoniesDraft]);

  const previewWeddingWithNotes = useMemo(
    () => ({
      ...wedding,
      rsvpConfig: {
        ...(wedding?.rsvpConfig || {}),
        askFoodAllergies: sectionNotesDraft.meals.enabled,
        sectionNotes: sectionNotesDraft,
      },
    }),
    [wedding, sectionNotesDraft]
  );

  const renderPreviewFrame = () => (
    <InviteHeroMobilePreviewFrame
      weddingId={String(wedding._id)}
      draftHeroMode={inviteHeroMode}
      draftVideo={heroVideoDraft}
      draftSlides={heroSlidesDraft}
      guestGroups={guestGroups}
      functionGroups={functionGroupsList}
      wedding={previewWeddingWithNotes}
      ceremonies={previewCeremonies}
      coupleLabel={`${partner1 || wedding.coupleNames?.partner1 || 'Bride'} & ${partner2 || wedding.coupleNames?.partner2 || 'Groom'
        }`}
      dateRangeLabel={dateRangeLabel}
      venueCity={venueCity || wedding.venueCity || 'Udaipur'}
      sacredCrest={sacredCrest}
      greetingLine={etiquetteDraft.regionalGreeting}
      fitToContainer={useFullHeightExternalSlot || isSplitDesktop}
      maxScale={useFullHeightExternalSlot ? 1.18 : 1.04}
      sharedStage={useEmbeddedSharedStage ? sharedPhoneStage : null}
      syncVersion={previewSyncVersion}
      onPreviewAsGuest={
        wedding?.subdomainSlug
          ? () =>
            void openWeddingPreviewTab(
              wedding,
              typeof window !== 'undefined' ? window.location.host : '',
              'guest'
            )
          : undefined
      }
      webThemeChrome={{
        statusTone: 'dark',
        statusBarClassName: '',
        screenClassName: 'h-[600px] bg-[#FAF6EE] text-[#2E1402]',
      }}
      inlineHeaderTitle={
        <WeddingLiveSyncPill
          enabled={effectiveLiveSync}
          onToggle={handleToggleLiveSync}
        />
      }
      renderWebThemePreview={() =>
        normalizeThemeKey(themeKey) === 'royal_haveli' ||
          normalizeThemeKey(themeKey) === 'royal_aangan_story' ? (
          <RoyalHaveliInteractivePreview
            partner1={partner1 || wedding.coupleNames?.partner1 || 'Ananya'}
            partner2={partner2 || wedding.coupleNames?.partner2 || 'Kabir'}
            brideParents={formatWeddingSideParentsLine(
              brideFather,
              brideMother,
              wedding.parentsNames?.brideParents
            )}
            groomParents={formatWeddingSideParentsLine(
              groomFather,
              groomMother,
              wedding.parentsNames?.groomParents
            )}
            brideFather={brideFather}
            brideMother={brideMother}
            groomFather={groomFather}
            groomMother={groomMother}
            sacredCrest={sacredCrest}
            venueCity={venueCity || wedding.venueCity || 'Udaipur'}
            dateRangeLabel={dateRangeLabel}
            etiquette={etiquetteDraft}
            mediaDraft={royalHaveliMediaDraft}
            storyDraft={storyPreviewDraft}
            ceremonies={ceremoniesDraft}
            selectedCeremonyId={selectedCeremony?._id}
            activeSection={effectiveLiveSync ? activeEditorSection : null}
            scrollRequest={effectiveLiveSync ? previewScrollRequest : null}
            embedded={useEmbeddedSharedStage}
            onSelectSection={handleSelectPreviewSection}
          />
        ) : (
          <div className={useEmbeddedSharedStage ? 'flex-1 min-h-0 flex flex-col px-1.5 pt-1' : ''}>
            <div className="flex flex-nowrap items-center gap-1 overflow-x-auto scrollbar-none pb-0.5 mb-1.5 shrink-0">
              <button
                type="button"
                onClick={() => setPreviewSeal((v) => !v)}
                className={`tahoe-touch-target relative px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${previewSeal
                  ? 'bg-teal-700 text-white'
                  : 'bg-white/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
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
                  className={`tahoe-touch-target relative px-2 py-0.5 rounded-md text-[10px] font-semibold transition cursor-pointer whitespace-nowrap shrink-0 ${!previewSeal && previewPhase === p.key
                    ? 'bg-teal-700 text-white'
                    : 'bg-white/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                >
                  {p.label}
                </button>
              ))}
            </div>

            <ThemeMobilePreviewFrame
              themeKey={themeKey}
              phase={previewPhase}
              partner1={partner1 || wedding.coupleNames?.partner1 || 'Bride'}
              partner2={partner2 || wedding.coupleNames?.partner2 || 'Groom'}
              venueCity={venueCity || wedding.venueCity || 'Udaipur'}
              venueSetting={venueSetting}
              sacredCrest={sacredCrest}
              dateRangeLabel={dateRangeLabel}
              inviteCardMode={inviteCardMode}
              embedded={useEmbeddedSharedStage}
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
          </div>
        )
      }
    />
  );

  const renderPreviewPanel = () => (
    <aside
      data-testid="theme-live-preview-pane"
      className={`${previewGlassStyles.previewCanvasGlass} ${useFullHeightExternalSlot || isSplitDesktop
        ? 'min-w-0 h-full min-h-0 flex flex-col rounded-2xl p-2.5 sm:p-3 gap-1.5 overflow-hidden'
        : 'min-w-0 flex flex-col rounded-2xl p-3 gap-2 overflow-hidden'
        }`}
    >
      {renderPreviewFrame()}
    </aside>
  );

  const isSplitInlineDesktop = !useFullHeightExternalSlot && isSplitDesktop;
  const getDragSectionProps = (secIdx: number): React.HTMLAttributes<HTMLElement> => {
    const isDragging = draggingSectionIdx === secIdx;
    const isDragTarget =
      dragOverSectionIdx === secIdx &&
      draggingSectionIdx !== null &&
      draggingSectionIdx !== secIdx;
    return {
      onDragOver: (e) => {
        if (draggingSectionIdx === null) return;
        e.preventDefault();
        e.dataTransfer.dropEffect = 'move';
        if (dragOverSectionIdx !== secIdx) setDragOverSectionIdx(secIdx);
      },
      onDrop: (e) => {
        if (draggingSectionIdx === null) return;
        e.preventDefault();
        if (draggingSectionIdx !== secIdx) {
          moveDesignSection(draggingSectionIdx, secIdx);
        }
        setDraggingSectionIdx(null);
        setDragOverSectionIdx(null);
      },
      onDragEnd: () => {
        setDraggingSectionIdx(null);
        setDragOverSectionIdx(null);
      },
      style: { overflowAnchor: 'none' },
      className: `${isDragging ? 'opacity-50' : ''} ${
        isDragTarget ? 'border-zinc-950/55 dark:border-white/56 ring-1 ring-zinc-950/20 dark:ring-white/25' : ''
      }`.trim(),
    };
  };

  const renderSectionGrip = (secId: string, secIdx: number, title: string) => (
    <span
      role="button"
      tabIndex={0}
      draggable
      data-no-preview-jump="true"
      data-tahoe-tooltip="Drag to reorder section (or press ↑ / ↓)"
      aria-label={`Reorder ${title}. Drag or press Up and Down arrows.`}
      onMouseDown={(e) => e.stopPropagation()}
      onKeyDown={(e) => {
        if (e.key === 'ArrowUp') {
          e.preventDefault();
          moveDesignSection(secIdx, secIdx - 1);
        } else if (e.key === 'ArrowDown') {
          e.preventDefault();
          moveDesignSection(secIdx, secIdx + 1);
        }
      }}
      onDragStart={(e) => {
        e.stopPropagation();
        const card = e.currentTarget.closest('[data-design-section-card="true"]') as HTMLElement | null;
        if (card && e.dataTransfer.setDragImage) {
          const rect = card.getBoundingClientRect();
          const offsetX = Math.max(12, Math.min(48, e.clientX - rect.left));
          const offsetY = Math.max(12, Math.min(36, e.clientY - rect.top));
          e.dataTransfer.setDragImage(card, offsetX, offsetY);
        }
        setDraggingSectionIdx(secIdx);
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', secId);
      }}
      onDragEnd={() => {
        setDraggingSectionIdx(null);
        setDragOverSectionIdx(null);
      }}
      className="text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-grab active:cursor-grabbing shrink-0 select-none inline-flex items-center p-0.5 -m-0.5 rounded focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-teal-500/45"
    >
      <GripVertical className="w-4 h-4" strokeWidth={1.75} />
    </span>
  );

  const renderSectionCollapseBtn = (secId: string, title: string) => {
    const isCollapsed = Boolean(collapsedSections[secId]);
    return (
      <button
        type="button"
        data-no-preview-jump="true"
        aria-expanded={!isCollapsed}
        aria-label={isCollapsed ? `Expand ${title}` : `Collapse ${title}`}
        data-tahoe-tooltip={isCollapsed ? 'Expand section' : 'Collapse section'}
        onMouseDown={(e) => e.stopPropagation()}
        onClick={(e) => {
          e.stopPropagation();
          toggleSectionCollapsed(secId);
        }}
        className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer transition-colors motion-reduce:transition-none shrink-0"
      >
        <ChevronDown
          className={`w-4 h-4 transition-transform duration-150 motion-reduce:transition-none ${
            isCollapsed ? '' : 'rotate-180'
          }`}
          strokeWidth={1.75}
        />
      </button>
    );
  };

  const railSections = useMemo(() => {
    const ordered: WeddingScrollRailSection[] = designSectionOrder.map((id, idx) => ({
      ...THEME_SECTION_META_MAP[id],
      indexLabel: String(idx + 1).padStart(2, '0'),
    }));
    if (useFullHeightExternalSlot || isSplitDesktop) return ordered;
    return [
      ...ordered,
      {
        id: 'theme-sec-preview',
        indexLabel: String(ordered.length + 1).padStart(2, '0'),
        title: 'Live Preview',
        shortLabel: 'Preview',
        tier: 'major' as const,
      },
    ];
  }, [designSectionOrder, useFullHeightExternalSlot, isSplitDesktop]);

  const headerIconActions = (
    <div className="flex items-center justify-end gap-1.5 shrink-0">
      {onRefresh && (
        <button
          type="button"
          aria-label="Refresh theme studio"
          data-tahoe-tooltip="Refresh"
          onClick={async () => {
            setLocalRefreshing(true);
            try {
              await Promise.resolve(onRefresh());
              setPreviewSyncVersion((v) => v + 1);
            } finally {
              setLocalRefreshing(false);
            }
          }}
          className="tahoe-touch-target relative h-9 w-9 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/90 hover:bg-white dark:bg-[#17181b] dark:hover:bg-[#22242c] text-slate-600 hover:text-slate-950 dark:text-zinc-300 dark:hover:text-white inline-flex items-center justify-center transition-colors cursor-pointer shrink-0"
        >
          <RefreshCw
            className={`w-4 h-4 ${isRefreshing || localRefreshing ? 'animate-spin' : ''
              }`}
            strokeWidth={1.75}
          />
        </button>
      )}
      {wedding?.subdomainSlug && (
        <button
          type="button"
          data-testid="theme-copy-invite-link-btn"
          aria-label={
            copyStatus === 'copied'
              ? 'Invite link copied'
              : copyStatus === 'error'
                ? 'Copy invite link failed'
                : 'Copy Public Invite Link'
          }
          data-tahoe-tooltip={
            copyStatus === 'copied'
              ? 'Link Copied'
              : copyStatus === 'error'
                ? 'Copy Failed'
                : 'Copy Invite Link'
          }
          onClick={() => void handleCopyPublicInviteLink()}
          className={`tahoe-touch-target relative h-9 w-9 rounded-xl border inline-flex items-center justify-center transition-colors cursor-pointer shrink-0 ${copyStatus === 'copied'
            ? 'border-emerald-500/40 bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
            : 'border-slate-200/85 dark:border-white/12 bg-white/90 hover:bg-white dark:bg-[#17181b] dark:hover:bg-[#22242c] text-slate-600 hover:text-slate-950 dark:text-zinc-300 dark:hover:text-white'
            }`}
        >
          {copyStatus === 'copied' ? (
            <Check className="w-4 h-4" strokeWidth={1.75} />
          ) : (
            <Copy className="w-4 h-4" strokeWidth={1.75} />
          )}
        </button>
      )}
      <button
        type="button"
        data-testid="theme-publish-invite-btn"
        data-wedding-mutating="true"
        disabled={saving}
        aria-label={saving ? 'Publishing invite...' : 'Publish Invite Live'}
        data-tahoe-tooltip={saving ? 'Publishing...' : 'Publish Invite Live'}
        onClick={() => void handlePublish()}
        className="tahoe-touch-target relative h-9 w-9 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white inline-flex items-center justify-center transition-colors cursor-pointer disabled:opacity-45 shrink-0"
      >
        <Send className={`w-4 h-4 ${saving ? 'animate-pulse' : ''}`} strokeWidth={1.75} />
      </button>
    </div>
  );

  return (
    <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
      <WeddingNoticeToast
        notice={
          error
            ? { text: error, tone: 'error' }
            : feedback
              ? { text: feedback, tone: 'success' }
              : null
        }
        onDismiss={() => {
          setFeedback(null);
          setError(null);
        }}
      />

      {headerWidgetSlot ? createPortal(headerIconActions, headerWidgetSlot) : null}

      {useEmbeddedSharedStage
        ? renderPreviewFrame()
        : useFullHeightExternalSlot && rightPreviewSlot
          ? createPortal(renderPreviewPanel(), rightPreviewSlot)
          : null}

      {!headerWidgetSlot && (
        <div className="shrink-0 mb-2 ml-3.5 flex items-center justify-end">
          {headerIconActions}
        </div>
      )}

      <div
        ref={splitGridRef}
        data-testid="theme-studio-split-grid"
        className={
          isSplitInlineDesktop
            ? 'flex-1 min-h-0 grid grid-cols-[minmax(0,1fr)_clamp(272px,33%,380px)] grid-rows-[minmax(0,1fr)] gap-3 items-stretch overflow-hidden'
            : 'flex-1 min-h-0 flex items-stretch gap-0.5 overflow-hidden'
        }
      >
        <div
          className={
            isSplitInlineDesktop
              ? 'min-w-0 min-h-0 flex items-stretch gap-0.5 overflow-hidden'
              : 'flex-1 min-w-0 min-h-0 flex items-stretch gap-0.5 overflow-hidden'
          }
        >
          {areAllDesignSectionsCollapsed ? (
            <div aria-hidden="true" className="w-3 shrink-0" />
          ) : (
            <WeddingSectionScrollRail
              sections={railSections}
              scrollContainerRef={questionnaireScrollRef}
              externalActiveId={jumpedSectionId || activeEditorSection}
              onJumpToSection={(sectionId) => {
                setCollapsedSections((prev) =>
                  prev[sectionId] ? { ...prev, [sectionId]: false } : prev
                );
                pulseSectionHighlight(sectionId);
                emitManualPreviewScroll(sectionId);
              }}
            />
          )}
          <div
            ref={questionnaireScrollRef}
            data-testid="theme-questionnaire-scroll-pane"
            style={{ overflowAnchor: 'none' }}
            onClickCapture={(e) => {
              const target = e.target as HTMLElement | null;
              if (!target || target.closest('[data-no-preview-jump="true"]')) return;
              const secEl = target?.closest(THEME_SECTION_SELECTOR) as HTMLElement | null;
              if (secEl?.id && THEME_SECTION_ID_SET.has(secEl.id)) {
                emitManualPreviewScroll(secEl.id);
              }
            }}
            className="flex-1 min-w-0 min-h-0 overflow-y-auto scrollbar-none space-y-3 pb-[calc(5.5rem+env(safe-area-inset-bottom))] lg:pb-6 pr-0.5"
          >
            {wedding?.customInviteMedia?.status === 'host_draft' && (
              <div className="rounded-2xl border border-teal-500/30 bg-teal-50/80 dark:bg-[#132220] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="text-xs text-teal-950 dark:text-teal-100 space-y-0.5">
                  <p className="font-semibold">Family Host uploaded a custom invite draft</p>
                  <p className="text-teal-800 dark:text-teal-200/80">
                    Review and publish it live when ready, or keep your current invitation active.
                  </p>
                </div>
                <button
                  type="button"
                  data-wedding-mutating="true"
                  disabled={publishingHostDraft}
                  onClick={() => void handlePublishHostDraft()}
                  className="tahoe-touch-target relative h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold cursor-pointer disabled:opacity-50 shrink-0"
                >
                  {publishingHostDraft ? 'Publishing...' : 'Publish Host Draft'}
                </button>
              </div>
            )}

            {pendingHostReq && (
              <div className="rounded-2xl border border-amber-500/25 bg-amber-500/[0.08] dark:bg-[#231d12] p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <AlertCircle className="w-4 h-4 text-amber-700 dark:text-amber-400 shrink-0 mt-0.5" />
                  <div className="text-xs text-amber-950 dark:text-amber-200 space-y-0.5">
                    <p className="font-semibold">
                      Host Design Request Pending Approval ({pendingHostReq.requestedByName || 'Family Host'})
                    </p>
                    <p className="text-amber-900/90 dark:text-amber-200/85">
                      Requested style: <span className="font-semibold">{getThemeCatalogEntry(pendingHostReq.themeKey).name}</span>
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
                    className="tahoe-touch-target relative h-8 px-3 rounded-xl border border-amber-400/70 dark:border-amber-500/35 bg-white dark:bg-[#17181b] text-xs font-semibold text-amber-950 dark:text-white cursor-pointer"
                  >
                    Load in Preview
                  </button>
                  <button
                    type="button"
                    data-wedding-mutating="true"
                    disabled={saving || decliningHostReq}
                    onClick={() => void handleDeclineHostRequest()}
                    className="tahoe-touch-target relative h-8 px-3 rounded-xl border border-rose-300/80 dark:border-rose-500/35 bg-white dark:bg-[#231417] text-rose-700 dark:text-rose-200 text-xs font-semibold cursor-pointer disabled:opacity-50"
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
                    className="tahoe-touch-target relative h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-50"
                  >
                    Approve &amp; Publish
                  </button>
                </div>
              </div>
            )}
          {(() => {
            const designSections: Record<string, (secIdx: number) => React.ReactNode> = {
              'theme-sec-format': (secIdx) => {
                const isCollapsed = Boolean(collapsedSections['theme-sec-format']);
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <section
                    id="theme-sec-format"
                    data-design-section-card="true"
                    onDragOver={dragProps.onDragOver}
                    onDrop={dragProps.onDrop}
                    onDragEnd={dragProps.onDragEnd}
                    style={dragProps.style}
                    className={`salon-tahoe-grid-card rounded-2xl p-4 ${
                      isCollapsed ? '' : 'space-y-3.5'
                    } transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightSection(
                      'theme-sec-format'
                    )} ${dragProps.className || ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <div className="pt-0.5 shrink-0">
                          {renderSectionGrip('theme-sec-format', secIdx, 'Choose Invitation Format')}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Choose Invitation Format
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            Pick how guests experience your invitation link before they RSVP.
                          </p>
                        </div>
                      </div>
                      {renderSectionCollapseBtn('theme-sec-format', 'Choose Invitation Format')}
                    </div>

                    {!isCollapsed && (
                    <>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {[
                  {
                    key: 'video' as const,
                    title: 'Video Invitation',
                    desc: 'Upload a 9:16 MP4 reel from Canva with poster & music toggle.',
                    icon: Film,
                  },
                  {
                    key: 'image_carousel' as const,
                    title: 'Swipeable Image / PDF Deck',
                    desc: 'Drop a multi-page Canva PDF or portrait slides to swipe through.',
                    icon: Layers,
                  },
                  {
                    key: 'web_theme' as const,
                    title: 'Interactive Web Theme',
                    desc: 'Live illustrated story with custom names, crest, colors & music.',
                    icon: LayoutTemplate,
                  },
                ].map((opt) => {
                  const Icon = opt.icon;
                  const active = inviteHeroMode === opt.key;
                  return (
                    <button
                      key={opt.key}
                      type="button"
                      onClick={() => setInviteHeroMode(opt.key)}
                      className={`tahoe-touch-target relative text-left rounded-2xl p-3 border transition cursor-pointer flex flex-col gap-1.5 ${active
                        ? 'bg-white dark:bg-[#202227] border-zinc-950/55 dark:border-white/56 shadow-[inset_0_0_0_0.25px_rgba(9,9,11,0.2),0_8px_20px_-10px_rgba(9,9,11,0.16)] dark:shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.22),0_10px_24px_-12px_rgba(0,0,0,0.65)]'
                        : 'border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#17181b] hover:border-slate-300 dark:hover:border-white/20'
                        }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`w-8 h-8 rounded-xl flex items-center justify-center ${active
                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
                            : 'bg-slate-100 dark:bg-[#23252c] text-slate-600 dark:text-zinc-300'
                            }`}
                        >
                          <Icon className="w-4 h-4" />
                        </span>
                        {active && (
                          <span className="w-5 h-5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center">
                            <Check className="w-3 h-3" />
                          </span>
                        )}
                      </div>
                      <p className="text-xs font-semibold text-slate-900 dark:text-white leading-snug">
                        {opt.title}
                      </p>
                      <p className="text-[11px] text-slate-500 dark:text-zinc-400 leading-snug">
                        {opt.desc}
                      </p>
                    </button>
                  );
                })}
              </div>

              {(inviteHeroMode === 'video' || inviteHeroMode === 'image_carousel') && (
                <div className="space-y-3 pt-1">
                  <div className="rounded-xl border border-slate-200/80 dark:border-white/10 bg-slate-50/80 dark:bg-[#14151a] p-3 space-y-2">
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                        Design in Canva &amp; Drop Here
                      </span>
                      <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                        {CANVA_UPLOAD_MICRO_GUIDE.join(' · ')}
                      </span>
                    </div>
                    <div className="flex flex-wrap gap-1.5">
                      {CANVA_STARTER_TEMPLATES.filter((t) =>
                        inviteHeroMode === 'video' ? t.recommendedMode === 'video' : t.recommendedMode === 'image_carousel'
                      ).map((tpl) => (
                        <a
                          key={tpl.id}
                          href={tpl.url}
                          target="_blank"
                          rel="noreferrer"
                          className="tahoe-touch-target relative px-2.5 py-1.5 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:border-teal-500/45 text-[11px] font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5"
                        >
                          <span
                            className="w-2.5 h-2.5 rounded-full shrink-0"
                            style={{ backgroundColor: tpl.accentHex }}
                          />
                          <span>{tpl.title}</span>
                          <ExternalLink className="w-3 h-3 opacity-55" />
                        </a>
                      ))}
                    </div>
                  </div>

                  {inviteHeroMode === 'video' ? (
                    <InviteHeroVideoUploader
                      weddingId={String(wedding._id)}
                      value={heroVideoDraft}
                      onChange={setHeroVideoDraft}
                    />
                  ) : (
                    <InviteHeroDeckUploader
                      weddingId={String(wedding._id)}
                      slides={heroSlidesDraft}
                      ceremonies={ceremoniesDraft.map((c) => ({ _id: c._id, title: c.title }))}
                      onChange={setHeroSlidesDraft}
                    />
                  )}
                </div>
              )}
              </>
              )}
            </section>
                );
              },

              'theme-sec-overrides': (secIdx) => {
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <InviteHeroOverridesPanel
                    sectionId="theme-sec-overrides"
                    sectionDragHandle={renderSectionGrip('theme-sec-overrides', secIdx, 'Function Group Overrides')}
                    collapsed={Boolean(collapsedSections['theme-sec-overrides'])}
                    onToggleCollapsed={() => toggleSectionCollapsed('theme-sec-overrides')}
                    dragWrapperProps={{
                      ...dragProps,
                      ...({ 'data-design-section-card': 'true' } as Record<string, string>),
                    }}
                    highlightClassName={highlightSection('theme-sec-overrides')}
                    weddingId={String(wedding._id)}
                    overrides={heroOverridesDraft}
                    guestGroups={guestGroups}
                    functionGroups={functionGroupsList}
                    ceremonies={ceremoniesDraft.map((c) => ({ _id: c._id, title: c.title }))}
                    onChange={setHeroOverridesDraft}
                  />
                );
              },

              'theme-sec-themes': (secIdx) => {
                const isCollapsed = Boolean(collapsedSections['theme-sec-themes']);
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <section
                    id="theme-sec-themes"
                    data-design-section-card="true"
                    onDragOver={dragProps.onDragOver}
                    onDrop={dragProps.onDrop}
                    onDragEnd={dragProps.onDragEnd}
                    style={dragProps.style}
                    className={`salon-tahoe-grid-card rounded-2xl p-4 ${
                      isCollapsed ? '' : 'space-y-3'
                    } transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightSection(
                      'theme-sec-themes'
                    )} ${dragProps.className || ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <div className="pt-0.5 shrink-0">
                          {renderSectionGrip('theme-sec-themes', secIdx, 'Starter Interactive Web Themes')}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <LayoutTemplate className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            Starter Interactive Web Themes
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            Colors adapt smoothly across Haldi, Mehendi, Sangeet, Pheras, and Reception
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        <span className="text-xs font-semibold text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                          {starterThemes.length + customDbThemes.length} designs
                        </span>
                        {renderSectionCollapseBtn('theme-sec-themes', 'Starter Interactive Web Themes')}
                      </div>
                    </div>

                    {!isCollapsed && (
                    <>

              {savedLegacyThemeMeta && (
                <div className="rounded-xl border border-amber-500/25 bg-amber-50/80 dark:bg-[#231d12] px-3 py-2 text-xs text-amber-950 dark:text-amber-200 flex items-center justify-between gap-2">
                  <span>
                    Currently active legacy theme: <strong>{savedLegacyThemeMeta.name}</strong> (kept intact unless you choose a starter theme below).
                  </span>
                </div>
              )}

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                {starterThemes.map((item) => {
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
                      className={`text-left rounded-xl p-3 border transition cursor-pointer flex flex-col justify-between gap-2 ${selected
                        ? 'bg-white dark:bg-[#202227] border-zinc-950/55 dark:border-white/56 shadow-[inset_0_0_0_0.25px_rgba(9,9,11,0.2),0_8px_20px_-10px_rgba(9,9,11,0.16)] dark:shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.22),0_10px_24px_-12px_rgba(0,0,0,0.65)]'
                        : 'border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#17181b] hover:border-slate-300 dark:hover:border-white/20'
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
                            <span className="w-5 h-5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center">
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
                      className={`text-left rounded-xl p-3 border transition cursor-pointer flex flex-col justify-between gap-2 ${selected
                        ? 'bg-white dark:bg-[#202227] border-zinc-950/55 dark:border-white/56 shadow-[inset_0_0_0_0.25px_rgba(9,9,11,0.2),0_8px_20px_-10px_rgba(9,9,11,0.16)] dark:shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.22),0_10px_24px_-12px_rgba(0,0,0,0.65)]'
                        : 'border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#17181b] hover:border-slate-300 dark:hover:border-white/20'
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
                            <span className="w-5 h-5 rounded-full bg-zinc-900 dark:bg-white text-white dark:text-zinc-950 flex items-center justify-center">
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
              </>
              )}
            </section>
                );
              },

              'theme-sec-tone': (secIdx) => {
                const isCollapsed = Boolean(collapsedSections['theme-sec-tone']);
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <section
                    id="theme-sec-tone"
                    data-design-section-card="true"
                    onDragOver={dragProps.onDragOver}
                    onDrop={dragProps.onDrop}
                    onDragEnd={dragProps.onDragEnd}
                    style={dragProps.style}
                    className={`salon-tahoe-grid-card rounded-2xl p-4 ${
                      isCollapsed ? '' : 'space-y-3'
                    } transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightSection(
                      'theme-sec-tone'
                    )} ${dragProps.className || ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <div className="pt-0.5 shrink-0">
                          {renderSectionGrip('theme-sec-tone', secIdx, 'Religion, Community Tone & Sacred Crest')}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <ScrollText className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" strokeWidth={1.75} />
                            Religion, Community Tone &amp; Sacred Crest
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            Selecting a tradition auto-suggests its matching greeting crest
                          </p>
                        </div>
                      </div>
                      {renderSectionCollapseBtn('theme-sec-tone', 'Religion, Community Tone & Sacred Crest')}
                    </div>

                    {!isCollapsed && (
                    <>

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
              </>
              )}
            </section>
                );
              },

              'rh-editor-couple': (secIdx) => {
                const isCollapsed = Boolean(collapsedSections['rh-editor-couple']);
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <section
                    id="rh-editor-couple"
                    data-design-section-card="true"
                    onDragOver={dragProps.onDragOver}
                    onDrop={dragProps.onDrop}
                    onDragEnd={dragProps.onDragEnd}
                    style={dragProps.style}
                    className={`salon-tahoe-grid-card rounded-2xl p-4 ${
                      isCollapsed ? '' : 'space-y-3'
                    } transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightSection(
                      'rh-editor-couple'
                    )} ${dragProps.className || ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <div className="pt-0.5 shrink-0">
                          {renderSectionGrip('rh-editor-couple', secIdx, 'Couple Names, Families & Welcome Banner')}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Heart className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            Couple Names, Families &amp; Welcome Banner
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            Updates the opening cover, welcome banner, and ceremony invitation headers
                          </p>
                        </div>
                      </div>
                      {renderSectionCollapseBtn('rh-editor-couple', 'Couple Names, Families & Welcome Banner')}
                    </div>

                    {!isCollapsed && (
                    <>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    {wedding?.coupleNames?.partner1Role === 'groom'
                      ? 'Groom Name'
                      : wedding?.coupleNames?.partner1Role === 'partner'
                        ? 'Partner 1 Name'
                        : 'Bride Name'}
                  </span>
                  <input
                    type="text"
                    value={partner1}
                    onChange={(e) => setPartner1(e.target.value)}
                    placeholder="e.g. Ananya"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    {wedding?.coupleNames?.partner2Role === 'bride'
                      ? 'Bride Name'
                      : wedding?.coupleNames?.partner2Role === 'partner'
                        ? 'Partner 2 Name'
                        : 'Groom Name'}
                  </span>
                  <input
                    type="text"
                    value={partner2}
                    onChange={(e) => setPartner2(e.target.value)}
                    placeholder="e.g. Kabir"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Bride&rsquo;s Father
                  </span>
                  <input
                    type="text"
                    value={brideFather}
                    onChange={(e) => setBrideFather(e.target.value)}
                    placeholder="e.g. Shri Ramesh Sharma"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Bride&rsquo;s Mother
                  </span>
                  <input
                    type="text"
                    value={brideMother}
                    onChange={(e) => setBrideMother(e.target.value)}
                    placeholder="e.g. Smt. Sunita Sharma"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Groom&rsquo;s Father
                  </span>
                  <input
                    type="text"
                    value={groomFather}
                    onChange={(e) => setGroomFather(e.target.value)}
                    placeholder="e.g. Shri Rajeev Patel"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Groom&rsquo;s Mother
                  </span>
                  <input
                    type="text"
                    value={groomMother}
                    onChange={(e) => setGroomMother(e.target.value)}
                    placeholder="e.g. Smt. Meera Patel"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Regional Welcome Greeting
                  </span>
                  <input
                    type="text"
                    value={etiquetteDraft.regionalGreeting || ''}
                    onChange={(e) =>
                      setEtiquetteDraft((prev) => ({ ...prev, regionalGreeting: e.target.value }))
                    }
                    placeholder="e.g. पधारो म्हारे देश / Khamma Ghani"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Destination Tagline
                  </span>
                  <input
                    type="text"
                    value={etiquetteDraft.destinationTagline || ''}
                    onChange={(e) =>
                      setEtiquetteDraft((prev) => ({ ...prev, destinationTagline: e.target.value }))
                    }
                    placeholder="e.g. By the Shimmering Lakes of Udaipur"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
              </div>
              </>
              )}
            </section>
                );
              },

              'theme-sec-destination': (secIdx) => {
                const isCollapsed = Boolean(collapsedSections['theme-sec-destination']);
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <section
                    id="theme-sec-destination"
                    data-design-section-card="true"
                    onDragOver={dragProps.onDragOver}
                    onDrop={dragProps.onDrop}
                    onDragEnd={dragProps.onDragEnd}
                    style={dragProps.style}
                    className={`salon-tahoe-grid-card rounded-2xl p-4 ${
                      isCollapsed ? '' : 'space-y-3'
                    } transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightSection(
                      'theme-sec-destination'
                    )} ${dragProps.className || ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <div className="pt-0.5 shrink-0">
                          {renderSectionGrip('theme-sec-destination', secIdx, 'Destination City & Place Horizon Setting')}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <MapPin className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            Destination City &amp; Place Horizon Setting
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            Displays a tailored destination city and venue setting stamp on every Guest and Host invitation cover
                          </p>
                        </div>
                      </div>
                      {renderSectionCollapseBtn('theme-sec-destination', 'Destination City & Place Horizon Setting')}
                    </div>

                    {!isCollapsed && (
                    <>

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
              </>
              )}
            </section>
                );
              },

              'theme-sec-artwork': (secIdx) => {
                const isCollapsed = Boolean(collapsedSections['theme-sec-artwork']);
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <section
                    id="theme-sec-artwork"
                    data-design-section-card="true"
                    onDragOver={dragProps.onDragOver}
                    onDrop={dragProps.onDrop}
                    onDragEnd={dragProps.onDragEnd}
                    style={dragProps.style}
                    className={`salon-tahoe-grid-card rounded-2xl p-4 ${
                      isCollapsed ? '' : 'space-y-3.5'
                    } transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightSection(
                      'theme-sec-artwork'
                    )} ${dragProps.className || ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <div className="pt-0.5 shrink-0">
                          {renderSectionGrip('theme-sec-artwork', secIdx, 'Invitation Card Mode, Artwork & Palette')}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                            Invitation Card Mode, Artwork &amp; Palette
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            Use a 3-layer luxury theme card or upload a full-bleed custom designer invite (.webp, .png, .jpg)
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {!isCollapsed && (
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
                        )}
                        {renderSectionCollapseBtn('theme-sec-artwork', 'Invitation Card Mode, Artwork & Palette')}
                      </div>
                    </div>

                    {!isCollapsed && (
                    <>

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
                        <span>Uploaded</span>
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
                          <span>Private Upload</span>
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
                        <span>Uploaded</span>
                      </span>
                    )}
                  </div>
                </div>
              </div>

              {/* 5 Curated Story Color Schemes (Royal Aangan Story) */}
              {themeKey === 'royal_aangan_story' && (
                <div className="space-y-2 pt-1 pb-2 border-b border-slate-200/75 dark:border-white/[0.08]">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                      Story Color Schemes (5 Curated Palettes)
                    </span>
                    <span className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                      One-click color swap for mobile story walkthrough
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-2">
                    {ROYAL_AANGAN_STORY_PALETTES.map((scheme) => {
                      const isActiveScheme =
                        overridePrimary.toLowerCase() === (scheme.tokens.primary || '').toLowerCase() &&
                        overrideBackground.toLowerCase() === (scheme.tokens.background || '').toLowerCase();
                      return (
                        <button
                          key={scheme.key}
                          type="button"
                          onClick={() => {
                            setOverrideBackground(scheme.tokens.background || '');
                            setOverrideSurface(scheme.tokens.surface || '');
                            setOverridePrimary(scheme.tokens.primary || '');
                            setOverrideAccent(scheme.tokens.accent || '');
                            setOverrideInk(scheme.tokens.ink || '');
                            setOverrideMutedInk(scheme.tokens.mutedInk || '');
                            setFeedback(`Applied "${scheme.label}" color scheme — click Publish Theme Live to push to guests`);
                          }}
                          className={`text-left rounded-xl p-2.5 border transition cursor-pointer space-y-1.5 ${isActiveScheme
                            ? 'bg-white dark:bg-[#202227] border-zinc-950/55 dark:border-white/56 shadow-[inset_0_0_0_0.25px_rgba(9,9,11,0.2),0_8px_20px_-10px_rgba(9,9,11,0.16)] dark:shadow-[inset_0_0_0_0.5px_rgba(255,255,255,0.22),0_10px_24px_-12px_rgba(0,0,0,0.65)]'
                            : 'border-slate-200/85 dark:border-white/10 bg-slate-50/70 dark:bg-[#17181b] hover:border-slate-300 dark:hover:border-white/20'
                            }`}
                        >
                          <div className="flex items-center gap-1">
                            <span className="w-3.5 h-3.5 rounded-full border border-black/15" style={{ backgroundColor: scheme.tokens.background }} />
                            <span className="w-3.5 h-3.5 rounded-full border border-black/15" style={{ backgroundColor: scheme.tokens.primary }} />
                            <span className="w-3.5 h-3.5 rounded-full border border-black/15" style={{ backgroundColor: scheme.tokens.accent }} />
                          </div>
                          <p className="text-[11px] font-semibold text-slate-900 dark:text-white leading-tight">
                            {scheme.label}
                          </p>
                          <p className="text-[10px] text-slate-500 dark:text-zinc-400 leading-snug line-clamp-2">
                            {scheme.tagline}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Palette Hex Overrides + Live WCAG AA Elder Readability Indicator */}
              <div className="space-y-2 pt-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Optional Custom Palette Overrides
                  </span>
                  {contrastMetrics.ratio !== null && (
                    <span
                      className={`inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold tabular-nums ${contrastMetrics.passesAa
                        ? 'bg-emerald-50 text-emerald-800 border border-emerald-200 dark:bg-emerald-500/15 dark:text-emerald-200 dark:border-emerald-500/30'
                        : 'bg-rose-50 text-rose-800 border border-rose-200 dark:bg-rose-500/15 dark:text-rose-200 dark:border-rose-500/30'
                        }`}
                    >
                      <ShieldCheck className="w-3 h-3 shrink-0" />
                      <span>
                        {contrastMetrics.passesAa
                          ? `Readable (${contrastMetrics.ratio}:1)`
                          : `Low Contrast (${contrastMetrics.ratio}:1 — min 4.5:1)`}
                      </span>
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-2 md:grid-cols-4 gap-2.5">
                  <label className="block space-y-1">
                    <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                      Primary Color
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
                      Background Color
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
                      Text Ink Color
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
              </>
              )}
            </section>
                );
              },

              'rh-editor-story-copy': (secIdx) => {
                const isCollapsed = Boolean(collapsedSections['rh-editor-story-copy']);
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <section
                    id="rh-editor-story-copy"
                    data-design-section-card="true"
                    onDragOver={dragProps.onDragOver}
                    onDrop={dragProps.onDrop}
                    onDragEnd={dragProps.onDragEnd}
                    style={dragProps.style}
                    className={`salon-tahoe-grid-card rounded-2xl p-4 ${
                      isCollapsed ? '' : 'space-y-3'
                    } transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightSection(
                      'rh-editor-story-copy'
                    )} ${dragProps.className || ''}`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <div className="pt-0.5 shrink-0">
                          {renderSectionGrip('rh-editor-story-copy', secIdx, 'Story Arch & Shehnai Prelude Narrative')}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <BookOpen className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            Story Arch &amp; Shehnai Prelude Narrative
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            Customize every word inside the Baraat Street Story card and Twilight Shehnai Prelude
                          </p>
                        </div>
                      </div>
                      {renderSectionCollapseBtn('rh-editor-story-copy', 'Story Arch & Shehnai Prelude Narrative')}
                    </div>

                    {!isCollapsed && (
                    <>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Story Card Eyebrow
                  </span>
                  <input
                    type="text"
                    value={etiquetteDraft.storyEyebrow || ''}
                    onChange={(e) =>
                      setEtiquetteDraft((prev) => ({ ...prev, storyEyebrow: e.target.value }))
                    }
                    placeholder="Our Story"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Shehnai Prelude Heading Tag
                  </span>
                  <input
                    type="text"
                    value={etiquetteDraft.shehnaiPreludeTag || ''}
                    onChange={(e) =>
                      setEtiquetteDraft((prev) => ({ ...prev, shehnaiPreludeTag: e.target.value }))
                    }
                    placeholder="A MELODIOUS WELCOME"
                    className={WEDDING_SLATE_INPUT_CLASS}
                  />
                </label>
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Our Story Paragraph
                  </span>
                  <textarea
                    rows={2}
                    value={etiquetteDraft.storyParagraph || ''}
                    onChange={(e) =>
                      setEtiquetteDraft((prev) => ({ ...prev, storyParagraph: e.target.value }))
                    }
                    placeholder="From quiet chai conversations to lifelong vows..."
                    className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5 text-xs"
                  />
                </label>
                <label className="block space-y-1 sm:col-span-2">
                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                    Shehnai Prelude Quote (use &#123;partner1&#125; &amp; &#123;partner2&#125;)
                  </span>
                  <textarea
                    rows={2}
                    value={etiquetteDraft.shehnaiPreludeBody || ''}
                    onChange={(e) =>
                      setEtiquetteDraft((prev) => ({
                        ...prev,
                        shehnaiPreludeBody: e.target.value,
                      }))
                    }
                    placeholder="As twilight gathers, the notes of the shehnai invite you into an evening of music, dance & celebration..."
                    className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5 text-xs"
                  />
                </label>
              </div>
              </>
              )}
            </section>
                );
              },

              'theme-sec-couple-story': (secIdx) => {
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <PlannerCoupleStoryEditor
                    sectionId="theme-sec-couple-story"
                    sectionDragHandle={renderSectionGrip('theme-sec-couple-story', secIdx, 'Know the Couple & Family Tree')}
                    collapsed={Boolean(collapsedSections['theme-sec-couple-story'])}
                    onToggleCollapsed={() => toggleSectionCollapsed('theme-sec-couple-story')}
                    dragWrapperProps={{
                      ...dragProps,
                      ...({ 'data-design-section-card': 'true' } as Record<string, string>),
                    }}
                    highlightClassName={highlightSection('theme-sec-couple-story')}
                    wedding={wedding}
                    onSaved={onPublished}
                    onPreviewChange={setStoryPreviewDraft}
                  />
                );
              },

              'rh-editor-ceremonies': (secIdx) => {
                const isCollapsed = Boolean(collapsedSections['rh-editor-ceremonies']);
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <section
                    id="rh-editor-ceremonies"
                    data-design-section-card="true"
                    onDragOver={dragProps.onDragOver}
                    onDrop={dragProps.onDrop}
                    onDragEnd={dragProps.onDragEnd}
                    style={dragProps.style}
                    className={`salon-tahoe-grid-card rounded-2xl p-4 ${
                      isCollapsed ? '' : 'space-y-3'
                    } transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightSection(
                      'rh-editor-ceremonies'
                    )} ${dragProps.className || ''}`}
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <div className="pt-0.5 shrink-0">
                          {renderSectionGrip('rh-editor-ceremonies', secIdx, 'Ceremony Event Cards Editor')}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
                            <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                            Ceremony Event Cards Editor
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                            Click any function card on the right phone or pick one below to edit title, venue, dress code &amp; frame style
                          </p>
                        </div>
                      </div>
                      <div className="flex items-center gap-1.5 shrink-0">
                        {selectedCeremony && dirtyCeremonyIds[selectedCeremony._id] && (
                          <button
                            type="button"
                            data-no-preview-jump="true"
                            data-wedding-mutating="true"
                            disabled={savingCeremonyId === selectedCeremony._id}
                            onClick={() => void handleSaveCeremony(selectedCeremony)}
                            className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-60"
                          >
                            <Save className="w-3.5 h-3.5" />
                            <span>
                              {savingCeremonyId === selectedCeremony._id ? 'Saving…' : 'Save Event Card'}
                            </span>
                          </button>
                        )}
                        {renderSectionCollapseBtn('rh-editor-ceremonies', 'Ceremony Event Cards Editor')}
                      </div>
                    </div>

                    {!isCollapsed && (
                    <>

              {ceremoniesDraft.length === 0 ? (
                <p className="text-xs text-slate-500 dark:text-zinc-400 rounded-xl bg-slate-50 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/10 px-3 py-2.5">
                  No ceremonies created yet for this wedding. Add functions inside the Ceremonies tab to customize their invitation cards here.
                </p>
              ) : (
                <>
                  <div className="flex flex-wrap gap-1.5">
                    {ceremoniesDraft.map((cer) => {
                      const active = selectedCeremony?._id === cer._id;
                      return (
                        <button
                          key={cer._id}
                          type="button"
                          onClick={() => {
                            setSelectedCeremonyId(cer._id);
                            emitManualPreviewScroll('rh-editor-ceremonies', cer._id);
                          }}
                          className={`tahoe-touch-target relative px-2.5 py-1.5 rounded-lg text-[11px] font-semibold transition cursor-pointer ${active
                            ? 'bg-zinc-900 dark:bg-white text-white dark:text-zinc-950'
                            : 'bg-white/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-zinc-300'
                            }`}
                        >
                          {cer.title}
                          {dirtyCeremonyIds[cer._id] ? ' *' : ''}
                        </button>
                      );
                    })}
                  </div>

                  {selectedCeremony && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Ceremony Display Title
                        </span>
                        <input
                          type="text"
                          value={selectedCeremony.title}
                          onChange={(e) =>
                            updateSelectedCeremonyField({ title: e.target.value })
                          }
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Poetic Subtitle
                        </span>
                        <input
                          type="text"
                          value={selectedCeremony.poeticSubtitle || ''}
                          onChange={(e) =>
                            updateSelectedCeremonyField({ poeticSubtitle: e.target.value })
                          }
                          placeholder="e.g. Sunlit Turmeric & Marigold Mornings"
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Venue Name
                        </span>
                        <input
                          type="text"
                          value={selectedCeremony.venueName || ''}
                          onChange={(e) =>
                            updateSelectedCeremonyField({ venueName: e.target.value })
                          }
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Dress Code
                        </span>
                        <input
                          type="text"
                          value={selectedCeremony.dressCode || ''}
                          onChange={(e) =>
                            updateSelectedCeremonyField({ dressCode: e.target.value })
                          }
                          placeholder="e.g. Yellow & Ivory Heritage Ethnics"
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Full Street Address (Optional)
                        </span>
                        <input
                          type="text"
                          value={selectedCeremony.fullAddress || ''}
                          onChange={(e) =>
                            updateSelectedCeremonyField({ fullAddress: e.target.value })
                          }
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                      </label>
                      <label className="block space-y-1">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Royal Haveli Card Frame
                        </span>
                        <SalonSelect
                          value={selectedCeremony.layoutStyle || 'arch'}
                          onChange={(e) =>
                            updateSelectedCeremonyField({
                              layoutStyle:
                                e.target.value === 'silk_scroll' ? 'silk_scroll' : 'arch',
                            })
                          }
                          className="w-full h-9 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white/82 dark:bg-[#17181b] px-3 text-base md:text-xs font-medium text-slate-900 dark:text-white"
                        >
                          <option value="arch">Carved Jarokha Arch</option>
                          <option value="silk_scroll">Royal Silk Scroll Banner</option>
                        </SalonSelect>
                      </label>
                      <label className="block space-y-1 sm:col-span-2">
                        <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          Program Notes / Invitation Lines
                        </span>
                        <textarea
                          rows={2}
                          value={selectedCeremony.programNotes || ''}
                          onChange={(e) =>
                            updateSelectedCeremonyField({ programNotes: e.target.value })
                          }
                          className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2 text-xs"
                        />
                      </label>
                    </div>
                  )}
                </>
              )}
              </>
              )}
            </section>
                );
              },

              'rh-editor-studio': (secIdx) => {
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <PlannerRoyalHaveliStudioPanel
                    id="rh-editor-studio"
                    sectionDragHandle={renderSectionGrip('rh-editor-studio', secIdx, 'Royal Haveli Photos & Story Studio')}
                    collapsed={Boolean(collapsedSections['rh-editor-studio'])}
                    onToggleCollapsed={() => toggleSectionCollapsed('rh-editor-studio')}
                    dragWrapperProps={{
                      ...dragProps,
                      ...({ 'data-design-section-card': 'true' } as Record<string, string>),
                    }}
                    wedding={wedding}
                    draft={royalHaveliMediaDraft}
                    onChange={setRoyalHaveliMediaDraft}
                    onSaved={onPublished}
                    forceOpenKey={studioForceOpenKey}
                    highlightClassName={highlightSection('rh-editor-studio') || highlightSection('rh-editor-audio')}
                  />
                );
              },

              'rh-editor-etiquette': (secIdx) => {
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <PlannerRoyalHaveliEtiquettePanel
                    id="rh-editor-etiquette"
                    sectionDragHandle={renderSectionGrip('rh-editor-etiquette', secIdx, 'Royal Heritage Etiquette, Lineage & Closing Cards')}
                    collapsed={Boolean(collapsedSections['rh-editor-etiquette'])}
                    onToggleCollapsed={() => toggleSectionCollapsed('rh-editor-etiquette')}
                    dragWrapperProps={{
                      ...dragProps,
                      ...({ 'data-design-section-card': 'true' } as Record<string, string>),
                    }}
                    value={etiquetteDraft}
                    onChange={setEtiquetteDraft}
                    showStoryNarrativeFields={false}
                    highlightClassName={highlightSection('rh-editor-etiquette')}
                  />
                );
              },

              'theme-sec-guest-notes': (secIdx) => {
                const isCollapsed = Boolean(collapsedSections['theme-sec-guest-notes']);
                const dragProps = getDragSectionProps(secIdx);
                return (
                  <section
                    id="theme-sec-guest-notes"
                    data-design-section-card="true"
                    onDragOver={dragProps.onDragOver}
                    onDrop={dragProps.onDrop}
                    onDragEnd={dragProps.onDragEnd}
                    style={dragProps.style}
                    className={`rounded-2xl bg-white/95 dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 p-4 sm:p-5 ${
                      isCollapsed ? '' : 'space-y-3.5'
                    } transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightSection(
                      'theme-sec-guest-notes'
                    )} ${dragProps.className || ''}`}
                  >
                    <div className={`flex items-start justify-between gap-2 ${isCollapsed ? '' : 'pb-2.5 border-b border-slate-200/75 dark:border-white/[0.08]'}`}>
                      <div className="flex items-start gap-2 min-w-0 flex-1">
                        <div className="pt-0.5 shrink-0">
                          {renderSectionGrip('theme-sec-guest-notes', secIdx, 'Guest Note Boxes')}
                        </div>
                        <div className="min-w-0">
                          <h3 className="text-sm font-semibold text-slate-900 dark:text-white inline-flex items-center gap-2">
                            <MessageSquareText
                              className="w-4 h-4 text-teal-700 dark:text-teal-400 shrink-0"
                              strokeWidth={1.75}
                            />
                            <span>Guest Note Boxes</span>
                          </h3>
                          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5 pl-6">
                            Rename titles, placeholder hints, and required rules for note boxes enabled in RSVP &amp; Rules.
                          </p>
                        </div>
                      </div>
                      {renderSectionCollapseBtn('theme-sec-guest-notes', 'Guest Note Boxes')}
                    </div>

                    {!isCollapsed && (
                    <>

              {(() => {
                const noteMeta: Array<{
                  key: FrontendSectionNoteKey;
                  sectionLabel: string;
                  opsHint: string;
                }> = [
                    { key: 'meals', sectionLabel: 'Meals & Dietary', opsHint: 'Caterer Sheet' },
                    { key: 'drinks', sectionLabel: 'Drinks & Bar', opsHint: 'Caterer / Bar Sheet' },
                    { key: 'rooms', sectionLabel: 'Hotel Stay & Rooms', opsHint: 'Rooms & Keys' },
                    { key: 'travel', sectionLabel: 'Travel & Pickup', opsHint: 'Pickups & Vehicles' },
                    { key: 'general', sectionLabel: 'Additional RSVP Note', opsHint: 'Households & Host Portal' },
                  ];
                const enabledItems = noteMeta.filter((m) => sectionNotesDraft[m.key]?.enabled);
                if (enabledItems.length === 0) {
                  return (
                    <p className="text-xs text-slate-500 dark:text-zinc-400 rounded-xl border border-dashed border-slate-200 dark:border-white/12 bg-slate-50/50 dark:bg-[#17181b]/60 px-3.5 py-3">
                      No guest note boxes are currently enabled. Turn on Enable Notes inside RSVP &amp; Rules to customize titles and placeholders here.
                    </p>
                  );
                }
                return (
                  <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08]">
                    {enabledItems.map((meta) => {
                      const cfg = sectionNotesDraft[meta.key];
                      return (
                        <div key={meta.key} className="py-3 first:pt-0 last:pb-0 space-y-2.5">
                          <div className="flex flex-wrap items-center justify-between gap-2">
                            <span className="text-xs font-semibold text-slate-900 dark:text-white">
                              {meta.sectionLabel}{' '}
                              <span className="text-[11px] font-normal text-slate-500 dark:text-zinc-400">
                                → {meta.opsHint}
                              </span>
                            </span>
                            <label className="inline-flex items-center gap-2 text-[11px] font-medium text-slate-600 dark:text-zinc-300 cursor-pointer">
                              <input
                                type="checkbox"
                                checked={Boolean(cfg.required)}
                                onChange={(e) =>
                                  setSectionNotesDraft((prev) => ({
                                    ...prev,
                                    [meta.key]: { ...prev[meta.key], required: e.target.checked },
                                  }))
                                }
                                className="rounded border-slate-300 text-teal-700 focus:ring-teal-500"
                              />
                              <span>Required</span>
                            </label>
                          </div>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                            <label className="flex flex-col gap-1">
                              <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                                Title shown to guests
                              </span>
                              <input
                                type="text"
                                maxLength={80}
                                value={cfg.label}
                                onChange={(e) =>
                                  setSectionNotesDraft((prev) => ({
                                    ...prev,
                                    [meta.key]: { ...prev[meta.key], label: e.target.value },
                                  }))
                                }
                                className={WEDDING_SLATE_INPUT_CLASS}
                              />
                            </label>
                            <label className="flex flex-col gap-1">
                              <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                                Placeholder hint
                              </span>
                              <input
                                type="text"
                                maxLength={160}
                                value={cfg.placeholder}
                                onChange={(e) =>
                                  setSectionNotesDraft((prev) => ({
                                    ...prev,
                                    [meta.key]: { ...prev[meta.key], placeholder: e.target.value },
                                  }))
                                }
                                className={WEDDING_SLATE_INPUT_CLASS}
                              />
                            </label>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                );
              })()}
              </>
              )}
            </section>
                );
              },
            };

            return designSectionOrder.map((secId, secIdx) => (
              <React.Fragment key={secId}>{designSections[secId]?.(secIdx)}</React.Fragment>
            ));
          })()}

            {!useFullHeightExternalSlot && !isSplitDesktop && (
              <div
                id="theme-sec-preview"
                className={`rounded-2xl transition-shadow ${highlightSection('theme-sec-preview')}`}
              >
                {renderPreviewPanel()}
              </div>
            )}
          </div>
        </div>

        {/* Inline Right Preview Panel (shown beside form when standalone desktop without external portal) */}
        {isSplitInlineDesktop && renderPreviewPanel()}
      </div>
    </div>
  );
}
