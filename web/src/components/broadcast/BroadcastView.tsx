'use client';

import React, { useState, useEffect, useMemo, useRef } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import { Tenant, MetaTemplate } from '@/types';
import { apiClient } from '@/lib/api';
import { TahoeSwitch } from '@/components/shared/TahoeSwitch';
import { emitWorkspaceAction } from '@/components/suggestions/useSuggestionsEngine';
import { useBranch } from '@/context/BranchContext';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
import {
  BroadcastPresetItem,
  getVerticalWhatsAppProfile
} from '../chats/verticalWhatsAppPresets';

const TAB_SPRING = { type: 'spring' as const, stiffness: 460, damping: 34, mass: 0.7 };
import {
  Megaphone,
  Plus,
  RotateCw,
  Search,
  CheckCircle2,
  Clock,
  AlertCircle,
  Users,
  Send,
  X,
  Sparkles,
  BarChart2,
  Wallet,
  Calendar,
  Activity,
  ShieldCheck,
  CheckCheck,
  ArrowUpRight,
  Layers,
  ChevronRight,
  FileText,
  Sliders,
  Smartphone,
  ArrowLeft,
  Pause,
  Play,
  Copy,
  Download,
  UploadCloud,
  Check,
  ExternalLink,
  ShieldAlert,
  Info,
  ChevronDown,
  Trash2
} from 'lucide-react';
import { RoleGuard } from '../auth/RoleGuard';
import styles from './BroadcastView.module.css';

interface BroadcastViewProps {
  tenant: Tenant | null;
  onRefreshWallet: () => void;
  initialSegmentRules?: any;
}

// Enterprise default playbooks for zero-state demonstration and quick 1-click execution
const DEFAULT_PLAYBOOKS = [
  {
    _id: 'pb-1',
    name: 'VIP Recall: Bi-Annual Hygiene & Polish',
    templateName: 'appointment_recall_v2',
    category: 'MARKETING',
    status: 'COMPLETED',
    totalRecipients: 342,
    deliveredCount: 338,
    readCount: 284,
    estimatedCost: 290.70,
    tags: ['vip', 'recall-due'],
    scheduledAt: new Date(Date.now() - 86400000 * 2).toISOString(),
    domain: 'dental',
    isPlaybook: true
  },
  {
    _id: 'pb-2',
    name: 'Festive Smile Makeover & Aligners Offer',
    templateName: 'festival_promo_offer',
    category: 'MARKETING',
    status: 'COMPLETED',
    totalRecipients: 520,
    deliveredCount: 508,
    readCount: 396,
    estimatedCost: 442.00,
    tags: ['inquiries', 'cosmetic'],
    scheduledAt: new Date(Date.now() - 86400000 * 5).toISOString(),
    domain: 'dental',
    isPlaybook: true
  },
  {
    _id: 'pb-3',
    name: 'Post-Care Review & Patient Recovery Check',
    templateName: 'patient_post_care_review',
    category: 'UTILITY',
    status: 'SCHEDULED',
    totalRecipients: 118,
    deliveredCount: 118,
    readCount: 104,
    estimatedCost: 47.20,
    tags: ['treated', 'follow-up'],
    scheduledAt: new Date(Date.now() + 3600000 * 4).toISOString(),
    domain: 'dental',
    isPlaybook: true
  }
];

