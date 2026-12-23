'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { weddingApiFetch } from '@/weds/lib/apiClient';

export type WeddingSenderMode = 'platform_shared' | 'agency_waba';

export interface WeddingWabaPoolItem {
  entryId: string;
  label: string;
  brandName: string;
  displayPhoneNumber: string;
  phoneNumberId: string;
  wabaId: string;
  hasAccessToken: boolean;
  accessTokenMask: string;
  coExEnabled: boolean;
  isDefault: boolean;
}

export interface WeddingSenderConfig {
  mode: WeddingSenderMode;
  brandName: string;
  phoneNumber: string;
  phoneNumberId: string;
  wabaId: string;
  hasAccessToken: boolean;
  accessTokenMask: string;
  wabaConnected: boolean;
  coExHandReply: boolean;
  wabaPool?: WeddingWabaPoolItem[];
  metaAppId?: string | null;
  metaConfigId?: string | null;
  metaAppIdConfigured?: boolean;
}

export interface WeddingTemplateButton {
  type: 'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER';
  text: string;
  url?: string;
  phoneNumber?: string;
}

export interface WeddingTemplateItem {
  id: string;
  name: string;
  title: string;
  category: 'UTILITY' | 'MARKETING' | 'AUTHENTICATION';
  status: 'APPROVED' | 'PENDING_META' | 'DRAFT' | 'REJECTED';
  language: string;
  headerType?: 'NONE' | 'TEXT' | 'IMAGE';
  headerText?: string;
  headerMediaKey?: string;
  headerMediaUrl?: string;
  attachPortalLink?: boolean;
  metaTemplateId?: string;
  body: string;
  footerText?: string;
  buttons?: WeddingTemplateButton[];
  isCustom?: boolean;
}

// Meta Oct 2026 India Rate Card (Ex-GST ₹ & explicit 18% GST)
export const WEDDING_META_MARKETING_RATE_INR = 0.8631;
export const WEDDING_META_UTILITY_RATE_INR = 0.115;
export const WEDDING_META_GST_RATE = 0.18;

export function getWeddingMetaCategoryRate(
  category?: WeddingTemplateItem['category'] | string
): {
  exGst: number;
  gstAmount: number;
  inclGst: number;
  label: string;
} {
  const isMarketing = String(category || '').toUpperCase() === 'MARKETING';
  const exGst = isMarketing ? WEDDING_META_MARKETING_RATE_INR : WEDDING_META_UTILITY_RATE_INR;
  const gstAmount = exGst * WEDDING_META_GST_RATE;
  const inclGst = exGst + gstAmount;
  return {
    exGst,
    gstAmount,
    inclGst,
    label: isMarketing ? 'Marketing' : String(category || '').toUpperCase() === 'AUTHENTICATION' ? 'Authentication' : 'Utility',
  };
}

export interface WeddingCampaignLogItem {
  id: string;
  name: string;
  audienceMode: 'household' | 'individual_member';
  groupName: string;
  recipientCount: number;
  deliveredCount?: number;
  failedCount?: number;
  status: 'completed' | 'queued' | 'failed';
  senderLabel: string;
  createdAt: string;
  messagePreview: string;
}

export const WEDDING_SENDER_EVENT = 'tharo-wedding-sender-updated';
export const WEDDING_ACTIVE_CHANGED_EVENT = 'tharo:wedding-active-changed';

export const DEFAULT_WEDDING_SENDER_CONFIG: WeddingSenderConfig = {
  mode: 'platform_shared',
  brandName: 'Wedding Invite',
  phoneNumber: '',
  phoneNumberId: '',
  wabaId: '',
  hasAccessToken: false,
  accessTokenMask: '',
  wabaConnected: true,
  coExHandReply: true,
};

export function mapApiWabaConfig(apiCfg: any): WeddingSenderConfig {
  if (!apiCfg) return DEFAULT_WEDDING_SENDER_CONFIG;
  const mode: WeddingSenderMode = apiCfg.mode === 'agency_waba' ? 'agency_waba' : 'platform_shared';
  return {
    mode,
    brandName:
      mode === 'platform_shared'
        ? 'Wedding Invite'
        : String(apiCfg.brandName || 'Wedding Studio'),
    phoneNumber:
      mode === 'platform_shared'
        ? ''
        : String(apiCfg.displayPhoneNumber || ''),
    phoneNumberId: String(apiCfg.phoneNumberId || ''),
    wabaId: String(apiCfg.wabaId || ''),
    hasAccessToken: Boolean(apiCfg.hasAccessToken),
    accessTokenMask: String(apiCfg.accessTokenMask || ''),
    wabaConnected: mode === 'platform_shared' ? true : Boolean(apiCfg.phoneNumberId),
    coExHandReply: apiCfg.coExEnabled !== false,
    wabaPool: Array.isArray(apiCfg.wabaPool) ? apiCfg.wabaPool : [],
    metaAppId: apiCfg.metaAppId ? String(apiCfg.metaAppId) : null,
    metaConfigId: apiCfg.metaConfigId ? String(apiCfg.metaConfigId) : null,
    metaAppIdConfigured: Boolean(apiCfg.metaAppIdConfigured),
  };
}

