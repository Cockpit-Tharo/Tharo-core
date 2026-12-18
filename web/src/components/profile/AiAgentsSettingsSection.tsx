'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Tenant } from '@/types';
import { apiClient, fetchVerifiedUserRole, getStoredTenantId, getVerifiedUserRole } from '@/lib/api';
import { useBranch } from '@/context/BranchContext';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import {
  Activity,
  AlertCircle,
  ArrowRight,
  BarChart3,
  Bot,
  CheckCircle2,
  Cpu,
  Eye,
  EyeOff,
  Info,
  Key,
  Loader2,
  MessageSquare,
  Play,
  RefreshCw,
  RotateCcw,
  Save,
  Send,
  ShieldCheck,
  Sparkles,
  UserCheck,
  Zap,
} from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

export interface AiAgentsSettingsSectionProps {
  tenant: Tenant | null;
  userRole?: string;
}

type StudioTab = 'setup' | 'playground' | 'usage';
type KeyMode = 'default_pipo' | 'byok';
type ProviderId = 'openai' | 'anthropic' | 'gemini' | 'groq' | 'custom';
type UsageRangeDays = '7' | '30' | '90';

interface ProviderSpec {
  value: ProviderId;
  label: string;
  defaultModel: string;
  presets: string[];
}

const PROVIDER_SPECS: ProviderSpec[] = [
  {
    value: 'openai',
    label: 'OpenAI',
    defaultModel: 'gpt-4o-mini',
    presets: ['gpt-4o-mini', 'gpt-4o'],
  },
  {
    value: 'anthropic',
    label: 'Anthropic (Claude)',
    defaultModel: 'claude-3-5-haiku-latest',
    presets: ['claude-3-5-haiku-latest', 'claude-3-5-sonnet-latest'],
  },
  {
    value: 'gemini',
    label: 'Google Gemini',
    defaultModel: 'gemini-2.5-flash',
    presets: ['gemini-2.5-flash', 'gemini-2.5-pro'],
  },
  {
    value: 'groq',
    label: 'Groq',
    presets: ['llama-3.3-70b-versatile', 'llama-3.1-8b-instant'],
    defaultModel: 'llama-3.3-70b-versatile',
  },
  {
    value: 'custom',
    label: 'OpenAI-Compatible Custom Endpoint',
    defaultModel: 'gpt-4o-mini',
    presets: ['gpt-4o-mini', 'llama-3.3-70b-versatile'],
  },
];

const FIELD_CLASS =
  'w-full h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/[0.10] bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.10] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:border-slate-400/70 dark:focus:border-white/25 focus:ring-1 focus:ring-slate-400/40';

interface AgentOption {
  _id: string;
  id?: string;
  name: string;
  role?: string;
  email?: string;
}

interface PlaygroundTurn {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  keySource?: 'default_pipo' | 'byok';
  provider?: string;
  model?: string;
  totalTokens?: number;
  handoff?: boolean;
  latencyMs?: number;
}

interface DailyUsagePoint {
  date: string;
  label: string;
  totalTokens: number;
  calls: number;
  defaultTokens: number;
  byokTokens: number;
}

interface ModeBreakdownRow {
  mode: string;
  label: string;
  calls: number;
  tokens: number;
  credits: number;
}

interface ModelBreakdownRow {
  key: string;
  modelLabel: string;
  providerLabel: string;
  keySource: 'default_pipo' | 'byok';
  calls: number;
  tokens: number;
  credits: number;
}

interface UsageDashboardData {
  totalCalls: number;
  totalTokens: number;
  byokCalls: number;
  pipoCreditsUsed: number;
  daily: DailyUsagePoint[];
  byMode: ModeBreakdownRow[];
  byModel: ModelBreakdownRow[];
}

function isHiddenDefaultModelId(model?: string): boolean {
  return Boolean(model && /gemini-3\.1-flash-lite/i.test(model));
}

function formatSafeProvider(provider?: string, keySource?: string): string {
  if (keySource === 'default_pipo') return 'Pipo Default';
  switch (String(provider || '').toLowerCase()) {
    case 'openai':
      return 'OpenAI';
    case 'anthropic':
      return 'Anthropic';
    case 'gemini':
      return 'Google Gemini';
    case 'groq':
      return 'Groq';
    case 'custom':
      return 'Custom Endpoint';
    default:
      return provider ? String(provider) : 'Pipo Default';
  }
}

function formatSafeModel(model?: string, keySource?: string): string {
  if (keySource === 'default_pipo' || !model || isHiddenDefaultModelId(model)) {
    return 'Pipo Default AI (Built-in Credits)';
  }
  return model;
}

function formatModeLabel(mode: string): string {
  switch (mode) {
    case 'auto_reply':
      return 'Auto Reply';
    case 'summary':
      return 'Chat Summary';
    case 'polish':
      return 'Draft Polish';
    case 'suggest_reply':
      return 'Smart Reply Suggest';
    case 'playground':
      return 'Studio Playground';
    case 'group_summary':
      return 'Group Summary';
    case 'pipo_copilot':
      return 'Pipo Copilot';
    case 'voice_analysis':
      return 'Voice Call Analysis';
    default:
      return mode.replace(/_/g, ' ').replace(/\b\w/g, (c) => c.toUpperCase());
  }
}

function normalizeProvider(raw?: string): ProviderId {
  const lower = String(raw || '').toLowerCase();
  if (lower === 'openai' || lower === 'anthropic' || lower === 'gemini' || lower === 'groq' || lower === 'custom') {
    return lower;
  }
  return 'openai';
}

function formatShortDate(rawDate: string): string {
  if (!rawDate) return '';
  const parsed = new Date(rawDate);
  if (Number.isNaN(parsed.getTime())) return rawDate.slice(5, 10) || rawDate;
  return parsed.toLocaleDateString('en-IN', { day: '2-digit', month: 'short' });
}

function CustomUsageTooltip({
  active,
  payload,
  label,
}: {
  active?: boolean;
  payload?: Array<{ dataKey?: string; value?: number; name?: string; payload?: DailyUsagePoint }>;
  label?: string;
}) {
  if (!active || !payload || payload.length === 0) return null;
  const pt = payload[0]?.payload;
  const totalTok = Number(pt?.totalTokens ?? 0);
  const defTok = Number(pt?.defaultTokens ?? 0);
  const byokTok = Number(pt?.byokTokens ?? 0);
  const calls = Number(pt?.calls ?? 0);

  return (
    <div className="rounded-xl px-3 py-2 bg-white/95 dark:bg-[#1C1C22]/95 border border-slate-200/85 dark:border-white/15 backdrop-blur-xl shadow-lg text-[11.5px] text-slate-800 dark:text-zinc-100 space-y-1 tabular-nums">
      <div className="font-semibold text-slate-900 dark:text-white">
        {label || pt?.date}
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="text-slate-500 dark:text-zinc-400">Calls</span>
        <span className="font-semibold">{calls.toLocaleString()}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
          <span className="w-2 h-2 rounded-full bg-[#0f766e]" />
          <span>Pipo Default</span>
        </span>
        <span className="font-semibold">{defTok.toLocaleString()}</span>
      </div>
      <div className="flex items-center justify-between gap-4">
        <span className="inline-flex items-center gap-1.5 text-slate-600 dark:text-zinc-300">
          <span className="w-2 h-2 rounded-full bg-emerald-500" />
          <span>Own AI Key (BYOK)</span>
        </span>
        <span className="font-semibold">{byokTok.toLocaleString()}</span>
      </div>
      <div className="pt-1 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-4 font-semibold text-slate-900 dark:text-white">
        <span>Total Tokens</span>
        <span>{totalTok.toLocaleString()}</span>
      </div>
    </div>
  );
}

