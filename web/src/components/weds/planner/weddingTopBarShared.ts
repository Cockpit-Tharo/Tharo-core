'use client';

import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { weddingApiFetch, WeddingApiError } from '@/weds/lib/apiClient';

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

export function localDateTimeInZoneToIso(
  dateStr: string,
  timeStr: string,
  tz: string
): string | undefined {
  if (!dateStr || !/^\d{4}-\d{2}-\d{2}$/.test(dateStr)) return undefined;
  const safeTime = /^\d{2}:\d{2}$/.test(timeStr || '') ? timeStr : '10:00';
  const [y, mo, d] = dateStr.split('-').map(Number);
  const [h, mi] = safeTime.split(':').map(Number);
  const utcGuess = Date.UTC(y, mo - 1, d, h, mi);
  try {
    const parts = new Intl.DateTimeFormat('en-US', {
      timeZone: tz || 'Asia/Kolkata',
      hour12: false,
      year: 'numeric',
      month: '2-digit',
      day: '2-digit',
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    }).formatToParts(new Date(utcGuess));
    const map = new Map(parts.map((p) => [p.type, p.value]));
    const tzAsUtc = Date.UTC(
      Number(map.get('year')),
      Number(map.get('month')) - 1,
      Number(map.get('day')),
      map.get('hour') === '24' ? 0 : Number(map.get('hour')),
      Number(map.get('minute')),
      Number(map.get('second'))
    );
    return new Date(utcGuess - (tzAsUtc - utcGuess)).toISOString();
  } catch {
    const dt = new Date(`${dateStr}T${safeTime}:00`);
    return Number.isNaN(dt.getTime()) ? undefined : dt.toISOString();
  }
}

export function parseLocalHour(timeStr: string): number | null {
  const m = /^(\d{2}):\d{2}$/.exec((timeStr || '').trim());
  if (!m) return null;
  const h = Number(m[1]);
  return Number.isFinite(h) ? h : null;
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
    name: 'tharo_wedding_thankyou_v1',
    title: 'Post-Wedding Thank-You Note',
    category: 'MARKETING',
    status: 'APPROVED',
    language: 'en',
    body: 'Ghani Khamma {{household_name}}! Thank you from our families for blessing our celebration with your presence and warm wishes: {{portal_link}}',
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

export type WeddingSseEventHandler = (eventType: string, payload: unknown) => void;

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
  sseConnected: boolean;
  canEditActiveWedding: boolean;
  reload: () => Promise<void>;
  silentReload: () => Promise<void>;
  reloadChatTimeline: () => Promise<void>;
  subscribeToWeddingSse: (handler: WeddingSseEventHandler) => () => void;
}

interface InternalWeddingBundleContextValue extends ActiveWeddingBundleValue {
  coreDataLoaded: boolean;
  ensureCoreData: () => void;
}

const WeddingActiveBundleContext = createContext<InternalWeddingBundleContextValue | null>(null);

const SHARED_PLANNER_SSE_EVENTS = [
  'chat.message_updated',
  'chat.pipo_mode_changed',
  'chat.status_updated',
  'chat.meta_updated',
  'reply.text_received',
  'reply.audio_received',
  'ceremony.status_changed',
  'host.design_requested',
  'wedding.esign_approved',
  'host.esign_approved',
  'host.invite_draft_uploaded',
  'host.guest_request_created',
  'host.guest_request_reviewed',
  'family_member_joined',
  'family_slot_claimed',
  'family_member_unlinked',
  'room.published',
  'room.updated',
  'room.hamper_updated',
  'room.key_handover_updated',
  'hospitality_config.updated',
  'hotel_desk_link.updated',
  'pickup.updated',
  'crew.gate_checkin',
  'rsvp.updated',
  'household.updated',
  'household.cap_tightened',
  'household.family_link_lock_changed',
  'wedding.updated',
  'wedding.theme_updated',
  'wedding.theme_published',
  'edit_access.requested',
  'edit_access.resolved',
  'wedding.lead_delegated',
  'host.guest_suggested',
  'issue.created',
  'issue.updated',
] as const;

