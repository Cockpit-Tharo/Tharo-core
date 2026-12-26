'use client';

import React, { useState, useEffect, useMemo, useRef, useCallback } from 'react';
import { MotionConfig, motion } from 'framer-motion';
import { MetaTemplate, Tenant, Customer, Channel } from '@/types';
import { apiClient } from '@/lib/api';
import { useOptionalBranch } from '@/context/BranchContext';
import { type WorkspaceId } from '@/hooks/useAdaptiveWorkspaceLayout';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import { SalonPagedForm, type SalonPagedFormBlock } from '@/components/salon/shared/SalonPagedForm';
import {
  buildSalonCacheKey,
  getSalonCached,
  setSalonCached,
} from '@/components/salon/shared/salonDataCache';
import {
  formatClientAppointmentSlotLabel,
  formatSalonLocationLabel,
  resolveSalonTemplateAutoFill,
  sanitizeSalonMetaParam,
  type SalonLiveAppointmentOption,
  type SalonLiveClientOption,
  type SalonLiveInvoiceOption,
  type SalonLiveServiceOption,
  type SalonLiveStaffOption,
  type SalonResolvedSlotMeta,
} from '@/components/salon/shared/salonTemplateAutoFill';
import { WhatsAppThreadPreview } from '../chats/WhatsAppThreadPreview';
import {
  X,
  Send,
  User,
  AlertCircle,
  CheckCircle2,
  CheckCheck,
  Phone,
  Sparkles,
  Pencil,
  Image as ImageIcon,
  RotateCw,
  IndianRupee,
  Link2,
  KeyRound,
  Radio,
} from 'lucide-react';

export interface DispatchTemplateModalProps {
  isOpen?: boolean;
  tenant?: Tenant | null;
  tenantSlug?: string;
  templates: MetaTemplate[];
  defaultTemplate?: MetaTemplate | null;
  initialTemplateName?: string | null;
  activeCustomer: Customer | null;
  onClose: () => void;
  onSuccess?: () => void;
  onDispatched?: () => void;
  onSelectedTemplateChange?: (tpl: MetaTemplate | null) => void;
  presentation?: 'sheet' | 'inspector';
  workspaceId?: WorkspaceId;
}

export interface TemplateDynamicButtonParam {
  index: number;
  subType: 'url' | 'copy_code';
  label: string;
  url?: string;
  defaultExample: string;
}

export interface TemplateVariableSummary {
  bodyIndices: number[];
  maxBodyIndex: number;
  headerVarIndices: number[];
  dynamicButtons: TemplateDynamicButtonParam[];
  unifiedCount: number;
}

export function getTemplateEstimatedFee(category?: MetaTemplate['category']): string {
  if (category === 'MARKETING') return '₹0.85';
  if (category === 'UTILITY') return '₹0.40';
  return '₹0.15';
}

export function getTemplateEstimatedFeeNumber(category?: MetaTemplate['category']): number {
  if (category === 'MARKETING') return 0.85;
  if (category === 'UTILITY') return 0.4;
  return 0.15;
}

function parsePlaceholderIndices(text?: string | null): number[] {
  if (!text) return [];
  const nums = Array.from(text.matchAll(/\{\{(\d+)\}\}/g))
    .map((m) => parseInt(m[1], 10))
    .filter((n) => Number.isFinite(n) && n > 0);
  return Array.from(new Set(nums)).sort((a, b) => a - b);
}

/**
 * Unified variable extractor across body `{{N}}`, text header `{{N}}`,
 * and dynamic button URL / COPY_CODE parameters.
 */
export function extractTemplateVariables(tpl?: MetaTemplate | null): TemplateVariableSummary {
  if (!tpl) {
    return {
      bodyIndices: [],
      maxBodyIndex: 0,
      headerVarIndices: [],
      dynamicButtons: [],
      unifiedCount: 0,
    };
  }

  const components = tpl.components || [];
  const bodyComp = components.find((c) => c.type === 'BODY');
  const parsedBody = parsePlaceholderIndices(bodyComp?.text);
  const maxBodyFromText = parsedBody.length > 0 ? Math.max(...parsedBody) : 0;
  const maxBodyIndex = Math.max(tpl.bodyVariableCount || 0, maxBodyFromText);

  const bodySet = new Set<number>(parsedBody);
  for (let i = 1; i <= maxBodyIndex; i += 1) {
    bodySet.add(i);
  }
  const bodyIndices = Array.from(bodySet).sort((a, b) => a - b);

  const headerComp = components.find((c) => c.type === 'HEADER') as
    | { format?: string; text?: string }
    | undefined;
  const headerFormat = String(headerComp?.format || tpl.headerType || 'NONE').toUpperCase();
  const headerVarIndices =
    headerFormat === 'TEXT' ? parsePlaceholderIndices(headerComp?.text) : [];

  const buttons = components.find((c) => c.type === 'BUTTONS')?.buttons || [];
  const dynamicButtons: TemplateDynamicButtonParam[] = [];
  buttons.forEach((btn, idx) => {
    const btnType = String(btn.type || '').toUpperCase();
    if (btnType === 'URL' && /\{\{\d+\}\}/.test(btn.url || '')) {
      dynamicButtons.push({
        index: idx,
        subType: 'url',
        label: btn.text || `Website Link ${idx + 1}`,
        url: btn.url,
        defaultExample: Array.isArray(btn.example) ? btn.example[0] || '' : '',
      });
    } else if (btnType === 'COPY_CODE') {
      dynamicButtons.push({
        index: idx,
        subType: 'copy_code',
        label: btn.text || 'Copy Code',
        defaultExample: Array.isArray(btn.example) ? btn.example[0] || '' : '',
      });
    }
  });

  return {
    bodyIndices,
    maxBodyIndex,
    headerVarIndices,
    dynamicButtons,
    unifiedCount: bodyIndices.length + headerVarIndices.length + dynamicButtons.length,
  };
}

function normalizePhoneDigits(raw?: string | null): string {
  const digits = (raw || '').replace(/\D/g, '');
  if (digits.length === 10) return `91${digits}`;
  return digits;
}

function isPreviewableHttpUrl(raw?: string | null): boolean {
  const val = (raw || '').trim();
  return /^(https?:\/\/|data:|blob:)/i.test(val);
}

type ExtendedChannel = Channel & { wabaId?: string };

export interface DispatchTemplateFormProps extends DispatchTemplateModalProps {
  variant?: 'modal' | 'drawer' | 'popover';
  onSelectOpenChange?: (open: boolean) => void;
}