export const AiAgentsSettingsSection: React.FC<AiAgentsSettingsSectionProps> = ({
  tenant,
  userRole,
}) => {
  const { isSuperAdmin } = useBranch();
  const tenantSlug = tenant?.slug || '';
  const effectiveTenantId =
    tenant?.id || tenantSlug || getStoredTenantId() || 'tharo-demo';
  const tenantQuery = useMemo(() => {
    const params = new URLSearchParams({ tenantId: effectiveTenantId });
    if (tenantSlug) {
      params.set('slug', tenantSlug);
    }
    return params.toString();
  }, [effectiveTenantId, tenantSlug]);

  const [verifiedRole, setVerifiedRole] = useState<string>(() => getVerifiedUserRole());
  useEffect(() => {
    let active = true;
    const syncRole = () => {
      if (active) setVerifiedRole(getVerifiedUserRole());
    };
    syncRole();
    void fetchVerifiedUserRole().then((resolved) => {
      if (active) setVerifiedRole(resolved);
    });
    window.addEventListener('tharo:role_verified', syncRole);
    window.addEventListener('tharo:auth_changed', syncRole);
    return () => {
      active = false;
      window.removeEventListener('tharo:role_verified', syncRole);
      window.removeEventListener('tharo:auth_changed', syncRole);
    };
  }, []);

  const canConfigureKeys = useMemo(() => {
    const resolved = String(userRole || verifiedRole || 'VIEWER').trim();
    if (isSuperAdmin) return true;
    if (!resolved) return false;
    if (/^(agent|viewer|staff|receptionist)$/i.test(resolved)) return false;
    return /^(super_admin|tenant_admin|admin|owner)$/i.test(resolved);
  }, [userRole, verifiedRole, isSuperAdmin]);

  const canViewUsage = canConfigureKeys;

  const [activeTab, setActiveTab] = useState<StudioTab>('setup');
  const effectiveActiveTab: StudioTab =
    !canConfigureKeys && activeTab !== 'playground' ? 'playground' : activeTab;
  const initialTabResolvedRef = useRef(false);

  // Setup state
  const [loadingConfig, setLoadingConfig] = useState(true);
  const [savingConfig, setSavingConfig] = useState(false);
  const [resettingConfig, setResettingConfig] = useState(false);
  const [testingKey, setTestingKey] = useState(false);
  const [configNotice, setConfigNotice] = useState<{ type: 'success' | 'error'; text: string } | null>(null);

  const [isByokConfigured, setIsByokConfigured] = useState(false);
  const [keyMode, setKeyMode] = useState<KeyMode>('default_pipo');
  const [provider, setProvider] = useState<ProviderId>('openai');
  const [model, setModel] = useState<string>('gpt-4o-mini');
  const [customEndpoint, setCustomEndpoint] = useState<string>('');
  const [apiKeyInput, setApiKeyInput] = useState<string>('');
  const [showApiKey, setShowApiKey] = useState(false);
  const [hasCustomApiKey, setHasCustomApiKey] = useState(false);

  const [maxRepliesPerConv, setMaxRepliesPerConv] = useState<string>('0');
  const [handoffAgentId, setHandoffAgentId] = useState<string>('');
  const [agents, setAgents] = useState<AgentOption[]>([]);

  const [testResult, setTestResult] = useState<{
    ok: boolean;
    message: string;
    latencyMs?: number;
  } | null>(null);

  const [resetAnchorEl, setResetAnchorEl] = useState<HTMLElement | null>(null);

  // Playground state
  const [turns, setTurns] = useState<PlaygroundTurn[]>([]);
  const [composerText, setComposerText] = useState('');
  const [sendingTurn, setSendingTurn] = useState(false);
  const [playgroundError, setPlaygroundError] = useState<string | null>(null);
  const chatScrollRef = useRef<HTMLDivElement>(null);
  const turnSeqRef = useRef(0);

  // Usage state
  const [usageDays, setUsageDays] = useState<UsageRangeDays>('30');
  const [loadingUsage, setLoadingUsage] = useState(false);
  const [usageError, setUsageError] = useState<string | null>(null);
  const [usageData, setUsageData] = useState<UsageDashboardData | null>(null);

  const currentProviderSpec = useMemo(
    () => PROVIDER_SPECS.find((p) => p.value === provider) || PROVIDER_SPECS[0],
    [provider]
  );

  // Load AI config + team agents on mount
  const loadConfigAndAgents = useCallback(async () => {
    if (!effectiveTenantId) {
      setLoadingConfig(false);
      return;
    }
    setLoadingConfig(true);
    setConfigNotice(null);
    try {
      const [cfgRaw, agentsRes] = await Promise.all([
        apiClient<Record<string, unknown>>(`/api/ai/config?${tenantQuery}`),
        apiClient<{ agents?: AgentOption[] }>('/api/agents').catch(() => ({ agents: [] })),
      ]);

      const cfg = ((cfgRaw?.config as Record<string, unknown>) || cfgRaw || {}) as Record<string, unknown>;
      const configured = Boolean(cfg.configured ?? (cfg.keyMode === 'byok'));
      const resolvedKeyMode: KeyMode =
        cfg.keyMode === 'byok' || configured ? 'byok' : 'default_pipo';
      const resolvedProvider = normalizeProvider(
        typeof cfg.provider === 'string' && !(resolvedKeyMode === 'default_pipo' && cfg.provider === 'gemini')
          ? cfg.provider
          : resolvedKeyMode === 'byok'
            ? String(cfg.provider || 'openai')
            : 'openai'
      );
      const spec = PROVIDER_SPECS.find((p) => p.value === resolvedProvider) || PROVIDER_SPECS[0];
      const rawModel = typeof cfg.model === 'string' ? cfg.model.trim() : '';
      const safeModel =
        rawModel && !isHiddenDefaultModelId(rawModel) ? rawModel : spec.defaultModel;

      setIsByokConfigured(configured);
      setKeyMode(resolvedKeyMode);
      setProvider(resolvedProvider);
      setModel(safeModel);
      setCustomEndpoint(String(cfg.customEndpoint ?? cfg.baseUrl ?? ''));
      setHasCustomApiKey(Boolean(cfg.hasCustomApiKey ?? cfg.hasApiKey));
      setApiKeyInput('');
      setMaxRepliesPerConv(String(Math.max(0, Number(cfg.autoReplyMaxPerConversation ?? 0) || 0)));
      setHandoffAgentId(String(cfg.handoffAgentId ?? ''));
      setAgents(Array.isArray(agentsRes?.agents) ? agentsRes.agents : []);

      if (!initialTabResolvedRef.current) {
        initialTabResolvedRef.current = true;
        setActiveTab(!canConfigureKeys || configured ? 'playground' : 'setup');
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Could not load AI configuration';
      if (/tenant not found|not found/i.test(msg)) {
        // Ignore unseeded demo tenant 404s gracefully and keep Pipo Default UI active
        setConfigNotice(null);
        if (!initialTabResolvedRef.current) {
          initialTabResolvedRef.current = true;
          setActiveTab(canConfigureKeys ? 'setup' : 'playground');
        }
      } else {
        setConfigNotice({ type: 'error', text: msg });
      }
    } finally {
      setLoadingConfig(false);
    }
  }, [effectiveTenantId, tenantQuery, canConfigureKeys]);

  useEffect(() => {
    let active = true;
    queueMicrotask(() => {
      if (active) {
        void loadConfigAndAgents();
      }
    });
    return () => {
      active = false;
    };
  }, [loadConfigAndAgents]);

  // Fetch usage telemetry when Usage tab is active
  const loadUsage = useCallback(async () => {
    if (!effectiveTenantId || !canViewUsage) return;
    setLoadingUsage(true);
    setUsageError(null);
    try {
      const tz =
        typeof Intl !== 'undefined'
          ? Intl.DateTimeFormat().resolvedOptions().timeZone || 'Asia/Kolkata'
          : 'Asia/Kolkata';

      const res = await apiClient<Record<string, unknown>>(
        `/api/ai/usage?${tenantQuery}&days=${usageDays}&tz=${encodeURIComponent(tz)}`
      );

      const summary = ((res?.totals || res?.summary || res) as Record<string, unknown>) || {};
      const totalCalls = Number(summary.totalCalls ?? summary.calls ?? 0) || 0;
      const totalTokens = Number(summary.totalTokens ?? summary.tokens ?? 0) || 0;
      const byokCalls = Number(summary.byokCalls ?? 0) || 0;
      const pipoCreditsUsed =
        Number(
          summary.pipoCreditsUsed ??
            summary.creditsUsed ??
            summary.totalCreditsCharged ??
            summary.creditsCharged ??
            0
        ) || 0;

      const rawDaily = Array.isArray(res?.daily)
        ? (res.daily as Array<Record<string, unknown>>)
        : Array.isArray(res?.dailyUsage)
          ? (res.dailyUsage as Array<Record<string, unknown>>)
          : [];

      const daily: DailyUsagePoint[] = rawDaily.map((d) => {
        const dateStr = String(d.date ?? d._id ?? d.day ?? '');
        const defaultTokens = Number(d.defaultTokens ?? d.defaultPipoTokens ?? 0) || 0;
        const byokTokens = Number(d.byokTokens ?? 0) || 0;
        const rowTokens =
          Number(d.totalTokens ?? d.tokens ?? defaultTokens + byokTokens) || 0;
        return {
          date: dateStr,
          label: formatShortDate(dateStr),
          totalTokens: rowTokens,
          calls: Number(d.calls ?? d.totalCalls ?? 0) || 0,
          defaultTokens,
          byokTokens,
        };
      });

      const rawByMode = res?.byMode;
      const byModeList: Array<Record<string, unknown>> = Array.isArray(rawByMode)
        ? (rawByMode as Array<Record<string, unknown>>)
        : rawByMode && typeof rawByMode === 'object'
          ? Object.entries(rawByMode as Record<string, Record<string, unknown>>).map(
              ([modeKey, val]) => ({ mode: modeKey, ...(val || {}) })
            )
          : [];

      const byMode: ModeBreakdownRow[] = byModeList.map((row) => {
        const modeId = String(row.mode ?? row._id ?? 'auto_reply');
        return {
          mode: modeId,
          label: formatModeLabel(modeId),
          calls: Number(row.calls ?? row.count ?? 0) || 0,
          tokens: Number(row.tokens ?? row.totalTokens ?? 0) || 0,
          credits: Number(row.credits ?? row.creditsCharged ?? 0) || 0,
        };
      });

      const rawByModel = res?.byModel ?? res?.byModelSource ?? res?.byProvider;
      const byModelList: Array<Record<string, unknown>> = Array.isArray(rawByModel)
        ? (rawByModel as Array<Record<string, unknown>>)
        : [];

      const byModel: ModelBreakdownRow[] = byModelList.map((row, idx) => {
        const keySource: 'default_pipo' | 'byok' =
          row.keySource === 'byok' ? 'byok' : 'default_pipo';
        const rawModelStr = typeof row.model === 'string' ? row.model : undefined;
        const rawProvStr = typeof row.provider === 'string' ? row.provider : undefined;
        return {
          key: `${keySource}-${rawProvStr || 'pipo'}-${rawModelStr || idx}`,
          modelLabel: formatSafeModel(rawModelStr, keySource),
          providerLabel: formatSafeProvider(rawProvStr, keySource),
          keySource,
          calls: Number(row.calls ?? row.count ?? 0) || 0,
          tokens: Number(row.tokens ?? row.totalTokens ?? 0) || 0,
          credits: Number(row.credits ?? row.creditsCharged ?? 0) || 0,
        };
      });

      setUsageData({
        totalCalls,
        totalTokens,
        byokCalls,
        pipoCreditsUsed,
        daily,
        byMode,
        byModel,
      });
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Unable to fetch AI usage telemetry';
      if (/tenant not found|not found/i.test(msg)) {
        setUsageError(null);
        setUsageData(null);
      } else {
        setUsageError(msg);
      }
    } finally {
      setLoadingUsage(false);
    }
  }, [effectiveTenantId, tenantQuery, canViewUsage, usageDays]);

  useEffect(() => {
    if (effectiveActiveTab !== 'usage' || !canViewUsage) return;
    let active = true;
    queueMicrotask(() => {
      if (active) {
        void loadUsage();
      }
    });
    return () => {
      active = false;
    };
  }, [effectiveActiveTab, canViewUsage, loadUsage]);

  useEffect(() => {
    if (chatScrollRef.current) {
      chatScrollRef.current.scrollTop = chatScrollRef.current.scrollHeight;
    }
  }, [turns, sendingTurn]);

  const handleProviderChange = (nextVal: string) => {
    const nextProvider = normalizeProvider(nextVal);
    const prevSpec = PROVIDER_SPECS.find((p) => p.value === provider);
    const nextSpec = PROVIDER_SPECS.find((p) => p.value === nextProvider) || PROVIDER_SPECS[0];
    setProvider(nextProvider);
    setTestResult(null);
    if (!model.trim() || prevSpec?.presets.includes(model) || model === prevSpec?.defaultModel) {
      setModel(nextSpec.defaultModel);
    }
  };

  const handleTestKey = async () => {
    if (!effectiveTenantId) return;
    if (!hasCustomApiKey && !apiKeyInput.trim()) {
      setTestResult({
        ok: false,
        message: 'Paste an API key first to test provider connectivity',
      });
      return;
    }
    if (provider === 'custom' && !customEndpoint.trim()) {
      setTestResult({
        ok: false,
        message: 'Enter a Base URL for your OpenAI-compatible endpoint',
      });
      return;
    }

    setTestingKey(true);
    setTestResult(null);
    const startedAt = performance.now();
    try {
      const res = await apiClient<Record<string, unknown>>(
        `/api/ai/test?${tenantQuery}`,
        {
          method: 'POST',
          body: JSON.stringify({
            tenantId: effectiveTenantId,
            provider,
            model: model.trim() || currentProviderSpec.defaultModel,
            ...(provider === 'custom' && customEndpoint.trim()
              ? { customEndpoint: customEndpoint.trim(), baseUrl: customEndpoint.trim() }
              : {}),
            ...(apiKeyInput.trim()
              ? { customApiKey: apiKeyInput.trim(), apiKey: apiKeyInput.trim() }
              : {}),
          }),
        }
      );

      const ok = res?.ok !== false && res?.valid !== false && res?.success !== false;
      const measuredMs =
        typeof res?.latencyMs === 'number'
          ? Math.round(res.latencyMs)
          : typeof res?.latency === 'number'
            ? Math.round(res.latency)
            : Math.round(performance.now() - startedAt);

      setTestResult({
        ok,
        latencyMs: measuredMs,
        message: ok
          ? String(res?.message || `Connected to ${formatSafeProvider(provider, 'byok')}`)
          : String(res?.error || res?.message || 'Connection check failed'),
      });
    } catch (err: unknown) {
      const measuredMs = Math.round(performance.now() - startedAt);
      setTestResult({
        ok: false,
        latencyMs: measuredMs,
        message: err instanceof Error ? err.message : 'Key verification failed',
      });
    } finally {
      setTestingKey(false);
    }
  };

  const handleSaveConfig = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!effectiveTenantId) return;
    setConfigNotice(null);

    if (keyMode === 'byok') {
      if (!hasCustomApiKey && !apiKeyInput.trim()) {
        setConfigNotice({
          type: 'error',
          text: 'Paste your provider API key before saving Own AI Key (BYOK) mode',
        });
        return;
      }
      if (provider === 'custom' && !/^https?:\/\/.+/i.test(customEndpoint.trim())) {
        setConfigNotice({
          type: 'error',
          text: 'Enter a valid http:// or https:// Base URL for your custom endpoint',
        });
        return;
      }
    }

    setSavingConfig(true);
    try {
      const parsedCap = Math.max(0, Math.round(Number(maxRepliesPerConv) || 0));
      const resolvedModel =
        keyMode === 'byok'
          ? model.trim() || currentProviderSpec.defaultModel
          : undefined;

      await apiClient(`/api/ai/config?${tenantQuery}`, {
        method: 'POST',
        body: JSON.stringify({
          tenantId: effectiveTenantId,
          keyMode,
          ...(keyMode === 'byok'
            ? {
                provider,
                model: resolvedModel,
                ...(provider === 'custom'
                  ? { customEndpoint: customEndpoint.trim(), baseUrl: customEndpoint.trim() }
                  : { customEndpoint: '' }),
                ...(apiKeyInput.trim()
                  ? { customApiKey: apiKeyInput.trim(), apiKey: apiKeyInput.trim() }
                  : {}),
              }
            : {}),
          autoReplyMaxPerConversation: parsedCap,
          handoffAgentId: handoffAgentId || '',
        }),
      });

      const nextConfigured = keyMode === 'byok';
      setIsByokConfigured(nextConfigured);
      if (keyMode === 'byok' && apiKeyInput.trim()) {
        setHasCustomApiKey(true);
      }
      setApiKeyInput('');
      setConfigNotice({
        type: 'success',
        text:
          keyMode === 'byok'
            ? 'Own AI Key (BYOK) configuration and handoff guardrails saved'
            : 'Pipo Default AI configuration and handoff guardrails saved',
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('salon-data-updated'));
        window.dispatchEvent(new Event('tharo:metadata_updated'));
      }
      setTimeout(() => setConfigNotice(null), 4500);
    } catch (err: unknown) {
      setConfigNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Failed to save AI configuration',
      });
    } finally {
      setSavingConfig(false);
    }
  };

  const handleConfirmResetToDefault = async () => {
    if (!effectiveTenantId) return;
    setResettingConfig(true);
    setConfigNotice(null);
    try {
      await apiClient(`/api/ai/config?${tenantQuery}`, {
        method: 'DELETE',
      });
      setResetAnchorEl(null);
      setIsByokConfigured(false);
      setKeyMode('default_pipo');
      setHasCustomApiKey(false);
      setApiKeyInput('');
      setCustomEndpoint('');
      setTestResult(null);
      setConfigNotice({
        type: 'success',
        text: 'Custom AI key cleared and reverted to Pipo Default AI (Built-in Credits)',
      });
      if (typeof window !== 'undefined') {
        window.dispatchEvent(new Event('salon-data-updated'));
        window.dispatchEvent(new Event('tharo:metadata_updated'));
      }
    } catch (err: unknown) {
      setResetAnchorEl(null);
      setConfigNotice({
        type: 'error',
        text: err instanceof Error ? err.message : 'Could not reset AI configuration',
      });
    } finally {
      setResettingConfig(false);
    }
  };

  const handleSendPlaygroundTurn = async (promptOverride?: string) => {
    const text = (promptOverride ?? composerText).trim();
    if (!text || sendingTurn || !effectiveTenantId) return;

    turnSeqRef.current += 1;
    const userTurn: PlaygroundTurn = {
      id: `user_${turnSeqRef.current}`,
      role: 'user',
      content: text,
    };
    const nextTurns = [...turns, userTurn];
    setTurns(nextTurns);
    if (!promptOverride) setComposerText('');
    setPlaygroundError(null);
    setSendingTurn(true);

    try {
      const res = await apiClient<Record<string, unknown>>(
        `/api/ai/playground?${tenantQuery}`,
        {
          method: 'POST',
          body: JSON.stringify({
            messages: nextTurns.slice(-20).map((t) => ({
              role: t.role,
              content: t.content,
            })),
          }),
        }
      );

      const replyContent = String(
        res?.reply ?? res?.replyText ?? res?.content ?? res?.message ?? ''
      ).trim();
      const keySource: 'default_pipo' | 'byok' =
        res?.keySource === 'byok' ? 'byok' : 'default_pipo';
      const usageObj = (res?.usage as Record<string, unknown> | undefined) || undefined;
      const totalTokens =
        Number(res?.totalTokens ?? res?.tokens ?? usageObj?.totalTokens ?? 0) || 0;
      const handoff = Boolean(res?.handoff ?? res?.handoffTriggered);
      const latencyMs =
        typeof res?.latencyMs === 'number' ? Math.round(res.latencyMs) : undefined;

      turnSeqRef.current += 1;
      const assistantTurn: PlaygroundTurn = {
        id: `assistant_${turnSeqRef.current}`,
        role: 'assistant',
        content: replyContent || 'No reply text returned by the selected model.',
        keySource,
        provider: typeof res?.provider === 'string' ? res.provider : undefined,
        model: typeof res?.model === 'string' ? res.model : undefined,
        totalTokens,
        handoff,
        latencyMs,
      };
      setTurns((prev) => [...prev, assistantTurn]);
    } catch (err: unknown) {
      setPlaygroundError(
        err instanceof Error ? err.message : 'Playground request failed'
      );
    } finally {
      setSendingTurn(false);
    }
  };

  const tabOptions = useMemo(() => {
    const base: Array<{ value: StudioTab; label: React.ReactNode }> = [];
    if (canConfigureKeys) {
      base.push({ value: 'setup', label: 'Setup' });
    }
    base.push({ value: 'playground', label: 'Playground' });
    if (canViewUsage) {
      base.push({ value: 'usage', label: 'Usage' });
    }
    return base;
  }, [canConfigureKeys, canViewUsage]);

  const activeEngineSummary = isByokConfigured
    ? `BYOK · ${formatSafeProvider(provider, 'byok')} (${formatSafeModel(model, 'byok')})`
    : 'Pipo Default AI (Built-in Credits)';

  return (
    <div className="space-y-4 min-w-0 w-full">
      {/* Studio Top Bar: Active Engine Summary + 3-Tab Segmented Switch */}
      <div
        data-settings-anchor="byok-playground-usage"
        className="p-4 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 min-w-0"
      >
        <div className="min-w-0">
          <div className="flex items-center gap-2 flex-wrap">
            <h4 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
              <Key className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
              <span>AI Keys &amp; Agent Studio</span>
            </h4>
            <span
              className={`text-[10.5px] font-semibold px-2 py-0.5 rounded-lg border ${
                isByokConfigured
                  ? 'bg-emerald-500/10 border-emerald-500/25 text-[#0f766e] dark:text-teal-300'
                  : 'bg-slate-100 dark:bg-white/[0.07] border-slate-200/80 dark:border-white/[0.10] text-slate-700 dark:text-zinc-300'
              }`}
            >
              {activeEngineSummary}
            </span>
          </div>
          <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
            Choose Pipo built-in credits or connect your own AI key, test multi-turn handoffs, and review usage telemetry
          </p>
        </div>

        <div className="shrink-0">
          <SalonSegmentedControl
            layoutId="ai-keys-studio-tabs"
            ariaLabel="AI Keys and Agent Studio Tabs"
            compact={false}
            equalWidth={false}
            value={effectiveActiveTab}
            onChange={(val) => setActiveTab(val)}
            options={tabOptions}
          />
        </div>
      </div>

      {/* ── TAB 1: SETUP (Admin / Super Admin Only) ── */}
      {effectiveActiveTab === 'setup' && canConfigureKeys && (
        <form onSubmit={handleSaveConfig} className="space-y-4">
          {configNotice && (
            <div
              role="status"
              className={`p-3 rounded-xl text-xs font-medium flex items-center gap-2 ${
                configNotice.type === 'success'
                  ? 'bg-emerald-500/12 text-emerald-800 dark:text-emerald-300 border border-emerald-500/20'
                  : 'bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
              }`}
            >
              {configNotice.type === 'success' ? (
                <CheckCircle2 className="w-4 h-4 shrink-0" />
              ) : (
                <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              )}
              <span>{configNotice.text}</span>
            </div>
          )}

          {/* Mode Selector Card */}
          <div
            data-settings-anchor="byok-provider-config"
            className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4 min-w-0"
          >
            <div className="flex flex-col gap-3 min-w-0">
              <div className="min-w-0">
                <h5 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                  <Cpu className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0" />
                  <span>AI Execution Mode</span>
                </h5>
                <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                  Switch seamlessly between built-in Pipo credits and your own API provider
                </p>
              </div>

              <div className="max-w-full overflow-x-auto scrollbar-none">
                <SalonSegmentedControl
                  layoutId="ai-keys-mode-switch"
                  ariaLabel="AI Execution Mode"
                  compact={false}
                  equalWidth={false}
                  value={keyMode}
                  onChange={(val) => {
                    setKeyMode(val);
                    setTestResult(null);
                    setConfigNotice(null);
                  }}
                  options={[
                    { value: 'default_pipo', label: 'Pipo Default AI (Credits)' },
                    { value: 'byok', label: 'Own AI Key (BYOK · 0 Credits)' },
                  ]}
                />
              </div>
            </div>

            {/* Info Banner */}
            <div className="p-3.5 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/[0.08] flex items-start gap-2.5 text-xs text-slate-600 dark:text-zinc-300 leading-relaxed">
              <Info className="w-4 h-4 text-[#0f766e] dark:text-teal-400 shrink-0 mt-0.5" />
              <div>
                <span className="font-semibold text-slate-900 dark:text-white">
                  {keyMode === 'byok'
                    ? 'Own AI Key (BYOK · 0 Pipo Credits): '
                    : 'Pipo Default AI (Built-in Credits): '}
                </span>
                Default uses built-in Pipo credits with zero setup; switching to Own AI Key routes AI replies, chat summaries, and draft polish through your own provider key at{' '}
                <span className="font-semibold tabular-nums text-slate-900 dark:text-white">0</span> Pipo credit charge.
              </div>
            </div>

            {/* BYOK Configuration Fields */}
            {keyMode === 'byok' && (
              <div className="pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-4">
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                      AI Provider
                    </label>
                    <SalonSelect
                      aria-label="AI Provider"
                      value={provider}
                      disabled={loadingConfig}
                      onValueChange={handleProviderChange}
                      className={FIELD_CLASS}
                    >
                      {PROVIDER_SPECS.map((spec) => (
                        <option key={spec.value} value={spec.value}>
                          {spec.label}
                        </option>
                      ))}
                    </SalonSelect>
                  </div>

                  <div>
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                      Model Identifier
                    </label>
                    <input
                      type="text"
                      disabled={loadingConfig}
                      value={model}
                      onChange={(e) => {
                        setModel(e.target.value);
                        setTestResult(null);
                      }}
                      placeholder={currentProviderSpec.defaultModel || 'Enter model identifier'}
                      className={FIELD_CLASS}
                    />
                    <div className="flex flex-wrap items-center gap-1.5 mt-1.5">
                      <span className="text-[11px] text-slate-400 dark:text-zinc-500">Presets:</span>
                      {currentProviderSpec.presets.map((preset) => {
                        const active = model.trim() === preset;
                        return (
                          <button
                            key={preset}
                            type="button"
                            onClick={() => {
                              setModel(preset);
                              setTestResult(null);
                            }}
                            className={`px-2 py-0.5 rounded-lg text-[11px] font-semibold border transition cursor-pointer ${
                              active
                                ? 'bg-[#0f766e]/12 dark:bg-teal-500/20 border-[#0f766e]/40 dark:border-teal-400/50 text-[#0f766e] dark:text-teal-300'
                                : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/[0.10] text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/[0.08]'
                            }`}
                          >
                            {preset}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                </div>

                {provider === 'custom' && (
                  <div className="text-xs">
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                      OpenAI-Compatible Base URL
                    </label>
                    <input
                      type="url"
                      disabled={loadingConfig}
                      value={customEndpoint}
                      onChange={(e) => {
                        setCustomEndpoint(e.target.value);
                        setTestResult(null);
                      }}
                      placeholder="https://api.together.xyz/v1 or https://your-gateway.example.com/v1"
                      className={FIELD_CLASS}
                    />
                    <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                      Provide the base URL or full chat completions endpoint for your OpenAI-compatible provider
                    </p>
                  </div>
                )}

                <div className="text-xs space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300">
                      Provider API Key
                    </label>
                    {hasCustomApiKey && (
                      <span className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-300 flex items-center gap-1">
                        <ShieldCheck className="w-3.5 h-3.5" />
                        <span>Encrypted key stored on server</span>
                      </span>
                    )}
                  </div>

                  <div className="flex flex-col sm:flex-row gap-2">
                    <div className="relative flex-1">
                      <input
                        type={showApiKey ? 'text' : 'password'}
                        disabled={loadingConfig}
                        autoComplete="new-password"
                        value={apiKeyInput}
                        onChange={(e) => {
                          setApiKeyInput(e.target.value);
                          setTestResult(null);
                        }}
                        placeholder={
                          hasCustomApiKey
                            ? 'Stored securely (••••) — enter to replace'
                            : 'Paste your API key'
                        }
                        className={`${FIELD_CLASS} pr-9`}
                      />
                      <button
                        type="button"
                        onClick={() => setShowApiKey((prev) => !prev)}
                        aria-label={showApiKey ? 'Hide API key' : 'Show API key'}
                        data-tahoe-tooltip={showApiKey ? 'Hide API key' : 'Show API key'}
                        className="relative w-7 h-7 rounded-lg inline-flex items-center justify-center absolute right-1.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-pointer after:content-[''] after:absolute after:-inset-1.5 md:after:hidden"
                      >
                        {showApiKey ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                      </button>
                    </div>

                    <button
                      type="button"
                      disabled={loadingConfig || testingKey}
                      onClick={() => void handleTestKey()}
                      className="h-9 px-3.5 rounded-xl border border-slate-200/85 dark:border-white/[0.14] bg-white dark:bg-white/[0.06] hover:bg-slate-50 dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-800 dark:text-zinc-100 flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-50"
                    >
                      {testingKey ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        <Zap className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                      )}
                      <span>{testingKey ? 'Testing' : 'Test Key'}</span>
                    </button>

                    {(hasCustomApiKey || isByokConfigured) && (
                      <button
                        type="button"
                        disabled={loadingConfig || resettingConfig}
                        onClick={(e) => setResetAnchorEl(e.currentTarget)}
                        className="h-9 px-3 rounded-xl border border-rose-200/80 dark:border-rose-500/30 bg-rose-50/70 dark:bg-rose-950/25 hover:bg-rose-100/80 dark:hover:bg-rose-950/40 text-xs font-semibold text-rose-700 dark:text-rose-300 flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-50"
                      >
                        <RotateCcw className="w-3.5 h-3.5" />
                        <span>Reset to Pipo Default</span>
                      </button>
                    )}
                  </div>

                  {testResult && (
                    <div
                      className={`p-2.5 rounded-xl border text-xs flex items-center justify-between gap-2 ${
                        testResult.ok
                          ? 'bg-emerald-50/80 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-700/40 text-emerald-800 dark:text-emerald-300'
                          : 'bg-white/85 dark:bg-white/[0.07] border-amber-300/70 dark:border-amber-500/30 text-amber-900 dark:text-amber-200'
                      }`}
                    >
                      <span className="flex items-center gap-1.5 font-semibold min-w-0">
                        {testResult.ok ? (
                          <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                        ) : (
                          <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                        )}
                        <span className="whitespace-normal break-words">{testResult.message}</span>
                      </span>
                      {typeof testResult.latencyMs === 'number' && (
                        <span className="px-2 py-0.5 rounded-md bg-white/80 dark:bg-white/10 text-[11px] font-semibold tabular-nums shrink-0">
                          {testResult.latencyMs} ms
                        </span>
                      )}
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>

          {/* Shared Conversation Guardrails */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-4">
            <div>
              <h5 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <UserCheck className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
                <span>Conversation Guardrails &amp; Human Handoff</span>
              </h5>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Applies to both Pipo Default AI and Own AI Key (BYOK) conversations
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5 text-xs">
              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                  Max AI Replies Per Conversation
                </label>
                <input
                  type="number"
                  min={0}
                  max={500}
                  disabled={loadingConfig}
                  value={maxRepliesPerConv}
                  onChange={(e) => setMaxRepliesPerConv(e.target.value)}
                  placeholder="0"
                  className={`${FIELD_CLASS} tabular-nums`}
                />
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1 tabular-nums">
                  Set <span className="font-semibold">0</span> for unlimited, or a numeric cap (e.g. <span className="font-semibold">10</span>) before escalating to staff
                </p>
              </div>

              <div>
                <label className="text-xs font-semibold text-slate-700 dark:text-zinc-300 block mb-1">
                  Human Handoff Assignee
                </label>
                <SalonSelect
                  aria-label="Human Handoff Assignee"
                  value={handoffAgentId}
                  disabled={loadingConfig}
                  onValueChange={(val) => setHandoffAgentId(val)}
                  className={FIELD_CLASS}
                >
                  <option value="">Unassigned (Team Queue)</option>
                  <option value="round_robin">Round Robin (Auto-Assign Active Staff)</option>
                  {agents.map((agent) => {
                    const id = String(agent._id || agent.id || '');
                    if (!id) return null;
                    return (
                      <option key={id} value={id}>
                        {agent.name}
                        {agent.role ? ` (${agent.role})` : ''}
                      </option>
                    );
                  })}
                </SalonSelect>
                <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                  When Pipo detects complex questions or escalation triggers, the conversation automatically transfers to this specialist
                </p>
              </div>
            </div>
          </div>

          <div className="flex items-center justify-between gap-3">
            <button
              type="button"
              onClick={() => setActiveTab('playground')}
              className="h-8 px-3.5 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-white/80 dark:bg-white/[0.06] hover:bg-slate-100 dark:hover:bg-white/[0.12] text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5 transition cursor-pointer"
            >
              <Play className="w-3.5 h-3.5" />
              <span>Open Playground</span>
              <ArrowRight className="w-3.5 h-3.5" />
            </button>

            <button
              type="submit"
              disabled={savingConfig || loadingConfig}
              className="h-8 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center gap-1.5 transition cursor-pointer disabled:opacity-60"
            >
              {savingConfig ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Save className="w-3.5 h-3.5" />
              )}
              <span>{savingConfig ? 'Saving' : 'Save AI Configuration'}</span>
            </button>
          </div>

          <TahoeConfirmPopover
            open={Boolean(resetAnchorEl)}
            anchorEl={resetAnchorEl}
            title="Reset to Pipo Default AI?"
            description="This clears your stored custom API key and routes future AI replies back through Pipo built-in credits."
            confirmLabel="Reset to Default"
            tone="warning"
            accentTheme="teal"
            isBusy={resettingConfig}
            onCancel={() => setResetAnchorEl(null)}
            onConfirm={() => void handleConfirmResetToDefault()}
          />
        </form>
      )}

      {/* ── TAB 2: PLAYGROUND ── */}
      {effectiveActiveTab === 'playground' && (
        <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h5 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5 flex-wrap">
                <MessageSquare className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
                <span>Stateless Multi-Turn Playground</span>
                <span className="text-[10.5px] font-semibold px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300 tabular-nums">
                  0 Credits · 0 WhatsApp Sent
                </span>
              </h5>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Test prompt behavior, knowledge base grounding, and automatic human handoff detection even when live auto-reply is paused
              </p>
            </div>

            <button
              type="button"
              onClick={() => {
                setTurns([]);
                setPlaygroundError(null);
              }}
              disabled={turns.length === 0 && !playgroundError}
              className="h-8 px-3 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.10] text-xs font-semibold text-slate-700 dark:text-zinc-200 flex items-center gap-1.5 transition cursor-pointer disabled:opacity-45"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>Reset</span>
            </button>
          </div>

          {/* Conversation Canvas */}
          <div
            ref={chatScrollRef}
            className="min-h-[260px] max-h-[380px] overflow-y-auto rounded-xl border border-slate-200/80 dark:border-white/[0.08] bg-slate-50/75 dark:bg-white/[0.03] p-3.5 space-y-3"
          >
            {turns.length === 0 ? (
              <div className="h-full min-h-[220px] flex flex-col items-center justify-center text-center px-4 space-y-3">
                <div className="w-10 h-10 rounded-2xl bg-[#0f766e]/10 dark:bg-teal-500/15 text-[#0f766e] dark:text-teal-300 flex items-center justify-center">
                  <Bot className="w-5 h-5" />
                </div>
                <div className="space-y-1 max-w-md">
                  <div className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                    Start a simulated customer conversation
                  </div>
                  <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 leading-relaxed">
                    Send multiple turns to verify tone, catalog accuracy, and automatic handoff detection against your saved configuration.
                  </p>
                </div>
                <div className="flex flex-wrap items-center justify-center gap-1.5 pt-1">
                  {[
                    'What services and pricing do you offer?',
                    'Can we book a slot for tomorrow at 4 PM?',
                    'I need a 25% discount, connect me to your manager',
                  ].map((sample) => (
                    <button
                      key={sample}
                      type="button"
                      onClick={() => void handleSendPlaygroundTurn(sample)}
                      className="px-2.5 py-1.5 rounded-xl bg-white dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/[0.10] text-[11px] font-medium text-slate-700 dark:text-zinc-200 hover:border-[#0f766e]/40 dark:hover:border-teal-400/40 transition cursor-pointer"
                    >
                      {sample}
                    </button>
                  ))}
                </div>
              </div>
            ) : (
              turns.map((turn) => (
                <div
                  key={turn.id}
                  className={`flex ${turn.role === 'user' ? 'justify-end' : 'justify-start'}`}
                >
                  <div
                    className={`max-w-[85%] rounded-2xl px-3.5 py-2.5 text-xs space-y-2 ${
                      turn.role === 'user'
                        ? 'bg-[#0f766e] text-white'
                        : 'bg-white dark:bg-[#1a1d24] border border-slate-200/80 dark:border-white/[0.10] text-slate-800 dark:text-zinc-100'
                    }`}
                  >
                    <p className="whitespace-pre-wrap break-words leading-relaxed">
                      {turn.content}
                    </p>

                    {turn.role === 'assistant' && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-slate-100 dark:border-white/[0.07] text-[10.5px]">
                        <span
                          className={`px-2 py-0.5 rounded-md font-semibold ${
                            turn.keySource === 'byok'
                              ? 'bg-emerald-500/12 text-[#0f766e] dark:text-teal-300'
                              : 'bg-slate-100 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300'
                          }`}
                        >
                          {turn.keySource === 'byok'
                            ? `BYOK: ${formatSafeProvider(turn.provider, 'byok')}`
                            : 'Pipo Default'}
                        </span>

                        {turn.keySource === 'byok' && turn.model && !isHiddenDefaultModelId(turn.model) && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 font-medium">
                            {turn.model}
                          </span>
                        )}

                        {typeof turn.totalTokens === 'number' && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-600 dark:text-zinc-300 font-semibold tabular-nums">
                            {turn.totalTokens.toLocaleString()} tokens
                          </span>
                        )}

                        {typeof turn.latencyMs === 'number' && (
                          <span className="px-2 py-0.5 rounded-md bg-slate-100 dark:bg-white/[0.06] text-slate-500 dark:text-zinc-400 tabular-nums">
                            {turn.latencyMs} ms
                          </span>
                        )}

                        {turn.handoff && (
                          <span className="px-2 py-0.5 rounded-md bg-amber-500/15 border border-amber-500/30 text-amber-800 dark:text-amber-300 font-semibold">
                            Human Handoff Triggered
                          </span>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              ))
            )}

            {sendingTurn && (
              <div className="flex justify-start">
                <div className="px-3.5 py-2.5 rounded-2xl bg-white dark:bg-[#1a1d24] border border-slate-200/80 dark:border-white/[0.10] text-xs text-slate-500 dark:text-zinc-400 flex items-center gap-2">
                  <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0f766e] dark:text-teal-400" />
                  <span>Generating reply</span>
                </div>
              </div>
            )}
          </div>

          {playgroundError && (
            <div className="p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center gap-1.5">
              <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{playgroundError}</span>
            </div>
          )}

          {/* Composer */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void handleSendPlaygroundTurn();
            }}
            className="flex flex-col sm:flex-row gap-2"
          >
            <input
              type="text"
              value={composerText}
              onChange={(e) => setComposerText(e.target.value)}
              disabled={sendingTurn}
              placeholder="Type a simulated customer message"
              className={FIELD_CLASS}
            />
            <button
              type="submit"
              disabled={sendingTurn || !composerText.trim()}
              className="h-9 px-4 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shrink-0 disabled:opacity-50"
            >
              <Send className="w-3.5 h-3.5" />
              <span>Send</span>
            </button>
          </form>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Runs against saved AI configuration without sending messages to WhatsApp · AI previews may occasionally need human review
          </p>
        </div>
      )}

      {/* ── TAB 3: USAGE ── */}
      {effectiveActiveTab === 'usage' && canViewUsage && (
        <div className="space-y-4">
          {/* Header & Range Switcher */}
          <div className="p-4 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] flex flex-wrap items-center justify-between gap-3">
            <div>
              <h5 className="font-semibold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                <BarChart3 className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />
                <span>AI Usage Telemetry</span>
              </h5>
              <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
                Track token volume, BYOK vs Pipo Default splits, and credit consumption
              </p>
            </div>

            <div className="flex items-center gap-2">
              <SalonSegmentedControl
                layoutId="ai-usage-days-range"
                ariaLabel="AI Usage Date Range"
                compact={false}
                equalWidth={false}
                value={usageDays}
                onChange={(val) => setUsageDays(val)}
                options={[
                  { value: '7', label: '7d' },
                  { value: '30', label: '30d' },
                  { value: '90', label: '90d' },
                ]}
              />
              <button
                type="button"
                onClick={() => void loadUsage()}
                disabled={loadingUsage}
                aria-label="Refresh AI usage telemetry"
                data-tahoe-tooltip="Refresh AI usage telemetry"
                className="relative h-8 w-8 rounded-xl border border-slate-200/85 dark:border-white/[0.12] bg-slate-50 dark:bg-white/[0.05] hover:bg-slate-100 dark:hover:bg-white/[0.10] text-slate-600 dark:text-zinc-300 flex items-center justify-center transition cursor-pointer disabled:opacity-50 after:content-[''] after:absolute after:-inset-1.5 md:after:hidden"
              >
                <RefreshCw className={`w-3.5 h-3.5 ${loadingUsage ? 'animate-spin' : ''}`} />
              </button>
            </div>
          </div>

          {usageError && (
            <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs font-medium text-amber-900 dark:text-amber-200 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400" />
              <span>{usageError}</span>
            </div>
          )}

          {/* 4 KPI Stat Cards */}
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
            {[
              {
                label: 'Total Calls',
                value: (usageData?.totalCalls ?? 0).toLocaleString(),
                icon: <Activity className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />,
              },
              {
                label: 'Total Tokens',
                value: (usageData?.totalTokens ?? 0).toLocaleString(),
                icon: <Cpu className="w-3.5 h-3.5 text-sky-600 dark:text-sky-400" />,
              },
              {
                label: 'BYOK Calls',
                value: (usageData?.byokCalls ?? 0).toLocaleString(),
                icon: <Key className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />,
              },
              {
                label: 'Pipo Credits Used',
                value: (usageData?.pipoCreditsUsed ?? 0).toLocaleString(),
                icon: <Sparkles className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />,
              },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="p-3.5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-1.5"
              >
                <div className="flex items-center justify-between text-[11px] font-semibold text-slate-500 dark:text-zinc-400">
                  <span>{kpi.label}</span>
                  {kpi.icon}
                </div>
                <div className="text-lg font-bold text-slate-900 dark:text-white tabular-nums">
                  {loadingUsage && !usageData ? '—' : kpi.value}
                </div>
              </div>
            ))}
          </div>

          {/* Daily Token Usage Chart */}
          <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                Daily Token Usage ({usageDays}d)
              </div>
              <div className="flex items-center gap-3 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-[#0f766e]" />
                  <span>Pipo Default</span>
                </span>
                <span className="inline-flex items-center gap-1.5">
                  <span className="w-2 h-2 rounded-full bg-emerald-500" />
                  <span>Own AI Key (BYOK)</span>
                </span>
              </div>
            </div>

            {loadingUsage && !usageData ? (
              <div className="h-[220px] flex items-center justify-center text-xs text-slate-500 dark:text-zinc-400 gap-2">
                <Loader2 className="w-4 h-4 animate-spin" />
                <span>Loading usage chart</span>
              </div>
            ) : !usageData ||
              usageData.daily.length === 0 ||
              (usageData.totalCalls === 0 &&
                usageData.totalTokens === 0 &&
                !usageData.daily.some((d) => d.totalTokens > 0 || d.calls > 0)) ? (
              <div className="h-[200px] rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.07] flex items-center justify-center text-xs text-slate-500 dark:text-zinc-400">
                No AI usage recorded in the last {usageDays} days
              </div>
            ) : (
              <div
                role="img"
                aria-label={`Daily AI token usage across the last ${usageDays} days`}
                className="w-full h-[230px] min-h-[230px] text-slate-500 dark:text-zinc-400"
              >
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={usageData.daily}
                    margin={{ top: 8, right: 8, left: 0, bottom: 4 }}
                  >
                    <CartesianGrid
                      strokeDasharray="3 3"
                      vertical={false}
                      stroke="rgba(148, 163, 184, 0.22)"
                    />
                    <XAxis
                      dataKey="label"
                      tick={{ fontSize: 11, fill: 'currentColor' }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      tick={{ fontSize: 11, fill: 'currentColor' }}
                      axisLine={false}
                      tickLine={false}
                      width={48}
                      tickFormatter={(val: number) =>
                        val >= 1000 ? `${(val / 1000).toFixed(1)}k` : String(val)
                      }
                    />
                    <Tooltip
                      cursor={{ fill: 'rgba(15, 118, 110, 0.08)' }}
                      content={<CustomUsageTooltip />}
                    />
                    <Bar
                      dataKey="defaultTokens"
                      stackId="tokens"
                      fill="#0f766e"
                      radius={[0, 0, 0, 0]}
                      maxBarSize={36}
                    />
                    <Bar
                      dataKey="byokTokens"
                      stackId="tokens"
                      fill="#10b981"
                      radius={[6, 6, 0, 0]}
                      maxBarSize={36}
                    />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>

          {/* Breakdowns: By Mode & By Model / Key Source */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
            <div className="p-4 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                By Mode
              </div>
              {!usageData || usageData.byMode.length === 0 ? (
                <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 py-4 text-center">
                  No mode telemetry available yet
                </div>
              ) : (
                <div className="space-y-1.5">
                  {usageData.byMode.map((row) => (
                    <div
                      key={row.mode}
                      className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs"
                    >
                      <span className="font-semibold text-slate-800 dark:text-zinc-100">
                        {row.label}
                      </span>
                      <div className="flex items-center gap-3 tabular-nums text-[11px]">
                        <span className="text-slate-500 dark:text-zinc-400">
                          {row.calls.toLocaleString()} calls
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {row.tokens.toLocaleString()} tok
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="p-4 rounded-2xl bg-white dark:bg-[#14161c]/95 border border-slate-200/80 dark:border-white/[0.09] space-y-2.5">
              <div className="text-xs font-semibold text-slate-900 dark:text-white">
                By Model / Key Source
              </div>
              {!usageData || usageData.byModel.length === 0 ? (
                <div className="text-[11.5px] text-slate-500 dark:text-zinc-400 py-4 text-center">
                  No model telemetry available yet
                </div>
              ) : (
                <div className="space-y-1.5">
                  {usageData.byModel.map((row) => (
                    <div
                      key={row.key}
                      className="px-3 py-2 rounded-xl bg-slate-50/90 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/[0.07] flex items-center justify-between gap-2 text-xs"
                    >
                      <div className="min-w-0">
                        <div className="font-semibold text-slate-800 dark:text-zinc-100 whitespace-normal break-words">
                          {row.modelLabel}
                        </div>
                        <div className="text-[10.5px] text-slate-500 dark:text-zinc-400 flex items-center gap-1.5 mt-0.5">
                          <span>{row.providerLabel}</span>
                          <span>·</span>
                          <span
                            className={
                              row.keySource === 'byok'
                                ? 'text-[#0f766e] dark:text-teal-300 font-semibold'
                                : ''
                            }
                          >
                            {row.keySource === 'byok' ? 'BYOK (0 Cr)' : 'Pipo Credits'}
                          </span>
                        </div>
                      </div>
                      <div className="flex items-center gap-3 tabular-nums text-[11px] shrink-0">
                        <span className="text-slate-500 dark:text-zinc-400">
                          {row.calls.toLocaleString()} calls
                        </span>
                        <span className="font-semibold text-slate-900 dark:text-white">
                          {row.tokens.toLocaleString()} tok
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              )}
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
