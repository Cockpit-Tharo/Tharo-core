'use client';

import React, { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import { sanitizeHref } from '@/lib/sanitizeUrl';
import { useBranch } from '@/context/BranchContext';
import { getVerticalWhatsAppProfile } from './verticalWhatsAppPresets';
import { CallRecord } from '@/types/realEstate';
import { CallWorkflowModal } from '../real_estate/clients/CallWorkflowModal';
import { CallCustomerModal } from './CallCustomerModal';
import {
  formatCallDuration,
  formatSentimentLabel,
  formatShortDateTime
} from '../real_estate/clients/clientHelpers';
import styles from './ChatsView.module.css';
import {
  X,
  Phone,
  AlertTriangle,
  RotateCcw,
  CreditCard,
  PhoneCall,
  Target,
  Activity,
  FileSpreadsheet,
  Play,
  Megaphone,
  ChevronDown,
  ChevronUp,
  Volume2,
  Sparkles,
  Loader2,
  Eye,
  Bot,
  User
} from 'lucide-react';
import { RoleGuard } from '../auth/RoleGuard';
import { SalonSelect } from '../salon/shared/SalonSelect';
import { TahoeAnchoredPopover } from '../shared/TahoeAnchoredPopover';
import {
  getAgentInitials,
  resolveAssigneeObject,
  resolveCollaboratorIds,
  TeamAgentOption,
} from './ChatAssignmentControls';

interface CustomerDrawerProps {
  customer: Customer;
  tenant: Tenant | null;
  onClose: () => void;
  onCustomerUpdated: (updatedCustomer: Customer) => void;
  leadAssignmentEnabled?: boolean;
  teamAgents?: TeamAgentOption[];
  onAssignAgent?: (agentId: string | null, chatQueue?: string) => Promise<void>;
  onUpdateCollaborators?: (collaboratorIds: string[]) => Promise<void>;
  /** Renders as an absolute overlay inside a compact 348px/368px side drawer instead of fixed/push column */
  compactOverlay?: boolean;
}

type PaymentGatewayId = 'cashfree' | 'razorpay' | 'stripe';

interface GatewayInfo {
  enabled?: boolean;
  configured?: boolean;
  displayName?: string;
}

interface DossierAnalytics {
  ltv?: number;
  ltvFormatted?: string;
  appointments?: {
    total?: number;
    upcoming?: number;
  };
  billing?: {
    paidCount?: number;
    totalPaidAmount?: number;
    pendingDueAmount?: number;
  };
  loyaltyAndProfile?: {
    totalVisits?: number;
    membershipTier?: string;
    loyaltyPoints?: number;
    walletBalance?: number;
    activePackages?: string[];
    preferredStaff?: string;
    allergiesOrAlerts?: string;
    colorFormulaNotes?: string;
  };
}

interface CustomerAiSummary {
  overview: string;
  keyTopics: string[];
  sentiment: 'positive' | 'neutral' | 'negative' | 'urgent';
  nextActions: string[];
  creditsUsed?: number;
  messageCount?: number;
  generatedAt?: string;
}

interface UnmaskedPiiState {
  phone?: string;
  email?: string | null;
  customFields?: Record<string, string>;
  auditLogId?: string;
}

function isMaskedValue(val: unknown): boolean {
  return typeof val === 'string' && (val.includes('••••') || val.includes('[MASKED'));
}

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  return fallback;
}

function isCreditExhaustedError(err: unknown): boolean {
  if (!err || typeof err !== 'object') return false;
  const typed = err as { status?: number; code?: string };
  return typed.status === 402 || typed.code === 'PIPO_CREDITS_EXHAUSTED';
}

function getCareWindowStatus(lastMessageReceivedAt?: string): {
  isOpen: boolean;
  label: string;
} {
  if (!lastMessageReceivedAt) {
    return { isOpen: false, label: 'Closed (Template Required)' };
  }
  const lastTs = new Date(lastMessageReceivedAt).getTime();
  if (Number.isNaN(lastTs)) {
    return { isOpen: false, label: 'Closed (Template Required)' };
  }
  const elapsedMs = Date.now() - lastTs;
  const windowMs = 24 * 60 * 60 * 1000;
  if (elapsedMs >= windowMs) {
    return { isOpen: false, label: 'Closed (Template Required)' };
  }
  const remainingMs = Math.max(0, windowMs - Math.max(0, elapsedMs));
  const totalMins = Math.floor(remainingMs / 60000);
  const hours = Math.floor(totalMins / 60);
  const mins = totalMins % 60;
  const timeLeft = hours > 0 ? `${hours}h ${mins}m left` : `${mins}m left`;
  return { isOpen: true, label: `Open (${timeLeft})` };
}

function deriveInitialCapiValue(
  customer: Customer,
  liveAnalytics: DossierAnalytics | null
): string {
  const candidates: Array<unknown> = [
    liveAnalytics?.billing?.totalPaidAmount,
    liveAnalytics?.ltv,
    liveAnalytics?.ltvFormatted,
    customer.customFields?.dealValue,
    customer.customFields?.budgetRange,
  ];
  for (const raw of candidates) {
    if (typeof raw === 'number' && Number.isFinite(raw) && raw > 0) {
      return String(Math.round(raw));
    }
    if (typeof raw === 'string' && raw.trim()) {
      const cleaned = raw.replace(/,/g, '');
      const match = cleaned.match(/\d+(?:\.\d+)?/);
      if (match) {
        const parsed = Number(match[0]);
        if (Number.isFinite(parsed) && parsed > 0) {
          return String(Math.round(parsed));
        }
      }
    }
  }
  return '1000';
}