export const BUILTIN_WEDDING_TEMPLATES: WeddingTemplateItem[] = [
  {
    id: 'tpl_official_invite',
    name: 'tharo_wedding_invite_v1',
    title: 'Official Wedding Invitation',
    category: 'MARKETING',
    status: 'APPROVED',
    language: 'en',
    body: 'Warmest greetings {{salutation}} {{household_name}}! You are cordially invited to celebrate with our family. View itinerary & confirm presence: {{portal_link}}',
  },
  {
    id: 'tpl_haldi_private',
    name: 'tharo_wedding_private_ceremony_v1',
    title: 'Private Family Pithi & Mayra Invite',
    category: 'UTILITY',
    status: 'APPROVED',
    language: 'en',
    body: 'Khamma Ghani {{salutation}} {{household_name}} — your family is specially invited to the intimate Pithi & Mayra ceremony. Check timing & dress code: {{portal_link}}',
  },
  {
    id: 'tpl_room_reveal',
    name: 'tharo_wedding_room_ready_v1',
    title: 'Hotel Suite & Check-In Reveal',
    category: 'UTILITY',
    status: 'APPROVED',
    language: 'en',
    body: 'Padharo sa {{household_name}}! Your hospitality suite is ready for check-in. View your room details & welcome note: {{portal_link}}',
  },
  {
    id: 'tpl_pickup_batch',
    name: 'tharo_wedding_pickup_assigned_v1',
    title: 'Airport / Rail Chauffeur Dispatch',
    category: 'UTILITY',
    status: 'APPROVED',
    language: 'en',
    body: 'Welcome {{household_name}}! Chauffeur & shuttle dispatch details are live on your guest pass. Track your arrival batch: {{portal_link}}',
  },
  {
    id: 'tpl_rsvp_gentle',
    name: 'tharo_wedding_rsvp_nudge_v1',
    title: 'Gentle RSVP & Dietary Nudge',
    category: 'MARKETING',
    status: 'APPROVED',
    language: 'en',
    body: 'Namaste {{salutation}} {{household_name}} — kindly share your attendance, Jain/Veg meal count & flight timing so our hospitality desk can reserve suites: {{portal_link}}',
  },
  {
    id: 'tpl_memories_album',
    name: 'tharo_wedding_memories_open_v1',
    title: 'Post-Wedding Memories & Album Open',
    category: 'MARKETING',
    status: 'APPROVED',
    language: 'en',
    body: 'Ghani Khamma {{household_name}}! Relive celebration photos and thank-you notes now live on the Moments wall: {{portal_link}}',
  },
];

export function normalizeApiTemplate(t: any): WeddingTemplateItem {
  const rawCategory = String(t?.category || '').toUpperCase();
  const rawStatus = String(t?.status || '').toUpperCase();
  const rawHeader = String(t?.headerType || '').toUpperCase();
  const headerType: 'NONE' | 'TEXT' | 'IMAGE' =
    rawHeader === 'IMAGE' ? 'IMAGE' : rawHeader === 'TEXT' || t?.headerText ? 'TEXT' : 'NONE';
  return {
    id: String(t?._id || t?.id || t?.name || ''),
    name: String(t?.name || ''),
    title: String(t?.title || t?.name || 'Template'),
    category:
      rawCategory === 'MARKETING'
        ? 'MARKETING'
        : rawCategory === 'AUTHENTICATION'
        ? 'AUTHENTICATION'
        : 'UTILITY',
    status:
      rawStatus === 'DRAFT'
        ? 'DRAFT'
        : rawStatus === 'PENDING_META'
        ? 'PENDING_META'
        : rawStatus === 'REJECTED'
        ? 'REJECTED'
        : 'APPROVED',
    language: String(t?.language || 'en'),
    headerType,
    headerText: String(t?.headerText || ''),
    headerMediaKey: t?.headerMediaKey ? String(t.headerMediaKey) : undefined,
    headerMediaUrl: t?.headerMediaUrl ? String(t.headerMediaUrl) : undefined,
    attachPortalLink: t?.attachPortalLink !== undefined ? Boolean(t.attachPortalLink) : true,
    metaTemplateId: t?.metaTemplateId ? String(t.metaTemplateId) : undefined,
    body: String(t?.body || ''),
    footerText: String(t?.footerText || ''),
    buttons: Array.isArray(t?.buttons) ? t.buttons : [],
    isCustom: t?.isSystemPreset === false || Boolean(t?.isCustom),
  };
}