export const DispatchTemplateForm: React.FC<DispatchTemplateFormProps> = ({
  isOpen = true,
  tenant = null,
  templates,
  defaultTemplate = null,
  initialTemplateName = null,
  activeCustomer,
  onClose,
  onSuccess,
  onDispatched,
  onSelectedTemplateChange,
  variant = 'drawer',
  onSelectOpenChange,
}) => {
  const preferredInitialName =
    defaultTemplate?.name || initialTemplateName || templates[0]?.name || '';

  const branchCtx = useOptionalBranch();
  const isSalonMode = branchCtx?.activeVertical === 'salon' || tenant?.vertical === 'salon';
  const activeBranchId = branchCtx?.currentBranch?.id || branchCtx?.selectedBranchId || 'main';
  const salonBranches = useMemo(
    () => (isSalonMode && Array.isArray(branchCtx?.branches) ? branchCtx.branches : []),
    [isSalonMode, branchCtx?.branches]
  );

  const [selectedTemplateName, setSelectedTemplateName] = useState<string>(preferredInitialName);
  const [customerPhone, setCustomerPhone] = useState<string>(activeCustomer?.phone || '');
  const [customerName, setCustomerName] = useState<string>(activeCustomer?.name || '');
  const [mediaUrl, setMediaUrl] = useState<string>('');
  const [variables, setVariables] = useState<Record<string, string>>({});
  const [headerVarValues, setHeaderVarValues] = useState<Record<string, string>>({});
  const [buttonParamValues, setButtonParamValues] = useState<Record<number, string>>({});
  const [selectedChannelId, setSelectedChannelId] = useState<string>('');
  const [forceTemplate, setForceTemplate] = useState<boolean>(false);

  // Salon live context for zero-typing auto-fill & dropdown pickers (strictly Salon-only)
  const [salonServices, setSalonServices] = useState<SalonLiveServiceOption[]>([]);
  const [salonStaff, setSalonStaff] = useState<SalonLiveStaffOption[]>([]);
  const [salonAppointments, setSalonAppointments] = useState<SalonLiveAppointmentOption[]>([]);
  const [salonClients, setSalonClients] = useState<SalonLiveClientOption[]>([]);
  const [salonInvoices, setSalonInvoices] = useState<SalonLiveInvoiceOption[]>([]);
  const [salonReviewUrl, setSalonReviewUrl] = useState<string>('');
  const [salonSettingsBranchName, setSalonSettingsBranchName] = useState<string>('');
  const [selectedSalonApptId, setSelectedSalonApptId] = useState<string>('');
  const userEditedVarKeysRef = useRef<Set<string>>(new Set());

  const tenantChannels = useMemo(
    () => (tenant?.channels || []) as ExtendedChannel[],
    [tenant?.channels]
  );

  const activeCustomerPhoneNumberId = activeCustomer?.lastChannelPhoneNumberId;
  const resolvedChannel = useMemo(() => {
    if (tenantChannels.length === 0) return null;
    if (selectedChannelId) {
      const explicit = tenantChannels.find((c) => c.channelId === selectedChannelId);
      if (explicit) return explicit;
    }
    if (activeCustomerPhoneNumberId) {
      const threadChannel = tenantChannels.find(
        (c) => c.phoneNumberId === activeCustomerPhoneNumberId
      );
      if (threadChannel) return threadChannel;
    }
    return tenantChannels.find((c) => c.isDefault) || tenantChannels[0];
  }, [tenantChannels, selectedChannelId, activeCustomerPhoneNumberId]);

  const scopedTemplates = useMemo(() => {
    const activeWabaId = resolvedChannel?.wabaId?.trim();
    if (!activeWabaId) return templates;
    return templates.filter((t) => !t.wabaId || t.wabaId === activeWabaId);
  }, [templates, resolvedChannel?.wabaId]);

  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const closeTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const [showRecipientFields, setShowRecipientFields] = useState(
    variant !== 'popover' || !activeCustomer?.phone
  );

  useEffect(() => {
    return () => {
      if (closeTimerRef.current) clearTimeout(closeTimerRef.current);
    };
  }, []);

  // Re-sync customer info and notices when opening or switching active customer
  useEffect(() => {
    if (!isOpen) return;
    const timer = window.setTimeout(() => {
      setCustomerPhone(activeCustomer?.phone || '');
      setCustomerName(activeCustomer?.name || '');
      setShowRecipientFields(variant !== 'popover' || !activeCustomer?.phone);
      setErrorMsg(null);
      setSuccessMsg(null);
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isOpen, variant, activeCustomer?._id, activeCustomer?.phone, activeCustomer?.name]);

  // Sync selected template cleanly when templates or sending WABA channel change
  useEffect(() => {
    const timer = window.setTimeout(() => {
      if (scopedTemplates.length === 0) {
        if (selectedTemplateName) setSelectedTemplateName('');
        return;
      }

      const preferred = defaultTemplate?.name || initialTemplateName || '';
      const preferredExists = Boolean(preferred && scopedTemplates.some((t) => t.name === preferred));
      const currentExists = Boolean(
        selectedTemplateName && scopedTemplates.some((t) => t.name === selectedTemplateName)
      );

      if (!currentExists) {
        setSelectedTemplateName(preferredExists ? preferred : scopedTemplates[0].name);
      } else if (preferredExists && isOpen && defaultTemplate?.name) {
        setSelectedTemplateName(defaultTemplate.name);
      }
    }, 0);
    return () => window.clearTimeout(timer);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [scopedTemplates, defaultTemplate?.name, initialTemplateName, isOpen]);

  const selectedTemplate = useMemo(
    () => scopedTemplates.find((t) => t.name === selectedTemplateName) || null,
    [scopedTemplates, selectedTemplateName]
  );

  useEffect(() => {
    onSelectedTemplateChange?.(selectedTemplate);
  }, [selectedTemplate, onSelectedTemplateChange]);

  const varSummary = useMemo(
    () => extractTemplateVariables(selectedTemplate),
    [selectedTemplate]
  );

  const headerComponent = useMemo(
    () =>
      (selectedTemplate?.components || []).find((c) => c.type === 'HEADER') as
        | {
            type: 'HEADER';
            format?: 'TEXT' | 'IMAGE' | 'VIDEO' | 'DOCUMENT' | 'LOCATION';
            text?: string;
            example?: { header_handle?: string[]; header_text?: string[] };
          }
        | undefined,
    [selectedTemplate]
  );

  const headerFormat = headerComponent?.format || selectedTemplate?.headerType;
  const needsMediaHeader =
    headerFormat === 'IMAGE' || headerFormat === 'VIDEO' || headerFormat === 'DOCUMENT';

  // Load Salon live context instantaneously from salonDataCache + background refresh (strictly Salon-only)
  useEffect(() => {
    if (!isSalonMode || !isOpen) return;
    let cancelled = false;
    const scopeTenant = tenant?.id || tenant?.slug || 'default';
    const servicesKey = buildSalonCacheKey(scopeTenant, '/api/salon/services', activeBranchId);
    const staffKey = buildSalonCacheKey(scopeTenant, '/api/salon/staff', activeBranchId);
    const clientsKey = buildSalonCacheKey(scopeTenant, '/api/salon/clients', activeBranchId);
    const invoicesKey = buildSalonCacheKey(scopeTenant, '/api/salon/invoices', activeBranchId);
    const todayKey = new Date().toLocaleDateString('en-CA');
    const apptsKey = buildSalonCacheKey(
      scopeTenant,
      `/api/salon/appointments?date=${todayKey}`,
      activeBranchId
    );

    const cachedServices = getSalonCached<SalonLiveServiceOption[]>(servicesKey);
    const cachedStaff = getSalonCached<SalonLiveStaffOption[]>(staffKey);
    const cachedClients = getSalonCached<SalonLiveClientOption[]>(clientsKey);
    const cachedInvoices = getSalonCached<SalonLiveInvoiceOption[]>(invoicesKey);
    const cachedAppts = getSalonCached<SalonLiveAppointmentOption[]>(apptsKey);

    if (cachedServices?.length) setSalonServices(cachedServices);
    if (cachedStaff?.length) setSalonStaff(cachedStaff);
    if (cachedClients?.length) setSalonClients(cachedClients);
    if (cachedInvoices?.length) setSalonInvoices(cachedInvoices);
    if (cachedAppts?.length) setSalonAppointments(cachedAppts);

    const tasks: Array<Promise<void>> = [];
    if (!cachedServices?.length) {
      tasks.push(
        apiClient<{ services?: SalonLiveServiceOption[] }>('/api/salon/services')
          .then((res) => {
            if (!cancelled && Array.isArray(res?.services)) {
              setSalonServices(res.services);
              setSalonCached(servicesKey, res.services);
            }
          })
          .catch(() => {})
      );
    }
    if (!cachedStaff?.length) {
      tasks.push(
        apiClient<{ staff?: SalonLiveStaffOption[] }>('/api/salon/staff')
          .then((res) => {
            if (!cancelled && Array.isArray(res?.staff)) {
              setSalonStaff(res.staff);
              setSalonCached(staffKey, res.staff);
            }
          })
          .catch(() => {})
      );
    }
    if (!cachedClients?.length) {
      tasks.push(
        apiClient<{ clients?: SalonLiveClientOption[] }>('/api/salon/clients')
          .then((res) => {
            if (!cancelled && Array.isArray(res?.clients)) {
              setSalonClients(res.clients);
              setSalonCached(clientsKey, res.clients);
            }
          })
          .catch(() => {})
      );
    }
    if (!cachedInvoices?.length) {
      tasks.push(
        apiClient<{ invoices?: SalonLiveInvoiceOption[] }>('/api/salon/invoices')
          .then((res) => {
            if (!cancelled && Array.isArray(res?.invoices)) {
              setSalonInvoices(res.invoices);
              setSalonCached(invoicesKey, res.invoices);
            }
          })
          .catch(() => {})
      );
    }
    // Always fetch broader client appointments window + schedule settings (reviewUrl & branchName)
    tasks.push(
      apiClient<{ appointments?: SalonLiveAppointmentOption[] }>('/api/salon/appointments')
        .then((res) => {
          if (!cancelled && Array.isArray(res?.appointments)) {
            setSalonAppointments(res.appointments);
          }
        })
        .catch(() => {})
    );
    tasks.push(
      apiClient<{
        settings?: {
          branchName?: string;
          googleProfile?: { reviewUrl?: string; mapsUrl?: string };
        };
      }>('/api/salon/schedule/settings')
        .then((res) => {
          if (cancelled || !res?.settings) return;
          const rUrl = String(
            res.settings.googleProfile?.reviewUrl || res.settings.googleProfile?.mapsUrl || ''
          ).trim();
          if (rUrl) setSalonReviewUrl(rUrl);
          if (res.settings.branchName) setSalonSettingsBranchName(res.settings.branchName);
        })
        .catch(() => {})
    );

    void Promise.all(tasks);
    return () => {
      cancelled = true;
    };
  }, [isSalonMode, isOpen, tenant?.id, tenant?.slug, activeBranchId]);

  const salonAutoFillResult = useMemo(() => {
    if (!isSalonMode || !selectedTemplate) {
      return {
        values: {} as Record<string, string>,
        slotMeta: {} as Record<string, SalonResolvedSlotMeta>,
        matchedAppointment: null as SalonLiveAppointmentOption | null,
        clientAppointments: [] as SalonLiveAppointmentOption[],
      };
    }
    return resolveSalonTemplateAutoFill(selectedTemplate, {
      tenantName: tenant?.name,
      tenantSlug: tenant?.slug,
      branchName: branchCtx?.currentBranch?.name || salonSettingsBranchName,
      branchCount: Math.max(1, salonBranches.length),
      reviewUrl: salonReviewUrl,
      customerName,
      customerPhone,
      services: salonServices,
      staff: salonStaff,
      appointments: salonAppointments,
      invoices: salonInvoices,
      clients: salonClients,
      selectedAppointmentId: selectedSalonApptId || undefined,
    });
  }, [
    isSalonMode,
    selectedTemplate,
    tenant?.name,
    tenant?.slug,
    branchCtx?.currentBranch?.name,
    salonSettingsBranchName,
    salonBranches.length,
    salonReviewUrl,
    customerName,
    customerPhone,
    salonServices,
    salonStaff,
    salonAppointments,
    salonInvoices,
    salonClients,
    selectedSalonApptId,
  ]);

  // Reset media URL, body variables, header vars, and button params strictly per template (zero A->B bleed)
  const templateHydrationKey = selectedTemplate?._id || selectedTemplate?.name || '';
  const prevCustomerNameRef = useRef<string>(customerName);

  useEffect(() => {
    const timer = window.setTimeout(() => {
      userEditedVarKeysRef.current.clear();
      setSelectedSalonApptId('');
      if (!selectedTemplate) {
        setMediaUrl('');
        setVariables({});
        setHeaderVarValues({});
        setButtonParamValues({});
        return;
      }

      const exampleHandle = headerComponent?.example?.header_handle?.[0] || '';
      setMediaUrl(exampleHandle);

      const nextVars: Record<string, string> = {};
      varSummary.bodyIndices.forEach((idx) => {
        const key = String(idx);
        if (isSalonMode && selectedTemplate.category !== 'AUTHENTICATION') {
          const autoVal = salonAutoFillResult.values[key] || '';
          if (autoVal) {
            nextVars[key] = autoVal;
            return;
          }
        }
        if (
          idx === 1 &&
          customerName.trim() &&
          selectedTemplate.category !== 'AUTHENTICATION'
        ) {
          nextVars[key] = customerName.trim();
        } else {
          nextVars[key] = '';
        }
      });
      setVariables(nextVars);

      const nextHeaderVars: Record<string, string> = {};
      varSummary.headerVarIndices.forEach((idx, i) => {
        nextHeaderVars[String(idx)] = headerComponent?.example?.header_text?.[i] || '';
      });
      setHeaderVarValues(nextHeaderVars);

      const nextBtnParams: Record<number, string> = {};
      varSummary.dynamicButtons.forEach((btn) => {
        nextBtnParams[btn.index] = btn.defaultExample || '';
      });
      setButtonParamValues(nextBtnParams);
      prevCustomerNameRef.current = customerName;
    }, 0);
    return () => window.clearTimeout(timer);
    // Reset only when switching templates or reopening; customerName & async Salon context handled cleanly below
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [templateHydrationKey, isOpen]);

  // Smoothly hydrate newly resolved Salon auto-fill values (after background fetch or appointment pick) without overwriting user edits
  useEffect(() => {
    if (!isSalonMode || !isOpen || !selectedTemplate || selectedTemplate.category === 'AUTHENTICATION') {
      return;
    }
    const timer = window.setTimeout(() => {
      setVariables((prev) => {
        let changed = false;
        const next = { ...prev };
        varSummary.bodyIndices.forEach((idx) => {
          const key = String(idx);
          if (userEditedVarKeysRef.current.has(key)) return;
          const autoVal = salonAutoFillResult.values[key] || '';
          if (autoVal && next[key] !== autoVal) {
            next[key] = autoVal;
            changed = true;
          }
        });
        return changed ? next : prev;
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [isSalonMode, isOpen, selectedTemplate, varSummary.bodyIndices, salonAutoFillResult.values]);

  // Keep {{1}} synced with customerName only if user hasn't typed a custom value on the current template
  useEffect(() => {
    const prevName = prevCustomerNameRef.current;
    prevCustomerNameRef.current = customerName;
    if (
      !selectedTemplate ||
      selectedTemplate.category === 'AUTHENTICATION' ||
      !varSummary.bodyIndices.includes(1)
    ) {
      return;
    }
    const timer = window.setTimeout(() => {
      setVariables((prev) => {
        const curr = prev['1'] ?? '';
        if (!curr || curr === prevName.trim()) {
          return { ...prev, '1': customerName.trim() };
        }
        return prev;
      });
    }, 0);
    return () => window.clearTimeout(timer);
  }, [customerName, selectedTemplate, varSummary.bodyIndices]);

  // Keyboard Escape listener when mounted inside modal
  useEffect(() => {
    if (variant !== 'modal' || !isOpen) return;
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !e.defaultPrevented) {
        onClose();
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [variant, isOpen, onClose]);

  const handleVariableChange = useCallback((index: number, val: string) => {
    userEditedVarKeysRef.current.add(String(index));
    setVariables((prev) => ({
      ...prev,
      [String(index)]: val,
    }));
  }, []);

  const getPreviewHeaderText = useCallback(() => {
    if (!headerComponent?.text) return undefined;
    let text = headerComponent.text;
    varSummary.headerVarIndices.forEach((idx) => {
      const val = headerVarValues[String(idx)]?.trim() || `{{${idx}}}`;
      text = text.replace(new RegExp(`\\{\\{${idx}\\}\\}`, 'g'), val);
    });
    return text;
  }, [headerComponent, headerVarValues, varSummary.headerVarIndices]);

  const getPreviewBodyText = useCallback(() => {
    if (!selectedTemplate) return 'Select an approved template to preview';
    const bodyComponent = (selectedTemplate.components || []).find((c) => c.type === 'BODY');
    if (!bodyComponent?.text) return '';

    let text = bodyComponent.text;
    varSummary.bodyIndices.forEach((idx) => {
      const val = variables[String(idx)] || `{{${idx}}}`;
      text = text.replace(new RegExp(`\\{\\{${idx}\\}\\}`, 'g'), val);
    });
    return text;
  }, [selectedTemplate, varSummary.bodyIndices, variables]);

  const previewHeader = getPreviewHeaderText();
  const previewFooter = selectedTemplate?.components?.find((c) => c.type === 'FOOTER')?.text;
  const previewButtons = useMemo(() => {
    const rawBtns = selectedTemplate?.components?.find((c) => c.type === 'BUTTONS')?.buttons || [];
    return rawBtns.map((b, idx) => {
      const customParam = buttonParamValues[idx]?.trim();
      if (b.type === 'COPY_CODE' && customParam) {
        return { ...b, text: `${b.text || 'Copy Code'} (${customParam})` };
      }
      return b;
    });
  }, [selectedTemplate, buttonParamValues]);

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant) {
      setErrorMsg('Workspace context is unavailable. Please reload and try again.');
      return;
    }
    if (!customerPhone.trim()) {
      setErrorMsg('Please enter a valid recipient phone number.');
      return;
    }
    if (!selectedTemplate) {
      setErrorMsg('Please select an approved template.');
      return;
    }

    // Validate non-empty header variables
    for (const hIdx of varSummary.headerVarIndices) {
      const val = (headerVarValues[String(hIdx)] || '').trim();
      if (!val) {
        setErrorMsg(`Please enter a value for Header {{${hIdx}}} before sending.`);
        return;
      }
    }

    // Validate non-empty body variables (Meta rejects empty "" params)
    for (const bIdx of varSummary.bodyIndices) {
      const val = (variables[String(bIdx)] || '').trim();
      if (!val) {
        setErrorMsg(`Please enter a value for variable {{${bIdx}}} before sending.`);
        return;
      }
    }

    // Validate non-empty dynamic button params
    for (const db of varSummary.dynamicButtons) {
      const val = (buttonParamValues[db.index] || '').trim();
      if (!val) {
        setErrorMsg(
          `Please enter a ${db.subType === 'copy_code' ? 'code value' : 'URL parameter'} for "${db.label}".`
        );
        return;
      }
    }

    setIsSubmitting(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const templateParams = varSummary.bodyIndices.map((idx) =>
        sanitizeSalonMetaParam(variables[String(idx)] || '')
      );

      // Only bind activeCustomer._id if the phone number still matches activeCustomer.phone
      const editedDigits = normalizePhoneDigits(customerPhone);
      const activeDigits = normalizePhoneDigits(activeCustomer?.phone);
      const matchesActiveCustomer = Boolean(
        activeCustomer?._id && activeDigits && editedDigits === activeDigits
      );

      const trimmedMediaUrl = mediaUrl.trim();
      const payload: Record<string, unknown> = {
        tenantId: tenant.id,
        customerId: matchesActiveCustomer ? activeCustomer?._id : undefined,
        to: customerPhone.trim(),
        customerName: customerName.trim() || undefined,
        templateName: selectedTemplate.name,
        templateLanguage: selectedTemplate.language || 'en',
        templateParams,
        ...(selectedChannelId ? { channelId: selectedChannelId } : {}),
        ...(forceTemplate ? { forceTemplate: true } : {}),
      };

      if (varSummary.headerVarIndices.length > 0) {
        payload.headerParams = varSummary.headerVarIndices.map((idx) => ({
          type: 'text',
          text: (headerVarValues[String(idx)] || '').trim(),
        }));
      } else if (needsMediaHeader && trimmedMediaUrl) {
        if (/^https?:\/\//i.test(trimmedMediaUrl)) {
          payload.mediaUrl = trimmedMediaUrl;
          payload.mediaType = String(headerFormat).toLowerCase();
        } else {
          payload.headerParams = [
            {
              type: String(headerFormat).toLowerCase(),
              mediaId: trimmedMediaUrl,
            },
          ];
        }
      }

      if (varSummary.dynamicButtons.length > 0) {
        payload.buttonParams = varSummary.dynamicButtons.map((db) => ({
          subType: db.subType,
          index: db.index,
          text: (buttonParamValues[db.index] || '').trim(),
        }));
      }

      await apiClient('/api/messages/send', {
        method: 'POST',
        body: JSON.stringify(payload),
      });

      setSuccessMsg(
        `Template "${selectedTemplate.displayName || selectedTemplate.name}" dispatched successfully`
      );
      closeTimerRef.current = setTimeout(() => {
        onSuccess?.();
        onDispatched?.();
        onClose();
      }, 950);
    } catch (err: unknown) {
      setErrorMsg(err instanceof Error ? err.message : 'Failed to dispatch template.');
    } finally {
      setIsSubmitting(false);
    }
  };

  const estimatedFee = getTemplateEstimatedFee(selectedTemplate?.category);
  const isDrawer = variant === 'drawer';
  const isPopover = variant === 'popover';
  const isCompactGlass = isDrawer || isPopover;
  const formId = `dispatch-template-form-${variant}`;
  const inputSurfaceClass = isCompactGlass
    ? 'bg-white/80 focus:bg-white dark:bg-white/[0.07] dark:focus:bg-white/[0.11] border border-slate-200/85 dark:border-white/12'
    : 'border border-slate-200/90 dark:border-white/12 bg-white/80 dark:bg-white/[0.05]';

  // Build blocks for SalonPagedForm when mounted in Inspector drawer (`variant === 'drawer'`)
  const drawerBlocks = useMemo<SalonPagedFormBlock[]>(() => {
    const blocks: SalonPagedFormBlock[] = [
      {
        id: 'dispatch-recipient',
        pageTitle: 'Recipient',
        content: (
          <div className="space-y-2.5">
            <label className="block">
              <span className="font-semibold text-[11.5px] text-slate-700 dark:text-zinc-300 block mb-1">
                Recipient Phone
              </span>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="tel"
                  required
                  placeholder="+919876543210"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className={`w-full h-9 pl-8.5 pr-3 text-xs text-slate-900 dark:text-white rounded-xl focus:border-slate-400 dark:focus:border-white/30 outline-none tabular-nums transition ${inputSurfaceClass}`}
                />
              </div>
            </label>

            <label className="block">
              <span className="font-semibold text-[11.5px] text-slate-700 dark:text-zinc-300 block mb-1">
                Contact Name (Optional)
              </span>
              <div className="relative">
                <User className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  type="text"
                  placeholder="Rahul Sharma"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className={`w-full h-9 pl-8.5 pr-3 text-xs text-slate-900 dark:text-white rounded-xl focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
                />
              </div>
            </label>
          </div>
        ),
      },
      {
        id: 'dispatch-template-select',
        pageTitle: 'Template',
        content: (
          <div className="space-y-2.5">
            <div>
              <span className="font-semibold text-[11.5px] text-slate-700 dark:text-zinc-300 block mb-1">
                Approved Meta Template
              </span>
              <SalonSelect
                hoverHighlightTone="default"
                value={selectedTemplateName}
                onValueChange={(next) => setSelectedTemplateName(next)}
                onOpenChange={onSelectOpenChange}
                disabled={scopedTemplates.length === 0}
                aria-label="Approved Meta Template"
                className={`w-full h-9 px-3 text-xs rounded-xl text-slate-900 dark:text-white ${inputSurfaceClass}`}
              >
                {scopedTemplates.length === 0 ? (
                  <option value="">
                    {resolvedChannel?.wabaId
                      ? `No templates synced for WABA ${resolvedChannel.wabaId}`
                      : 'No approved templates found'}
                  </option>
                ) : (
                  scopedTemplates.map((tpl) => (
                    <option key={tpl._id} value={tpl.name}>
                      {tpl.displayName || tpl.name} ({tpl.category} · {tpl.language})
                    </option>
                  ))
                )}
              </SalonSelect>
            </div>

            {tenantChannels.length > 0 && (
              <div>
                <span className="font-semibold text-[11.5px] text-slate-700 dark:text-zinc-300 block mb-1">
                  Sending Channel / WABA (Optional)
                </span>
                <SalonSelect
                  hoverHighlightTone="default"
                  value={selectedChannelId}
                  onValueChange={setSelectedChannelId}
                  aria-label="Sending Channel"
                  className={`w-full h-9 px-3 text-xs rounded-xl text-slate-900 dark:text-white ${inputSurfaceClass}`}
                >
                  <option value="">Default / Auto-Route Channel</option>
                  {tenantChannels.map((ch) => (
                    <option key={ch.channelId} value={ch.channelId}>
                      {ch.label || ch.displayPhoneNumber} ({ch.displayPhoneNumber}
                      {ch.wabaId ? ` · WABA ${ch.wabaId}` : ''})
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )}

            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] cursor-pointer">
              <div className="min-w-0">
                <span className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-200 flex items-center gap-1.5">
                  <Radio className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                  <span>Force Meta Template</span>
                </span>
                <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 block">
                  Bypass 24h open-window plain-text conversion
                </span>
              </div>
              <input
                type="checkbox"
                checked={forceTemplate}
                onChange={(e) => setForceTemplate(e.target.checked)}
                className="accent-teal-700 dark:accent-teal-500 cursor-pointer shrink-0"
              />
            </label>
          </div>
        ),
      },
    ];

    if (needsMediaHeader) {
      blocks.push({
        id: 'dispatch-media-header',
        pageTitle: 'Header Media',
        content: (
          <label className="block">
            <span className="font-semibold text-[11.5px] text-slate-700 dark:text-zinc-300 block mb-1">
              Header Media URL / Handle ({headerFormat}, Optional)
            </span>
            <div className="relative">
              <ImageIcon className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                type="text"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder={
                  headerFormat === 'DOCUMENT'
                    ? '4::handle... or https://example.com/receipt.pdf'
                    : headerFormat === 'VIDEO'
                    ? '4::handle... or https://example.com/clip.mp4'
                    : '4::handle... or https://example.com/header-image.jpg'
                }
                className={`w-full h-9 pl-8.5 pr-3 text-xs text-slate-900 dark:text-white rounded-xl focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
              />
            </div>
            {/^4::/i.test(mediaUrl.trim()) && (
              <span className="text-[10.5px] text-teal-700 dark:text-teal-300 block mt-1">
                Meta media handle (`4::...`) preserved for dispatch.
              </span>
            )}
          </label>
        ),
      });
    }

    if (selectedTemplate && varSummary.unifiedCount > 0) {
      blocks.push({
        id: 'dispatch-variables',
        pageTitle: 'Parameters',
        content: (
          <div className="space-y-2.5 p-3 rounded-2xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-white/[0.04]">
            <div className="flex items-center gap-1.5 font-semibold text-[11px] text-slate-800 dark:text-zinc-200 tabular-nums">
              <Sparkles className="w-3 h-3 text-[#008069] dark:text-emerald-400 shrink-0" />
              <span>Parameters ({varSummary.unifiedCount})</span>
            </div>

            {varSummary.headerVarIndices.length > 0 && (
              <div className="space-y-1.5">
                {varSummary.headerVarIndices.map((hIdx) => (
                  <label key={`h-${hIdx}`} className="block">
                    <span className="font-medium text-[10.5px] text-slate-600 dark:text-zinc-400 block mb-0.5 tabular-nums">
                      Header {'{{' + hIdx + '}}'}
                    </span>
                    <input
                      type="text"
                      required
                      placeholder={`Header value {{${hIdx}}}`}
                      value={headerVarValues[String(hIdx)] || ''}
                      onChange={(e) =>
                        setHeaderVarValues((prev) => ({
                          ...prev,
                          [String(hIdx)]: e.target.value,
                        }))
                      }
                      className={`w-full h-8 px-2.5 text-xs rounded-xl text-slate-900 dark:text-white focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
                    />
                  </label>
                ))}
              </div>
            )}

            {varSummary.bodyIndices.length > 0 && (
              <div className="grid grid-cols-1 gap-2">
                {isSalonMode && salonAutoFillResult.clientAppointments.length > 1 && (
                  <div className="space-y-1">
                    <span className="font-medium text-[10.5px] text-slate-600 dark:text-zinc-400 block">
                      Booking Context (auto-fills service, stylist &amp; time)
                    </span>
                    <SalonSelect
                      value={
                        selectedSalonApptId ||
                        salonAutoFillResult.matchedAppointment?._id ||
                        ''
                      }
                      onChange={(e) => {
                        userEditedVarKeysRef.current.clear();
                        setSelectedSalonApptId(e.target.value);
                      }}
                      onOpenChange={onSelectOpenChange}
                      hoverHighlightTone="default"
                      aria-label="Choose client appointment to auto-fill"
                      className={`w-full h-8 px-2.5 text-xs rounded-xl text-slate-900 dark:text-white ${inputSurfaceClass}`}
                    >
                      {salonAutoFillResult.clientAppointments.map((appt) => {
                        const slotLbl = formatClientAppointmentSlotLabel(appt.scheduledTime);
                        return (
                          <option key={appt._id || `${appt.serviceName}-${appt.scheduledTime}`} value={appt._id || ''}>
                            {appt.serviceName || 'Appointment'} · {appt.stylistName || 'Stylist'} ({slotLbl.dateTimeLabel || appt.status || 'Scheduled'})
                          </option>
                        );
                      })}
                    </SalonSelect>
                  </div>
                )}

                {varSummary.bodyIndices.map((paramNum) => {
                  const key = String(paramNum);
                  const meta = isSalonMode ? salonAutoFillResult.slotMeta[key] : undefined;
                  const currentVal = variables[key] || '';
                  const isAutoFilled = Boolean(
                    meta?.autoFilledFrom &&
                      currentVal &&
                      !userEditedVarKeysRef.current.has(key)
                  );
                  const showBranchPicker =
                    isSalonMode && meta?.role === 'salon_location' && salonBranches.length > 1;
                  const showServicePicker =
                    isSalonMode &&
                    (meta?.role === 'service_name' || meta?.role === 'service_with_stylist') &&
                    salonServices.length > 0;
                  const showStylistPicker =
                    isSalonMode &&
                    (meta?.role === 'stylist_name' || meta?.role === 'service_with_stylist') &&
                    salonStaff.length > 0;

                  const parsedParts =
                    meta?.role === 'service_with_stylist' && currentVal.includes(' with ')
                      ? currentVal.split(' with ')
                      : [currentVal, ''];
                  const selectedSvcName =
                    salonServices.find(
                      (s) => s.name.toLowerCase() === parsedParts[0].trim().toLowerCase()
                    )?.name || '';
                  const selectedStylistVal =
                    salonStaff.find(
                      (st) =>
                        st.name.toLowerCase() ===
                        (meta?.role === 'service_with_stylist'
                          ? (parsedParts[1] || '').trim()
                          : currentVal.trim()
                        ).toLowerCase()
                    )?.name || '';

                  return (
                    <div key={`b-${paramNum}`} className="space-y-1">
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-medium text-[10.5px] text-slate-600 dark:text-zinc-400 tabular-nums">
                          {meta ? `${meta.label} {{${paramNum}}}` : `Body {{${paramNum}}}`}
                        </span>
                        {isAutoFilled && (
                          <span className="text-[9.5px] font-semibold px-1.5 py-0.5 rounded-md bg-teal-500/12 text-teal-700 dark:text-teal-300">
                            Auto · {meta?.autoFilledFrom}
                          </span>
                        )}
                      </div>

                      {showBranchPicker && (
                        <SalonSelect
                          value={
                            salonBranches.find(
                              (b) =>
                                formatSalonLocationLabel(
                                  tenant?.name,
                                  b.name,
                                  salonBranches.length
                                ) === currentVal
                            )?.id || ''
                          }
                          onChange={(e) => {
                            const chosen = salonBranches.find((b) => b.id === e.target.value);
                            if (chosen) {
                              handleVariableChange(
                                paramNum,
                                formatSalonLocationLabel(
                                  tenant?.name,
                                  chosen.name,
                                  salonBranches.length
                                )
                              );
                            }
                          }}
                          onOpenChange={onSelectOpenChange}
                          hoverHighlightTone="default"
                          aria-label={`Pick branch for ${meta?.label || paramNum}`}
                          className={`w-full h-8 px-2.5 text-xs rounded-xl text-slate-900 dark:text-white ${inputSurfaceClass}`}
                        >
                          <option value="">Switch branch location…</option>
                          {salonBranches.map((b) => {
                            const label = formatSalonLocationLabel(
                              tenant?.name,
                              b.name,
                              salonBranches.length
                            );
                            return (
                              <option key={b.id} value={b.id}>
                                {label}
                              </option>
                            );
                          })}
                        </SalonSelect>
                      )}

                      {(showServicePicker || showStylistPicker) && (
                        <div
                          className={`grid gap-1.5 ${
                            showServicePicker && showStylistPicker
                              ? 'grid-cols-1 sm:grid-cols-2'
                              : 'grid-cols-1'
                          }`}
                        >
                          {showServicePicker && (
                            <SalonSelect
                              value={selectedSvcName}
                              onChange={(e) => {
                                const svc = e.target.value;
                                if (!svc) return;
                                if (meta?.role === 'service_with_stylist') {
                                  const sty =
                                    selectedStylistVal ||
                                    parsedParts[1]?.trim() ||
                                    salonStaff[0]?.name ||
                                    '';
                                  handleVariableChange(
                                    paramNum,
                                    sty ? `${svc} with ${sty}` : svc
                                  );
                                } else {
                                  handleVariableChange(paramNum, svc);
                                }
                              }}
                              onOpenChange={onSelectOpenChange}
                              hoverHighlightTone="default"
                              aria-label="Pick service from Salon menu"
                              className={`w-full h-8 px-2.5 text-xs rounded-xl text-slate-900 dark:text-white ${inputSurfaceClass}`}
                            >
                              <option value="">Pick from Service Menu…</option>
                              {salonServices.map((s) => (
                                <option key={s._id || s.name} value={s.name}>
                                  {s.name}
                                  {typeof s.price === 'number' && s.price > 0
                                    ? ` · ₹${s.price.toLocaleString('en-IN')}`
                                    : ''}
                                </option>
                              ))}
                            </SalonSelect>
                          )}

                          {showStylistPicker && (
                            <SalonSelect
                              value={selectedStylistVal}
                              onChange={(e) => {
                                const sty = e.target.value;
                                if (!sty) return;
                                if (meta?.role === 'service_with_stylist') {
                                  const svc =
                                    selectedSvcName ||
                                    parsedParts[0]?.trim() ||
                                    salonServices[0]?.name ||
                                    'Salon Service';
                                  handleVariableChange(paramNum, `${svc} with ${sty}`);
                                } else {
                                  handleVariableChange(paramNum, sty);
                                }
                              }}
                              onOpenChange={onSelectOpenChange}
                              hoverHighlightTone="default"
                              aria-label="Pick stylist from Salon roster"
                              className={`w-full h-8 px-2.5 text-xs rounded-xl text-slate-900 dark:text-white ${inputSurfaceClass}`}
                            >
                              <option value="">Pick Stylist…</option>
                              {salonStaff.map((st) => (
                                <option key={st._id || st.name} value={st.name}>
                                  {st.name}
                                </option>
                              ))}
                            </SalonSelect>
                          )}
                        </div>
                      )}

                      <input
                        type="text"
                        required
                        placeholder={meta?.sampleValue || `Value {{${paramNum}}}`}
                        value={currentVal}
                        onChange={(e) => handleVariableChange(paramNum, e.target.value)}
                        className={`w-full h-8 px-2.5 text-xs rounded-xl text-slate-900 dark:text-white focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
                      />
                    </div>
                  );
                })}
              </div>
            )}

            {varSummary.dynamicButtons.length > 0 && (
              <div className="space-y-1.5 pt-1 border-t border-slate-200/70 dark:border-white/10">
                {varSummary.dynamicButtons.map((db) => (
                  <label key={`btn-${db.index}`} className="block">
                    <span className="font-medium text-[10.5px] text-slate-600 dark:text-zinc-400 flex items-center gap-1 mb-0.5">
                      {db.subType === 'copy_code' ? (
                        <KeyRound className="w-3 h-3 shrink-0" />
                      ) : (
                        <Link2 className="w-3 h-3 shrink-0" />
                      )}
                      <span>
                        {db.subType === 'copy_code'
                          ? `Copy Code (${db.label})`
                          : `Button URL Param (${db.label})`}
                      </span>
                    </span>
                    <input
                      type="text"
                      required
                      placeholder={
                        db.defaultExample ||
                        (db.subType === 'copy_code' ? 'SAVE20' : 'inv_104')
                      }
                      value={buttonParamValues[db.index] || ''}
                      onChange={(e) =>
                        setButtonParamValues((prev) => ({
                          ...prev,
                          [db.index]: e.target.value,
                        }))
                      }
                      className={`w-full h-8 px-2.5 text-xs rounded-xl text-slate-900 dark:text-white focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
                    />
                  </label>
                ))}
              </div>
            )}
          </div>
        ),
      });
    }

    blocks.push({
      id: 'dispatch-preview',
      pageTitle: 'Preview',
      content: (
        <div className="space-y-1.5">
          <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
            <span>Live Dispatch Preview</span>
            <span className="inline-flex items-center gap-1 text-slate-500 dark:text-zinc-400 tabular-nums">
              <IndianRupee className="w-3 h-3 shrink-0" />
              <span>Est. {estimatedFee}</span>
            </span>
          </div>
          <WhatsAppThreadPreview
            compact
            showComposerPreview={false}
            businessName={tenant?.name || 'Tharo Business'}
            subtitle={customerPhone.trim() || 'Meta 24-Hour Approved Template'}
            headerFormat={headerFormat}
            headerText={previewHeader}
            mediaHeaderUrl={isPreviewableHttpUrl(mediaUrl) ? mediaUrl.trim() : undefined}
            bodyContent={getPreviewBodyText()}
            footerText={previewFooter}
            buttons={previewButtons}
            dateLabel="Approved Template"
          />
        </div>
      ),
    });

    return blocks;
  }, [
    buttonParamValues,
    customerName,
    customerPhone,
    estimatedFee,
    forceTemplate,
    getPreviewBodyText,
    headerFormat,
    headerVarValues,
    handleVariableChange,
    inputSurfaceClass,
    mediaUrl,
    needsMediaHeader,
    onSelectOpenChange,
    previewButtons,
    previewFooter,
    previewHeader,
    selectedChannelId,
    selectedTemplate,
    selectedTemplateName,
    templates,
    tenant?.name,
    tenantChannels,
    varSummary,
    variables,
  ]);

  if (isDrawer) {
    return (
      <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden select-none">
        {/* Header Bar */}
        <div className="px-4 pt-3.5 pb-2 flex items-center justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[13.5px] font-semibold text-slate-900 dark:text-white leading-tight truncate">
              Dispatch WhatsApp Template
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate tabular-nums">
              {activeCustomer?.name ? `To ${activeCustomer.name}` : 'Send an approved Meta template'}{' '}
              · Est. {estimatedFee}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tahoe-tooltip="Close"
            className="tahoe-touch-target w-9 h-9 lg:w-8 lg:h-8 rounded-xl inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer shrink-0"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <SalonPagedForm
          blocks={drawerBlocks}
          resetKey={`dispatch-${templateHydrationKey}-${activeCustomer?._id || 'custom'}`}
          onSubmit={handleDispatch}
          onCancel={onClose}
          submitLabel="Send Template"
          submittingLabel="Dispatching"
          isSubmitting={isSubmitting}
          submitDisabled={!selectedTemplate}
          submitIcon={<Send className="w-3.5 h-3.5 shrink-0" />}
          footerClassName="!bg-transparent !border-t-0"
          topBanner={
            errorMsg || successMsg ? (
              <div className="space-y-1.5">
                {errorMsg && (
                  <div className="px-3 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 rounded-xl text-[11.5px] font-medium flex items-center gap-2">
                    <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                    <span>{errorMsg}</span>
                  </div>
                )}
                {successMsg && (
                  <div className="px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-200 rounded-xl text-[11.5px] font-medium flex items-center gap-2">
                    <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                    <span>{successMsg}</span>
                  </div>
                )}
              </div>
            ) : undefined
          }
        />
      </div>
    );
  }

  return (
    <div className="flex flex-col flex-1 min-h-0 h-full overflow-hidden select-none">
      {/* Header Bar */}
      <div
        className={`${
          isPopover
            ? 'px-3.5 pt-3 pb-2 border-b border-slate-200/70 dark:border-white/10'
            : 'px-5 py-3.5 border-b border-slate-200/75 dark:border-white/10'
        } flex items-center justify-between gap-2 shrink-0`}
      >
        <div className="flex items-center gap-2 min-w-0">
          <div
            className={`${
              isPopover ? 'w-7 h-7 rounded-lg' : 'w-8 h-8 rounded-[9px]'
            } bg-[#008069] text-white flex items-center justify-center shadow-2xs shrink-0`}
          >
            <Send className="w-3.5 h-3.5" />
          </div>
          <div className="min-w-0">
            <h3
              id={!isPopover ? 'dispatch-template-title' : undefined}
              className={`${
                isPopover ? 'text-[13px]' : 'text-sm sm:text-[15px]'
              } font-semibold text-slate-900 dark:text-white leading-tight truncate`}
            >
              {isPopover ? 'Dispatch Template' : 'Dispatch WhatsApp Template'}
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 truncate tabular-nums">
              {isPopover
                ? `${customerName || 'Client'}${customerPhone ? ` · ${customerPhone}` : ''}`
                : activeCustomer?.name
                ? `To ${activeCustomer.name}`
                : 'Send an approved Meta template'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-1 shrink-0">
          {isPopover && activeCustomer?.phone && (
            <button
              type="button"
              onClick={() => setShowRecipientFields((prev) => !prev)}
              data-tahoe-tooltip={
                showRecipientFields ? 'Hide recipient details' : 'Edit recipient details'
              }
              aria-label="Edit recipient details"
              className={`w-6 h-6 rounded-lg inline-flex items-center justify-center transition cursor-pointer ${
                showRecipientFields
                  ? 'bg-[#008069]/15 text-[#008069] dark:text-emerald-400'
                  : 'text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-black/5 dark:hover:bg-white/10'
              }`}
            >
              <Pencil className="w-3 h-3" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            data-tahoe-tooltip={!isPopover ? 'Close' : undefined}
            className={`${
              isPopover ? 'w-6 h-6 rounded-lg' : 'w-8 h-8 rounded-xl'
            } inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/10 transition cursor-pointer shrink-0`}
          >
            <X className={isPopover ? 'w-3.5 h-3.5' : 'w-4 h-4'} />
          </button>
        </div>
      </div>

      {/* Form Body */}
      <form
        id={formId}
        onSubmit={handleDispatch}
        className={`flex-1 min-h-0 overflow-y-auto overscroll-contain ${
          isPopover ? 'px-3.5 py-2.5 space-y-2.5' : 'p-5 space-y-4'
        } text-xs`}
      >
        {errorMsg && (
          <div className="px-3 py-2 bg-rose-500/10 border border-rose-500/20 text-rose-700 dark:text-rose-300 rounded-xl text-[11.5px] font-medium flex items-center gap-2">
            <AlertCircle className="w-3.5 h-3.5 shrink-0" />
            <span>{errorMsg}</span>
          </div>
        )}

        {successMsg && (
          <div className="px-3 py-2 bg-emerald-500/10 border border-emerald-500/20 text-emerald-800 dark:text-emerald-200 rounded-xl text-[11.5px] font-medium flex items-center gap-2">
            <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
            <span>{successMsg}</span>
          </div>
        )}

        {showRecipientFields && (
          <div
            className={`grid grid-cols-1 sm:grid-cols-2 ${
              isPopover ? 'gap-2' : 'gap-3'
            } items-end`}
          >
            <div className="flex flex-col justify-end">
              <label
                htmlFor={`${formId}-phone`}
                className={`font-semibold ${
                  isPopover ? 'text-[10.5px]' : 'text-[11.5px]'
                } text-slate-700 dark:text-zinc-300 block mb-1`}
              >
                Recipient Phone
              </label>
              <div className="relative">
                <Phone className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  id={`${formId}-phone`}
                  type="tel"
                  placeholder="+919876543210"
                  value={customerPhone}
                  onChange={(e) => setCustomerPhone(e.target.value)}
                  className={`w-full ${
                    isPopover ? 'h-8 pl-8 pr-2.5 text-[11.5px]' : 'h-9 pl-8.5 pr-3 text-xs'
                  } text-slate-900 dark:text-white rounded-xl focus:border-slate-400 dark:focus:border-white/30 outline-none tabular-nums transition ${inputSurfaceClass}`}
                  required
                />
              </div>
            </div>

            <div className="flex flex-col justify-end">
              <label
                htmlFor={`${formId}-name`}
                className={`font-semibold ${
                  isPopover ? 'text-[10.5px]' : 'text-[11.5px]'
                } text-slate-700 dark:text-zinc-300 block mb-1`}
              >
                Contact Name (Optional)
              </label>
              <div className="relative">
                <User className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
                <input
                  id={`${formId}-name`}
                  type="text"
                  placeholder="Rahul Sharma"
                  value={customerName}
                  onChange={(e) => setCustomerName(e.target.value)}
                  className={`w-full ${
                    isPopover ? 'h-8 pl-8 pr-2.5 text-[11.5px]' : 'h-9 pl-8.5 pr-3 text-xs'
                  } text-slate-900 dark:text-white rounded-xl focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
                />
              </div>
            </div>
          </div>
        )}

        <div>
          <label
            htmlFor={`${formId}-template`}
            className={`font-semibold ${
              isPopover ? 'text-[10.5px]' : 'text-[11.5px]'
            } text-slate-700 dark:text-zinc-300 block mb-1`}
          >
            Approved Meta Template
          </label>
          <SalonSelect
            id={`${formId}-template`}
            hoverHighlightTone="default"
            value={selectedTemplateName}
            onValueChange={(next) => setSelectedTemplateName(next)}
            onOpenChange={onSelectOpenChange}
            menuZIndex={isPopover ? 295 : undefined}
            disabled={scopedTemplates.length === 0}
            aria-label="Approved Meta Template"
            className={`w-full ${
              isPopover ? 'h-8 px-2.5 text-[11.5px]' : 'h-9 px-3 text-xs'
            } rounded-xl text-slate-900 dark:text-white ${inputSurfaceClass}`}
          >
            {scopedTemplates.length === 0 ? (
              <option value="">
                {resolvedChannel?.wabaId
                  ? `No templates synced for WABA ${resolvedChannel.wabaId}`
                  : 'No approved templates found'}
              </option>
            ) : (
              scopedTemplates.map((tpl) => (
                <option key={tpl._id} value={tpl.name}>
                  {tpl.displayName || tpl.name} ({tpl.category} · {tpl.language})
                </option>
              ))
            )}
          </SalonSelect>
        </div>

        {isPopover && tenantChannels.length > 1 && (
          <div>
            <label
              htmlFor={`${formId}-channel-pop`}
              className="font-semibold text-[10.5px] text-slate-700 dark:text-zinc-300 block mb-1"
            >
              Sending Line / WABA
            </label>
            <SalonSelect
              id={`${formId}-channel-pop`}
              hoverHighlightTone="default"
              value={selectedChannelId}
              onValueChange={setSelectedChannelId}
              menuZIndex={295}
              aria-label="Sending Channel"
              className={`w-full h-8 px-2.5 text-[11.5px] rounded-xl text-slate-900 dark:text-white ${inputSurfaceClass}`}
            >
              <option value="">
                Auto ({resolvedChannel?.label || 'Default Line'})
              </option>
              {tenantChannels.map((ch) => (
                <option key={ch.channelId} value={ch.channelId}>
                  {ch.label || ch.displayPhoneNumber} ({ch.displayPhoneNumber}
                  {ch.wabaId ? ` · WABA ${ch.wabaId}` : ''})
                </option>
              ))}
            </SalonSelect>
          </div>
        )}

        {/* Optional Channel / WABA + Force Template */}
        {!isPopover && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 items-center">
            {tenantChannels.length > 0 && (
              <div>
                <label
                  htmlFor={`${formId}-channel`}
                  className="font-semibold text-[11.5px] text-slate-700 dark:text-zinc-300 block mb-1"
                >
                  Sending Channel / WABA
                </label>
                <SalonSelect
                  id={`${formId}-channel`}
                  hoverHighlightTone="default"
                  value={selectedChannelId}
                  onValueChange={setSelectedChannelId}
                  aria-label="Sending Channel"
                  className={`w-full h-9 px-3 text-xs rounded-xl text-slate-900 dark:text-white ${inputSurfaceClass}`}
                >
                  <option value="">Default / Auto-Route</option>
                  {tenantChannels.map((ch) => (
                    <option key={ch.channelId} value={ch.channelId}>
                      {ch.label || ch.displayPhoneNumber} ({ch.displayPhoneNumber})
                    </option>
                  ))}
                </SalonSelect>
              </div>
            )}

            <label className="flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-slate-200/80 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] cursor-pointer mt-auto">
              <span className="text-[11.5px] font-medium text-slate-700 dark:text-zinc-200">
                Force Meta Template
              </span>
              <input
                type="checkbox"
                checked={forceTemplate}
                onChange={(e) => setForceTemplate(e.target.checked)}
                className="accent-teal-700 dark:accent-teal-500 cursor-pointer"
              />
            </label>
          </div>
        )}

        {/* Optional Header Media URL when selected template uses IMAGE / VIDEO / DOCUMENT header */}
        {needsMediaHeader && (
          <div>
            <label
              htmlFor={`${formId}-media-url`}
              className={`font-semibold ${
                isPopover ? 'text-[10.5px]' : 'text-[11.5px]'
              } text-slate-700 dark:text-zinc-300 block mb-1`}
            >
              Header Media URL ({headerFormat}, Optional)
            </label>
            <div className="relative">
              <ImageIcon className="w-3.5 h-3.5 absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 pointer-events-none" />
              <input
                id={`${formId}-media-url`}
                type="text"
                value={mediaUrl}
                onChange={(e) => setMediaUrl(e.target.value)}
                placeholder={
                  headerFormat === 'DOCUMENT'
                    ? 'https://example.com/receipt.pdf'
                    : headerFormat === 'VIDEO'
                    ? 'https://example.com/clip.mp4'
                    : 'https://example.com/header-image.jpg'
                }
                className={`w-full ${
                  isPopover ? 'h-8 pl-8 pr-2.5 text-[11.5px]' : 'h-9 pl-8.5 pr-3 text-xs'
                } text-slate-900 dark:text-white rounded-xl focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
              />
            </div>
          </div>
        )}

        {/* Dynamic Variable Inputs (Header + Body + Button Params) */}
        {selectedTemplate && varSummary.unifiedCount > 0 && (
          <div
            className={`${
              isPopover ? 'space-y-1.5 p-2.5 rounded-xl' : 'space-y-2.5 p-3 rounded-2xl'
            } border border-slate-200/80 dark:border-white/10 ${
              isCompactGlass ? 'bg-white/60 dark:bg-white/[0.04]' : 'salon-tahoe-inset-well'
            }`}
          >
            <div className="flex items-center gap-1.5 font-semibold text-[11px] text-slate-800 dark:text-zinc-200 tabular-nums">
              <Sparkles className="w-3 h-3 text-[#008069] dark:text-emerald-400 shrink-0" />
              <span>Variables ({varSummary.unifiedCount})</span>
            </div>
            <div
              className={`grid ${
                isPopover ? 'grid-cols-2 gap-2' : 'grid-cols-1 sm:grid-cols-2 gap-2.5'
              } items-end`}
            >
              {varSummary.headerVarIndices.map((hIdx) => (
                <div key={`hdr-${hIdx}`} className="flex flex-col justify-end">
                  <label
                    htmlFor={`${formId}-hdr-${hIdx}`}
                    className="font-medium text-[10.5px] text-slate-600 dark:text-zinc-400 block mb-0.5 tabular-nums"
                  >
                    Header {'{{' + hIdx + '}}'}
                  </label>
                  <input
                    id={`${formId}-hdr-${hIdx}`}
                    type="text"
                    required
                    placeholder={`Header {{${hIdx}}}`}
                    value={headerVarValues[String(hIdx)] || ''}
                    onChange={(e) =>
                      setHeaderVarValues((prev) => ({
                        ...prev,
                        [String(hIdx)]: e.target.value,
                      }))
                    }
                    className={`w-full ${
                      isPopover
                        ? 'h-7 px-2 text-[11.5px] rounded-lg'
                        : 'h-8 px-2.5 text-xs rounded-xl'
                    } text-slate-900 dark:text-white focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
                  />
                </div>
              ))}

              {varSummary.bodyIndices.map((paramNum) => (
                <div key={`body-${paramNum}`} className="flex flex-col justify-end">
                  <label
                    htmlFor={`${formId}-var-${paramNum}`}
                    className="font-medium text-[10.5px] text-slate-600 dark:text-zinc-400 block mb-0.5 tabular-nums"
                  >
                    {'{{' + paramNum + '}}'}
                  </label>
                  <input
                    id={`${formId}-var-${paramNum}`}
                    type="text"
                    required
                    placeholder={`Value {{${paramNum}}}`}
                    value={variables[String(paramNum)] || ''}
                    onChange={(e) => handleVariableChange(paramNum, e.target.value)}
                    className={`w-full ${
                      isPopover
                        ? 'h-7 px-2 text-[11.5px] rounded-lg'
                        : 'h-8 px-2.5 text-xs rounded-xl'
                    } text-slate-900 dark:text-white focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
                  />
                </div>
              ))}

              {varSummary.dynamicButtons.map((db) => (
                <div key={`btn-${db.index}`} className="flex flex-col justify-end">
                  <label
                    htmlFor={`${formId}-btn-${db.index}`}
                    className="font-medium text-[10.5px] text-slate-600 dark:text-zinc-400 block mb-0.5 truncate"
                  >
                    {db.subType === 'copy_code'
                      ? `Copy Code (${db.label})`
                      : `URL Param (${db.label})`}
                  </label>
                  <input
                    id={`${formId}-btn-${db.index}`}
                    type="text"
                    required
                    placeholder={db.defaultExample || 'Value'}
                    value={buttonParamValues[db.index] || ''}
                    onChange={(e) =>
                      setButtonParamValues((prev) => ({
                        ...prev,
                        [db.index]: e.target.value,
                      }))
                    }
                    className={`w-full ${
                      isPopover
                        ? 'h-7 px-2 text-[11.5px] rounded-lg'
                        : 'h-8 px-2.5 text-xs rounded-xl'
                    } text-slate-900 dark:text-white focus:border-slate-400 dark:focus:border-white/30 outline-none transition ${inputSurfaceClass}`}
                  />
                </div>
              ))}
            </div>
          </div>
        )}

        {/* WhatsApp Message Preview */}
        <div>
          <span
            className={`font-semibold ${
              isPopover ? 'text-[10.5px] mb-1' : 'text-[11.5px] mb-1.5'
            } text-slate-700 dark:text-zinc-300 block`}
          >
            {isPopover ? 'Preview' : 'Live Dispatch Preview'}
          </span>
          {isPopover ? (
            <div className="rounded-xl p-2.5 bg-[#efeae2]/85 dark:bg-[#0b141a]/80 border border-slate-200/80 dark:border-white/10 space-y-1.5">
              <div className="rounded-xl rounded-tr-[3px] px-2.5 py-2 bg-[#d9fdd3] dark:bg-[#005c4b] text-slate-900 dark:text-zinc-100 shadow-2xs space-y-1">
                {previewHeader && (
                  <div className="text-[11px] font-semibold text-emerald-900 dark:text-emerald-200">
                    {previewHeader}
                  </div>
                )}
                <p className="text-[11.5px] leading-snug whitespace-pre-wrap break-words">
                  {getPreviewBodyText()}
                </p>
                <div className="flex items-center justify-between gap-2 pt-0.5">
                  {previewFooter ? (
                    <span className="text-[10px] text-slate-600/85 dark:text-zinc-300/75 truncate">
                      {previewFooter}
                    </span>
                  ) : (
                    <span />
                  )}
                  <span className="inline-flex items-center gap-0.5 text-[9.5px] text-slate-600/85 dark:text-zinc-300/75 tabular-nums shrink-0">
                    <span>Now</span>
                    <CheckCheck className="w-3 h-3 text-[#53bdeb]" />
                  </span>
                </div>
              </div>
              {previewButtons.length > 0 && (
                <div className="flex flex-wrap gap-1">
                  {previewButtons.slice(0, 3).map((btn, idx) => (
                    <div
                      key={`${btn.text}-${idx}`}
                      className="flex-1 min-w-[90px] h-6 px-2 rounded-lg bg-white/85 dark:bg-white/[0.08] border border-black/[0.06] dark:border-white/10 text-[10.5px] font-medium text-[#008069] dark:text-emerald-300 flex items-center justify-center truncate"
                    >
                      {btn.text}
                    </div>
                  ))}
                </div>
              )}
            </div>
          ) : (
            <WhatsAppThreadPreview
              compact
              showComposerPreview={false}
              businessName={tenant?.name || 'Tharo Business'}
              subtitle={customerPhone.trim() || 'Meta 24-Hour Approved Template'}
              headerFormat={headerFormat}
              headerText={previewHeader}
              mediaHeaderUrl={isPreviewableHttpUrl(mediaUrl) ? mediaUrl.trim() : undefined}
              bodyContent={getPreviewBodyText()}
              footerText={previewFooter}
              buttons={previewButtons}
              dateLabel="Approved Template"
            />
          )}
        </div>
      </form>

      {/* Footer */}
      <div
        className={`${
          isPopover
            ? 'px-3.5 py-2.5 border-t border-slate-200/70 dark:border-white/10 bg-transparent'
            : 'px-5 py-3 bg-slate-50/75 dark:bg-white/[0.03] border-t border-slate-200/75 dark:border-white/10'
        } flex items-center justify-between gap-2 shrink-0`}
      >
        <div
          className={`${
            isPopover ? 'text-[11px]' : 'text-[11.5px]'
          } text-slate-500 dark:text-zinc-400 flex items-center gap-1 tabular-nums`}
        >
          <IndianRupee className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <span>
            Fee:{' '}
            <strong className="text-slate-800 dark:text-zinc-100 font-semibold">
              {estimatedFee}
            </strong>
          </span>
        </div>

        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className={`${
              isPopover ? 'h-7 px-2.5 text-[11.5px] rounded-lg' : 'h-8 px-3 text-xs rounded-xl'
            } border border-slate-200/85 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] font-medium text-slate-700 dark:text-zinc-200 hover:bg-white dark:hover:bg-white/[0.1] transition cursor-pointer disabled:opacity-50`}
          >
            Cancel
          </button>
          <button
            type="submit"
            form={formId}
            disabled={isSubmitting || !selectedTemplate}
            className={`${
              isPopover ? 'h-7 px-3 text-[11.5px] rounded-lg' : 'h-8 px-3.5 text-xs rounded-xl'
            } flex items-center gap-1.5 font-semibold text-white bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 shadow-2xs transition disabled:opacity-50 cursor-pointer`}
          >
            {isSubmitting ? (
              <RotateCw
                className={`${isPopover ? 'w-3 h-3' : 'w-3.5 h-3.5'} animate-spin shrink-0`}
              />
            ) : (
              <Send className={`${isPopover ? 'w-3 h-3' : 'w-3.5 h-3.5'} shrink-0`} />
            )}
            <span>{isSubmitting ? 'Dispatching' : 'Send Template'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};

export const DispatchTemplateModal: React.FC<DispatchTemplateModalProps> = (props) => {
  const {
    isOpen = true,
    onClose,
    activeCustomer,
    defaultTemplate,
    initialTemplateName,
    presentation = 'sheet',
    workspaceId = 'templates-workspace',
  } = props;

  if (presentation === 'inspector') {
    const activeKey = defaultTemplate?.name || initialTemplateName || 'none';
    return (
      <SalonSplitInspector
        isOpen={isOpen}
        panelKey={`dispatch-${activeKey}-${activeCustomer?._id || 'custom'}`}
        onClose={onClose}
        ariaLabel="Dispatch WhatsApp Template"
        surface="slate"
        size="wide"
        heightClassName="h-full max-h-full"
        workspaceId={workspaceId}
      >
        <DispatchTemplateForm {...props} variant="drawer" />
      </SalonSplitInspector>
    );
  }

  if (!isOpen) return null;

  return (
    <MotionConfig reducedMotion="user">
      <div
        className="fixed inset-0 z-50 flex items-center justify-center p-3 sm:p-5 bg-black/[0.08] dark:bg-black/[0.24] select-none"
        onClick={(e) => {
          if (e.target === e.currentTarget) onClose();
        }}
      >
        <motion.div
          role="dialog"
          aria-modal="true"
          aria-labelledby="dispatch-template-title"
          initial={{ opacity: 0, scale: 0.985, y: 6 }}
          animate={{ opacity: 1, scale: 1, y: 0 }}
          exit={{ opacity: 0, scale: 0.985, y: 6 }}
          transition={{ duration: 0.16, ease: [0.22, 1, 0.36, 1] }}
          className="relative w-full max-w-[620px] max-h-[calc(100dvh-2rem)] flex flex-col rounded-[24px] salon-liquid-glass overflow-hidden"
        >
          <DispatchTemplateForm {...props} variant="modal" />
        </motion.div>
      </div>
    </MotionConfig>
  );
};