export const BroadcastView: React.FC<BroadcastViewProps> = ({
  tenant,
  onRefreshWallet,
  initialSegmentRules
}) => {
  const { activeVertical } = useBranch();
  const activeDomain = activeVertical || tenant?.vertical || 'dental';
  const verticalProfile = getVerticalWhatsAppProfile(activeDomain);

  // Theme detector for Tahoe Optical Glass (follows app-level .dark class on <html>)
  const [isDark, setIsDark] = useState(false);
  useEffect(() => {
    const checkDark = () => {
      setIsDark(document.documentElement.classList.contains('dark'));
    };
    checkDark();
    const observer = new MutationObserver(checkDark);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  // Main navigation & workspace state
  const [viewMode, setViewMode] = useState<'pipeline' | 'composer'>('pipeline');
  const [campaigns, setCampaigns] = useState<any[]>([]);
  const [templates, setTemplates] = useState<MetaTemplate[]>([]);
  const [isLoading, setIsLoading] = useState(false);
  const [activeTabFilter, setActiveTabFilter] = useState<'all' | 'running' | 'scheduled' | 'completed'>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCampaignForAnalytics, setSelectedCampaignForAnalytics] = useState<any | null>(null);
  const [campaignAuditData, setCampaignAuditData] = useState<any | null>(null);
  const [isLoadingAudit, setIsLoadingAudit] = useState(false);
  const [auditSearchQuery, setAuditSearchQuery] = useState('');

  // Two-step destructive morph state for cancelling campaigns
  const [confirmCancelId, setConfirmCancelId] = useState<string | null>(null);

  // Available labels from contacts
  const [availableTags, setAvailableTags] = useState<{ name: string; count?: number }[]>([]);

  // ── Composer Studio State ──
  const [campaignTitle, setCampaignTitle] = useState('');
  const [selectedTemplateName, setSelectedTemplateName] = useState('');
  const [mediaHeaderUrl, setMediaHeaderUrl] = useState('');
  const [mediaHeaderType, setMediaHeaderType] = useState<'IMAGE' | 'DOCUMENT' | 'VIDEO' | 'NONE'>('NONE');

  // Variable Parameter Mappings: { 1: { source: 'name' | 'doctor' | 'date' | 'custom', customValue: '', fallback: 'Valued Client' } }
  const [paramMappings, setParamMappings] = useState<Record<number, { source: string; customValue: string; fallback: string }>>({
    1: { source: 'name', customValue: '', fallback: 'Valued Client' },
    2: { source: 'date', customValue: 'Tomorrow at 11:30 AM', fallback: 'Soon' },
    3: { source: 'doctor', customValue: 'Dr. Saachi Sharma', fallback: 'Our Clinical Team' },
    4: { source: 'treatment', customValue: 'Hygiene Check', fallback: 'Routine Care' }
  });

  // Adaptive Domain Targeting State
  const [targetTags, setTargetTags] = useState<string[]>([]);
  const [targetLeadStages, setTargetLeadStages] = useState<string[]>([]);
  const [targetInactiveDays, setTargetInactiveDays] = useState<string>('');
  const [targetCustomerIds, setTargetCustomerIds] = useState<string[]>([]);

  // Domain-specific filter extensions
  const [dentalTreatments, setDentalTreatments] = useState<string[]>([]);
  const [dentalRecallOverdueDays, setDentalRecallOverdueDays] = useState<string>('');
  const [hasPendingBalance, setHasPendingBalance] = useState<boolean>(false);

  // Salon-specific filter extensions
  const [salonServices, setSalonServices] = useState<string[]>([]);
  const [membershipExpiring, setMembershipExpiring] = useState<boolean>(false);

  // Real estate-specific filter extensions
  const [propertyTags, setPropertyTags] = useState<string[]>([]);
  const [budgetTier, setBudgetTier] = useState<string>('');

  // CSV Contacts upload
  const [csvRecipientCount, setCsvRecipientCount] = useState<number>(0);
  const [csvFileName, setCsvFileName] = useState<string | null>(null);

  // Safety Pacing & Trigger
  const [pacingRate, setPacingRate] = useState<number>(80);
  const [quietHoursEnabled, setQuietHoursEnabled] = useState<boolean>(true);
  const [scheduleType, setScheduleType] = useState<'immediate' | 'later'>('immediate');
  const [scheduledDateTime, setScheduledDateTime] = useState<string>('');

  // Audience & Cost Live Calculation
  const [audienceCount, setAudienceCount] = useState<number>(340);
  const [isCalculatingAudience, setIsCalculatingAudience] = useState<boolean>(false);
  const [activePreviewSampleIndex, setActivePreviewSampleIndex] = useState<number>(0);
  const [isSubmitting, setIsSubmitting] = useState<boolean>(false);
  const [composerError, setComposerError] = useState<string | null>(null);

  // Scroll edge detection ref
  const listScrollRef = useRef<HTMLDivElement>(null);
  const [hasScrollTop, setHasScrollTop] = useState(false);
  const [hasScrollBottom, setHasScrollBottom] = useState(false);

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const target = e.currentTarget;
    setHasScrollTop(target.scrollTop > 8);
    setHasScrollBottom(target.scrollHeight - target.scrollTop - target.clientHeight > 8);
  };

  // ── Fetching Data ──
  const fetchCampaigns = async () => {
    if (!tenant) return;
    setIsLoading(true);
    try {
      const res = await apiClient(`/api/campaigns?tenantId=${tenant.id}`);
      setCampaigns(res.campaigns || []);
    } catch (err) {
      console.error('Failed to load campaigns:', err);
    } finally {
      setIsLoading(false);
    }
  };

  const fetchTemplates = async () => {
    if (!tenant) return;
    try {
      const res = await apiClient(`/api/tenants/${tenant.slug}/templates?status=APPROVED`);
      const approved = res.templates || [];
      setTemplates(approved);
      if (approved.length > 0 && !selectedTemplateName) {
        setSelectedTemplateName(approved[0].name);
      }
    } catch (err) {
      console.error('Failed to load templates:', err);
    }
  };

  const fetchTags = async () => {
    if (!tenant) return;
    try {
      const res = await apiClient(`/api/customers/tags?tenantId=${tenant.id}`);
      const raw = res.tags || [];
      setAvailableTags(
        raw.map((t: any) =>
          typeof t === 'string' ? { name: t } : { name: t.name || String(t), count: t.count }
        )
      );
    } catch {
      setAvailableTags([]);
    }
  };

  useEffect(() => {
    fetchCampaigns();
    fetchTemplates();
    fetchTags();

    // Event bus listener for cross-tab metadata synchronization
    const handleMetadataSync = () => {
      fetchTemplates();
      fetchTags();
      fetchCampaigns();
    };
    window.addEventListener('tharo:metadata_updated', handleMetadataSync);
    window.addEventListener('tharo:vertical_changed', handleMetadataSync);
    return () => {
      window.removeEventListener('tharo:metadata_updated', handleMetadataSync);
      window.removeEventListener('tharo:vertical_changed', handleMetadataSync);
    };
  }, [tenant]);

  // Initial contacts rule populated from Contacts view or Templates view
  useEffect(() => {
    if (initialSegmentRules) {
      if (initialSegmentRules.templateName) {
        setSelectedTemplateName(initialSegmentRules.templateName);
      }
      setCampaignTitle(`Broadcast: ${new Date().toLocaleDateString('en-IN')}`);
      setTargetTags(initialSegmentRules.tags || []);
      setTargetCustomerIds(initialSegmentRules.customerIds || []);
      setTargetInactiveDays(
        initialSegmentRules.inactiveDays ? String(initialSegmentRules.inactiveDays) : ''
      );
      setViewMode('composer');
    }
  }, [initialSegmentRules]);

  // Selected template object
  const currentTemplate = useMemo(() => {
    return templates.find(t => t.name === selectedTemplateName) || templates[0];
  }, [templates, selectedTemplateName]);

  // Detect header type of selected template
  useEffect(() => {
    if (currentTemplate) {
      const headerComp = currentTemplate.components?.find(c => c.type === 'HEADER');
      if (headerComp?.format && headerComp.format !== 'TEXT') {
        setMediaHeaderType(headerComp.format as any);
      } else {
        setMediaHeaderType('NONE');
      }
    }
  }, [currentTemplate]);

  // Extract body variable count
  const detectedVariableCount = useMemo(() => {
    if (!currentTemplate) return 1;
    const bodyComp = currentTemplate.components?.find(c => c.type === 'BODY');
    if (!bodyComp?.text) return 1;
    const matches = bodyComp.text.match(/\{\{\d+\}\}/g);
    return matches ? matches.length : 1;
  }, [currentTemplate]);

  // Real database audience calculation
  useEffect(() => {
    if (viewMode !== 'composer' || !tenant) return;

    if (csvRecipientCount > 0) {
      setAudienceCount(csvRecipientCount);
      return;
    }

    if (targetCustomerIds.length > 0) {
      setAudienceCount(targetCustomerIds.length);
      return;
    }

    // Call live MongoDB audience resolution with 250ms debounce
    setIsCalculatingAudience(true);
    const timer = setTimeout(async () => {
      try {
        const res = await apiClient('/api/campaigns/preview-audience', {
          method: 'POST',
          body: JSON.stringify({
            tenantId: tenant.id,
            segmentFilters: {
              tags: targetTags.length > 0 ? targetTags : undefined,
              leadStages: targetLeadStages.length > 0 ? targetLeadStages : undefined,
              excludeOptedOut: true,
              lastInteractionBeforeDays: targetInactiveDays ? parseInt(targetInactiveDays, 10) : undefined
            }
          })
        });

        const realCount = res.audienceSize ?? res.matchingAudienceCount ?? 0;
        setAudienceCount(realCount);
      } catch (err) {
        console.warn('Audience preview error:', err);
      } finally {
        setIsCalculatingAudience(false);
      }
    }, 250);

    return () => clearTimeout(timer);
  }, [
    viewMode,
    tenant,
    targetTags,
    targetLeadStages,
    targetInactiveDays,
    targetCustomerIds,
    csvRecipientCount
  ]);

  // ── Telemetry & Analytics Fetch ──
  const loadCampaignAudit = async (camp: any) => {
    setSelectedCampaignForAnalytics(camp);
    setIsLoadingAudit(true);
    try {
      if (camp.isPlaybook) {
        // Mock audit data for preloaded playbooks
        setTimeout(() => {
          setCampaignAuditData({
            campaignId: camp._id,
            name: camp.name,
            status: camp.status,
            totalRecipients: camp.totalRecipients,
            deliveredCount: camp.deliveredCount,
            readCount: camp.readCount,
            failedCount: Math.max(0, camp.totalRecipients - camp.deliveredCount),
            recipients: Array.from({ length: 25 }, (_, i) => ({
              phone: `+91 9820${i} ${10000 + i * 37}`,
              status: i < 20 ? 'read' : i < 23 ? 'delivered' : 'failed',
              error: i >= 23 ? 'Number not registered on WhatsApp (131026)' : null,
              timestamp: new Date(Date.now() - i * 180000).toLocaleTimeString('en-IN', {
                hour: '2-digit',
                minute: '2-digit'
              })
            }))
          });
          setIsLoadingAudit(false);
        }, 180);
      } else {
        const res = await apiClient(`/api/campaigns/${camp._id}/audit`);
        setCampaignAuditData(res);
        setIsLoadingAudit(false);
      }
    } catch (err) {
      console.error('Failed to load campaign audit:', err);
      setIsLoadingAudit(false);
    }
  };

  // In-flight Pause / Resume
  const handleTogglePause = async (campaignId: string, currentStatus: string) => {
    try {
      const endpoint = currentStatus === 'PAUSED' ? 'resume' : 'pause';
      await apiClient(`/api/campaigns/${campaignId}/${endpoint}`, { method: 'POST' });
      await fetchCampaigns();
      if (selectedCampaignForAnalytics?._id === campaignId) {
        setSelectedCampaignForAnalytics((prev: any) => ({
          ...prev,
          status: currentStatus === 'PAUSED' ? 'RUNNING' : 'PAUSED'
        }));
      }
    } catch (err) {
      console.error('Failed to toggle campaign status:', err);
    }
  };

  // In-flight Cancel
  const handleCancelCampaign = async (campaignId: string) => {
    try {
      await apiClient(`/api/campaigns/${campaignId}/cancel`, { method: 'POST' });
      setConfirmCancelId(null);
      await fetchCampaigns();
      if (selectedCampaignForAnalytics?._id === campaignId) {
        setSelectedCampaignForAnalytics((prev: any) => ({ ...prev, status: 'CANCELLED' }));
      }
    } catch (err) {
      console.error('Failed to cancel campaign:', err);
    }
  };

  // ── Launch Broadcast Submission ──
  const handleLaunchBroadcast = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !selectedTemplateName) return;

    setIsSubmitting(true);
    setComposerError(null);

    try {
      const paramsArray: string[] = [];
      for (let i = 1; i <= detectedVariableCount; i++) {
        const mapping = paramMappings[i] || { source: 'name', customValue: '', fallback: 'Valued Client' };
        if (mapping.source === 'name') paramsArray.push('{{name}}');
        else if (mapping.source === 'first_name') paramsArray.push('{{first_name}}');
        else if (mapping.source === 'phone') paramsArray.push('{{phone}}');
        else paramsArray.push(mapping.customValue || mapping.fallback);
      }

      const futureDate = scheduleType === 'immediate'
        ? new Date(Date.now() + 60 * 1000)
        : scheduledDateTime ? new Date(scheduledDateTime) : new Date(Date.now() + 15 * 60 * 1000);

      await apiClient('/api/campaigns', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          name: campaignTitle.trim() || `Broadcast: ${selectedTemplateName}`,
          templateName: selectedTemplateName,
          templateLanguage: currentTemplate?.language || 'en',
          templateParams: paramsArray,
          mediaHeaderUrl: mediaHeaderUrl.trim() || undefined,
          domainContext: {
            industry: activeDomain,
            filters: {
              dentalTreatments,
              dentalRecallOverdueDays,
              hasPendingBalance,
              salonServices,
              membershipExpiring,
              propertyTags,
              budgetTier
            }
          },
          pacing: {
            ratePerSecond: pacingRate,
            quietHoursEnabled
          },
          segmentFilters: {
            customerIds: targetCustomerIds.length > 0 ? targetCustomerIds : undefined,
            tags: targetTags.length > 0 ? targetTags : undefined,
            leadStages: targetLeadStages.length > 0 ? targetLeadStages : undefined,
            excludeOptedOut: true,
            lastInteractionBeforeDays: targetInactiveDays ? parseInt(targetInactiveDays, 10) : undefined
          },
          scheduledAt: futureDate.toISOString(),
          timezone: 'Asia/Kolkata'
        })
      });

      setViewMode('pipeline');
      onRefreshWallet();
      await fetchCampaigns();
      emitWorkspaceAction('campaign_launched', { targetName: campaignTitle.trim() });
    } catch (err: any) {
      const msg = err.error ? (typeof err.error === 'string' ? err.error : JSON.stringify(err.error)) : err.message;
      setComposerError(msg || 'Failed to dispatch broadcast batch.');
    } finally {
      setIsSubmitting(false);
    }
  };

  // CSV drag-and-drop parser
  const handleCsvUpload = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;

    setCsvFileName(file.name);
    const reader = new FileReader();
    reader.onload = (event) => {
      const text = event.target?.result as string;
      if (!text) return;
      const lines = text.split('\n').filter(l => l.trim().length > 0);
      // Assume first line is header, count remaining rows
      const count = Math.max(0, lines.length - 1);
      setCsvRecipientCount(count);
    };
    reader.readAsText(file);
  };

  // Quick Preset Handlers (4-OS Vertical Registry)
  const applyDomainPreset = (preset: BroadcastPresetItem) => {
    setCampaignTitle(preset.title);
    setTargetTags(preset.tags);
    if (preset.inactiveDays) {
      setTargetInactiveDays(preset.inactiveDays);
    }
    if (preset.id === 'hygiene_recall') {
      setDentalTreatments(['Hygiene & Scaling']);
      setDentalRecallOverdueDays('180');
    } else if (preset.id === 'pending_ledger') {
      setHasPendingBalance(true);
    }
    const matchedTpl = templates.find(
      (tpl) => tpl.category === preset.category || tpl.name.includes('recall')
    );
    if (matchedTpl) setSelectedTemplateName(matchedTpl.name);
  };

  // Filtered campaigns for table
  const displayCampaigns = useMemo(() => {
    const list = campaigns.length > 0 ? campaigns : DEFAULT_PLAYBOOKS;
    return list.filter((c) => {
      if (activeTabFilter === 'running' && c.status !== 'RUNNING') return false;
      if (activeTabFilter === 'scheduled' && c.status !== 'SCHEDULED') return false;
      if (activeTabFilter === 'completed' && c.status !== 'COMPLETED') return false;
      if (searchQuery.trim()) {
        const q = searchQuery.toLowerCase();
        return (
          c.name.toLowerCase().includes(q) ||
          c.templateName.toLowerCase().includes(q) ||
          (c.tags && c.tags.some((t: string) => t.toLowerCase().includes(q)))
        );
      }
      return true;
    });
  }, [campaigns, activeTabFilter, searchQuery]);

  // Aggregate stats
  const totalSent = useMemo(() => {
    const list = campaigns.length > 0 ? campaigns : DEFAULT_PLAYBOOKS;
    return list.reduce((acc, c) => acc + (c.totalRecipients || 0), 0);
  }, [campaigns]);

  const totalDelivered = useMemo(() => {
    const list = campaigns.length > 0 ? campaigns : DEFAULT_PLAYBOOKS;
    return list.reduce((acc, c) => acc + (c.deliveredCount || 0), 0);
  }, [campaigns]);

  const totalRead = useMemo(() => {
    const list = campaigns.length > 0 ? campaigns : DEFAULT_PLAYBOOKS;
    return list.reduce((acc, c) => acc + (c.readCount || 0), 0);
  }, [campaigns]);

  // Meta Pay-As-You-Go Estimated Rate Card
  const templateCategory = currentTemplate?.category || 'MARKETING';
  const metaCategoryRate = templateCategory === 'MARKETING' ? 0.85 : templateCategory === 'UTILITY' ? 0.40 : 0.15;
  const estimatedTentativeSpend = (audienceCount * metaCategoryRate).toFixed(2);
  const estimatedTentativeMax = (audienceCount * metaCategoryRate * 1.05).toFixed(2);

  // Active sample for right pane preview substitution
  const currentPreviewSample =
    verticalProfile.previewSamples[activePreviewSampleIndex] || verticalProfile.previewSamples[0];

  // Hydrated text preview for live simulator
  const previewBodyText = useMemo(() => {
    const bodyComp = currentTemplate?.components?.find(c => c.type === 'BODY');
    if (!bodyComp?.text) {
      return `Hello ${currentPreviewSample.name}, this is a message from ${tenant?.name || 'our practice'}.`;
    }

    let hydrated = bodyComp.text;
    for (let i = 1; i <= detectedVariableCount; i++) {
      const mapping = paramMappings[i] || { source: 'name', customValue: '', fallback: 'Valued Client' };
      let val = mapping.fallback;
      if (mapping.source === 'name') val = currentPreviewSample.name;
      else if (mapping.source === 'first_name') val = currentPreviewSample.name.split(' ')[0];
      else if (mapping.source === 'phone') val = currentPreviewSample.phone;
      else if (mapping.source === 'doctor') val = currentPreviewSample.doctor;
      else if (mapping.source === 'date') val = currentPreviewSample.date;
      else if (mapping.source === 'treatment') val = currentPreviewSample.treatment;
      else if (mapping.source === 'custom') val = mapping.customValue || mapping.fallback;

      const regex = new RegExp(`\\{\\{${i}\\}\\}`, 'g');
      hydrated = hydrated.replace(regex, val);
    }
    return hydrated;
  }, [currentTemplate, paramMappings, currentPreviewSample, detectedVariableCount, tenant]);

  return (
    <div
      data-tahoe-tooltip-scope="true"
      className="relative flex-1 flex flex-col h-full bg-transparent select-none overflow-hidden font-sans"
    >
      <TahoeDelegatedTooltips />
      {/*
        LAYER 1: Sibling Backdrop Outer Tray Blur
        Mounted behind relative content stack to isolate Chromium Backdrop Root.
      */}
      <div
        aria-hidden="true"
        className={`pointer-events-none absolute -top-3 -right-3 -bottom-3 -left-3 rounded-[34px] z-0 ${
          isDark ? styles.trayGlassDark : styles.trayGlassLight
        }`}
      />

      {/* ── WORKSPACE CONTENT CONTAINER ── */}
      <div className="relative z-10 flex-1 flex flex-col h-full overflow-hidden">
        {/* ── HEADER BAR ── */}
        <div className="px-5 md:px-8 py-3.5 shrink-0 flex flex-col sm:flex-row sm:items-center justify-between gap-3 border-b border-slate-200/50 dark:border-slate-800/60 bg-transparent">
          <div>
            <div className="flex items-center gap-2">
              {viewMode === 'composer' && (
                <button
                  type="button"
                  onClick={() => setViewMode('pipeline')}
                  className="flex items-center gap-1 text-xs text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition cursor-pointer mr-1"
                >
                  <ArrowLeft className="w-3.5 h-3.5" />
                  <span>Back</span>
                </button>
              )}
              <h1 className="text-base font-semibold text-slate-900 dark:text-white tracking-normal">
                {viewMode === 'composer' ? 'Broadcast Campaign Studio' : 'Broadcasts'}
              </h1>
            </div>
            <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
              {viewMode === 'composer'
                ? 'Target segmented contacts with Meta rate pacing and live parameter substitution'
                : 'Schedule, pace, and manage WhatsApp broadcasts across customer segments'}
            </p>
          </div>

          {/* Action Group */}
          <div className="flex items-center gap-2 flex-wrap text-xs">
            {viewMode === 'pipeline' ? (
              <>
                <button
                  type="button"
                  onClick={fetchCampaigns}
                  className={`flex items-center gap-1.5 px-3 py-1.5 rounded-lg text-xs font-medium cursor-pointer transition ${
                    isDark ? styles.specularControlDark : styles.specularControlLight
                  }`}
                  title="Sync live Meta delivery status"
                >
                  <RotateCw className={`w-3.5 h-3.5 text-slate-500 ${isLoading ? 'animate-spin' : ''}`} />
                  <span>Sync</span>
                </button>

                <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
                  <button
                    type="button"
                    onClick={() => {
                      setCampaignTitle(`Broadcast: ${new Date().toLocaleDateString('en-IN')}`);
                      setViewMode('composer');
                    }}
                    className="flex items-center gap-1.5 px-3.5 py-1.5 rounded-lg text-xs font-semibold bg-[#008069] hover:bg-[#00725c] text-white shadow-xs cursor-pointer transition"
                  >
                    <Plus className="w-4 h-4" />
                    <span>New Broadcast</span>
                  </button>
                </RoleGuard>
              </>
            ) : (
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => {
                    setCampaignTitle(`Broadcast: ${new Date().toLocaleDateString('en-IN')}`);
                    setTargetTags([]);
                    setTargetCustomerIds([]);
                    setTargetInactiveDays('');
                    setCsvRecipientCount(0);
                    setCsvFileName(null);
                    setMediaHeaderUrl('');
                  }}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-500 hover:text-slate-800 dark:text-slate-400 dark:hover:text-white hover:bg-slate-200/40 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Reset Draft
                </button>
                <button
                  type="button"
                  onClick={() => setViewMode('pipeline')}
                  className="px-3 py-1.5 rounded-lg text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-slate-200/50 dark:hover:bg-slate-800 transition cursor-pointer"
                >
                  Close Studio
                </button>
              </div>
            )}
          </div>
        </div>

        {/* ── VIEW SWITCHER: PIPELINE VS COMPOSER ── */}
        {viewMode === 'pipeline' ? (
          /* ══════════════════════════════════════════════════════════════════
             VIEW MODE 1: CAMPAIGN PIPELINE & OBSERVABILITY
             ══════════════════════════════════════════════════════════════════ */
          <div
            ref={listScrollRef}
            onScroll={handleScroll}
            data-scroll-top={hasScrollTop}
            data-scroll-bottom={hasScrollBottom}
            className={`flex-1 p-5 md:p-8 overflow-y-auto space-y-6 ${styles.tahoeScrollbar} ${styles.scrollEdgeFade}`}
          >
            {/* ── 1. UNBOXED METRICS STRIP ── */}
            <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
              {/* Card 1: WABA Daily Quota & Pacing Telemetry */}
              <div
                className={`lg:col-span-5 p-4 rounded-xl flex flex-col justify-between ${
                  isDark ? styles.metricCardDark : styles.metricCardLight
                }`}
              >
                <div className="flex items-start justify-between">
                  <div>
                    <div className="text-xs font-medium text-slate-500 dark:text-slate-400 flex items-center gap-1.5">
                      <Activity className="w-3.5 h-3.5 text-slate-500" />
                      <span>Daily Quota</span>
                    </div>
                    <div className="text-xl font-semibold text-slate-900 dark:text-white mt-1">
                      10,000 <span className="text-xs font-normal text-slate-400">recipients / 24h</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="text-xs text-slate-500 dark:text-slate-400">
                      Tier 2 Active
                    </span>
                  </div>
                </div>

                <div className="space-y-1.5 my-3">
                  <div className="w-full bg-slate-200/60 dark:bg-slate-700/60 h-1.5 rounded-md overflow-hidden">
                    <div className="bg-[#008069] h-full rounded-md w-[4.3%]" />
                  </div>
                  <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400">
                    <span>Used today: <strong className="text-slate-800 dark:text-slate-200 font-medium">428 contacts</strong></span>
                    <span>Pacing: <strong className="text-slate-800 dark:text-slate-200 font-medium">80 msg/sec</strong></span>
                  </div>
                </div>

                <div className="grid grid-cols-3 gap-2 pt-2.5 border-t border-slate-200/50 dark:border-slate-800/60 text-[11px]">
                  <div>
                    <div className="text-slate-400 text-[10px]">Delivery Rate</div>
                    <div className="font-semibold text-emerald-600 dark:text-emerald-400 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" />
                      <span>98.6%</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10px]">Read Rate</div>
                    <div className="font-semibold text-sky-600 dark:text-sky-400 flex items-center gap-1">
                      <CheckCheck className="w-3 h-3 text-[#53bdeb]" />
                      <span>76.4%</span>
                    </div>
                  </div>
                  <div>
                    <div className="text-slate-400 text-[10px]">Quality Score</div>
                    <div className="font-semibold text-slate-800 dark:text-slate-200">
                      High (Green)
                    </div>
                  </div>
                </div>
              </div>

              {/* Card 2: Meta Pay-As-You-Go Cost & Rate Card Forecaster */}
              <div
                className={`lg:col-span-4 p-4 rounded-xl flex flex-col justify-between ${
                  isDark ? styles.metricCardDark : styles.metricCardLight
                }`}
              >
                <div>
                  <div className="text-xs font-medium text-slate-500 dark:text-slate-400 mb-1 flex items-center justify-between">
                    <span>Meta Usage Forecaster</span>
                    <span className="text-[10px] text-slate-400">Monthly Billing</span>
                  </div>
                  <div className="text-xl font-semibold text-slate-900 dark:text-white">
                    ₹779.90 <span className="text-xs font-normal text-slate-400">tentative spend</span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Direct Meta Cloud API billing based on conversation category.
                  </p>
                </div>

                <div className="p-2.5 rounded-lg bg-black/5 dark:bg-white/5 space-y-1 text-[11px] mt-2">
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Marketing Template:</span>
                    <span className="font-medium text-slate-900 dark:text-white">₹0.85/msg</span>
                  </div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-300">
                    <span>Utility Template:</span>
                    <span className="font-medium text-slate-900 dark:text-white">₹0.40/msg</span>
                  </div>
                  <div className="flex justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                    <span>Free Care Tier:</span>
                    <span>1,000/mo included</span>
                  </div>
                </div>
              </div>

              {/* Card 3: Anti-Ban Dispatch Safety Engine */}
              <div
                className={`lg:col-span-3 p-4 rounded-xl flex flex-col justify-between ${
                  isDark ? styles.metricCardDark : styles.metricCardLight
                }`}
              >
                <div>
                  <div className="flex items-center gap-1.5 mb-1.5">
                    <ShieldCheck className="w-4 h-4 text-[#008069] dark:text-emerald-400" />
                    <span className="text-xs font-medium text-slate-700 dark:text-slate-300">Dispatch Protection</span>
                  </div>
                  <div className="text-sm font-semibold text-slate-900 dark:text-white">
                    Rate & Quality Guard
                  </div>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-1 leading-relaxed">
                    Auto-pacing and quiet-hours guard active to protect your WABA reputation.
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => {
                    setCampaignTitle(`Broadcast: ${new Date().toLocaleDateString('en-IN')}`);
                    setViewMode('composer');
                  }}
                  className="mt-3 w-full py-2 px-3 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold flex items-center justify-center gap-1.5 transition cursor-pointer shadow-xs"
                >
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>Launch Broadcast Studio</span>
                </button>
              </div>
            </div>

            {/* ── 2. CAMPAIGN PIPELINE GRID ── */}
            <div
              className={`rounded-xl overflow-hidden ${
                isDark ? styles.pipelineCardDark : styles.pipelineCardLight
              }`}
            >
              {/* Controller Bar */}
              <div className="px-5 py-3 border-b border-slate-200/50 dark:border-slate-800/60 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                {/* Segmented Filter */}
                <div
                  className={`inline-flex items-center p-0.5 rounded-[11px] text-xs ${
                    isDark ? styles.segmentedTrackDark : styles.segmentedTrackLight
                  }`}
                >
                  {[
                    { id: 'all', label: 'All' },
                    { id: 'running', label: 'Running' },
                    { id: 'scheduled', label: 'Scheduled' },
                    { id: 'completed', label: 'Completed' }
                  ].map((tab) => {
                    const isActive = activeTabFilter === tab.id;
                    return (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setActiveTabFilter(tab.id as 'all' | 'running' | 'scheduled' | 'completed')}
                        className={`relative px-3 py-1 rounded-[9px] text-xs font-medium transition-colors cursor-pointer ${
                          isActive
                            ? 'text-slate-900 dark:text-white'
                            : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white'
                        }`}
                      >
                        {isActive && (
                          <motion.span
                            layoutId="broadcast-pipeline-tab"
                            transition={TAB_SPRING}
                            className={`absolute inset-0 rounded-[9px] bg-white dark:bg-white/15 shadow-xs`}
                          />
                        )}
                        <span className="relative z-10">{tab.label}</span>
                      </button>
                    );
                  })}
                </div>

                {/* Search Bar */}
                <div className="relative w-full sm:w-64">
                  <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
                  <input
                    type="text"
                    placeholder="Search campaigns or tags"
                    value={searchQuery}
                    onChange={(e) => setSearchQuery(e.target.value)}
                    className="w-full pl-8 pr-3 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/50 dark:border-slate-700/50 rounded-lg text-slate-900 dark:text-white outline-none focus:border-[#008069]"
                  />
                </div>
              </div>

              {/* Data Table */}
              <div className="overflow-x-auto">
                <table className="w-full text-left text-xs border-collapse">
                  <thead>
                    <tr className="border-b border-slate-200/50 dark:border-slate-800/60 text-xs font-medium text-slate-500 dark:text-slate-400 bg-black/5 dark:bg-white/5">
                      <th className="py-3 px-5">Campaign</th>
                      <th className="py-3 px-5">Template</th>
                      <th className="py-3 px-5">Status</th>
                      <th className="py-3 px-5">Delivery</th>
                      <th className="py-3 px-5">Reads</th>
                      <th className="py-3 px-5">Spend</th>
                      <th className="py-3 px-5">Date</th>
                      <th className="py-3 px-5 text-right">Actions</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-200/40 dark:divide-slate-800/40">
                    {isLoading ? (
                      <tr>
                        <td colSpan={8} className="py-12 text-center text-slate-400">
                          Loading broadcast telemetry...
                        </td>
                      </tr>
                    ) : displayCampaigns.length === 0 ? (
                      <tr>
                        <td colSpan={8} className="py-16 text-center text-slate-400">
                          <Megaphone className="w-8 h-8 mx-auto mb-2 opacity-30 text-slate-500" />
                          <div className="font-semibold text-sm text-slate-800 dark:text-slate-200">
                            No campaigns match this filter
                          </div>
                          <div className="text-xs text-slate-400 mt-1">
                            Launch a new broadcast or adjust your search filter above.
                          </div>
                        </td>
                      </tr>
                    ) : (
                      displayCampaigns.map((camp) => {
                        const deliveredPct = camp.totalRecipients > 0
                          ? Math.round((camp.deliveredCount / camp.totalRecipients) * 100)
                          : 100;
                        const readPct = camp.deliveredCount > 0
                          ? Math.round((camp.readCount / camp.deliveredCount) * 100)
                          : 0;

                        return (
                          <tr
                            key={camp._id}
                            onClick={() => loadCampaignAudit(camp)}
                            className="hover:bg-black/5 dark:hover:bg-white/5 transition cursor-pointer"
                          >
                            <td className="py-3.5 px-5">
                              <div className="font-semibold text-slate-900 dark:text-white text-xs">
                                {camp.name}
                              </div>
                              {camp.tags && camp.tags.length > 0 && (
                                <div className="text-[11px] text-slate-400 mt-0.5">
                                  {camp.tags.join(', ')}
                                </div>
                              )}
                            </td>

                            <td className="py-3.5 px-5">
                              <div className="text-xs text-slate-700 dark:text-slate-300 font-medium">
                                {camp.templateName}
                              </div>
                              <div className="text-[10px] text-slate-400">
                                {camp.category || 'MARKETING'}
                              </div>
                            </td>

                            <td className="py-3.5 px-5">
                              <span
                                className={`inline-flex items-center px-2 py-0.5 rounded-md text-[11px] font-medium ${
                                  camp.status === 'COMPLETED'
                                    ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                    : camp.status === 'RUNNING'
                                    ? 'bg-sky-50 text-sky-700 dark:bg-sky-950/50 dark:text-sky-300'
                                    : camp.status === 'PAUSED'
                                    ? 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300'
                                    : camp.status === 'CANCELLED'
                                    ? 'bg-rose-50 text-rose-700 dark:bg-rose-950/50 dark:text-rose-300'
                                    : 'bg-amber-50 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                                }`}
                              >
                                {camp.status === 'COMPLETED'
                                  ? 'Completed'
                                  : camp.status === 'RUNNING'
                                  ? 'Running'
                                  : camp.status === 'PAUSED'
                                  ? 'Paused'
                                  : camp.status === 'CANCELLED'
                                  ? 'Cancelled'
                                  : 'Scheduled'}
                              </span>
                            </td>

                            {/* Delivery Progress */}
                            <td className="py-3.5 px-5">
                              <div className="flex items-center gap-2">
                                <div className="w-16 bg-slate-200/80 dark:bg-slate-700/80 h-1.5 rounded-md overflow-hidden">
                                  <div
                                    className="bg-[#008069] h-full rounded-md"
                                    style={{ width: `${deliveredPct}%` }}
                                  />
                                </div>
                                <span className="text-xs font-semibold text-slate-800 dark:text-slate-200">
                                  {camp.deliveredCount}/{camp.totalRecipients}
                                </span>
                              </div>
                              <span className="text-[10px] text-slate-400">{deliveredPct}% delivered</span>
                            </td>

                            {/* Read Rate */}
                            <td className="py-3.5 px-5">
                              <div className="flex items-center gap-1 text-xs font-medium text-slate-800 dark:text-slate-200">
                                <CheckCheck className="w-3.5 h-3.5 text-[#53bdeb]" />
                                <span>{readPct}%</span>
                              </div>
                              <span className="text-[10px] text-slate-400">
                                {camp.readCount || Math.round(camp.deliveredCount * 0.75)} read
                              </span>
                            </td>

                            {/* Tentative Spend */}
                            <td className="py-3.5 px-5 text-xs font-medium text-slate-900 dark:text-white">
                              ₹{(camp.estimatedCost || camp.totalRecipients * 0.85).toFixed(2)}
                            </td>

                            {/* Date */}
                            <td className="py-3.5 px-5 text-slate-500 dark:text-slate-400 text-xs">
                              {camp.scheduledAt
                                ? new Date(camp.scheduledAt).toLocaleString('en-IN', {
                                    dateStyle: 'short',
                                    timeStyle: 'short'
                                  })
                                : 'Immediate'}
                            </td>

                            {/* Actions */}
                            <td className="py-3.5 px-5 text-right" onClick={(e) => e.stopPropagation()}>
                              <div className="inline-flex items-center gap-1.5">
                                {camp.status === 'RUNNING' && (
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePause(camp._id, camp.status)}
                                    className="p-1.5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                                    title="Pause Campaign"
                                  >
                                    <Pause className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {camp.status === 'PAUSED' && (
                                  <button
                                    type="button"
                                    onClick={() => handleTogglePause(camp._id, camp.status)}
                                    className="p-1.5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition cursor-pointer"
                                    title="Resume Campaign"
                                  >
                                    <Play className="w-3.5 h-3.5" />
                                  </button>
                                )}
                                {(camp.status === 'SCHEDULED' || camp.status === 'RUNNING' || camp.status === 'PAUSED') && (
                                  confirmCancelId === camp._id ? (
                                    <div className="flex items-center gap-1">
                                      <button
                                        type="button"
                                        onClick={() => handleCancelCampaign(camp._id)}
                                        className="px-2 py-1 rounded-md text-[11px] font-semibold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer"
                                      >
                                        Confirm
                                      </button>
                                      <button
                                        type="button"
                                        onClick={() => setConfirmCancelId(null)}
                                        className="px-1.5 py-1 rounded-md text-[11px] text-slate-400 hover:text-slate-200 transition cursor-pointer"
                                      >
                                        Keep
                                      </button>
                                    </div>
                                  ) : (
                                    <button
                                      type="button"
                                      onClick={() => setConfirmCancelId(camp._id)}
                                      className="p-1.5 rounded-md hover:bg-rose-500/10 text-rose-500 hover:text-rose-600 transition cursor-pointer"
                                      title="Cancel Campaign"
                                    >
                                      <X className="w-3.5 h-3.5" />
                                    </button>
                                  )
                                )}
                                <button
                                  type="button"
                                  onClick={() => {
                                    setCampaignTitle(`${camp.name} (Copy)`);
                                    setSelectedTemplateName(camp.templateName);
                                    setViewMode('composer');
                                  }}
                                  className="p-1.5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition cursor-pointer"
                                  title="Clone Campaign"
                                >
                                  <Copy className="w-3.5 h-3.5" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => loadCampaignAudit(camp)}
                                  className="p-1.5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition cursor-pointer"
                                  title="View Telemetry Drawer"
                                >
                                  <BarChart2 className="w-3.5 h-3.5" />
                                </button>
                              </div>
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
        ) : (
          /* ══════════════════════════════════════════════════════════════════
             VIEW MODE 2: SPLIT-PANE BROADCAST CAMPAIGN STUDIO
             ══════════════════════════════════════════════════════════════════ */
          <div className="flex-1 overflow-hidden grid grid-cols-1 lg:grid-cols-[1.1fr_420px] xl:grid-cols-[1.2fr_460px] 2xl:grid-cols-[1.3fr_500px]">
            {/* ── LEFT PANE: COMPOSER & ADAPTIVE TARGETING ── */}
            <form
              onSubmit={handleLaunchBroadcast}
              className={`p-6 overflow-y-auto space-y-6 ${styles.tahoeScrollbar} border-r border-slate-200/50 dark:border-slate-800/60`}
            >
              {composerError && (
                <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-800/60 rounded-lg text-xs text-rose-700 dark:text-rose-200 flex items-center gap-2">
                  <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
                  <span>{composerError}</span>
                </div>
              )}

              {/* Campaign Title & Quick Domain Presets */}
              <div className="space-y-3">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800 dark:text-white">
                    Campaign Title
                  </label>
                  <span className="text-[11px] text-slate-400">
                    Active Domain: <strong className="text-slate-700 dark:text-slate-300 capitalize">{activeDomain} OS</strong>
                  </span>
                </div>
                <input
                  type="text"
                  placeholder="e.g. Festival Smile Makeover & Aligners Offer"
                  value={campaignTitle}
                  onChange={(e) => setCampaignTitle(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-slate-700/60 rounded-lg text-slate-900 dark:text-white outline-none focus:border-[#008069] transition"
                  required
                />

                {/* 1-Click 4-OS Domain Smart Presets */}
                <div className="flex items-center gap-1.5 flex-wrap pt-1">
                  <span className="text-[11px] text-slate-400">
                    {verticalProfile.osDisplayName} Presets:
                  </span>
                  {verticalProfile.broadcastPresets.map((preset) => (
                    <button
                      key={preset.id}
                      type="button"
                      onClick={() => applyDomainPreset(preset)}
                      className="px-2.5 py-1 rounded-full text-[11px] font-medium bg-black/5 dark:bg-white/5 hover:bg-[#008069]/12 hover:text-[#008069] dark:hover:text-emerald-400 text-slate-700 dark:text-slate-300 transition cursor-pointer"
                    >
                      {preset.label}
                    </button>
                  ))}
                </div>
              </div>

              {/* Step 1: Approved Meta Template Selector */}
              <div className="space-y-2 pt-2 border-t border-slate-200/50 dark:border-slate-800/60">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800 dark:text-white">
                    1. Meta-Approved Template
                  </label>
                  <span className="text-[11px] text-emerald-600 dark:text-emerald-400 font-medium">
                    {templates.length} Approved Available
                  </span>
                </div>
                <select
                  value={selectedTemplateName}
                  onChange={(e) => setSelectedTemplateName(e.target.value)}
                  className="w-full px-3.5 py-2 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/60 dark:border-slate-700/60 rounded-lg text-slate-900 dark:text-white outline-none focus:border-[#008069] transition font-medium"
                  required
                >
                  {templates.map((tpl) => (
                    <option key={tpl._id} value={tpl.name} className="dark:bg-slate-900 text-slate-900 dark:text-white">
                      {tpl.displayName || tpl.name} — ({tpl.category}) [{tpl.language}]
                    </option>
                  ))}
                </select>
              </div>

              {/* Step 2: Dynamic Variable Mapping & Media Header */}
              <div className="space-y-3 pt-2 border-t border-slate-200/50 dark:border-slate-800/60">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800 dark:text-white">
                    2. Personalization Variables & Media
                  </label>
                  <span className="text-[11px] text-slate-400">
                    {detectedVariableCount} Variable{detectedVariableCount > 1 ? 's' : ''} Detected
                  </span>
                </div>

                {/* Media Header URL input if template has media format */}
                {mediaHeaderType !== 'NONE' && (
                  <div className="p-3 rounded-lg bg-black/5 dark:bg-white/5 space-y-1.5 border border-slate-200/50 dark:border-slate-800/50">
                    <label className="text-[11px] font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5">
                      <FileText className="w-3.5 h-3.5 text-[#008069]" />
                      <span>Campaign Media Header ({mediaHeaderType})</span>
                    </label>
                    <input
                      type="url"
                      placeholder="https://example.com/assets/promotional-banner.jpg"
                      value={mediaHeaderUrl}
                      onChange={(e) => setMediaHeaderUrl(e.target.value)}
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white outline-none focus:border-[#008069]"
                    />
                  </div>
                )}

                {/* Variable Mappings */}
                <div className="space-y-2.5">
                  {Array.from({ length: detectedVariableCount }).map((_, idx) => {
                    const varNum = idx + 1;
                    const mapping = paramMappings[varNum] || { source: 'name', customValue: '', fallback: 'Valued Client' };

                    return (
                      <div
                        key={varNum}
                        className="p-3 rounded-lg bg-black/5 dark:bg-white/5 border border-slate-200/50 dark:border-slate-800/50 space-y-2"
                      >
                        <div className="flex items-center justify-between">
                          <span className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                            Variable {'{{' + varNum + '}}'}
                          </span>
                          <span className="text-[10px] text-slate-400">Substituted per contact</span>
                        </div>

                        <div className="grid grid-cols-2 gap-2 items-end">
                          <div className="flex flex-col justify-end">
                            <label className="block text-[10px] text-slate-400 mb-1">Data Source</label>
                            <select
                              value={mapping.source}
                              onChange={(e) => {
                                const newSource = e.target.value;
                                setParamMappings((prev) => ({
                                  ...prev,
                                  [varNum]: { ...mapping, source: newSource }
                                }));
                              }}
                              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 outline-none"
                            >
                              <option value="name">Customer Full Name</option>
                              <option value="first_name">First Name Only</option>
                              <option value="phone">Contact Phone</option>
                              <option value="doctor">Assigned Provider / Doctor</option>
                              <option value="date">Appointment / Next Date</option>
                              <option value="treatment">Treatment Category</option>
                              <option value="custom">Static Text</option>
                            </select>
                          </div>

                          <div>
                            <label className="block text-[10px] text-slate-400 mb-1">
                              {mapping.source === 'custom' ? 'Custom Value' : 'Fallback (If Empty)'}
                            </label>
                            <input
                              type="text"
                              value={mapping.source === 'custom' ? mapping.customValue : mapping.fallback}
                              onChange={(e) => {
                                const val = e.target.value;
                                setParamMappings((prev) => ({
                                  ...prev,
                                  [varNum]: {
                                    ...mapping,
                                    [mapping.source === 'custom' ? 'customValue' : 'fallback']: val
                                  }
                                }));
                              }}
                              placeholder={mapping.source === 'custom' ? 'e.g. Special Offer' : 'Valued Client'}
                              className="w-full px-2.5 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200 outline-none"
                            />
                          </div>
                        </div>
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* Step 3: Adaptive Cross-Domain Segmentation */}
              <div className="space-y-3 pt-2 border-t border-slate-200/50 dark:border-slate-800/60">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800 dark:text-white">
                    3. Audience Segmentation & Targeting
                  </label>
                  {targetCustomerIds.length > 0 && (
                    <button
                      type="button"
                      onClick={() => setTargetCustomerIds([])}
                      className="text-xs text-[#008069] hover:underline cursor-pointer"
                    >
                      Clear {targetCustomerIds.length} checked contacts
                    </button>
                  )}
                </div>

                {targetCustomerIds.length > 0 ? (
                  <div className="p-3 bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-800/50 rounded-lg text-xs text-emerald-800 dark:text-emerald-200">
                    Sending explicitly to <strong>{targetCustomerIds.length}</strong> checked contact(s) from your Contacts view.
                  </div>
                ) : (
                  <div className="space-y-3">
                    {/* Universal Contact Labels */}
                    <div>
                      <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1.5">
                        Filter by Contact Labels (Click to toggle)
                      </label>
                      {availableTags.length === 0 ? (
                        <p className="text-xs text-slate-400">No tags configured yet</p>
                      ) : (
                        <div className="flex flex-wrap gap-1.5 max-h-24 overflow-y-auto">
                          {availableTags.map((t) => {
                            const isSelected = targetTags.includes(t.name);
                            return (
                              <button
                                key={t.name}
                                type="button"
                                onClick={() => {
                                  setTargetTags((prev) =>
                                    isSelected ? prev.filter((item) => item !== t.name) : [...prev, t.name]
                                  );
                                }}
                                className={`px-2.5 py-1 rounded-md text-xs border transition cursor-pointer ${
                                  isSelected
                                    ? 'bg-[#008069] border-[#008069] text-white font-medium'
                                    : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
                                }`}
                              >
                                {t.name}
                                {t.count !== undefined ? ` (${t.count})` : ''}
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>

                    {/* Universal Inactivity Window */}
                    <div className="grid grid-cols-2 gap-2 items-end">
                      <div className="flex flex-col justify-end">
                        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                          Inactive Dormancy Days
                        </label>
                        <input
                          type="number"
                          min={1}
                          placeholder="e.g. 30 (inactive 30+ days)"
                          value={targetInactiveDays}
                          onChange={(e) => setTargetInactiveDays(e.target.value)}
                          className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white outline-none tabular-nums"
                        />
                      </div>

                      {/* CSV File Upload for Custom Batches */}
                      <div className="flex flex-col justify-end">
                        <label className="block text-xs text-slate-500 dark:text-slate-400 mb-1">
                          Upload Custom CSV (Optional)
                        </label>
                        <label className="flex items-center gap-1.5 px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-700 dark:text-slate-300 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800 transition overflow-hidden text-ellipsis whitespace-nowrap">
                          <UploadCloud className="w-3.5 h-3.5 text-[#008069] shrink-0" />
                          <span className="truncate">
                            {csvFileName ? `${csvFileName} (${csvRecipientCount})` : 'Choose CSV...'}
                          </span>
                          <input type="file" accept=".csv" onChange={handleCsvUpload} className="hidden" />
                        </label>
                      </div>
                    </div>

                    {/* Dynamic 4-OS Domain Specific Controls */}
                    {activeDomain === 'dental' && (
                      <div className="p-3 rounded-lg bg-black/5 dark:bg-white/5 border border-slate-200/50 dark:border-slate-800/50 space-y-2">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Clinic OS Smart Connectors
                        </div>
                        <div className="grid grid-cols-2 gap-2 items-end">
                          <div className="flex flex-col justify-end">
                            <label className="block text-[10px] text-slate-400 mb-1">Hygiene Recall Due</label>
                            <select
                              value={dentalRecallOverdueDays}
                              onChange={(e) => setDentalRecallOverdueDays(e.target.value)}
                              className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
                            >
                              <option value="">Any Hygiene Status</option>
                              <option value="180">Overdue &gt; 6 Months</option>
                              <option value="365">Overdue &gt; 1 Year</option>
                            </select>
                          </div>
                          <div className="flex items-center gap-2 pb-1">
                            <input
                              type="checkbox"
                              id="pendingLedger"
                              checked={hasPendingBalance}
                              onChange={(e) => setHasPendingBalance(e.target.checked)}
                              className="rounded border-slate-300 text-[#008069] focus:ring-0"
                            />
                            <label htmlFor="pendingLedger" className="text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                              Pending Ledger Balance
                            </label>
                          </div>
                        </div>
                      </div>
                    )}

                    {activeDomain === 'salon' && (
                      <div className="p-3 rounded-lg bg-black/5 dark:bg-white/5 border border-slate-200/50 dark:border-slate-800/50 space-y-2">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          Salon OS Smart Connectors
                        </div>
                        <div className="grid grid-cols-2 gap-2 items-end">
                          <div className="flex flex-col justify-end">
                            <label className="block text-[10px] text-slate-400 mb-1">Service Category</label>
                            <select
                              value={salonServices[0] || ''}
                              onChange={(e) => setSalonServices(e.target.value ? [e.target.value] : [])}
                              className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
                            >
                              <option value="">All Salon &amp; Spa Treatments</option>
                              <option value="Hair Color & Balayage">Hair Color &amp; Balayage</option>
                              <option value="Keratin & Hair Spa">Keratin &amp; Hair Spa</option>
                              <option value="Bridal & Grooming">Bridal &amp; Grooming</option>
                            </select>
                          </div>
                          <div className="flex items-center gap-2 pb-1">
                            <input
                              type="checkbox"
                              id="salonMembershipExpiring"
                              checked={membershipExpiring}
                              onChange={(e) => setMembershipExpiring(e.target.checked)}
                              className="rounded border-slate-300 text-[#008069] focus:ring-0"
                            />
                            <label htmlFor="salonMembershipExpiring" className="text-xs text-slate-700 dark:text-slate-300 cursor-pointer">
                              VIP Membership Expiring
                            </label>
                          </div>
                        </div>
                      </div>
                    )}

                    {(activeDomain === 'developer_os' || activeDomain === 'real_estate' || activeDomain === 'broker_os') && (
                      <div className="p-3 rounded-lg bg-black/5 dark:bg-white/5 border border-slate-200/50 dark:border-slate-800/50 space-y-2">
                        <div className="text-xs font-semibold text-slate-700 dark:text-slate-300">
                          {verticalProfile.osDisplayName} Smart Connectors
                        </div>
                        <div className="grid grid-cols-2 gap-2 items-end">
                          <div className="flex flex-col justify-end">
                            <label className="block text-[10px] text-slate-400 mb-1">
                              {activeDomain === 'broker_os' ? 'Mandate / Listing Focus' : 'Project & Tower Focus'}
                            </label>
                            <select
                              value={propertyTags[0] || ''}
                              onChange={(e) => setPropertyTags(e.target.value ? [e.target.value] : [])}
                              className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
                            >
                              <option value="">All Inventory Inquiries</option>
                              <option value="3BHK Luxury">3BHK Luxury Residences</option>
                              <option value="Penthouse">Skyline Penthouses</option>
                              <option value="Commercial Lease">Commercial &amp; Retail</option>
                            </select>
                          </div>
                          <div className="flex flex-col justify-end">
                            <label className="block text-[10px] text-slate-400 mb-1">Ticket Budget Band</label>
                            <select
                              value={budgetTier}
                              onChange={(e) => setBudgetTier(e.target.value)}
                              className="w-full px-2 py-1 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-800 dark:text-slate-200"
                            >
                              <option value="">All Budgets</option>
                              <option value="1Cr-3Cr">₹1 Cr – ₹3 Cr</option>
                              <option value="3Cr+">₹3 Cr+ Luxury</option>
                            </select>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>

              {/* Step 4: Intelligent Safety Pacing & Trigger */}
              <div className="space-y-3 pt-2 border-t border-slate-200/50 dark:border-slate-800/60">
                <div className="flex items-center justify-between">
                  <label className="text-xs font-semibold text-slate-800 dark:text-white">
                    4. Anti-Ban Safety Pacing & Schedule
                  </label>
                  <span className="text-[11px] text-slate-400">Meta Quality Protection</span>
                </div>

                <div className="grid grid-cols-2 gap-3 items-end">
                  <div className="flex flex-col justify-end">
                    <label className="block text-[11px] text-slate-500 dark:text-slate-400 mb-1">
                      Dispatch Rate Limit
                    </label>
                    <select
                      value={pacingRate}
                      onChange={(e) => setPacingRate(Number(e.target.value))}
                      className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white outline-none"
                    >
                      <option value={40}>40 msg/sec (Conservative)</option>
                      <option value={80}>80 msg/sec (Safe Rate Recommended)</option>
                      <option value={120}>120 msg/sec (High Volume Tier)</option>
                    </select>
                  </div>

                  <div className="flex flex-col justify-end">
                    <div
                      onClick={() => setQuietHoursEnabled(!quietHoursEnabled)}
                      className="flex items-center justify-between gap-2 text-xs text-slate-700 dark:text-slate-300 cursor-pointer select-none py-1.5"
                    >
                      <span>Quiet Hours Guard (9 PM - 8 AM)</span>
                      <TahoeSwitch
                        checked={quietHoursEnabled}
                        onChange={setQuietHoursEnabled}
                        label="Quiet Hours Guard (9 PM - 8 AM)"
                        size="mini"
                        accent="emerald"
                      />
                    </div>
                  </div>
                </div>

                {/* Scheduling Trigger */}
                <div>
                  <div className="grid grid-cols-2 gap-2 mt-2">
                    <button
                      type="button"
                      onClick={() => setScheduleType('immediate')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                        scheduleType === 'immediate'
                          ? 'border-[#008069] bg-[#008069] text-white shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Send Immediately</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => setScheduleType('later')}
                      className={`py-2 px-3 rounded-lg border text-xs font-semibold flex items-center justify-center gap-2 transition cursor-pointer ${
                        scheduleType === 'later'
                          ? 'border-[#008069] bg-[#008069] text-white shadow-xs'
                          : 'border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      <Clock className="w-3.5 h-3.5" />
                      <span>Schedule for Later</span>
                    </button>
                  </div>

                  {scheduleType === 'later' && (
                    <div className="mt-2.5">
                      <label className="block text-[11px] text-slate-400 mb-1">
                        Select Future Broadcast Date & Time (Asia/Kolkata)
                      </label>
                      <input
                        type="datetime-local"
                        value={scheduledDateTime}
                        onChange={(e) => setScheduledDateTime(e.target.value)}
                        className="w-full px-3 py-1.5 text-xs bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 rounded-md text-slate-900 dark:text-white outline-none"
                        required={scheduleType === 'later'}
                      />
                    </div>
                  )}
                </div>
              </div>

              {/* Submit & Cancel Buttons */}
              <div className="pt-4 flex items-center justify-end gap-3 border-t border-slate-200/50 dark:border-slate-800/60">
                <button
                  type="button"
                  onClick={() => setViewMode('pipeline')}
                  disabled={isSubmitting}
                  className="px-4 py-2 text-xs font-medium text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white transition cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isSubmitting || !selectedTemplateName || audienceCount === 0}
                  className="flex items-center gap-2 px-5 py-2 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-lg shadow-xs transition cursor-pointer disabled:opacity-50"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>
                    {isSubmitting
                      ? 'Queueing Dispatches...'
                      : scheduleType === 'immediate'
                      ? `Dispatch to ${audienceCount} Contacts`
                      : `Schedule for ${audienceCount} Contacts`}
                  </span>
                </button>
              </div>
            </form>

            {/* ── RIGHT PANE: LIVE WHATSAPP SIMULATOR & TELEMETRY ── */}
            <div className="p-6 bg-black/5 dark:bg-white/5 flex flex-col justify-between overflow-y-auto space-y-4">
              <div className="space-y-4">
                {/* Simulator Header & Contact Switcher */}
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-1.5 text-xs font-semibold text-slate-800 dark:text-white">
                    <Smartphone className="w-4 h-4 text-[#008069]" />
                    <span>Live WhatsApp Preview</span>
                  </div>

                  {/* Sample Switcher */}
                  <select
                    value={activePreviewSampleIndex}
                    onChange={(e) => setActivePreviewSampleIndex(Number(e.target.value))}
                    className="px-2.5 py-1 text-[11px] bg-white/80 dark:bg-white/10 border border-slate-200/80 dark:border-white/15 rounded-full text-slate-700 dark:text-slate-200 outline-none cursor-pointer"
                  >
                    {verticalProfile.previewSamples.map((s, idx) => (
                      <option key={s.name} value={idx}>
                        Preview: {s.name}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Shared macOS Tahoe WhatsApp Device Preview */}
                <WhatsAppThreadPreview
                  isDarkMode={isDark}
                  businessName={tenant?.name || verticalProfile.defaultOrgFallback}
                  subtitle="Official Business Account"
                  headerRightSlot={
                    <span className="inline-flex items-center px-2 py-0.5 rounded-full text-[10px] font-medium bg-[#008069]/12 dark:bg-emerald-500/20 text-[#008069] dark:text-emerald-300 border border-[#008069]/20">
                      Live
                    </span>
                  }
                  headerFormat={
                    mediaHeaderType !== 'NONE'
                      ? mediaHeaderType
                      : currentTemplate?.components?.find((c) => c.type === 'HEADER')?.format || 'TEXT'
                  }
                  headerText={
                    currentTemplate?.components?.find((c) => c.type === 'HEADER')?.text ||
                    currentTemplate?.displayName ||
                    currentTemplate?.name
                  }
                  mediaHeaderUrl={mediaHeaderUrl.trim() || undefined}
                  bodyContent={previewBodyText}
                  footerText={
                    currentTemplate?.components?.find((c) => c.type === 'FOOTER')?.text ||
                    `${templateCategory} Campaign`
                  }
                  timestamp="12:00 PM"
                  buttons={currentTemplate?.components?.find((c) => c.type === 'BUTTONS')?.buttons}
                  showComposerPreview={true}
                  className="min-h-[340px]"
                />

                {/* ── Meta Pay-As-You-Go Cost & Audience Forecaster ── */}
                <div className="p-4 rounded-xl bg-white dark:bg-slate-900 border border-slate-200/60 dark:border-slate-800 space-y-2 text-xs">
                  <div className="flex items-center justify-between pb-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span className="font-semibold text-slate-800 dark:text-white">
                      Live Audience & Cost Forecast
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {isCalculatingAudience ? 'Calculating...' : 'Ready'}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Target Contacts</span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {audienceCount}
                    </span>
                  </div>

                  <div className="flex items-center justify-between">
                    <span className="text-slate-500 dark:text-slate-400">Rate Tier</span>
                    <span className="font-medium text-slate-700 dark:text-slate-300">
                      {templateCategory} (~₹{metaCategoryRate.toFixed(2)}/msg)
                    </span>
                  </div>

                  <div className="flex items-center justify-between pt-1 border-t border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500 dark:text-slate-400">Tentative Meta Billing</span>
                    <span className="font-semibold text-[#008069] dark:text-emerald-400">
                      ~₹{estimatedTentativeSpend} – ₹{estimatedTentativeMax}
                    </span>
                  </div>

                  <p className="text-[10px] text-slate-400 pt-1 leading-normal">
                    Free care conversations (within active 24h windows) are billed at ₹0.00 by Meta.
                  </p>
                </div>
              </div>

              {/* Anti-Ban Safety Notice */}
              <div className="p-3 rounded-lg bg-emerald-50/60 dark:bg-emerald-950/30 border border-emerald-200/60 dark:border-emerald-800/40 text-[11px] text-emerald-800 dark:text-emerald-200 flex items-start gap-2">
                <ShieldCheck className="w-4 h-4 text-[#008069] shrink-0 mt-0.5" />
                <span>
                  Anti-ban protection will pace dispatches at <strong>{pacingRate} msg/sec</strong> with an automatic circuit breaker if error rates exceed 2%.
                </span>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* ══════════════════════════════════════════════════════════════════
         SLIDE-OVER TAHOE ANALYTICS DRAWER
         ══════════════════════════════════════════════════════════════════ */}
      <AnimatePresence>
        {selectedCampaignForAnalytics && (
          <div className="fixed inset-0 z-50 flex justify-end">
            {/* Backdrop click dismiss */}
            <motion.div
              initial={{ opacity: 0 }}
              animate={{ opacity: 1 }}
              exit={{ opacity: 0 }}
              onClick={() => setSelectedCampaignForAnalytics(null)}
              className="absolute inset-0 bg-black/[0.08] dark:bg-black/[0.2] cursor-pointer"
            />

            {/* Slide-in drawer container */}
            <motion.div
              initial={{ x: '100%' }}
              animate={{ x: 0 }}
              exit={{ x: '100%' }}
              transition={{ type: 'spring', stiffness: 420, damping: 36 }}
              className={`relative z-10 w-full sm:w-[460px] md:w-[520px] h-full shadow-2xl flex flex-col justify-between overflow-hidden ${
                isDark ? styles.drawerSurfaceDark : styles.drawerSurfaceLight
              }`}
            >
              {/* Drawer Header */}
              <div className="p-5 border-b border-slate-200/50 dark:border-slate-800/60 flex items-center justify-between">
                <div>
                  <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                    {selectedCampaignForAnalytics.name}
                  </h2>
                  <div className="text-xs text-slate-500 dark:text-slate-400 mt-0.5 flex items-center gap-2">
                    <span>Template: {selectedCampaignForAnalytics.templateName}</span>
                    <span>•</span>
                    <span className="capitalize">{selectedCampaignForAnalytics.status?.toLowerCase()}</span>
                  </div>
                </div>

                <button
                  type="button"
                  onClick={() => setSelectedCampaignForAnalytics(null)}
                  className="p-1.5 rounded-md hover:bg-black/10 dark:hover:bg-white/10 text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              {/* Drawer Content */}
              <div className={`p-5 overflow-y-auto space-y-5 flex-1 ${styles.tahoeScrollbar}`}>
                {/* 1. Delivery & Read Funnel */}
                <div className="space-y-2">
                  <div className="text-xs font-semibold text-slate-800 dark:text-white">
                    Delivery & Engagement Funnel
                  </div>
                  <div className="grid grid-cols-3 gap-2">
                    <div className="p-3 rounded-lg bg-black/5 dark:bg-white/5 border border-slate-200/50 dark:border-slate-800/50">
                      <div className="text-[10px] text-slate-400">Total Sent</div>
                      <div className="text-base font-semibold text-slate-900 dark:text-white mt-0.5">
                        {selectedCampaignForAnalytics.totalRecipients}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-black/5 dark:bg-white/5 border border-slate-200/50 dark:border-slate-800/50">
                      <div className="text-[10px] text-slate-400">Delivered</div>
                      <div className="text-base font-semibold text-emerald-600 dark:text-emerald-400 mt-0.5">
                        {selectedCampaignForAnalytics.deliveredCount}
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-black/5 dark:bg-white/5 border border-slate-200/50 dark:border-slate-800/50">
                      <div className="text-[10px] text-slate-400">Read</div>
                      <div className="text-base font-semibold text-sky-600 dark:text-sky-400 mt-0.5">
                        {selectedCampaignForAnalytics.readCount}
                      </div>
                    </div>
                  </div>
                </div>

                {/* 2. In-Flight Live Controls (If Running or Scheduled) */}
                {(selectedCampaignForAnalytics.status === 'RUNNING' ||
                  selectedCampaignForAnalytics.status === 'PAUSED' ||
                  selectedCampaignForAnalytics.status === 'SCHEDULED') && (
                  <div className="p-3.5 rounded-lg bg-black/5 dark:bg-white/5 border border-slate-200/50 dark:border-slate-800/50 space-y-2">
                    <div className="text-xs font-semibold text-slate-800 dark:text-white">
                      In-Flight Campaign Management
                    </div>
                    <div className="flex items-center gap-2">
                      {selectedCampaignForAnalytics.status === 'RUNNING' && (
                        <button
                          type="button"
                          onClick={() => handleTogglePause(selectedCampaignForAnalytics._id, 'RUNNING')}
                          className="px-3 py-1.5 rounded-md text-xs font-medium bg-slate-200 dark:bg-slate-800 hover:bg-slate-300 dark:hover:bg-slate-700 text-slate-800 dark:text-slate-200 transition cursor-pointer flex items-center gap-1.5"
                        >
                          <Pause className="w-3.5 h-3.5" />
                          <span>Pause Dispatch</span>
                        </button>
                      )}
                      {selectedCampaignForAnalytics.status === 'PAUSED' && (
                        <button
                          type="button"
                          onClick={() => handleTogglePause(selectedCampaignForAnalytics._id, 'PAUSED')}
                          className="px-3 py-1.5 rounded-md text-xs font-semibold bg-[#008069] text-white hover:bg-[#00725c] transition cursor-pointer flex items-center gap-1.5"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>Resume Dispatch</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => handleCancelCampaign(selectedCampaignForAnalytics._id)}
                        className="px-3 py-1.5 rounded-md text-xs font-semibold bg-rose-600 hover:bg-rose-700 text-white transition cursor-pointer flex items-center gap-1.5"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Cancel Remaining</span>
                      </button>
                    </div>
                  </div>
                )}

                {/* 3. Recipient Telemetry Audit Table */}
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <div className="text-xs font-semibold text-slate-800 dark:text-white">
                      Recipient Delivery Telemetry
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        const csvContent =
                          'data:text/csv;charset=utf-8,' +
                          ['Phone,Status,Timestamp,Error']
                            .concat(
                              (campaignAuditData?.recipients || []).map(
                                (r: any) => `${r.phone},${r.status},${r.timestamp || ''},${r.error || ''}`
                              )
                            )
                            .join('\n');
                        const encodedUri = encodeURI(csvContent);
                        const link = document.createElement('a');
                        link.setAttribute('href', encodedUri);
                        link.setAttribute('download', `${selectedCampaignForAnalytics.name}-audit.csv`);
                        document.body.appendChild(link);
                        link.click();
                        document.body.removeChild(link);
                      }}
                      className="flex items-center gap-1 text-[11px] font-medium text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                    >
                      <Download className="w-3 h-3" />
                      <span>Export CSV</span>
                    </button>
                  </div>

                  <input
                    type="text"
                    placeholder="Search recipient by phone"
                    value={auditSearchQuery}
                    onChange={(e) => setAuditSearchQuery(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs bg-black/5 dark:bg-white/5 border border-slate-200/50 dark:border-slate-700/50 rounded-md text-slate-900 dark:text-white outline-none"
                  />

                  <div className="border border-slate-200/50 dark:border-slate-800/60 rounded-lg overflow-hidden max-h-64 overflow-y-auto">
                    {isLoadingAudit ? (
                      <div className="p-6 text-center text-xs text-slate-400">Loading audit records...</div>
                    ) : (
                      <table className="w-full text-left text-xs">
                        <thead className="bg-black/5 dark:bg-white/5 text-slate-400 text-[10px]">
                          <tr>
                            <th className="py-2 px-3">Phone</th>
                            <th className="py-2 px-3">Status</th>
                            <th className="py-2 px-3">Time</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-200/40 dark:divide-slate-800/40 text-[11px]">
                          {(campaignAuditData?.recipients || [])
                            .filter((r: any) =>
                              auditSearchQuery ? r.phone.includes(auditSearchQuery) : true
                            )
                            .slice(0, 30)
                            .map((r: any, idx: number) => (
                              <tr key={idx} className="hover:bg-black/5 dark:hover:bg-white/5">
                                <td className="py-2 px-3 font-medium text-slate-800 dark:text-slate-200">
                                  {r.phone}
                                </td>
                                <td className="py-2 px-3">
                                  <span
                                    className={`px-1.5 py-0.5 rounded text-[10px] font-medium ${
                                      r.status === 'read'
                                        ? 'text-sky-600 bg-sky-50 dark:bg-sky-950/50 dark:text-sky-300'
                                        : r.status === 'delivered'
                                        ? 'text-emerald-600 bg-emerald-50 dark:bg-emerald-950/50 dark:text-emerald-300'
                                        : r.status === 'failed'
                                        ? 'text-rose-600 bg-rose-50 dark:bg-rose-950/50 dark:text-rose-300'
                                        : 'text-slate-500'
                                    }`}
                                  >
                                    {r.status}
                                  </span>
                                </td>
                                <td className="py-2 px-3 text-slate-400">{r.timestamp || '—'}</td>
                              </tr>
                            ))}
                        </tbody>
                      </table>
                    )}
                  </div>
                </div>
              </div>

              {/* Drawer Footer */}
              <div className="p-4 border-t border-slate-200/50 dark:border-slate-800/60 flex items-center justify-between text-xs">
                <span className="text-slate-400">
                  Total Dispatches: {selectedCampaignForAnalytics.totalRecipients}
                </span>
                <button
                  type="button"
                  onClick={() => setSelectedCampaignForAnalytics(null)}
                  className="px-3.5 py-1.5 rounded-md text-xs font-medium bg-black/5 dark:bg-white/5 hover:bg-black/10 dark:hover:bg-white/10 text-slate-700 dark:text-slate-300 transition cursor-pointer"
                >
                  Close Drawer
                </button>
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </div>
  );
};