export interface ActiveWeddingBundleValue {
  wedding: any;
  households: any[];
  rooms: any[];
  triage: any;
  ceremonies: any[];
  groups: any[];
  batches: any[];
  wabaConfig: WeddingSenderConfig;
  templates: WeddingTemplateItem[];
  campaigns: WeddingCampaignLogItem[];
  chatTimeline: {
    outboundMessages: any[];
    inboundMessages: any[];
    threadMeta: Record<string, any>;
  };
  loading: boolean;
  loadFailed: boolean;
  reload: () => Promise<void>;
  silentReload: () => Promise<void>;
}

interface InternalWeddingBundleContextValue extends ActiveWeddingBundleValue {
  coreDataLoaded: boolean;
  ensureCoreData: () => void;
}

const WeddingActiveBundleContext = createContext<InternalWeddingBundleContextValue | null>(null);

let sessionCoreSsoSynced = false;

function useActiveWeddingBundleState(initialSkipCoreData: boolean): InternalWeddingBundleContextValue {
  const [needCoreData, setNeedCoreData] = useState(!initialSkipCoreData);
  const [coreDataLoaded, setCoreDataLoaded] = useState(false);
  const [wedding, setWedding] = useState<any>(null);
  const [households, setHouseholds] = useState<any[]>([]);
  const [rooms, setRooms] = useState<any[]>([]);
  const [triage, setTriage] = useState<any>(null);
  const [ceremonies, setCeremonies] = useState<any[]>([]);
  const [groups, setGroups] = useState<any[]>([]);
  const [batches, setBatches] = useState<any[]>([]);
  const [wabaConfig, setWabaConfig] = useState<WeddingSenderConfig>(DEFAULT_WEDDING_SENDER_CONFIG);
  const [templates, setTemplates] = useState<WeddingTemplateItem[]>(BUILTIN_WEDDING_TEMPLATES);
  const [campaigns, setCampaigns] = useState<WeddingCampaignLogItem[]>([]);
  const [chatTimeline, setChatTimeline] = useState<{
    outboundMessages: any[];
    inboundMessages: any[];
    threadMeta: Record<string, any>;
  }>({ outboundMessages: [], inboundMessages: [], threadMeta: {} });
  const [loading, setLoading] = useState(true);
  const [loadFailed, setLoadFailed] = useState(false);

  const needCoreDataRef = useRef(needCoreData);
  needCoreDataRef.current = needCoreData;
  const sseOpenRef = useRef(false);
  const sseDebounceTimerRef = useRef<number | null>(null);
  const inFlightPromiseRef = useRef<Promise<void> | null>(null);

  const load = useCallback(async (silent = false, forceCoreData = false) => {
    if (inFlightPromiseRef.current && silent && !forceCoreData) {
      return inFlightPromiseRef.current;
    }

    const fetchCore = forceCoreData || needCoreDataRef.current;
    const run = (async () => {
      if (!silent) setLoading(true);
      setLoadFailed(false);
      try {
        if (
          !sessionCoreSsoSynced &&
          typeof window !== 'undefined' &&
          window.localStorage.getItem('tharo_jwt_token')
        ) {
          sessionCoreSsoSynced = true;
          await weddingApiFetch('/auth/core-sso', { method: 'POST' }).catch(() => {
            sessionCoreSsoSynced = false;
          });
        }

        let weddingsRes: any;
        try {
          weddingsRes = await weddingApiFetch('/planner/weddings');
        } catch {
          await weddingApiFetch('/auth/dev-bootstrap', { method: 'POST' });
          weddingsRes = await weddingApiFetch('/planner/weddings');
        }
        const list: any[] = Array.isArray(weddingsRes?.weddings) ? weddingsRes.weddings : [];
        const demo: any | null = weddingsRes?.demoWedding || null;
        const allKnown = demo ? [...list, demo] : list;
        const storedId =
          typeof window !== 'undefined' ? window.localStorage.getItem('tharo_wedding_active_id') : null;
        const selected =
          (storedId ? allKnown.find((w) => String(w._id) === storedId) : null) ||
          list[0] ||
          demo ||
          null;
        setWedding(selected);

        const agencyLevelCalls = Promise.allSettled([
          weddingApiFetch('/planner/waba-config'),
          weddingApiFetch('/planner/templates'),
        ]);

        if (selected?._id) {
          const wid = encodeURIComponent(String(selected._id));
          if (!fetchCore) {
            const [cmp, agencySettled] = await Promise.all([
              Promise.allSettled([weddingApiFetch(`/planner/weddings/${wid}/campaigns`)]).then((r) => r[0]),
              agencyLevelCalls,
            ]);
            if (cmp.status === 'fulfilled' && Array.isArray(cmp.value?.campaigns)) {
              setCampaigns(cmp.value.campaigns);
            }
            const [wb, tpl] = agencySettled;
            if (wb.status === 'fulfilled') setWabaConfig(mapApiWabaConfig(wb.value));
            if (tpl.status === 'fulfilled' && Array.isArray(tpl.value?.templates)) {
              setTemplates(tpl.value.templates.map(normalizeApiTemplate));
            }
          } else {
            const [ov, hh, tr, rm, gr, pk, ct, cmp, agencySettled] = await Promise.all([
              Promise.allSettled([weddingApiFetch(`/planner/weddings/${wid}/overview`)]).then((r) => r[0]),
              Promise.allSettled([weddingApiFetch(`/planner/weddings/${wid}/households`)]).then((r) => r[0]),
              Promise.allSettled([weddingApiFetch(`/planner/weddings/${wid}/replies/triage`)]).then((r) => r[0]),
              Promise.allSettled([weddingApiFetch(`/planner/weddings/${wid}/rooms`)]).then((r) => r[0]),
              Promise.allSettled([weddingApiFetch(`/planner/weddings/${wid}/groups`)]).then((r) => r[0]),
              Promise.allSettled([weddingApiFetch(`/planner/weddings/${wid}/pickups`)]).then((r) => r[0]),
              Promise.allSettled([weddingApiFetch(`/planner/weddings/${wid}/chats/timeline`)]).then((r) => r[0]),
              Promise.allSettled([weddingApiFetch(`/planner/weddings/${wid}/campaigns`)]).then((r) => r[0]),
              agencyLevelCalls,
            ]);
            if (ov.status === 'fulfilled') setCeremonies(ov.value.ceremonies || []);
            if (hh.status === 'fulfilled') setHouseholds(hh.value.households || []);
            if (tr.status === 'fulfilled') setTriage(tr.value);
            if (rm.status === 'fulfilled') setRooms(rm.value.rooms || []);
            if (gr.status === 'fulfilled') setGroups(gr.value.groups || []);
            if (pk.status === 'fulfilled') setBatches(pk.value.batches || []);
            if (ct.status === 'fulfilled' && ct.value) {
              setChatTimeline({
                outboundMessages: ct.value.outboundMessages || [],
                inboundMessages: ct.value.inboundMessages || [],
                threadMeta: ct.value.threadMeta || {},
              });
            }
            if (cmp.status === 'fulfilled' && Array.isArray(cmp.value?.campaigns)) {
              setCampaigns(cmp.value.campaigns);
            }
            const [wb, tpl] = agencySettled;
            if (wb.status === 'fulfilled') {
              setWabaConfig(mapApiWabaConfig(wb.value));
            }
            if (tpl.status === 'fulfilled' && Array.isArray(tpl.value?.templates)) {
              setTemplates(tpl.value.templates.map(normalizeApiTemplate));
            }
            setCoreDataLoaded(true);
          }
        } else {
          const [wb, tpl] = await agencyLevelCalls;
          if (wb.status === 'fulfilled') {
            setWabaConfig(mapApiWabaConfig(wb.value));
          }
          if (tpl.status === 'fulfilled' && Array.isArray(tpl.value?.templates)) {
            setTemplates(tpl.value.templates.map(normalizeApiTemplate));
          }
        }
      } catch {
        setLoadFailed(true);
      } finally {
        if (!silent) setLoading(false);
        inFlightPromiseRef.current = null;
      }
    })();

    inFlightPromiseRef.current = run;
    return run;
  }, []);

  useEffect(() => {
    void load(false);
  }, [load]);

  const ensureCoreData = useCallback(() => {
    if (!needCoreDataRef.current) {
      needCoreDataRef.current = true;
      setNeedCoreData(true);
    }
    if (!coreDataLoaded) {
      void load(true, true);
    }
  }, [coreDataLoaded, load]);

  // Listen for cross-component sender updates and active wedding context transitions
  useEffect(() => {
    if (typeof window === 'undefined') return;
    const onSenderChanged = () => {
      void load(true);
    };
    window.addEventListener(WEDDING_SENDER_EVENT, onSenderChanged);
    window.addEventListener(WEDDING_ACTIVE_CHANGED_EVENT, onSenderChanged);
    return () => {
      window.removeEventListener(WEDDING_SENDER_EVENT, onSenderChanged);
      window.removeEventListener(WEDDING_ACTIVE_CHANGED_EVENT, onSenderChanged);
    };
  }, [load]);

  // Real-time cross-device WhatsApp chat & webhook updates via debounced Planner SSE + 60s fallback when SSE offline
  useEffect(() => {
    if (!wedding?._id || typeof window === 'undefined') return;
    const wid = encodeURIComponent(String(wedding._id));
    let es: EventSource | null = null;
    sseOpenRef.current = false;

    try {
      const sseBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
      es = new EventSource(`${sseBase}/api/wedding/planner/weddings/${wid}/events/stream`, {
        withCredentials: true,
      });
      const onUpdate = () => {
        if (sseDebounceTimerRef.current !== null) {
          window.clearTimeout(sseDebounceTimerRef.current);
        }
        sseDebounceTimerRef.current = window.setTimeout(() => {
          sseDebounceTimerRef.current = null;
          void load(true);
        }, 600);
      };
      es.onopen = () => {
        sseOpenRef.current = true;
      };
      es.onerror = () => {
        sseOpenRef.current = false;
      };
      es.addEventListener('chat.message_updated', onUpdate);
      es.addEventListener('chat.pipo_mode_changed', onUpdate);
      es.addEventListener('chat.status_updated', onUpdate);
      es.addEventListener('chat.meta_updated', onUpdate);
      es.addEventListener('reply.text_received', onUpdate);
      es.addEventListener('reply.audio_received', onUpdate);
      es.addEventListener('ceremony.status_changed', onUpdate);
    } catch {
      sseOpenRef.current = false;
    }

    const interval = window.setInterval(() => {
      if (document.visibilityState === 'visible' && !sseOpenRef.current) {
        void load(true);
      }
    }, 60000);

    return () => {
      es?.close();
      sseOpenRef.current = false;
      if (sseDebounceTimerRef.current !== null) {
        window.clearTimeout(sseDebounceTimerRef.current);
        sseDebounceTimerRef.current = null;
      }
      window.clearInterval(interval);
    };
  }, [wedding?._id, load]);

  return useMemo(
    () => ({
      wedding,
      households,
      rooms,
      triage,
      ceremonies,
      groups,
      batches,
      wabaConfig,
      templates,
      campaigns,
      chatTimeline,
      loading,
      loadFailed,
      reload: () => load(false),
      silentReload: () => load(true),
      coreDataLoaded,
      ensureCoreData,
    }),
    [
      wedding,
      households,
      rooms,
      triage,
      ceremonies,
      groups,
      batches,
      wabaConfig,
      templates,
      campaigns,
      chatTimeline,
      loading,
      loadFailed,
      load,
      coreDataLoaded,
      ensureCoreData,
    ]
  );
}

export const WeddingActiveBundleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const value = useActiveWeddingBundleState(true);
  return React.createElement(WeddingActiveBundleContext.Provider, { value }, children);
};

function useActiveWeddingBundleStandalone(skipCoreData: boolean): ActiveWeddingBundleValue {
  return useActiveWeddingBundleState(skipCoreData);
}

export function useActiveWeddingBundle(options?: { skipCoreData?: boolean }): ActiveWeddingBundleValue {
  const skipCoreData = Boolean(options?.skipCoreData);
  const shared = useContext(WeddingActiveBundleContext);
  const shouldUseShared = Boolean(shared);

  useEffect(() => {
    if (shared && !skipCoreData && !shared.coreDataLoaded) {
      shared.ensureCoreData();
    }
  }, [shared, skipCoreData]);

  // eslint-disable-next-line react-hooks/rules-of-hooks
  const standalone = shouldUseShared ? null : useActiveWeddingBundleStandalone(skipCoreData);
  return (shared || standalone)!;
}