export const CustomerDrawer: React.FC<CustomerDrawerProps> = ({
  customer,
  tenant,
  onClose,
  onCustomerUpdated,
  leadAssignmentEnabled = false,
  teamAgents = [],
  onAssignAgent,
  onUpdateCollaborators,
  compactOverlay = false,
}) => {
  const { activeVertical } = useBranch();
  const verticalProfile = getVerticalWhatsAppProfile(activeVertical || tenant?.vertical);
  const [isDark, setIsDark] = useState<boolean>(() =>
    typeof document !== 'undefined' ? document.documentElement.classList.contains('dark') : false
  );
  useEffect(() => {
    if (typeof document === 'undefined') return;
    const sync = () => setIsDark(document.documentElement.classList.contains('dark'));
    const observer = new MutationObserver(sync);
    observer.observe(document.documentElement, { attributes: true, attributeFilter: ['class'] });
    return () => observer.disconnect();
  }, []);

  const [newTag, setNewTag] = useState('');
  const [statusOverride, setStatusOverride] = useState<{
    customerId: string;
    status: Customer['chatStatus'];
  } | null>(null);
  const currentStatus: Customer['chatStatus'] =
    statusOverride?.customerId === customer._id
      ? statusOverride.status
      : customer.chatStatus || 'open';
  const [errorNotice, setErrorNotice] = useState<string | null>(null);
  const [quickPaymentNotice, setQuickPaymentNotice] = useState<string | null>(null);
  const [isQuickActionLoading, setIsQuickActionLoading] = useState(false);
  const [availableWorkflows, setAvailableWorkflows] = useState<Array<{ _id: string; name: string; enabled: boolean }>>([]);
  const [selectedWorkflowId, setSelectedWorkflowId] = useState('');
  const [customerRuns, setCustomerRuns] = useState<Array<{ _id: string; workflowName: string; status: string; startedAt: string }>>([]);
  const [campaignHistory, setCampaignHistory] = useState<Array<{ id: string; campaignName: string; templateName: string; status: string; executedAt: string }>>([]);
  const [isEnrollingWorkflow, setIsEnrollingWorkflow] = useState(false);
  const [callHistory, setCallHistory] = useState<CallRecord[]>([]);
  const [liveAnalytics, setLiveAnalytics] = useState<DossierAnalytics | null>(null);
  const [expandedCallIds, setExpandedCallIds] = useState<Record<string, boolean>>({});
  const [callModalState, setCallModalState] = useState<{ open: boolean; mode: 'twilio' | 'manual' }>({
    open: false,
    mode: 'twilio'
  });
  const [isWaCallingModalOpen, setIsWaCallingModalOpen] = useState(false);
  const [fastActionState, setFastActionState] = useState<{
    customerId: string;
    panel: 'payment' | 'capi' | null;
  }>({ customerId: customer._id, panel: null });
  const activeFastActionPanel =
    fastActionState.customerId === customer._id ? fastActionState.panel : null;
  const setActiveFastActionPanel = (
    updater:
      | 'payment'
      | 'capi'
      | null
      | ((prev: 'payment' | 'capi' | null) => 'payment' | 'capi' | null)
  ) => {
    setFastActionState((prev) => {
      const currentPanel = prev.customerId === customer._id ? prev.panel : null;
      const nextPanel = typeof updater === 'function' ? updater(currentPanel) : updater;
      return { customerId: customer._id, panel: nextPanel };
    });
  };
  const [paymentGateways, setPaymentGateways] = useState<Partial<Record<PaymentGatewayId, GatewayInfo>>>({});
  const [selectedGateway, setSelectedGateway] = useState<PaymentGatewayId>('cashfree');
  const [paymentAmount, setPaymentAmount] = useState('500');
  const [paymentDescription, setPaymentDescription] = useState('Consultation & Service Deposit');
  const [capiEventName, setCapiEventName] = useState('QualifiedLead');
  const [capiValueState, setCapiValueState] = useState<{
    customerId: string;
    touched: boolean;
    value: string;
  }>({
    customerId: customer._id,
    touched: false,
    value: '',
  });
  const capiValue =
    capiValueState.customerId === customer._id && capiValueState.touched
      ? capiValueState.value
      : deriveInitialCapiValue(customer, liveAnalytics);

  // On-demand Pipo AI thread summary (1 credit per explicit click)
  const [aiSummaryState, setAiSummaryState] = useState<{
    customerId: string;
    summary: CustomerAiSummary | null;
    error: string | null;
    isCreditExhausted: boolean;
  }>({
    customerId: customer._id,
    summary: null,
    error: null,
    isCreditExhausted: false,
  });
  const [isGeneratingSummary, setIsGeneratingSummary] = useState(false);

  // Audited PII Unmask Reveal (active session state keyed by customerId)
  const [unmaskedByCustomer, setUnmaskedByCustomer] = useState<Record<string, UnmaskedPiiState>>({});
  const [revealPopoverAnchorEl, setRevealPopoverAnchorEl] = useState<HTMLElement | null>(null);
  const [isRevealPopoverOpen, setIsRevealPopoverOpen] = useState(false);
  const [revealReason, setRevealReason] = useState('');
  const [isUnmaskingPii, setIsUnmaskingPii] = useState(false);
  const [revealError, setRevealError] = useState<string | null>(null);

  const activeUnmasked = unmaskedByCustomer[customer._id];
  const displayedPhone =
    activeUnmasked?.phone ??
    customer.phone ??
    (customer.whatsappUsername ? `@${customer.whatsappUsername}` : customer.bsuid || '—');
  const displayedEmail =
    activeUnmasked?.email !== undefined ? activeUnmasked.email || '' : customer.email || '';
  const displayedCustomFields = activeUnmasked?.customFields ?? customer.customFields;
  const hasMaskedPii =
    isMaskedValue(displayedPhone) ||
    isMaskedValue(displayedEmail) ||
    Object.values(displayedCustomFields || {}).some((val) => isMaskedValue(val));

  const activeAiSummary = aiSummaryState.customerId === customer._id ? aiSummaryState.summary : null;
  const activeSummaryError = aiSummaryState.customerId === customer._id ? aiSummaryState.error : null;
  const activeSummaryCreditExhausted =
    aiSummaryState.customerId === customer._id ? aiSummaryState.isCreditExhausted : false;

  const fetchCallHistory = React.useCallback(() => {
    if (!customer._id) return;
    apiClient(
      `/api/telephony/calls?customerId=${encodeURIComponent(
        customer._id
      )}&phone=${encodeURIComponent(customer.phone || '')}`
    )
      .then((res) => {
        setCallHistory(Array.isArray(res?.calls) ? res.calls : []);
      })
      .catch(() => {});
  }, [customer._id, customer.phone]);

  useEffect(() => {
    let active = true;
    fetchCallHistory();

    const fetchDossierAnalytics = () => {
      if (!customer._id) return;
      if (activeVertical === 'salon') {
        const cleanDigits = String(customer.phone || '').replace(/\D/g, '');
        const lastTen = cleanDigits.length >= 10 ? cleanDigits.slice(-10) : cleanDigits;
        const searchHint = lastTen || customer.name || customer.whatsappName || '';
        const salonClientIdHint = customer.customFields?.salonClientId;

        const clientPromise = salonClientIdHint
          ? apiClient<{ client?: Record<string, unknown> }>(
              `/api/salon/clients/${encodeURIComponent(salonClientIdHint)}`
            ).catch(() => null)
          : Promise.resolve(null);

        const searchPromise = apiClient<{ clients?: Array<Record<string, unknown>> }>(
          `/api/salon/clients${searchHint ? `?search=${encodeURIComponent(searchHint)}` : ''}`
        ).catch(() => null);

        Promise.all([clientPromise, searchPromise])
          .then(async ([byIdRes, listRes]) => {
            if (!active) return;
            const list = Array.isArray(listRes?.clients) ? listRes.clients : [];
            const matched =
              byIdRes?.client ||
              list.find((c) => {
                if (salonClientIdHint && String(c._id || '') === salonClientIdHint) return true;
                const cDigits = String(c.phone || '').replace(/\D/g, '').slice(-10);
                return Boolean(lastTen && cDigits && cDigits === lastTen);
              }) ||
              list.find(
                (c) =>
                  customer.name &&
                  String(c.name || '').trim().toLowerCase() === customer.name.trim().toLowerCase()
              );

            if (!matched?._id) return;
            const clientId = String(matched._id);
            const [historyRes, packagesRes] = await Promise.all([
              apiClient<{
                history?: Array<Record<string, unknown>>;
                totalVisits?: number;
                totalSpent?: number;
              }>(`/api/salon/clients/${encodeURIComponent(clientId)}/history`).catch(() => null),
              apiClient<{
                packages?: Array<{
                  clientId?: string;
                  packageName?: string;
                  remainingSessions?: number;
                  totalSessions?: number;
                  isActive?: boolean;
                }>;
              }>('/api/salon/packages/active?status=active').catch(() => null),
            ]);
            if (!active) return;

            const matchedPackages = (packagesRes?.packages || [])
              .filter((p) => String(p.clientId || '') === clientId && p.isActive !== false)
              .map(
                (p) =>
                  `${p.packageName || 'Package'}${
                    typeof p.remainingSessions === 'number'
                      ? ` (${p.remainingSessions}/${p.totalSessions ?? p.remainingSessions} left)`
                      : ''
                  }`
              );
            const embeddedPackages = Array.isArray(matched.packages)
              ? (matched.packages as Array<{ name?: string; remainingSessions?: number; totalSessions?: number; isActive?: boolean; expiryDate?: string }>)
                  .filter((p) => p.isActive !== false && Number(p.remainingSessions || 0) > 0)
                  .map(
                    (p) =>
                      `${p.name || 'Package'} (${p.remainingSessions}/${p.totalSessions ?? p.remainingSessions} left)`
                  )
              : [];

            const totalSpent = Number(historyRes?.totalSpent ?? matched.totalSpent ?? 0);
            const totalVisits = Number(historyRes?.totalVisits ?? matched.totalVisits ?? 0);
            const allergyNote = String(
              matched.patchTestAlert || matched.allergies || customer.customFields?.allergies || ''
            ).trim();
            const formulaNote = String(
              matched.colorFormulaNotes || customer.customFields?.colorFormulaNotes || ''
            ).trim();

            setLiveAnalytics({
              ltv: totalSpent,
              ltvFormatted: `₹${totalSpent.toLocaleString('en-IN')}`,
              appointments: {
                total: totalVisits,
                upcoming: 0,
              },
              billing: {
                paidCount: totalVisits,
                totalPaidAmount: totalSpent,
                pendingDueAmount: 0,
              },
              loyaltyAndProfile: {
                totalVisits,
                membershipTier: String(matched.membershipTier || 'None'),
                loyaltyPoints: Number(matched.loyaltyPoints || 0),
                walletBalance: Number(matched.walletBalance || 0),
                activePackages: matchedPackages.length > 0 ? matchedPackages : embeddedPackages,
                preferredStaff: String(matched.preferredStylist || ''),
                allergiesOrAlerts: allergyNote || undefined,
                colorFormulaNotes: formulaNote || undefined,
              },
            });
          })
          .catch(() => {});
        return;
      }

      const qs = tenant?.id
        ? `?tenantId=${encodeURIComponent(tenant.id)}&format=json`
        : '?format=json';
      apiClient<{ analytics?: DossierAnalytics }>(`/api/customers/${customer._id}/export${qs}`)
        .then((res) => {
          if (active && res?.analytics) setLiveAnalytics(res.analytics);
        })
        .catch(() => {});
    };

    fetchDossierAnalytics();

    const onMetaUpdate = () => {
      if (active) {
        fetchCallHistory();
        fetchDossierAnalytics();
      }
    };
    window.addEventListener('tharo:metadata_updated', onMetaUpdate);

    apiClient('/api/workflows')
      .then((res) => {
        if (!active) return;
        const list = Array.isArray(res.workflows) ? res.workflows : [];
        setAvailableWorkflows(list);
        if (list.length > 0) setSelectedWorkflowId(list[0]._id);
      })
      .catch(() => {});

    apiClient(`/api/workflows/runs/customer/${customer._id}`)
      .then((res) => {
        if (!active) return;
        setCustomerRuns(Array.isArray(res.runs) ? res.runs : []);
      })
      .catch(() => {});

    apiClient(`/api/campaigns/customer/${customer._id}/history`)
      .then((res) => {
        if (!active) return;
        setCampaignHistory(Array.isArray(res.history) ? res.history : []);
      })
      .catch(() => {});

    apiClient<{ gateways?: Partial<Record<PaymentGatewayId, GatewayInfo>> }>('/api/payments/gateways')
      .then((res) => {
        if (!active || !res?.gateways) return;
        const g = res.gateways;
        setPaymentGateways(g);
        const order: PaymentGatewayId[] = ['cashfree', 'razorpay', 'stripe'];
        const preferredEnabled = order.find((id) => g[id]?.enabled && g[id]?.configured);
        const preferredConfigured = order.find((id) => g[id]?.configured);
        const preferred = preferredEnabled || preferredConfigured || 'cashfree';
        setSelectedGateway(preferred);
      })
      .catch(() => {});

    return () => {
      active = false;
      window.removeEventListener('tharo:metadata_updated', onMetaUpdate);
    };
  }, [customer._id, tenant?.id, fetchCallHistory]);

  const handleGenerateAiSummary = async () => {
    if (!customer._id || isGeneratingSummary) return;
    setIsGeneratingSummary(true);
    setAiSummaryState((prev) => ({
      customerId: customer._id,
      summary: prev.customerId === customer._id ? prev.summary : null,
      error: null,
      isCreditExhausted: false,
    }));
    try {
      const qs = tenant?.id ? `?tenantId=${encodeURIComponent(tenant.id)}` : '';
      const res = await apiClient<CustomerAiSummary>(
        `/api/customers/${customer._id}/ai-summary${qs}`
      );
      setAiSummaryState({
        customerId: customer._id,
        summary: {
          overview: res.overview || '',
          keyTopics: Array.isArray(res.keyTopics) ? res.keyTopics : [],
          sentiment: res.sentiment || 'neutral',
          nextActions: Array.isArray(res.nextActions) ? res.nextActions : [],
          creditsUsed: res.creditsUsed,
          messageCount: res.messageCount,
          generatedAt: res.generatedAt,
        },
        error: null,
        isCreditExhausted: false,
      });
    } catch (err: unknown) {
      const exhausted = isCreditExhaustedError(err);
      setAiSummaryState({
        customerId: customer._id,
        summary: null,
        error: exhausted
          ? getErrorMessage(
              err,
              'Pipo AI credits are exhausted. Top up credits in Billing to generate chat summaries.'
            )
          : getErrorMessage(err, 'Could not generate AI chat summary.'),
        isCreditExhausted: exhausted,
      });
    } finally {
      setIsGeneratingSummary(false);
    }
  };

  const handleRevealPii = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (!customer._id || isUnmaskingPii) return;
    setIsUnmaskingPii(true);
    setRevealError(null);
    try {
      const qs = tenant?.id ? `?tenantId=${encodeURIComponent(tenant.id)}` : '';
      const res = await apiClient<{
        success?: boolean;
        auditLogId?: string;
        unmasked?: {
          phone?: string;
          email?: string | null;
          customFields?: Record<string, string>;
        };
      }>(`/api/customers/${customer._id}/unmask${qs}`, {
        method: 'POST',
        body: JSON.stringify({
          fieldType: 'all',
          ...(revealReason.trim() ? { reason: revealReason.trim() } : {}),
        }),
      });
      if (res?.unmasked) {
        setUnmaskedByCustomer((prev) => ({
          ...prev,
          [customer._id]: {
            phone: res.unmasked?.phone,
            email: res.unmasked?.email ?? null,
            customFields: res.unmasked?.customFields,
            auditLogId: res.auditLogId,
          },
        }));
      }
      setIsRevealPopoverOpen(false);
      setRevealReason('');
      setQuickPaymentNotice('PII revealed for this session (logged to audit trail)');
      setTimeout(() => setQuickPaymentNotice(null), 3500);
    } catch (err: unknown) {
      setRevealError(getErrorMessage(err, 'Unable to reveal masked PII'));
    } finally {
      setIsUnmaskingPii(false);
    }
  };

  const handleRunWorkflowForCustomer = async () => {
    if (!selectedWorkflowId) return;
    setIsEnrollingWorkflow(true);
    setQuickPaymentNotice(null);
    try {
      const res = await apiClient(`/api/workflows/${selectedWorkflowId}/enroll`, {
        method: 'POST',
        body: JSON.stringify({ customerIds: [customer._id] })
      });
      setQuickPaymentNotice(res.message || 'Workflow launched for contact');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
      const runsRes = await apiClient(`/api/workflows/runs/customer/${customer._id}`);
      setCustomerRuns(Array.isArray(runsRes.runs) ? runsRes.runs : []);
    } catch (err: unknown) {
      setQuickPaymentNotice(err instanceof Error ? err.message : 'Could not launch workflow');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } finally {
      setIsEnrollingWorkflow(false);
    }
  };

  const resolvedAgentName =
    (typeof window !== 'undefined' ? window.localStorage.getItem('tharo_user_name') : null)?.trim() ||
    customer.customFields?.assignedStaffName ||
    'Support Agent';

  const handleSendPaymentLink = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const numericAmount = Number(paymentAmount);
    const trimmedDesc = paymentDescription.trim();
    if (!Number.isFinite(numericAmount) || numericAmount <= 0) {
      setQuickPaymentNotice('Enter a valid payment amount greater than 0');
      return;
    }
    if (!trimmedDesc) {
      setQuickPaymentNotice('Enter a payment description');
      return;
    }

    setIsQuickActionLoading(true);
    setQuickPaymentNotice(null);
    try {
      if (selectedGateway === 'stripe') {
        await apiClient('/api/payments/stripe/create-link', {
          method: 'POST',
          body: JSON.stringify({
            customerId: customer._id,
            amount: numericAmount,
            currency: 'inr',
            title: trimmedDesc,
            customerPhone: customer.phone,
            customerName: customer.name,
            customerEmail: customer.email,
            notifyViaWhatsApp: true
          })
        });
      } else {
        const endpoint =
          selectedGateway === 'cashfree'
            ? '/api/payments/cashfree/create-link'
            : '/api/payments/razorpay/create-link';
        await apiClient(endpoint, {
          method: 'POST',
          body: JSON.stringify({
            customerId: customer._id,
            amount: numericAmount,
            description: trimmedDesc,
            customerPhone: customer.phone,
            customerName: customer.name,
            customerEmail: customer.email,
            notifyViaWhatsApp: true
          })
        });
      }
      const gatewayLabel =
        selectedGateway === 'cashfree'
          ? 'Cashfree'
          : selectedGateway === 'razorpay'
            ? 'Razorpay'
            : 'Stripe';
      setQuickPaymentNotice(`${gatewayLabel} link (₹${numericAmount.toLocaleString('en-IN')}) sent via WhatsApp`);
      setActiveFastActionPanel(null);
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } catch (err: unknown) {
      setQuickPaymentNotice(getErrorMessage(err, 'Payment link creation failed'));
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } finally {
      setIsQuickActionLoading(false);
    }
  };

  const handleSyncMetaCAPI = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    const numericValue = Number(capiValue);
    if (!Number.isFinite(numericValue) || numericValue <= 0) {
      setQuickPaymentNotice('Enter a valid conversion value greater than 0');
      return;
    }

    setIsQuickActionLoading(true);
    setQuickPaymentNotice(null);
    try {
      await apiClient('/api/meta-ads/capi/event', {
        method: 'POST',
        body: JSON.stringify({
          eventName: capiEventName || 'QualifiedLead',
          customerId: customer._id,
          userPhone: customer.phone,
          value: numericValue,
          currency: 'INR'
        })
      });
      setQuickPaymentNotice(`Synced ${capiEventName || 'QualifiedLead'} (₹${numericValue.toLocaleString('en-IN')}) with Meta CAPI`);
      setActiveFastActionPanel(null);
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } catch (err: unknown) {
      setQuickPaymentNotice(getErrorMessage(err, 'CAPI sync failed'));
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } finally {
      setIsQuickActionLoading(false);
    }
  };

  const handleWhatsAppCallInvite = async () => {
    setIsQuickActionLoading(true);
    setQuickPaymentNotice(null);
    try {
      await apiClient('/api/telephony/whatsapp/send-call-invite', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant?.id,
          customerId: customer._id,
          toPhone: customer.phone,
          customerName: customer.name,
          agentName: resolvedAgentName,
          slotText: 'now or in next 15 minutes'
        })
      });
      setQuickPaymentNotice('Call invitation button sent on WhatsApp');
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } catch (err: unknown) {
      setQuickPaymentNotice(getErrorMessage(err, 'Call invite failed'));
      setTimeout(() => setQuickPaymentNotice(null), 4000);
    } finally {
      setIsQuickActionLoading(false);
    }
  };

  const handleExportCsv = async () => {
    setIsQuickActionLoading(true);
    setQuickPaymentNotice(null);
    try {
      const qs = tenant?.id ? `?tenantId=${encodeURIComponent(tenant.id)}` : '';
      const res = await apiClient<string | { csvContent?: string }>(`/api/customers/${customer._id}/export${qs}`);
      const csvContent = typeof res === 'string' ? res : res?.csvContent || '';
      const safeName = (customer.name || customer.phone || 'client').replace(/[^a-z0-9_-]+/gi, '_');
      const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8' });
      const url = window.URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `${safeName}_full_dossier_${Date.now()}.csv`;
      a.click();
      window.URL.revokeObjectURL(url);
      setQuickPaymentNotice('Full client profile, summary & chat exported.');
      setTimeout(() => setQuickPaymentNotice(null), 3000);
    } catch (err: unknown) {
      setQuickPaymentNotice(getErrorMessage(err, 'Client Export failed'));
      setTimeout(() => setQuickPaymentNotice(null), 3000);
    } finally {
      setIsQuickActionLoading(false);
    }
  };

  const handleAddTag = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newTag.trim()) return;

    try {
      setErrorNotice(null);
      const url = tenant ? `/api/customers/${customer._id}/tags?tenantId=${tenant.id}` : `/api/customers/${customer._id}/tags`;
      const res = await apiClient(url, {
        method: 'POST',
        body: JSON.stringify({ tag: newTag.trim(), tenantId: tenant?.id }),
      });
      setNewTag('');
      onCustomerUpdated(res.customer || { ...customer, tags: res.tags || customer.tags });
    } catch (err: unknown) {
      setErrorNotice(getErrorMessage(err, 'Failed to add label'));
    }
  };

  const handleRemoveTag = async (tagToRemove: string) => {
    try {
      setErrorNotice(null);
      const url = tenant
        ? `/api/customers/${customer._id}/tags/${encodeURIComponent(tagToRemove)}?tenantId=${tenant.id}`
        : `/api/customers/${customer._id}/tags/${encodeURIComponent(tagToRemove)}`;
      const res = await apiClient(url, { method: 'DELETE' });
      onCustomerUpdated(res.customer || { ...customer, tags: res.tags || customer.tags.filter(t => t !== tagToRemove) });
    } catch (err: unknown) {
      setErrorNotice(getErrorMessage(err, 'Failed to remove label'));
    }
  };

  const [updatingBotMode, setUpdatingBotMode] = useState(false);

  const handleToggleBotMode = async (nextMode: 'pipo' | 'human') => {
    if (!tenant || updatingBotMode) return;
    const prevCustomer = customer;
    const optimistic: Customer = {
      ...customer,
      botMode: nextMode,
      botMutedUntil: undefined,
      aiAutoReplyDisabled: nextMode === 'pipo' ? false : customer.aiAutoReplyDisabled,
    };
    setUpdatingBotMode(true);
    setErrorNotice(null);
    onCustomerUpdated(optimistic);
    try {
      const res = await apiClient<{ botMode?: 'pipo' | 'human'; customer?: Customer }>(
        `/api/customers/${customer._id}/bot-mode?tenantId=${tenant.id}`,
        {
          method: 'PATCH',
          body: JSON.stringify({ botMode: nextMode }),
        }
      );
      if (res?.customer) {
        onCustomerUpdated(res.customer);
      }
    } catch (err: unknown) {
      onCustomerUpdated(prevCustomer);
      setErrorNotice(getErrorMessage(err, 'Failed to switch Pipo / Human mode'));
    } finally {
      setUpdatingBotMode(false);
    }
  };

  const handleStatusChange = async (status: string) => {
    const nextStatus = status as Customer['chatStatus'];
    setStatusOverride({ customerId: customer._id, status: nextStatus });
    try {
      setErrorNotice(null);
      const url = tenant ? `/api/customers/${customer._id}/status?tenantId=${tenant.id}` : `/api/customers/${customer._id}/status`;
      const res = await apiClient(url, {
        method: 'PUT',
        body: JSON.stringify({ chatStatus: status, tenantId: tenant?.id }),
      });
      onCustomerUpdated(res.customer);
    } catch (err: unknown) {
      setErrorNotice(getErrorMessage(err, 'Failed to update conversation status'));
    }
  };

  const handleToggleOptOut = async () => {
    try {
      setErrorNotice(null);
      const url = tenant ? `/api/customers/${customer._id}?tenantId=${tenant.id}` : `/api/customers/${customer._id}`;
      const res = await apiClient(url, {
        method: 'PUT',
        body: JSON.stringify({ optOut: !customer.optOut, tenantId: tenant?.id }),
      });
      onCustomerUpdated(res.customer);
    } catch (err: unknown) {
      setErrorNotice(getErrorMessage(err, 'Failed to update opt-out state'));
    }
  };

  return (
    <>
      {/* Mobile/Tablet Backdrop */}
      {!compactOverlay && (
        <div
          className="fixed inset-0 bg-black/[0.08] dark:bg-black/[0.2] z-40 xl:hidden transition-opacity"
          onClick={onClose}
        />
      )}

      <motion.aside
        initial={{ opacity: 0, x: 24 }}
        animate={{ opacity: 1, x: 0 }}
        transition={{ type: 'spring', stiffness: 440, damping: 38, mass: 0.85 }}
        className={`${
          compactOverlay
            ? 'absolute inset-0 z-30 w-full flex flex-col h-full select-none'
            : 'fixed xl:static inset-y-0 right-0 z-50 w-full sm:w-85 xl:w-80 flex flex-col h-full shrink-0 select-none'
        } ${
          isDark ? styles.inspectorGlassDark : styles.inspectorGlassLight
        }`}
      >
        {/* Drawer Header */}
        <div
          className={`h-[56px] px-4 flex items-center justify-between shrink-0 ${
            isDark ? styles.floatingHeaderDark : styles.floatingHeaderLight
          }`}
        >
          <span className="text-[13.5px] font-semibold text-slate-900 dark:text-white">
            {verticalProfile.contactNoun} Details
          </span>
          <button
            type="button"
            onClick={onClose}
            className={`w-7 h-7 rounded-full flex items-center justify-center text-slate-600 dark:text-slate-300 cursor-pointer ${
              isDark ? styles.specularPillDark : styles.specularPillLight
            }`}
            title="Close details"
            aria-label="Close details"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Inline Error Notice */}
        {errorNotice && (
          <div className="px-4 py-2 bg-rose-50 dark:bg-rose-950/40 border-b border-rose-200 dark:border-rose-900 text-xs text-rose-700 dark:text-rose-300 flex items-center justify-between">
            <span>{errorNotice}</span>
            <button type="button" onClick={() => setErrorNotice(null)} className="text-rose-500 hover:text-rose-700 font-semibold text-xs cursor-pointer">Dismiss</button>
          </div>
        )}

        {/* Drawer Body */}
        <div className={`flex-1 p-4 space-y-4 ${styles.scrollViewport}`}>
        {/* Profile Summary */}
        <div className="flex flex-col items-center text-center p-4 bg-black/[0.03] dark:bg-white/[0.05] rounded-2xl border border-slate-200/60 dark:border-white/10 relative">
          <div className="w-14 h-14 rounded-2xl bg-[#008069] text-white flex items-center justify-center text-lg font-semibold mb-2.5 shadow-sm">
            {(customer.name || customer.phone || customer.whatsappUsername || customer.bsuid || 'C').charAt(0).toUpperCase()}
          </div>
          <h3 className="text-sm font-semibold text-slate-950 dark:text-white">{customer.name || displayedPhone}</h3>
          <div className="flex items-center gap-1.5 text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            <Phone className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
            <span className="tabular-nums font-medium">{displayedPhone}</span>
          </div>
          {!customer.phone && customer.bsuid && (
            <div className="text-[10.5px] text-slate-400 dark:text-zinc-500 mt-0.5 tabular-nums break-all">
              BSUID: {customer.bsuid}
            </div>
          )}
          {displayedEmail && (
            <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 break-all">
              {displayedEmail}
            </div>
          )}
          {customer.whatsappName && (
            <div className="text-[11px] text-slate-400 mt-0.5">
              WhatsApp Verified: {customer.whatsappName}
            </div>
          )}
          {hasMaskedPii ? (
            <button
              type="button"
              onClick={(e) => {
                setRevealPopoverAnchorEl(e.currentTarget);
                setRevealError(null);
                setIsRevealPopoverOpen((prev) => !prev);
              }}
              className="mt-2.5 inline-flex items-center gap-1.5 px-2.5 py-1 rounded-xl border border-amber-300/80 dark:border-amber-600/45 bg-amber-50/90 dark:bg-amber-950/40 text-amber-800 dark:text-amber-200 text-[11px] font-semibold hover:bg-amber-100/90 dark:hover:bg-amber-900/50 transition cursor-pointer"
            >
              <Eye className="w-3 h-3" />
              <span>Reveal PII (Logged)</span>
            </button>
          ) : activeUnmasked ? (
            <span className="mt-2 inline-flex items-center gap-1 text-[10.5px] font-semibold text-amber-700 dark:text-amber-300">
              <Eye className="w-3 h-3" />
              <span>PII Revealed (Audited)</span>
            </span>
          ) : null}
          <span className="mt-2 inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400">
            Verified WhatsApp Contact
          </span>
        </div>

        <TahoeAnchoredPopover
          open={isRevealPopoverOpen}
          anchorEl={revealPopoverAnchorEl}
          onClose={() => setIsRevealPopoverOpen(false)}
          preferredPlacement="bottom-end"
          width={300}
          mobileMode="sheet"
          ariaLabel="Reveal masked PII"
        >
          <form onSubmit={handleRevealPii} className="p-3.5 space-y-2.5 text-xs">
            <div className="flex items-center justify-between gap-2">
              <div className="flex items-center gap-1.5 font-semibold text-slate-900 dark:text-white">
                <Eye className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Reveal PII (Logged)</span>
              </div>
              <button
                type="button"
                onClick={() => setIsRevealPopoverOpen(false)}
                aria-label="Close reveal dialog"
                className="w-6 h-6 rounded-full inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white cursor-pointer"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            </div>
            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
              Unmasked contact fields are revealed for this session and recorded in the compliance audit log.
            </p>
            <div>
              <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                Audit Reason (Optional)
              </label>
              <input
                type="text"
                value={revealReason}
                onChange={(e) => setRevealReason(e.target.value)}
                placeholder="e.g. Support verification callback"
                maxLength={500}
                className="w-full px-2.5 py-1.5 text-xs border border-slate-200 dark:border-white/15 rounded-xl bg-white/85 dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
              />
            </div>
            {revealError && (
              <div className="p-2 rounded-xl bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 text-[11px] text-rose-700 dark:text-rose-300">
                {revealError}
              </div>
            )}
            <div className="flex items-center justify-end gap-1.5 pt-0.5">
              <button
                type="button"
                onClick={() => setIsRevealPopoverOpen(false)}
                className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isUnmaskingPii}
                className="px-3 py-1 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 cursor-pointer"
              >
                {isUnmaskingPii && <Loader2 className="w-3 h-3 animate-spin" />}
                <span>{isUnmaskingPii ? 'Revealing' : 'Reveal Now'}</span>
              </button>
            </div>
          </form>
        </TahoeAnchoredPopover>

        {/* On-Demand Pipo AI Thread Summary (1 Credit per click, never auto-runs) */}
        <div className="p-3.5 rounded-2xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Sparkles className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
              <span>Pipo AI Chat Summary</span>
            </span>
            <button
              type="button"
              onClick={handleGenerateAiSummary}
              disabled={isGeneratingSummary}
              className="px-2.5 py-1 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold inline-flex items-center gap-1.5 disabled:opacity-50 transition cursor-pointer shrink-0"
            >
              {isGeneratingSummary ? (
                <Loader2 className="w-3 h-3 animate-spin" />
              ) : (
                <Sparkles className="w-3 h-3" />
              )}
              <span>
                {isGeneratingSummary
                  ? 'Summarizing'
                  : activeAiSummary
                  ? 'Refresh (1 Credit)'
                  : 'Summarize Chat (1 Credit)'}
              </span>
            </button>
          </div>

          {activeSummaryError && (
            <div
              className={`p-2.5 rounded-xl border text-[11px] leading-relaxed ${
                activeSummaryCreditExhausted
                  ? 'bg-amber-50/90 dark:bg-amber-950/40 border-amber-200 dark:border-amber-800/60 text-amber-800 dark:text-amber-200'
                  : 'bg-rose-50 dark:bg-rose-950/40 border-rose-200 dark:border-rose-900 text-rose-700 dark:text-rose-300'
              }`}
            >
              {activeSummaryCreditExhausted
                ? `${activeSummaryError} Top up Pipo AI credits in Billing to continue.`
                : activeSummaryError}
            </div>
          )}

          {activeAiSummary ? (
            <div className="space-y-2.5 pt-1 border-t border-slate-200/60 dark:border-white/10">
              <div className="flex items-center justify-between gap-2">
                <span
                  className={`px-2 py-0.5 rounded-lg text-[10.5px] font-semibold capitalize ${
                    activeAiSummary.sentiment === 'positive'
                      ? 'bg-emerald-500/12 text-emerald-700 dark:text-emerald-300'
                      : activeAiSummary.sentiment === 'urgent'
                      ? 'bg-rose-500/15 text-rose-700 dark:text-rose-300'
                      : activeAiSummary.sentiment === 'negative'
                      ? 'bg-amber-500/15 text-amber-700 dark:text-amber-300'
                      : 'bg-slate-200/80 dark:bg-white/10 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  Sentiment: {activeAiSummary.sentiment}
                </span>
                <span className="text-[10.5px] text-slate-400 tabular-nums">
                  {activeAiSummary.creditsUsed ?? 1} credit used
                </span>
              </div>

              <p className="text-[11.5px] text-slate-800 dark:text-slate-200 leading-relaxed whitespace-normal break-words">
                {activeAiSummary.overview}
              </p>

              {activeAiSummary.keyTopics.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    Key Topics
                  </div>
                  <div className="flex flex-wrap gap-1">
                    {activeAiSummary.keyTopics.map((topic, idx) => (
                      <span
                        key={`${topic}-${idx}`}
                        className="px-2 py-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.08] text-[10.5px] font-medium text-slate-700 dark:text-slate-200 whitespace-normal break-words"
                      >
                        {topic}
                      </span>
                    ))}
                  </div>
                </div>
              )}

              {activeAiSummary.nextActions.length > 0 && (
                <div className="space-y-1">
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">
                    Next Actions
                  </div>
                  <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-700 dark:text-slate-300">
                    {activeAiSummary.nextActions.map((action, idx) => (
                      <li key={idx} className="whitespace-normal break-words">
                        {action}
                      </li>
                    ))}
                  </ul>
                </div>
              )}
            </div>
          ) : !activeSummaryError ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400 leading-relaxed">
              Generate an on-demand thread overview, sentiment, key topics, and recommended next actions.
            </p>
          ) : null}
        </div>

        {/* CRM Intelligence & History */}
        <div className="p-3.5 rounded-2xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 space-y-2.5 text-xs">
          <div className="flex items-center justify-between border-b border-slate-200/60 dark:border-white/10 pb-2">
            <span className="text-xs font-semibold text-[#008069] dark:text-emerald-400 flex items-center gap-1.5">
              <Activity className="w-3.5 h-3.5" />
              <span>CRM Insights &amp; History</span>
            </span>
            <span className="text-[10.5px] font-medium text-slate-400 tabular-nums">ID {customer._id.slice(-6)}</span>
          </div>

          <div className="space-y-1.5 text-[11.5px]">
            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
              <span className="text-slate-500 dark:text-slate-400">{verticalProfile.ltvLabel}:</span>
              <span className="font-semibold text-slate-900 dark:text-white tabular-nums">
                {liveAnalytics?.ltvFormatted || customer.customFields?.budgetRange || '₹0.00'}
              </span>
            </div>

            {liveAnalytics && (
              <>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500 dark:text-slate-400">Appointments:</span>
                  <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                    {liveAnalytics.appointments?.total ?? 0} total · {liveAnalytics.loyaltyAndProfile?.totalVisits ?? 0} visits · {liveAnalytics.appointments?.upcoming ?? 0} upcoming
                  </span>
                </div>

                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500 dark:text-slate-400">Invoices &amp; Dues:</span>
                  <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                    {liveAnalytics.billing?.paidCount ?? 0} paid (₹{Number(liveAnalytics.billing?.totalPaidAmount || 0).toLocaleString('en-IN')})
                    {Number(liveAnalytics.billing?.pendingDueAmount || 0) > 0
                      ? ` · ₹${Number(liveAnalytics.billing?.pendingDueAmount || 0).toLocaleString('en-IN')} due`
                      : ''}
                  </span>
                </div>

                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500 dark:text-slate-400">Loyalty &amp; Tier:</span>
                  <span className="font-medium text-slate-900 dark:text-white tabular-nums">
                    {liveAnalytics.loyaltyAndProfile?.membershipTier || 'None'} · {liveAnalytics.loyaltyAndProfile?.loyaltyPoints ?? 0} pts
                    {Number(liveAnalytics.loyaltyAndProfile?.walletBalance || 0) > 0
                      ? ` · ₹${Number(liveAnalytics.loyaltyAndProfile?.walletBalance || 0).toLocaleString('en-IN')} wallet`
                      : ''}
                  </span>
                </div>

                {Array.isArray(liveAnalytics.loyaltyAndProfile?.activePackages) &&
                  liveAnalytics.loyaltyAndProfile.activePackages.length > 0 && (
                    <div className="flex justify-between gap-2 py-1 border-b border-slate-100 dark:border-white/5">
                      <span className="text-slate-500 dark:text-slate-400 shrink-0">Packages:</span>
                      <span className="font-medium text-[#008069] dark:text-emerald-400 text-right truncate max-w-[185px]">
                        {liveAnalytics.loyaltyAndProfile.activePackages.join(', ')}
                      </span>
                    </div>
                  )}
                {(liveAnalytics.loyaltyAndProfile?.allergiesOrAlerts ||
                  liveAnalytics.loyaltyAndProfile?.colorFormulaNotes ||
                  customer.customFields?.allergies ||
                  customer.customFields?.colorFormulaNotes) && (
                  <div className="flex flex-wrap gap-1.5 pt-1 pb-1.5 border-b border-slate-100 dark:border-white/5">
                    {(liveAnalytics.loyaltyAndProfile?.allergiesOrAlerts ||
                      customer.customFields?.allergies) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-rose-500/12 border border-rose-500/25 text-rose-700 dark:text-rose-300 text-[10.5px] font-semibold whitespace-normal break-words">
                        <AlertTriangle className="w-3 h-3 shrink-0" />
                        <span>
                          Allergy / Patch:{' '}
                          {liveAnalytics.loyaltyAndProfile?.allergiesOrAlerts ||
                            customer.customFields?.allergies}
                        </span>
                      </span>
                    )}
                    {(liveAnalytics.loyaltyAndProfile?.colorFormulaNotes ||
                      customer.customFields?.colorFormulaNotes) && (
                      <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-indigo-500/12 border border-indigo-500/25 text-indigo-700 dark:text-indigo-300 text-[10.5px] font-semibold whitespace-normal break-words">
                        <Sparkles className="w-3 h-3 shrink-0" />
                        <span>
                          Formula:{' '}
                          {liveAnalytics.loyaltyAndProfile?.colorFormulaNotes ||
                            customer.customFields?.colorFormulaNotes}
                        </span>
                      </span>
                    )}
                  </div>
                )}
              </>
            )}

            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
              <span className="text-slate-500 dark:text-slate-400">{verticalProfile.staffRoleLabel}:</span>
              <span className="font-semibold text-[#008069] dark:text-emerald-400">
                {liveAnalytics?.loyaltyAndProfile?.preferredStaff ||
                  customer.customFields?.assignedStaffName ||
                  (typeof customer.assignedTo === 'object' && customer.assignedTo?.name
                    ? customer.assignedTo.name
                    : '') ||
                  'Unassigned'}
              </span>
            </div>

            {customer.customFields?.interestedProject && (
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                <span className="text-slate-500 dark:text-slate-400">
                  {activeVertical === 'salon' ? 'Service Interest:' : 'Interested Project:'}
                </span>
                <span className="font-medium text-slate-900 dark:text-white truncate max-w-[175px]">
                  {customer.customFields.interestedProject}
                </span>
              </div>
            )}

            <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
              <span className="text-slate-500 dark:text-slate-400">Source Channel:</span>
              <span className="font-medium text-slate-900 dark:text-white">
                {customer.customFields?.source || 'Click-to-WhatsApp Ads'}
              </span>
            </div>

            {customer.customFields?.batchName && (
              <div className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                <span className="text-slate-500 dark:text-slate-400">Client Batch:</span>
                <span className="font-medium text-slate-900 dark:text-white truncate max-w-[175px]">
                  {customer.customFields.batchName}
                </span>
              </div>
            )}

            {(() => {
              const careWindow = getCareWindowStatus(customer.lastMessageReceivedAt);
              return (
                <div className="flex justify-between items-center gap-2 py-1">
                  <span className="text-slate-500 dark:text-slate-400">24h Care Window:</span>
                  <span
                    className={`font-semibold tabular-nums text-right ${
                      careWindow.isOpen
                        ? 'text-[#008069] dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {careWindow.label}
                  </span>
                </div>
              );
            })()}
          </div>
        </div>

        {/* Calls & Transcript Summaries (Synced with Developer Clients) */}
        <div className="p-3.5 rounded-2xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 space-y-2.5 text-xs">
          <div className="flex items-center justify-between gap-2 flex-wrap border-b border-slate-200/60 dark:border-white/10 pb-2">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              Calls &amp; Summaries ({callHistory.length})
            </span>
            <div className="flex items-center gap-1 flex-wrap">
              <button
                type="button"
                onClick={() => setIsWaCallingModalOpen(true)}
                className="px-2 py-1 rounded-lg bg-[#008069] text-white text-[10.5px] font-semibold hover:bg-[#00725c] cursor-pointer"
              >
                WA / Voice
              </button>
              <button
                type="button"
                onClick={() => setCallModalState({ open: true, mode: 'twilio' })}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-[10.5px] font-medium hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
              >
                Twilio Log
              </button>
              <button
                type="button"
                onClick={() => setCallModalState({ open: true, mode: 'manual' })}
                className="px-2 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-slate-700 dark:text-slate-200 text-[10.5px] font-medium hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
              >
                Manual
              </button>
            </div>
          </div>

          {callHistory.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              No Twilio or manual calls logged yet.
            </p>
          ) : (
            <div className="space-y-2">
              {callHistory.slice(0, 5).map((call) => {
                const isExpanded = Boolean(expandedCallIds[call._id]);
                return (
                  <div
                    key={call._id}
                    className="p-2.5 rounded-xl bg-white/90 dark:bg-black/25 border border-slate-200/60 dark:border-white/10 space-y-1 text-[11px]"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {call.mode === 'twilio' ? 'Twilio' : 'Manual'} · {call.outcome || call.status}
                      </span>
                      <span className="text-[10px] text-slate-500 dark:text-slate-400 tabular-nums">
                        {formatCallDuration(call.durationSeconds)} · {formatShortDateTime(call.createdAt)}
                      </span>
                    </div>

                    {call.summary && (
                      <p className="text-slate-700 dark:text-slate-300 leading-relaxed">
                        {call.summary}
                      </p>
                    )}

                    <div className="flex items-center justify-between gap-2 pt-0.5">
                      <span className="text-[10px] text-slate-500 dark:text-slate-400">
                        {formatSentimentLabel(call.sentiment)}
                        {call.agentName ? ` · ${call.agentName}` : ''}
                      </span>
                      <div className="flex items-center gap-2">
                        {(() => {
                          const safeRecordingUrl = sanitizeHref(call.recordingUrl);
                          return safeRecordingUrl ? (
                            <a
                              href={safeRecordingUrl}
                              target="_blank"
                              rel="noopener noreferrer"
                              className="inline-flex items-center gap-1 text-[10px] font-medium text-[#008069] dark:text-emerald-400 hover:underline"
                            >
                              <Volume2 className="w-3 h-3" />
                              <span>Audio</span>
                            </a>
                          ) : null;
                        })()}
                        {call.transcript && (
                          <button
                            type="button"
                            onClick={() =>
                              setExpandedCallIds((prev) => ({
                                ...prev,
                                [call._id]: !prev[call._id]
                              }))
                            }
                            className="inline-flex items-center gap-0.5 text-[10px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                          >
                            {isExpanded ? (
                              <ChevronUp className="w-3 h-3" />
                            ) : (
                              <ChevronDown className="w-3 h-3" />
                            )}
                            <span>{isExpanded ? 'Hide Transcript' : 'Transcript'}</span>
                          </button>
                        )}
                      </div>
                    </div>

                    {isExpanded && call.transcript && (
                      <pre className="whitespace-pre-wrap font-sans text-[10.5px] leading-relaxed p-2 rounded-lg bg-slate-50 dark:bg-black/30 border border-slate-200/70 dark:border-white/10 text-slate-700 dark:text-slate-300 mt-1">
                        {call.transcript}
                      </pre>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* SLA & Status Notice */}
        {customer.slaBreached && (
          <div className="p-3 bg-rose-50/90 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl flex items-start gap-2 text-xs text-rose-800 dark:text-rose-200">
            <AlertTriangle className="w-4 h-4 text-rose-600 shrink-0 mt-0.5" />
            <div>
              <div className="font-semibold">SLA Target Breached</div>
              <div>Customer has been waiting without an agent reply.</div>
            </div>
          </div>
        )}

        {/* Lead Owner & Collaborators (Opt-in) */}
        {leadAssignmentEnabled && (
          <div className="p-3 bg-white/80 dark:bg-white/[0.04] rounded-2xl border border-slate-200/80 dark:border-white/10 space-y-2.5">
            <div>
              <label className="block text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                {activeVertical === 'salon' ? 'Chat Owner' : 'Lead Owner'}
              </label>
              <SalonSelect
                aria-label={activeVertical === 'salon' ? 'Chat Owner' : 'Lead Owner'}
                value={resolveAssigneeObject(customer.assignedTo, teamAgents)?.id || ''}
                onValueChange={(val) => onAssignAgent?.(val || null, customer.chatQueue)}
                className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-white/5 text-slate-900 dark:text-white"
              >
                <option value="">Unassigned</option>
                {teamAgents.map((agent) => (
                  <option key={agent.id} value={agent.id}>
                    {agent.name}
                  </option>
                ))}
              </SalonSelect>
            </div>

            {teamAgents.length > 0 && (
              <div>
                <div className="text-[11px] font-semibold text-slate-600 dark:text-slate-400 mb-1.5">
                  Collaborators
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {teamAgents.map((agent) => {
                    const activeCollabIds = resolveCollaboratorIds(customer);
                    const isActive = activeCollabIds.includes(agent.id);
                    return (
                      <button
                        key={agent.id}
                        type="button"
                        onClick={() => {
                          const next = isActive
                            ? activeCollabIds.filter((id) => id !== agent.id)
                            : [...activeCollabIds, agent.id];
                          onUpdateCollaborators?.(next);
                        }}
                        className={`min-h-[28px] px-2.5 py-1 rounded-lg text-[11px] font-semibold inline-flex items-center gap-1 border transition cursor-pointer whitespace-normal ${
                          isActive
                            ? 'bg-[#008069]/12 border-[#008069]/40 text-[#008069] dark:text-emerald-300'
                            : 'bg-slate-50 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10'
                        }`}
                      >
                        <span className="text-[10px] font-bold opacity-80">
                          {getAgentInitials(agent.name, agent.avatarBadge)}
                        </span>
                        <span>{agent.name.split(' ')[0]}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>
        )}

        {/* Pipo 24x7 <-> Human Mode Switch */}
        {(() => {
          const isHumanLocked =
            customer.botMode === 'human' || Boolean(customer.aiAutoReplyDisabled);
          const isTimedMuted =
            !isHumanLocked &&
            Boolean(customer.botMutedUntil && new Date(customer.botMutedUntil) > new Date());
          const showHumanActive = isHumanLocked || isTimedMuted;
          return (
            <div className="p-3 rounded-2xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/60 dark:border-white/10 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-white">
                  Reply Handling Mode
                </span>
                <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                  {isHumanLocked ? 'Paused Indefinitely' : isTimedMuted ? 'Timed Pause' : 'AI Active 24×7'}
                </span>
              </div>
              <div className="grid grid-cols-2 gap-1.5">
                <button
                  type="button"
                  disabled={updatingBotMode}
                  onClick={() => void handleToggleBotMode('pipo')}
                  aria-pressed={!showHumanActive}
                  className={`min-h-[44px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition cursor-pointer disabled:opacity-60 ${
                    !showHumanActive
                      ? 'bg-[#008069] border-[#008069] text-white dark:bg-[#80ef80] dark:border-[#80ef80] dark:text-slate-950'
                      : 'bg-white/80 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  <Bot className="w-3.5 h-3.5 shrink-0" />
                  <span>Pipo 24×7</span>
                </button>
                <button
                  type="button"
                  disabled={updatingBotMode}
                  onClick={() => void handleToggleBotMode('human')}
                  aria-pressed={showHumanActive}
                  className={`min-h-[44px] sm:min-h-[34px] px-2.5 py-1.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition cursor-pointer disabled:opacity-60 ${
                    showHumanActive
                      ? 'bg-amber-500/20 border-amber-400/50 text-amber-900 dark:text-amber-200'
                      : 'bg-white/80 dark:bg-white/[0.04] border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-300 hover:bg-slate-100 dark:hover:bg-white/10'
                  }`}
                >
                  <User className="w-3.5 h-3.5 shrink-0" />
                  <span>Human</span>
                </button>
              </div>
            </div>
          );
        })()}

        {/* Conversation Status */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Conversation Status
          </label>
          <SalonSelect
            aria-label="Conversation Status"
            value={currentStatus}
            onValueChange={handleStatusChange}
            className="w-full px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-white/80 dark:bg-white/5 text-slate-900 dark:text-white"
          >
            <option value="open">Open (In Progress)</option>
            <option value="awaiting_reply">Awaiting Customer Reply</option>
            <option value="resolved">Resolved</option>
            <option value="expired">Expired</option>
          </SalonSelect>
        </div>

        {/* Connected Quick Actions (Payments, Calling, CAPI) */}
        <div className="p-3 bg-[#008069]/[0.06] dark:bg-[#008069]/15 rounded-2xl border border-[#008069]/20 dark:border-emerald-500/25 space-y-2">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-[#008069] dark:text-emerald-400">
              Connected Fast Actions
            </span>
            {isQuickActionLoading && <RotateCcw className="w-3 h-3 text-[#008069] dark:text-emerald-400 animate-spin" />}
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-4 gap-1.5">
            <button
              type="button"
              onClick={() =>
                setActiveFastActionPanel((prev) => (prev === 'payment' ? null : 'payment'))
              }
              disabled={isQuickActionLoading}
              className={`p-2 rounded-xl text-center transition flex flex-col items-center gap-1 cursor-pointer disabled:opacity-50 ${
                activeFastActionPanel === 'payment'
                  ? 'ring-1 ring-[#008069] dark:ring-emerald-400 '
                  : ''
              }${isDark ? styles.specularPillDark : styles.specularPillLight}`}
              title="Configure & send Payment Link on WhatsApp"
            >
              <CreditCard className="w-3.5 h-3.5 text-indigo-500" />
              <span className="text-[10px] font-semibold text-slate-900 dark:text-white">Pay Link</span>
            </button>

            <button
              type="button"
              onClick={handleWhatsAppCallInvite}
              disabled={isQuickActionLoading}
              className={`p-2 rounded-xl text-center transition flex flex-col items-center gap-1 cursor-pointer disabled:opacity-50 ${
                isDark ? styles.specularPillDark : styles.specularPillLight
              }`}
              title="Send WhatsApp Call Us Button"
            >
              <PhoneCall className="w-3.5 h-3.5 text-teal-500" />
              <span className="text-[10px] font-semibold text-slate-900 dark:text-white">Call Us</span>
            </button>

            <button
              type="button"
              onClick={() =>
                setActiveFastActionPanel((prev) => (prev === 'capi' ? null : 'capi'))
              }
              disabled={isQuickActionLoading}
              className={`p-2 rounded-xl text-center transition flex flex-col items-center gap-1 cursor-pointer disabled:opacity-50 ${
                activeFastActionPanel === 'capi'
                  ? 'ring-1 ring-[#008069] dark:ring-emerald-400 '
                  : ''
              }${isDark ? styles.specularPillDark : styles.specularPillLight}`}
              title="Send Qualified Lead milestone to Meta CAPI"
            >
              <Target className="w-3.5 h-3.5 text-sky-500" />
              <span className="text-[10px] font-semibold text-slate-900 dark:text-white">Meta CAPI</span>
            </button>

            <RoleGuard allowed={['TENANT_ADMIN', 'SUPER_ADMIN']}>
              <button
                type="button"
                onClick={handleExportCsv}
                disabled={isQuickActionLoading}
                className={`p-2 rounded-xl text-center transition flex flex-col items-center gap-1 cursor-pointer disabled:opacity-50 ${
                  isDark ? styles.specularPillDark : styles.specularPillLight
                }`}
                title="Export Customer Database CSV"
              >
                <FileSpreadsheet className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
                <span className="text-[10px] font-semibold text-slate-900 dark:text-white">Export</span>
              </button>
            </RoleGuard>
          </div>

          {activeFastActionPanel === 'payment' && (
            <form
              onSubmit={handleSendPaymentLink}
              className="p-2.5 rounded-xl bg-white/90 dark:bg-black/30 border border-slate-200/75 dark:border-white/10 space-y-2 text-[11px]"
            >
              <div>
                <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                  Payment Gateway
                </label>
                <SalonSelect
                  aria-label="Payment Gateway"
                  value={selectedGateway}
                  onValueChange={(val) => setSelectedGateway(val as PaymentGatewayId)}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                >
                  <option value="cashfree">
                    Cashfree {paymentGateways.cashfree?.configured ? '(Configured)' : '(Setup Required)'}
                  </option>
                  <option value="razorpay">
                    Razorpay {paymentGateways.razorpay?.configured ? '(Configured)' : '(Setup Required)'}
                  </option>
                  <option value="stripe">
                    Stripe {paymentGateways.stripe?.configured ? '(Configured)' : '(Setup Required)'}
                  </option>
                </SalonSelect>
              </div>
              <div className="grid grid-cols-3 gap-1.5">
                <div>
                  <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Amount (INR)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={paymentAmount}
                    onChange={(e) => setPaymentAmount(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-white/5 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-1 focus:ring-slate-400"
                    placeholder="500"
                  />
                </div>
                <div className="col-span-2">
                  <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Description
                  </label>
                  <input
                    type="text"
                    value={paymentDescription}
                    onChange={(e) => setPaymentDescription(e.target.value)}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-white/5 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400"
                    placeholder="Consultation deposit"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setActiveFastActionPanel(null)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isQuickActionLoading}
                  className="px-2.5 py-1 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  Send Link
                </button>
              </div>
            </form>
          )}

          {activeFastActionPanel === 'capi' && (
            <form
              onSubmit={handleSyncMetaCAPI}
              className="p-2.5 rounded-xl bg-white/90 dark:bg-black/30 border border-slate-200/75 dark:border-white/10 space-y-2 text-[11px]"
            >
              <div className="grid grid-cols-2 gap-1.5">
                <div>
                  <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    CAPI Event
                  </label>
                  <SalonSelect
                    aria-label="Meta CAPI Event"
                    value={capiEventName}
                    onValueChange={setCapiEventName}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-white/5 text-slate-900 dark:text-white"
                  >
                    <option value="QualifiedLead">QualifiedLead</option>
                    <option value="Lead">Lead</option>
                    <option value="Schedule">Schedule</option>
                    <option value="Purchase">Purchase</option>
                  </SalonSelect>
                </div>
                <div>
                  <label className="block text-[10.5px] font-medium text-slate-600 dark:text-slate-400 mb-1">
                    Value (INR)
                  </label>
                  <input
                    type="number"
                    min="1"
                    step="1"
                    value={capiValue}
                    onChange={(e) => {
                      setCapiValueState({
                        customerId: customer._id,
                        touched: true,
                        value: e.target.value,
                      });
                    }}
                    className="w-full px-2.5 py-1.5 text-xs border border-slate-200 dark:border-white/10 rounded-xl bg-white dark:bg-white/5 text-slate-900 dark:text-white tabular-nums focus:outline-none focus:ring-1 focus:ring-slate-400"
                    placeholder="1000"
                  />
                </div>
              </div>
              <div className="flex items-center justify-end gap-1.5 pt-0.5">
                <button
                  type="button"
                  onClick={() => setActiveFastActionPanel(null)}
                  className="px-2.5 py-1 rounded-lg border border-slate-200 dark:border-white/15 text-slate-600 dark:text-slate-300 text-[11px] font-medium hover:bg-slate-50 dark:hover:bg-white/5 cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={isQuickActionLoading}
                  className="px-2.5 py-1 rounded-lg bg-[#008069] hover:bg-[#00725c] text-white text-[11px] font-semibold transition cursor-pointer disabled:opacity-50"
                >
                  Sync Event
                </button>
              </div>
            </form>
          )}

          {quickPaymentNotice && (
            <div className="text-[11px] text-[#008069] dark:text-emerald-300 font-semibold text-center bg-white/90 dark:bg-black/40 p-1.5 rounded-xl border border-emerald-200 dark:border-emerald-800">
              {quickPaymentNotice}
            </div>
          )}
        </div>

        {/* Contact Labels */}
        <div>
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
            Contact Labels
          </label>
          <div className="flex flex-wrap gap-1.5 mb-2">
            {(!customer.tags || customer.tags.length === 0) ? (
              <span className="text-xs text-slate-400">No labels assigned</span>
            ) : (
              customer.tags.map((rawTag, idx) => {
                const tag =
                  typeof rawTag === 'string'
                    ? rawTag
                    : (rawTag as { name?: string })?.name || String(rawTag);
                return (
                  <span
                    key={`${tag}-${idx}`}
                    className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg text-[11px] font-medium bg-black/[0.04] dark:bg-white/[0.08] text-slate-800 dark:text-slate-200 border border-slate-200/70 dark:border-white/10"
                  >
                    <span>{tag}</span>
                    <button
                      type="button"
                      onClick={() => handleRemoveTag(tag)}
                      className="hover:text-rose-500 transition cursor-pointer"
                    >
                      <X className="w-3 h-3" />
                    </button>
                  </span>
                );
              })
            )}
          </div>
          <form onSubmit={handleAddTag} className="flex gap-1.5">
            <input
              type="text"
              placeholder="Add label (e.g. vip, follow-up)"
              value={newTag}
              onChange={(e) => setNewTag(e.target.value)}
              className="flex-1 px-3 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
            />
            <button
              type="submit"
              className="px-3 py-1.5 bg-[#008069] text-white text-xs rounded-xl hover:bg-[#00725c] transition font-medium cursor-pointer"
            >
              Add
            </button>
          </form>
        </div>

        {/* Automations & Workflow Launcher */}
        <div className="pt-3 border-t border-slate-200/60 dark:border-white/10 space-y-2">
          <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
            Automations
          </label>
          {availableWorkflows.length > 0 ? (
            <div className="flex gap-1.5 items-center">
              <div className="flex-1 min-w-0">
                <SalonSelect
                  aria-label="Choose workflow to run"
                  value={selectedWorkflowId}
                  onValueChange={setSelectedWorkflowId}
                  className="w-full px-2.5 py-1.5 text-xs border border-slate-200 dark:border-white/10 bg-white/80 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl"
                >
                  {availableWorkflows.map((wf) => (
                    <option key={wf._id} value={wf._id}>
                      {wf.name}
                    </option>
                  ))}
                </SalonSelect>
              </div>
              <button
                type="button"
                disabled={isEnrollingWorkflow || !selectedWorkflowId}
                onClick={handleRunWorkflowForCustomer}
                className="px-2.5 py-1.5 bg-[#008069] text-white text-xs rounded-xl hover:bg-[#00725c] transition font-medium flex items-center gap-1 cursor-pointer disabled:opacity-50 shrink-0"
              >
                <Play className="w-3 h-3" />
                <span>{isEnrollingWorkflow ? 'Running' : 'Run'}</span>
              </button>
            </div>
          ) : (
            <p className="text-xs text-slate-400">No saved workflows found</p>
          )}

          {customerRuns.length > 0 && (
            <div className="space-y-1.5 pt-1">
              {customerRuns.slice(0, 4).map((run) => (
                <div
                  key={run._id}
                  className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-slate-100 dark:border-white/5"
                >
                  <span className="font-medium text-slate-800 dark:text-slate-200 truncate">
                    {run.workflowName}
                  </span>
                  <span className="text-slate-500 dark:text-slate-400 shrink-0 capitalize">
                    {run.status.replace('_', ' ')}
                  </span>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Recent Broadcast Campaigns History */}
        <div className="bg-white/70 dark:bg-white/[0.04] p-3.5 rounded-2xl border border-slate-200/60 dark:border-white/10 space-y-2">
          <div className="flex items-center gap-2 text-xs font-semibold text-slate-900 dark:text-white">
            <Megaphone className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400" />
            <span>Recent Broadcast Campaigns</span>
          </div>

          {campaignHistory.length === 0 ? (
            <p className="text-[11px] text-slate-500 dark:text-slate-400">
              No broadcast campaigns dispatched to this contact yet.
            </p>
          ) : (
            <div className="space-y-1.5 pt-1">
              {campaignHistory.slice(0, 4).map((camp) => (
                <div
                  key={camp.id}
                  className="flex items-center justify-between gap-2 text-[11px] py-1 border-b border-slate-100 dark:border-white/5"
                >
                  <div className="truncate">
                    <div className="font-medium text-slate-900 dark:text-white truncate">
                      {camp.campaignName}
                    </div>
                    <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                      Template: {camp.templateName}
                    </div>
                  </div>
                  <div className="text-right shrink-0">
                    <span className="capitalize px-1.5 py-0.5 rounded text-[10px] bg-emerald-50 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300">
                      {camp.status}
                    </span>
                    <div className="text-[9.5px] text-slate-400 mt-0.5 tabular-nums">
                      {camp.executedAt ? new Date(camp.executedAt).toLocaleDateString('en-IN', { month: 'short', day: 'numeric' }) : ''}
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        {/* Opt-out Compliance */}
        <div className="pt-3 border-t border-slate-200/60 dark:border-white/10">
          <div className="flex items-center justify-between">
            <div>
              <div className="text-xs font-semibold text-slate-900 dark:text-white">WhatsApp Consent</div>
              <div className="text-[11px] text-slate-500 dark:text-slate-400">
                {customer.optOut ? 'Customer Opted Out (Do Not Disturb)' : 'Active Opt-in'}
              </div>
            </div>
            <button
              type="button"
              onClick={handleToggleOptOut}
              className={`px-3 py-1.5 rounded-xl text-xs font-medium border transition cursor-pointer ${
                customer.optOut
                  ? 'border-emerald-500 text-emerald-700 dark:text-emerald-400 hover:bg-emerald-50 dark:hover:bg-emerald-950/30'
                  : 'border-rose-400 text-rose-600 dark:text-rose-400 hover:bg-rose-50 dark:hover:bg-rose-950/30'
              }`}
            >
              {customer.optOut ? 'Enable Messages' : 'Opt Out'}
            </button>
          </div>
        </div>

        {/* Custom Fields */}
        {displayedCustomFields &&
          Object.entries(displayedCustomFields).filter(
            ([k]) =>
              ![
                'leadId',
                'vertical',
                'recordType',
                'lastCallSummary',
                'lastCallMode',
                'lastCallOutcome',
                'assignedStaffName',
                'budgetRange',
                'interestedProject',
                'source',
                'stage',
                'batchName'
              ].includes(k)
          ).length > 0 && (
          <div className="pt-3 border-t border-slate-200/60 dark:border-white/10">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Custom Attributes
            </label>
            <div className="space-y-1.5 text-xs">
              {Object.entries(displayedCustomFields)
                .filter(
                  ([k]) =>
                    ![
                      'leadId',
                      'vertical',
                      'recordType',
                      'lastCallSummary',
                      'lastCallMode',
                      'lastCallOutcome',
                      'assignedStaffName',
                      'budgetRange',
                      'interestedProject',
                      'source',
                      'stage',
                      'batchName'
                    ].includes(k)
                )
                .map(([key, val]) => (
                <div key={key} className="flex justify-between py-1 border-b border-slate-100 dark:border-white/5">
                  <span className="text-slate-500 dark:text-slate-400">{key}:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{val}</span>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </motion.aside>
    <CallWorkflowModal
      open={callModalState.open}
      initialMode={callModalState.mode}
      customerId={customer._id}
      leadId={customer.customFields?.leadId}
      phone={customer.phone || ''}
      contactName={customer.name}
      project={customer.customFields?.interestedProject}
      agentName={resolvedAgentName}
      onClose={() => setCallModalState((prev) => ({ ...prev, open: false }))}
      onCallSaved={() => {
        fetchCallHistory();
      }}
    />
    {isWaCallingModalOpen && (
      <CallCustomerModal
        tenant={tenant}
        customer={customer}
        onClose={() => setIsWaCallingModalOpen(false)}
        onSuccess={() => {
          fetchCallHistory();
        }}
      />
    )}
  </>
);
};