function isUnauthorizedError(err: unknown): boolean {
  return err instanceof WeddingApiError && (err.status === 401 || err.status === 403);
}

function useActiveWeddingBundleState(
  initialSkipCoreData: boolean,
  enabled = true
): InternalWeddingBundleContextValue {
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
  const [loading, setLoading] = useState(enabled);
  const [loadFailed, setLoadFailed] = useState(false);
  const [sseConnected, setSseConnected] = useState(false);

  const needCoreDataRef = useRef(needCoreData);
  needCoreDataRef.current = needCoreData;
  const enabledRef = useRef(enabled);
  enabledRef.current = enabled;
  const authStoppedRef = useRef(false);
  const requestSeqRef = useRef(0);
  const sseOpenRef = useRef(false);
  const sseDebounceTimerRef = useRef<number | null>(null);
  const chatSseDebounceTimerRef = useRef<number | null>(null);
  const activeWeddingIdRef = useRef<string | null>(null);
  const lastEventIdRef = useRef<string | null>(null);
  activeWeddingIdRef.current = wedding?._id ? String(wedding._id) : null;

  const reloadChatTimeline = useCallback(async () => {
    const wid = activeWeddingIdRef.current;
    if (!wid || authStoppedRef.current) return;
    try {
      const ct = await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wid)}/chats/timeline`);
      if (activeWeddingIdRef.current !== wid) return;
      if (ct) {
        setChatTimeline({
          outboundMessages: ct.outboundMessages || [],
          inboundMessages: ct.inboundMessages || [],
          threadMeta: ct.threadMeta || {},
        });
      }
    } catch (err) {
      if (isUnauthorizedError(err)) {
        authStoppedRef.current = true;
        if (typeof window !== 'undefined') {
          window.dispatchEvent(new CustomEvent('tharo:wedding-auth-required'));
        }
      }
    }
  }, []);
  const sseSubscribersRef = useRef<Set<WeddingSseEventHandler>>(new Set());
  const inFlightRef = useRef<{ promise: Promise<void>; includesCore: boolean } | null>(null);
  const currentWeddingIdRef = useRef<string | null>(null);

  const subscribeToWeddingSse = useCallback((handler: WeddingSseEventHandler) => {
    sseSubscribersRef.current.add(handler);
    return () => {
      sseSubscribersRef.current.delete(handler);
    };
  }, []);

  const load = useCallback(async (silent = false, forceCoreData = false) => {
    if (!enabledRef.current || authStoppedRef.current) return;

    const fetchCore = forceCoreData || needCoreDataRef.current;

    if (inFlightRef.current) {
      if (inFlightRef.current.includesCore || !fetchCore) {
        return inFlightRef.current.promise;
      }
      // Wait for light load to finish, then fetch only the missing core endpoints
      await inFlightRef.current.promise.catch(() => {});
      if (!enabledRef.current || authStoppedRef.current) return;
      const wid = currentWeddingIdRef.current;
      if (wid) {
        const coreSeq = ++requestSeqRef.current;
        const encodedWid = encodeURIComponent(wid);
        const [ov, hh, tr, rm, gr, pk, ct] = await Promise.allSettled([
          weddingApiFetch(`/planner/weddings/${encodedWid}/overview`),
          weddingApiFetch(`/planner/weddings/${encodedWid}/households`),
          weddingApiFetch(`/planner/weddings/${encodedWid}/replies/triage`),
          weddingApiFetch(`/planner/weddings/${encodedWid}/rooms`),
          weddingApiFetch(`/planner/weddings/${encodedWid}/groups`),
          weddingApiFetch(`/planner/weddings/${encodedWid}/pickups`),
          weddingApiFetch(`/planner/weddings/${encodedWid}/chats/timeline`),
        ]);
        if (coreSeq !== requestSeqRef.current) return;
        const hitAuth = [ov, hh, tr, rm, gr, pk, ct].some(
          (r) => r.status === 'rejected' && isUnauthorizedError(r.reason)
        );
        if (hitAuth) {
          authStoppedRef.current = true;
          setCoreDataLoaded(false);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('tharo:wedding-auth-required'));
          }
          return;
        }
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
        const criticalSucceeded =
          ov.status === 'fulfilled' || hh.status === 'fulfilled';
        if (criticalSucceeded) {
          setCoreDataLoaded(true);
        }
        setLoading(false);
        return;
      }
    }

    const seq = ++requestSeqRef.current;
    let run: Promise<void> | undefined;
    run = (async () => {
      if (!silent) setLoading(true);
      setLoadFailed(false);
      try {
        const weddingsRes = await weddingApiFetch('/planner/weddings');
        if (seq !== requestSeqRef.current) return;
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
        currentWeddingIdRef.current = selected?._id ? String(selected._id) : null;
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
            if (seq !== requestSeqRef.current) return;
            const hitAuth =
              (cmp.status === 'rejected' && isUnauthorizedError(cmp.reason)) ||
              agencySettled.some((r) => r.status === 'rejected' && isUnauthorizedError(r.reason));
            if (hitAuth) {
              authStoppedRef.current = true;
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('tharo:wedding-auth-required'));
              }
              return;
            }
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
            if (seq !== requestSeqRef.current) return;
            const allSettled = [ov, hh, tr, rm, gr, pk, ct, cmp, ...agencySettled];
            if (allSettled.some((r) => r.status === 'rejected' && isUnauthorizedError(r.reason))) {
              authStoppedRef.current = true;
              setCoreDataLoaded(false);
              if (typeof window !== 'undefined') {
                window.dispatchEvent(new CustomEvent('tharo:wedding-auth-required'));
              }
              return;
            }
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
            if (wb.status === 'fulfilled') setWabaConfig(mapApiWabaConfig(wb.value));
            if (tpl.status === 'fulfilled' && Array.isArray(tpl.value?.templates)) {
              setTemplates(tpl.value.templates.map(normalizeApiTemplate));
            }
            // Only mark core data loaded if critical core endpoints actually succeeded
            if (ov.status === 'fulfilled' || hh.status === 'fulfilled') {
              setCoreDataLoaded(true);
            } else {
              setCoreDataLoaded(false);
              setLoadFailed(true);
            }
          }
        } else {
          const [wb, tpl] = await agencyLevelCalls;
          if (seq !== requestSeqRef.current) return;
          if (
            (wb.status === 'rejected' && isUnauthorizedError(wb.reason)) ||
            (tpl.status === 'rejected' && isUnauthorizedError(tpl.reason))
          ) {
            authStoppedRef.current = true;
            if (typeof window !== 'undefined') {
              window.dispatchEvent(new CustomEvent('tharo:wedding-auth-required'));
            }
            return;
          }
          if (wb.status === 'fulfilled') setWabaConfig(mapApiWabaConfig(wb.value));
          if (tpl.status === 'fulfilled' && Array.isArray(tpl.value?.templates)) {
            setTemplates(tpl.value.templates.map(normalizeApiTemplate));
          }
        }
      } catch (err) {
        if (seq !== requestSeqRef.current) return;
        if (isUnauthorizedError(err)) {
          authStoppedRef.current = true;
          setCoreDataLoaded(false);
          if (typeof window !== 'undefined') {
            window.dispatchEvent(new CustomEvent('tharo:wedding-auth-required'));
          }
          return;
        }
        setLoadFailed(true);
      } finally {
        if (seq === requestSeqRef.current) setLoading(false);
        if (run && inFlightRef.current?.promise === run) {
          inFlightRef.current = null;
        }
      }
    })();

    inFlightRef.current = { promise: run, includesCore: fetchCore };
    return run;
  }, []);

  useEffect(() => {
    if (!enabled) return;
    authStoppedRef.current = false;
    void load(false);
  }, [enabled, load]);

  const ensureCoreData = useCallback(() => {
    if (!enabledRef.current || authStoppedRef.current) return;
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
    if (!enabled || typeof window === 'undefined') return;
    const onSenderChanged = () => {
      void load(true);
    };
    const onAuthRequired = () => {
      authStoppedRef.current = true;
    };
    window.addEventListener(WEDDING_SENDER_EVENT, onSenderChanged);
    window.addEventListener(WEDDING_ACTIVE_CHANGED_EVENT, onSenderChanged);
    window.addEventListener('tharo:wedding-session-updated', onSenderChanged);
    window.addEventListener('tharo:wedding-auth-required', onAuthRequired);
    return () => {
      window.removeEventListener(WEDDING_SENDER_EVENT, onSenderChanged);
      window.removeEventListener(WEDDING_ACTIVE_CHANGED_EVENT, onSenderChanged);
      window.removeEventListener('tharo:wedding-session-updated', onSenderChanged);
      window.removeEventListener('tharo:wedding-auth-required', onAuthRequired);
    };
  }, [enabled, load]);

  // Single shared, debounced (400ms) Planner SSE hub with exponential backoff & 401/403 stop-retry guard
  useEffect(() => {
    if (!enabled || !wedding?._id || typeof window === 'undefined' || authStoppedRef.current) {
      return;
    }
    const wid = encodeURIComponent(String(wedding._id));
    let es: EventSource | null = null;
    let disposed = false;
    let retryTimer: number | null = null;
    let backoffMs = 2000;
    const MAX_BACKOFF_MS = 30000;
    sseOpenRef.current = false;

    const clearTimers = () => {
      if (retryTimer !== null) {
        window.clearTimeout(retryTimer);
        retryTimer = null;
      }
      if (sseDebounceTimerRef.current !== null) {
        window.clearTimeout(sseDebounceTimerRef.current);
        sseDebounceTimerRef.current = null;
      }
      if (chatSseDebounceTimerRef.current !== null) {
        window.clearTimeout(chatSseDebounceTimerRef.current);
        chatSseDebounceTimerRef.current = null;
      }
    };

    const scheduleReconnect = () => {
      if (disposed || authStoppedRef.current || retryTimer !== null) return;
      const delay = backoffMs;
      backoffMs = Math.min(MAX_BACKOFF_MS, backoffMs * 2);
      retryTimer = window.setTimeout(() => {
        retryTimer = null;
        if (!disposed && !authStoppedRef.current) connect();
      }, delay);
    };

    const connect = () => {
      if (disposed || authStoppedRef.current) return;
      try {
        const sseBase = (process.env.NEXT_PUBLIC_API_URL || '').trim().replace(/\/+$/, '');
        const lastIdQuery = lastEventIdRef.current
          ? `?lastEventId=${encodeURIComponent(lastEventIdRef.current)}`
          : '';
        const nextEs = new EventSource(
          `${sseBase}/api/wedding/planner/weddings/${wid}/events/stream${lastIdQuery}`,
          { withCredentials: true }
        );
        es = nextEs;

        nextEs.onopen = () => {
          if (disposed) {
            nextEs.close();
            return;
          }
          backoffMs = 2000;
          sseOpenRef.current = true;
          setSseConnected(true);
          if (lastEventIdRef.current) {
            void reloadChatTimeline();
          }
        };

        nextEs.onerror = () => {
          sseOpenRef.current = false;
          setSseConnected(false);
          nextEs.close();
          if (es === nextEs) es = null;
          if (disposed || authStoppedRef.current) return;

          // 401/403 stop-retry guard before scheduling reconnect
          void fetch(`${sseBase}/api/wedding/planner/agency`, { credentials: 'include' })
            .then((res) => {
              if (disposed) return;
              if (res.status === 401 || res.status === 403) {
                authStoppedRef.current = true;
                clearTimers();
                window.dispatchEvent(new CustomEvent('tharo:wedding-auth-required'));
                return;
              }
              scheduleReconnect();
            })
            .catch(() => {
              if (!disposed && !authStoppedRef.current) scheduleReconnect();
            });
        };

        const dispatchSseEvent = (eventType: string) => (evt: Event) => {
          const msgEvt = evt as MessageEvent;
          let payload: any = null;
          const raw = msgEvt?.data;
          if (typeof raw === 'string' && raw) {
            try {
              payload = JSON.parse(raw);
            } catch {
              payload = raw;
            }
          }
          const evtId = msgEvt?.lastEventId || payload?.eventId;
          if (typeof evtId === 'string' && evtId.trim()) {
            lastEventIdRef.current = evtId.trim();
          }
          sseSubscribersRef.current.forEach((handler) => {
            try {
              handler(eventType, payload);
            } catch {
              // Isolate subscriber errors
            }
          });
          const isChatScopedEvent =
            eventType.startsWith('chat.') || eventType.startsWith('reply.');
          if (isChatScopedEvent) {
            window.dispatchEvent(
              new CustomEvent('tharo:wedding-chat-sse', { detail: { eventType, payload } })
            );
            const data = payload?.data || payload || {};
            const needsFullBundleSync = Boolean(
              data?.assignedWeddingId || data?.linkedHouseholdId
            );
            if (!needsFullBundleSync) {
              if (chatSseDebounceTimerRef.current !== null) {
                window.clearTimeout(chatSseDebounceTimerRef.current);
              }
              chatSseDebounceTimerRef.current = window.setTimeout(() => {
                chatSseDebounceTimerRef.current = null;
                void reloadChatTimeline();
              }, 280);
              return;
            }
          }
          if (sseDebounceTimerRef.current !== null) {
            window.clearTimeout(sseDebounceTimerRef.current);
          }
          sseDebounceTimerRef.current = window.setTimeout(() => {
            sseDebounceTimerRef.current = null;
            void load(true);
          }, 400);
        };

        for (const eventType of SHARED_PLANNER_SSE_EVENTS) {
          nextEs.addEventListener(eventType, dispatchSseEvent(eventType));
        }
      } catch {
        sseOpenRef.current = false;
        setSseConnected(false);
        scheduleReconnect();
      }
    };

    connect();

    const interval = window.setInterval(() => {
      if (
        !disposed &&
        !authStoppedRef.current &&
        document.visibilityState === 'visible' &&
        !sseOpenRef.current
      ) {
        void load(true);
      }
    }, 60000);

    return () => {
      disposed = true;
      es?.close();
      sseOpenRef.current = false;
      setSseConnected(false);
      clearTimers();
      window.clearInterval(interval);
    };
  }, [enabled, wedding?._id, load]);

  const reload = useCallback(() => load(false), [load]);
  const silentReload = useCallback(async () => {
    await load(true);
    if (typeof window !== 'undefined') {
      window.dispatchEvent(new CustomEvent('tharo:wedding-bundle-synced'));
    }
  }, [load]);
  const canEditActiveWedding = wedding?.myAccess !== 'view';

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
      sseConnected,
      canEditActiveWedding,
      reload,
      silentReload,
      reloadChatTimeline,
      subscribeToWeddingSse,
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
      sseConnected,
      canEditActiveWedding,
      reload,
      silentReload,
      reloadChatTimeline,
      subscribeToWeddingSse,
      coreDataLoaded,
      ensureCoreData,
    ]
  );
}

export const WeddingActiveBundleProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const value = useActiveWeddingBundleState(true, true);
  return React.createElement(WeddingActiveBundleContext.Provider, { value }, children);
};

export function useActiveWeddingBundle(options?: { skipCoreData?: boolean }): ActiveWeddingBundleValue {
  const skipCoreData = Boolean(options?.skipCoreData);
  const shared = useContext(WeddingActiveBundleContext);
  // Always called unconditionally (disabled when inside WeddingActiveBundleProvider)
  const standalone = useActiveWeddingBundleState(skipCoreData, !shared);

  useEffect(() => {
    if (shared && !skipCoreData && !shared.coreDataLoaded) {
      shared.ensureCoreData();
    }
  }, [shared, skipCoreData]);

  return shared || standalone;
}
