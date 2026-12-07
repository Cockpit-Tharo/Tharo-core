'use client';

import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { MotionConfig } from 'framer-motion';
import { TabType, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  AlertCircle,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  CircleDashed,
  Code2,
  Copy,
  CreditCard,
  Download,
  ExternalLink,
  Eye,
  EyeOff,
  FileSpreadsheet,
  Globe,
  Key,
  Lock,
  MessageSquare,
  PauseCircle,
  Phone,
  PhoneCall,
  QrCode,
  RefreshCw,
  SearchX,
  Send,
  ShoppingBag,
  Sparkles,
  Star,
  Store,
  Target,
  Webhook,
  X,
} from 'lucide-react';
import {
  SalonToolbarBar,
  SalonToolbarIconButton,
  SalonToolbarSearch,
} from '@/components/salon/shared/SalonToolbarPrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSplitInspector } from '@/components/salon/shared/SalonSplitInspector';
import {
  SalonValidationError,
  SalonValidationPopover,
  validateSalonFormContainer,
} from '@/components/salon/shared/SalonValidationPopover';
import { SalonNoticeToast } from '@/components/salon/shared/SalonConfirmPopover';
import { TahoeSwitchRow } from '@/components/shared/TahoeSwitch';
import { TahoeDelegatedTooltips } from '@/components/shared/TahoeHoverPill';

interface ConnectorsViewProps {
  tenant: Tenant | null;
  isDarkMode?: boolean;
  onNavigateTab?: (tab: TabType) => void;
  onRefreshWallet?: () => void;
}

type CategoryFilter = 'all' | 'payments' | 'marketing' | 'voice' | 'ecosystem';
type ConnectorId =
  | 'cashfree'
  | 'razorpay'
  | 'stripe'
  | 'upi'
  | 'meta'
  | 'telephony'
  | 'google_sheets'
  | 'meta_catalog'
  | 'tally'
  | 'google_calendar'
  | 'google_reviews'
  | 'zapier_pabbly'
  | 'web_widget'
  | 'shopify'
  | 'woocommerce';
type ConnectorStatusTone = 'connected' | 'disabled' | 'not_configured' | 'unavailable';
type InspectorPanelKey =
  | 'config-cashfree'
  | 'config-razorpay'
  | 'config-stripe'
  | 'config-upi'
  | 'config-meta'
  | 'config-telephony'
  | 'test-cashfree'
  | 'test-razorpay'
  | 'test-stripe'
  | 'test-upi'
  | 'test-meta'
  | 'test-telephony'
  | 'config-google-sheets'
  | 'test-google-sheets'
  | 'config-meta-catalog'
  | 'config-tally'
  | 'test-tally'
  | 'config-google-calendar'
  | 'config-google-reviews'
  | 'config-zapier-pabbly'
  | 'config-web-widget'
  | 'config-shopify'
  | 'config-woocommerce';

interface EcosystemConnectorsState {
  googleSheets: {
    enabled: boolean;
    spreadsheetId: string;
    sheetName: string;
    serviceAccountEmail: string;
    webhookUrl: string;
    hasCredentials: boolean;
    lastSyncedAt?: string | null;
  };
  metaCatalog: {
    enabled: boolean;
    catalogId: string;
    itemCount: number;
    lastSyncedAt?: string | null;
  };
  tally: {
    enabled: boolean;
    companyName: string;
    gstin: string;
  };
  googleCalendar: {
    enabled: boolean;
    calendarId: string;
  };
  googleReviews: {
    enabled: boolean;
    placeId: string;
    reviewUrl: string;
  };
  zapierPabbly: {
    enabled: boolean;
    inboundHookUrl: string;
  };
  shopify: {
    optInEnabled: boolean;
    shopDomain: string;
    hasToken: boolean;
  };
  woocommerce: {
    optInEnabled: boolean;
    storeUrl: string;
    hasCredentials: boolean;
  };
}

interface CashfreeGatewayStatus {
  enabled: boolean;
  configured?: boolean;
  displayName?: string;
  supportedCurrencies?: string[];
  environment?: 'sandbox' | 'production';
  appId?: string;
  appIdMasked?: string;
  hasSecretKey?: boolean;
  hasWebhookSecret?: boolean;
  whatsappPayConfigName?: string;
}

interface CashfreeTestResult {
  linkId?: string;
  cfLinkId?: string | number;
  shortUrl?: string;
  linkUrl?: string;
  status?: string;
  environment?: string;
  eligibleMethods?: Array<{ entity_value?: string; eligibility?: boolean }>;
  error?: string;
}

interface RazorpayGatewayStatus {
  enabled: boolean;
  configured?: boolean;
  displayName?: string;
  supportedCurrencies?: string[];
  keyId?: string;
  keyIdMasked?: string;
  hasSecretKey?: boolean;
  hasKeySecret?: boolean;
  hasWebhookSecret?: boolean;
}

interface StripeGatewayStatus {
  enabled: boolean;
  configured?: boolean;
  displayName?: string;
  supportedCurrencies?: string[];
  publishableKey?: string;
  publishableKeyMasked?: string;
  hasSecretKey?: boolean;
  hasWebhookSecret?: boolean;
}

interface UpiDirectGatewayStatus {
  enabled: boolean;
  configured?: boolean;
  displayName?: string;
  supportedCurrencies?: string[];
  vpa?: string;
  payeeName?: string;
}

interface GatewaysState {
  cashfree?: CashfreeGatewayStatus;
  razorpay?: RazorpayGatewayStatus;
  stripe?: StripeGatewayStatus;
  upiDirect?: UpiDirectGatewayStatus;
}

interface GatewaysApiResponse {
  success?: boolean;
  gateways?: GatewaysState;
  error?: string;
}

interface MetaAdsConfigState {
  success?: boolean;
  configured: boolean;
  enabled?: boolean;
  pixelId?: string;
  rawPixelId?: string;
  testEventCode?: string;
  hasAccessToken?: boolean;
  webhookUrl?: string;
  verifyToken?: string;
  error?: string;
}

interface TelephonyConfigState {
  success?: boolean;
  provider?: 'plivo' | 'twilio' | string;
  plivoConfigured?: boolean;
  didActive?: boolean;
  didMonthlyFeeInr?: number;
  didSetupFeeInr?: number;
  didSetupPaid?: boolean;
  kycStatus?: string;
  simForwardingEnabled?: boolean;
  specialSeriesType?: string;
  customQuoteRequired?: boolean;
  twilioConfigured?: boolean;
  twilioAccountSid?: string;
  twilioPhoneNumber?: string;
  plivoAuthId?: string;
  plivoAppId?: string;
  plivoPhoneNumber?: string;
  hasTwilioToken?: boolean;
  hasPlivoToken?: boolean;
  accountSidMasked?: string;
  phoneNumber?: string;
  whatsappVoipEnabled?: boolean;
  callingCredits?: {
    monthlyRemaining?: number;
    topUpBalance?: number;
    didActive?: boolean;
    didMonthlyFeeInr?: number;
    didSetupFeeInr?: number;
    didSetupPaid?: boolean;
    kycStatus?: string;
  };
  error?: string;
}

interface RazorpayTestResult {
  shortUrl?: string;
  status?: string;
  paymentLinkId?: string;
  error?: string;
}

interface StripeTestResult {
  url?: string;
  sessionId?: string;
  status?: string;
  error?: string;
}

interface UpiTestResult {
  intentUrl?: string;
  gpayUrl?: string;
  phonepeUrl?: string;
  paytmUrl?: string;
  qrImageUrl?: string;
  error?: string;
}

interface MetaCapiTestResult {
  success?: boolean;
  eventsReceived?: number;
  eventName?: string;
  matchSource?: string;
  error?: string;
}

interface TelephonyTestResult {
  success?: boolean;
  provider?: string;
  callSid?: string;
  status?: string;
  isOnWhatsApp?: boolean;
  message?: string;
  error?: string;
}

interface NoticeState {
  id: string;
  message: string;
  tone: 'info' | 'success' | 'error';
}

interface ConnectorCardItem {
  id: ConnectorId;
  name: string;
  provider: string;
  category: Exclude<CategoryFilter, 'all'>;
  status: ConnectorStatusTone;
  statusDetail?: string;
  icon: React.ReactNode;
  iconBg: string;
  tagline: string;
  specs: string[];
  testLabel: string;
  configPanelKey: InspectorPanelKey;
  testPanelKey: InspectorPanelKey;
}

const UPI_VPA_REGEX = /^[\w.-]{2,256}@[a-zA-Z]{2,64}$/;
const DEFAULT_BACKEND_ORIGIN = 'https://api.tharo.tech';

const FIELD_INPUT_CLASS =
  'w-full h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/10 bg-white/85 focus:bg-white dark:bg-white/[0.06] dark:focus:bg-white/[0.1] text-xs text-slate-900 dark:text-zinc-100 placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none focus:ring-1 focus:ring-slate-400 dark:focus:ring-white/30 transition';

const FIELD_LABEL_CLASS =
  'block text-[11px] font-semibold text-slate-700 dark:text-zinc-300 mb-1';

const DRAWER_PRIMARY_BTN =
  'h-9 px-3.5 rounded-xl bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 shadow-2xs transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

const DRAWER_SECONDARY_BTN =
  'h-9 px-3 rounded-xl bg-white/80 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer disabled:opacity-50 disabled:cursor-not-allowed';

const COPY_MINI_BTN =
  'h-8 px-2.5 rounded-xl bg-white/85 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1.5 shrink-0 transition cursor-pointer';

const ERROR_BANNER_CLASS =
  'p-2.5 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-amber-800 dark:text-amber-300 flex items-start gap-2 text-xs leading-snug';

const SECRET_TOGGLE_BTN_CLASS =
  'absolute right-1 top-1/2 -translate-y-1/2 w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-900 hover:bg-slate-900/[0.06] dark:text-zinc-400 dark:hover:text-white dark:hover:bg-white/[0.10] transition cursor-pointer';

function getErrorMessage(err: unknown, fallback: string): string {
  if (err instanceof Error && err.message.trim()) return err.message;
  if (typeof err === 'object' && err !== null && 'message' in err) {
    const msg = (err as { message?: unknown }).message;
    if (typeof msg === 'string' && msg.trim()) return msg;
  }
  return fallback;
}

function getBackendOrigin(metaWebhookUrl?: string): string {
  if (metaWebhookUrl) {
    try {
      return new URL(metaWebhookUrl).origin;
    } catch {
      return DEFAULT_BACKEND_ORIGIN;
    }
  }
  return DEFAULT_BACKEND_ORIGIN;
}

const STATUS_META: Record<
  ConnectorStatusTone,
  { label: string; textClass: string; badgeClass: string; icon: React.ReactNode }
> = {
  connected: {
    label: 'Connected',
    textClass: 'text-[#0f766e] dark:text-teal-400',
    badgeClass:
      'bg-teal-50/85 dark:bg-teal-950/35 border-teal-200/70 dark:border-teal-700/40 text-[#0f766e] dark:text-teal-300',
    icon: <CheckCircle2 className="w-3.5 h-3.5 shrink-0 text-[#0f766e] dark:text-teal-400" />,
  },
  disabled: {
    label: 'Disabled',
    textClass: 'text-slate-600 dark:text-zinc-400',
    badgeClass:
      'bg-slate-100/90 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300',
    icon: <PauseCircle className="w-3.5 h-3.5 shrink-0 text-slate-500 dark:text-zinc-400" />,
  },
  not_configured: {
    label: 'Not Configured',
    textClass: 'text-amber-700 dark:text-amber-400',
    badgeClass:
      'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-500/30 text-amber-800 dark:text-amber-300',
    icon: <CircleDashed className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />,
  },
  unavailable: {
    label: 'Status Unavailable',
    textClass: 'text-amber-700 dark:text-amber-400',
    badgeClass:
      'bg-amber-50/80 dark:bg-amber-950/30 border-amber-200/80 dark:border-amber-500/30 text-amber-800 dark:text-amber-300',
    icon: <AlertCircle className="w-3.5 h-3.5 shrink-0 text-amber-600 dark:text-amber-400" />,
  },
};

export const ConnectorsView: React.FC<ConnectorsViewProps> = ({
  tenant,
  onRefreshWallet,
}) => {
  const [activeCategory, setActiveCategory] = useState<CategoryFilter>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [activePanel, setActivePanel] = useState<InspectorPanelKey | null>(null);

  // Honest real-time status state (starts loading, zero fake optimistic defaults)
  const [isLoading, setIsLoading] = useState(true);
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [gatewayStatus, setGatewayStatus] = useState<GatewaysState | null>(null);
  const [metaStatus, setMetaStatus] = useState<MetaAdsConfigState | null>(null);
  const [telephonyStatus, setTelephonyStatus] = useState<TelephonyConfigState | null>(null);
  const [ecosystemStatus, setEcosystemStatus] = useState<EcosystemConnectorsState | null>(null);
  const [showOptInStorefronts, setShowOptInStorefronts] = useState(false);
  const [fetchErrors, setFetchErrors] = useState<{
    gateways: string | null;
    meta: string | null;
    telephony: string | null;
    ecosystem?: string | null;
  }>({
    gateways: null,
    meta: null,
    telephony: null,
    ecosystem: null,
  });

  // Ecosystem Connectors Form & Test state
  const [gsEnabled, setGsEnabled] = useState(true);
  const [gsSpreadsheetId, setGsSpreadsheetId] = useState('');
  const [gsSheetName, setGsSheetName] = useState('Leads');
  const [gsServiceAccountEmail, setGsServiceAccountEmail] = useState('');
  const [gsPrivateKey, setGsPrivateKey] = useState('');
  const [gsWebhookUrl, setGsWebhookUrl] = useState('');
  const [gsTestOp, setGsTestOp] = useState<'append' | 'upsert' | 'lookup'>('append');
  const [gsTestPhone, setGsTestPhone] = useState('+919876543210');
  const [gsTestName, setGsTestName] = useState('Sample Lead');
  const [gsTestLoading, setGsTestLoading] = useState(false);
  const [gsTestResult, setGsTestResult] = useState<string | null>(null);

  const [mcEnabled, setMcEnabled] = useState(true);
  const [mcCatalogId, setMcCatalogId] = useState('');
  const [tallyEnabled, setTallyEnabled] = useState(true);
  const [tallyCompanyName, setTallyCompanyName] = useState('');
  const [tallyGstin, setTallyGstin] = useState('');
  const [tallyExporting, setTallyExporting] = useState(false);
  const [gcalEnabled, setGcalEnabled] = useState(true);
  const [gcalId, setGcalId] = useState('');
  const [grevEnabled, setGrevEnabled] = useState(true);
  const [grevPlaceId, setGrevPlaceId] = useState('');
  const [grevUrl, setGrevUrl] = useState('');
  const [zpEnabled, setZpEnabled] = useState(true);
  const [zpHookUrl, setZpHookUrl] = useState('');

  // Opt-In Storefronts (Disabled by default)
  const [shopifyOptIn, setShopifyOptIn] = useState(false);
  const [shopifyDomain, setShopifyDomain] = useState('');
  const [shopifyToken, setShopifyToken] = useState('');
  const [wooOptIn, setWooOptIn] = useState(false);
  const [wooUrl, setWooUrl] = useState('');
  const [wooCk, setWooCk] = useState('');
  const [wooCs, setWooCs] = useState('');

  // Feedback & validation state
  const [notice, setNotice] = useState<NoticeState | null>(null);
  const [validationError, setValidationError] = useState<SalonValidationError | null>(null);
  const [configSaving, setConfigSaving] = useState(false);
  const [configError, setConfigError] = useState<string | null>(null);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const activeFormRef = useRef<HTMLFormElement | null>(null);

  // Cashfree Configure state
  const [cfEnabled, setCfEnabled] = useState(true);
  const [cfEnvironment, setCfEnvironment] = useState<'sandbox' | 'production'>('sandbox');
  const [cfAppId, setCfAppId] = useState('');
  const [cfSecretKey, setCfSecretKey] = useState('');
  const [cfWebhookSecret, setCfWebhookSecret] = useState('');
  const [cfWaPayConfig, setCfWaPayConfig] = useState('');
  const [showCfSecret, setShowCfSecret] = useState(false);
  const [showCfWebhookSecret, setShowCfWebhookSecret] = useState(false);

  // Razorpay Configure state
  const [rzpEnabled, setRzpEnabled] = useState(true);
  const [rzpConfigKeyId, setRzpConfigKeyId] = useState('');
  const [rzpConfigKeySecret, setRzpConfigKeySecret] = useState('');
  const [rzpConfigWebhookSecret, setRzpConfigWebhookSecret] = useState('');
  const [showRzpSecret, setShowRzpSecret] = useState(false);
  const [showRzpWebhookSecret, setShowRzpWebhookSecret] = useState(false);

  // Stripe Configure state
  const [stripeEnabled, setStripeEnabled] = useState(true);
  const [stripePublishableKey, setStripePublishableKey] = useState('');
  const [stripeSecretKey, setStripeSecretKey] = useState('');
  const [stripeWebhookSecret, setStripeWebhookSecret] = useState('');
  const [showStripeSecret, setShowStripeSecret] = useState(false);
  const [showStripeWebhookSecret, setShowStripeWebhookSecret] = useState(false);

  // UPI Configure state
  const [upiEnabled, setUpiEnabled] = useState(true);
  const [upiVpa, setUpiVpa] = useState('');
  const [upiPayee, setUpiPayee] = useState('');

  // Meta Ads & CAPI Configure state
  const [metaEnabled, setMetaEnabled] = useState(true);
  const [metaPixelId, setMetaPixelId] = useState('');
  const [metaAccessToken, setMetaAccessToken] = useState('');
  const [metaTestCode, setMetaTestCode] = useState('');
  const [showMetaToken, setShowMetaToken] = useState(false);

  // Telephony Configure state (Plivo | Twilio)
  const [telephonyProviderTab, setTelephonyProviderTab] = useState<'plivo' | 'twilio'>('plivo');
  const [plivoAuthId, setPlivoAuthId] = useState('');
  const [plivoAuthToken, setPlivoAuthToken] = useState('');
  const [plivoAppId, setPlivoAppId] = useState('');
  const [plivoPhoneNumber, setPlivoPhoneNumber] = useState('');
  const [simForwardingEnabled, setSimForwardingEnabled] = useState(false);
  const [showPlivoToken, setShowPlivoToken] = useState(false);
  const [twilioSid, setTwilioSid] = useState('');
  const [twilioAuthToken, setTwilioAuthToken] = useState('');
  const [twilioPhoneNum, setTwilioPhoneNum] = useState('');
  const [showTwilioToken, setShowTwilioToken] = useState(false);

  // Cashfree Test state
  const [cfAmount, setCfAmount] = useState('1500');
  const [cfDesc, setCfDesc] = useState('Service Payment');
  const [cfPhone, setCfPhone] = useState('+919876543210');
  const [cfLoading, setCfLoading] = useState(false);
  const [cfResult, setCfResult] = useState<CashfreeTestResult | null>(null);

  // Razorpay Test state
  const [rzpAmount, setRzpAmount] = useState('1500');
  const [rzpDesc, setRzpDesc] = useState('Service Payment');
  const [rzpPhone, setRzpPhone] = useState('+919876543210');
  const [rzpLoading, setRzpLoading] = useState(false);
  const [rzpResult, setRzpResult] = useState<RazorpayTestResult | null>(null);

  // Stripe Test state
  const [stripeAmount, setStripeAmount] = useState('50');
  const [stripeCurrency, setStripeCurrency] = useState('usd');
  const [stripeTitle, setStripeTitle] = useState('Service Payment');
  const [stripeLoading, setStripeLoading] = useState(false);
  const [stripeResult, setStripeResult] = useState<StripeTestResult | null>(null);

  // Direct UPI QR Test state
  const [upiTestVpa, setUpiTestVpa] = useState('');
  const [upiTestPayee, setUpiTestPayee] = useState('');
  const [upiTestAmount, setUpiTestAmount] = useState('500');
  const [upiTestNote, setUpiTestNote] = useState('Service Payment');
  const [upiTestLoading, setUpiTestLoading] = useState(false);
  const [upiTestResult, setUpiTestResult] = useState<UpiTestResult | null>(null);

  // Meta CAPI Test state
  const [capiEvent, setCapiEvent] = useState('QualifiedLead');
  const [capiPhone, setCapiPhone] = useState('+919876543210');
  const [capiLeadId, setCapiLeadId] = useState('');
  const [capiValue, setCapiValue] = useState('3500');
  const [capiLoading, setCapiLoading] = useState(false);
  const [capiResult, setCapiResult] = useState<MetaCapiTestResult | null>(null);

  // Telephony Test state
  const [telephonyPhone, setTelephonyPhone] = useState('+919876543210');
  const [callType, setCallType] = useState<'outbound_cloud' | 'whatsapp_button'>('outbound_cloud');
  const [selectedCallProvider, setSelectedCallProvider] = useState<'plivo' | 'twilio'>('plivo');
  const [telephonyLoading, setTelephonyLoading] = useState(false);
  const [telephonyResult, setTelephonyResult] = useState<TelephonyTestResult | null>(null);

  const showNotice = useCallback(
    (message: string, tone: 'info' | 'success' | 'error' = 'success') => {
      setNotice({ id: `${Date.now()}-${Math.random()}`, message, tone });
    },
    []
  );

  const copyToClipboard = useCallback(
    async (text: string, key: string, label: string = 'Copied to clipboard') => {
      if (!text) return;
      try {
        if (navigator.clipboard?.writeText) {
          await navigator.clipboard.writeText(text);
        } else {
          const textarea = document.createElement('textarea');
          textarea.value = text;
          textarea.style.position = 'fixed';
          textarea.style.opacity = '0';
          document.body.appendChild(textarea);
          textarea.select();
          document.execCommand('copy');
          document.body.removeChild(textarea);
        }
        setCopiedKey(key);
        showNotice(label, 'info');
        window.setTimeout(() => {
          setCopiedKey((prev) => (prev === key ? null : prev));
        }, 2200);
      } catch {
        showNotice('Unable to copy automatically. Select and copy manually.', 'error');
      }
    },
    [showNotice]
  );

  // Honest parallel status fetching via Promise.allSettled
  const fetchStatuses = useCallback(
    async (isManualRefresh = false) => {
      if (isManualRefresh) {
        setIsRefreshing(true);
      }

      const [gwOutcome, metaOutcome, telOutcome, ecoOutcome] = await Promise.allSettled([
        apiClient<GatewaysApiResponse>('/api/payments/gateways'),
        apiClient<MetaAdsConfigState>('/api/meta-ads/config'),
        apiClient<TelephonyConfigState>('/api/telephony/config'),
        apiClient<EcosystemConnectorsState>('/api/connectors/ecosystem'),
      ]);

      let gwErr: string | null = null;
      let metaErr: string | null = null;
      let telErr: string | null = null;
      let ecoErr: string | null = null;

      if (gwOutcome.status === 'fulfilled' && gwOutcome.value?.gateways) {
        setGatewayStatus(gwOutcome.value.gateways);
      } else {
        gwErr =
          gwOutcome.status === 'rejected'
            ? getErrorMessage(gwOutcome.reason, 'Payment gateway status unavailable')
            : 'Payment gateway status unavailable';
      }

      if (metaOutcome.status === 'fulfilled' && metaOutcome.value) {
        setMetaStatus(metaOutcome.value);
      } else {
        metaErr =
          metaOutcome.status === 'rejected'
            ? getErrorMessage(metaOutcome.reason, 'Meta Ads status unavailable')
            : 'Meta Ads status unavailable';
      }

      if (telOutcome.status === 'fulfilled' && telOutcome.value) {
        setTelephonyStatus(telOutcome.value);
      } else {
        telErr =
          telOutcome.status === 'rejected'
            ? getErrorMessage(telOutcome.reason, 'Telephony status unavailable')
            : 'Telephony status unavailable';
      }

      if (ecoOutcome.status === 'fulfilled' && ecoOutcome.value) {
        setEcosystemStatus(ecoOutcome.value);
      } else {
        ecoErr =
          ecoOutcome.status === 'rejected'
            ? getErrorMessage(ecoOutcome.reason, 'Ecosystem connector status unavailable')
            : 'Ecosystem connector status unavailable';
      }

      setFetchErrors({ gateways: gwErr, meta: metaErr, telephony: telErr, ecosystem: ecoErr });
      setIsLoading(false);
      setIsRefreshing(false);

      if (isManualRefresh) {
        if (gwErr || metaErr || telErr) {
          showNotice('Some connector statuses could not be refreshed', 'error');
        } else {
          showNotice('Connector status refreshed', 'success');
        }
      }
    },
    [showNotice]
  );

  useEffect(() => {
    const rafId = window.requestAnimationFrame(() => {
      void fetchStatuses(false);
    });
    return () => window.cancelAnimationFrame(rafId);
  }, [fetchStatuses]);

  const closePanel = useCallback(() => {
    setActivePanel(null);
    setConfigError(null);
    setValidationError(null);
  }, []);

  // Open panel & pre-populate non-secret saved fields while preserving vaulted secrets
  const openPanel = useCallback(
    (panel: InspectorPanelKey) => {
      setConfigError(null);
      setValidationError(null);

      if (panel === 'config-cashfree') {
        const cf = gatewayStatus?.cashfree;
        setCfEnabled(cf?.configured ? Boolean(cf.enabled) : true);
        setCfEnvironment(cf?.environment === 'production' ? 'production' : 'sandbox');
        setCfAppId(cf?.appId || '');
        setCfSecretKey('');
        setCfWebhookSecret('');
        setCfWaPayConfig(cf?.whatsappPayConfigName || '');
        setShowCfSecret(false);
        setShowCfWebhookSecret(false);
      } else if (panel === 'config-razorpay') {
        const rzp = gatewayStatus?.razorpay;
        setRzpEnabled(rzp?.configured ? Boolean(rzp.enabled) : true);
        setRzpConfigKeyId(rzp?.keyId || '');
        setRzpConfigKeySecret('');
        setRzpConfigWebhookSecret('');
        setShowRzpSecret(false);
        setShowRzpWebhookSecret(false);
      } else if (panel === 'config-stripe') {
        const stripe = gatewayStatus?.stripe;
        setStripeEnabled(stripe?.configured ? Boolean(stripe.enabled) : true);
        setStripePublishableKey(stripe?.publishableKey || '');
        setStripeSecretKey('');
        setStripeWebhookSecret('');
        setShowStripeSecret(false);
        setShowStripeWebhookSecret(false);
      } else if (panel === 'config-upi') {
        const upi = gatewayStatus?.upiDirect;
        setUpiEnabled(upi?.configured ? Boolean(upi.enabled) : true);
        setUpiVpa(upi?.vpa || '');
        setUpiPayee(upi?.payeeName || tenant?.name || '');
      } else if (panel === 'config-meta') {
        setMetaEnabled(metaStatus?.configured ? metaStatus.enabled !== false : true);
        setMetaPixelId(metaStatus?.rawPixelId || '');
        setMetaAccessToken('');
        setMetaTestCode(metaStatus?.testEventCode || '');
        setShowMetaToken(false);
      } else if (panel === 'config-telephony') {
        setTelephonyProviderTab(telephonyStatus?.provider === 'twilio' ? 'twilio' : 'plivo');
        setPlivoAuthId(telephonyStatus?.plivoAuthId || '');
        setPlivoAuthToken('');
        setPlivoAppId(telephonyStatus?.plivoAppId || '');
        setPlivoPhoneNumber(telephonyStatus?.plivoPhoneNumber || '');
        setSimForwardingEnabled(Boolean(telephonyStatus?.simForwardingEnabled));
        setShowPlivoToken(false);
        setTwilioSid(telephonyStatus?.twilioAccountSid || '');
        setTwilioAuthToken('');
        setTwilioPhoneNum(telephonyStatus?.twilioPhoneNumber || '');
        setShowTwilioToken(false);
      } else if (panel === 'test-cashfree') {
        setCfResult(null);
      } else if (panel === 'test-razorpay') {
        setRzpResult(null);
      } else if (panel === 'test-stripe') {
        setStripeResult(null);
      } else if (panel === 'test-upi') {
        setUpiTestVpa(gatewayStatus?.upiDirect?.vpa || '');
        setUpiTestPayee(gatewayStatus?.upiDirect?.payeeName || tenant?.name || '');
        setUpiTestResult(null);
      } else if (panel === 'test-meta') {
        setCapiResult(null);
      } else if (panel === 'test-telephony') {
        setTelephonyResult(null);
        setCallType('outbound_cloud');
        setSelectedCallProvider(
          telephonyStatus?.plivoConfigured
            ? 'plivo'
            : telephonyStatus?.twilioConfigured
            ? 'twilio'
            : telephonyStatus?.provider === 'twilio'
            ? 'twilio'
            : 'plivo'
        );
      } else if (panel === 'config-google-sheets') {
        const gs = ecosystemStatus?.googleSheets;
        setGsEnabled(gs?.hasCredentials || gs?.webhookUrl ? Boolean(gs?.enabled) : true);
        setGsSpreadsheetId(gs?.spreadsheetId || '');
        setGsSheetName(gs?.sheetName || 'Leads');
        setGsServiceAccountEmail(gs?.serviceAccountEmail || '');
        setGsPrivateKey('');
        setGsWebhookUrl(gs?.webhookUrl || '');
      } else if (panel === 'test-google-sheets') {
        setGsTestResult(null);
      } else if (panel === 'config-meta-catalog') {
        setMcEnabled(Boolean(ecosystemStatus?.metaCatalog?.enabled));
        setMcCatalogId(ecosystemStatus?.metaCatalog?.catalogId || '');
      } else if (panel === 'config-tally') {
        setTallyEnabled(Boolean(ecosystemStatus?.tally?.enabled));
        setTallyCompanyName(ecosystemStatus?.tally?.companyName || tenant?.name || '');
        setTallyGstin(ecosystemStatus?.tally?.gstin || '');
      } else if (panel === 'config-google-calendar') {
        setGcalEnabled(Boolean(ecosystemStatus?.googleCalendar?.enabled));
        setGcalId(ecosystemStatus?.googleCalendar?.calendarId || '');
      } else if (panel === 'config-google-reviews') {
        setGrevEnabled(Boolean(ecosystemStatus?.googleReviews?.enabled));
        setGrevPlaceId(ecosystemStatus?.googleReviews?.placeId || '');
        setGrevUrl(ecosystemStatus?.googleReviews?.reviewUrl || '');
      } else if (panel === 'config-zapier-pabbly') {
        setZpEnabled(Boolean(ecosystemStatus?.zapierPabbly?.enabled));
        setZpHookUrl(ecosystemStatus?.zapierPabbly?.inboundHookUrl || '');
      } else if (panel === 'config-shopify') {
        setShopifyOptIn(Boolean(ecosystemStatus?.shopify?.optInEnabled));
        setShopifyDomain(ecosystemStatus?.shopify?.shopDomain || '');
        setShopifyToken('');
      } else if (panel === 'config-woocommerce') {
        setWooOptIn(Boolean(ecosystemStatus?.woocommerce?.optInEnabled));
        setWooUrl(ecosystemStatus?.woocommerce?.storeUrl || '');
        setWooCk('');
        setWooCs('');
      }

      setActivePanel(panel);
    },
    [ecosystemStatus, gatewayStatus, metaStatus, telephonyStatus, tenant?.name]
  );

  const handleSaveEcosystemConfig = async (
    e: React.FormEvent<HTMLFormElement>,
    endpoint: string,
    payload: Record<string, unknown>,
    successMsg: string
  ) => {
    e.preventDefault();
    setConfigSaving(true);
    setConfigError(null);
    try {
      await apiClient(endpoint, { method: 'PUT', body: JSON.stringify(payload) });
      await fetchStatuses(false);
      showNotice(successMsg, 'success');
    } catch (err) {
      setConfigError(getErrorMessage(err, 'Failed to save connector configuration'));
    } finally {
      setConfigSaving(false);
    }
  };

  const handleTestGoogleSheets = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    setGsTestLoading(true);
    setGsTestResult(null);
    try {
      const res = await apiClient<{ ok: boolean; operation: string; sheetName: string }>('/api/connectors/ecosystem/google-sheets/test', {
        method: 'POST',
        body: JSON.stringify({
          operation: gsTestOp,
          row: { phone: gsTestPhone, name: gsTestName, source: 'Connectors Hub Test' },
        }),
      });
      setGsTestResult(`Synced (${res.operation}) into tab "${res.sheetName}"`);
      showNotice('Google Sheets test row verified', 'success');
    } catch (err) {
      setGsTestResult(getErrorMessage(err, 'Google Sheets test failed'));
    } finally {
      setGsTestLoading(false);
    }
  };

  const handleDownloadTallyXml = async () => {
    setTallyExporting(true);
    try {
      const token = typeof window !== 'undefined' ? window.localStorage.getItem('token') : null;
      const apiBase = process.env.NEXT_PUBLIC_API_URL || '';
      const resp = await fetch(`${apiBase}/api/connectors/ecosystem/tally/export`, {
        headers: token ? { Authorization: `Bearer ${token}` } : {},
      });
      if (!resp.ok) throw new Error('Tally export failed');
      const blob = await resp.blob();
      const url = URL.createObjectURL(blob);
      const a = document.createElement('a');
      a.href = url;
      a.download = `tally-gst-${tenant?.slug || 'workspace'}.xml`;
      document.body.appendChild(a);
      a.click();
      a.remove();
      URL.revokeObjectURL(url);
      showNotice('TallyPrime XML downloaded', 'success');
    } catch (err) {
      showNotice(getErrorMessage(err, 'Unable to download Tally XML'), 'error');
    } finally {
      setTallyExporting(false);
    }
  };

  const validateForm = useCallback(
    (
      formEl: HTMLFormElement | null,
      customCheck?: (form: HTMLFormElement) => SalonValidationError | null
    ): boolean => {
      if (!formEl) return true;
      const baseErr = validateSalonFormContainer(formEl);
      const err = baseErr || (customCheck ? customCheck(formEl) : null);
      if (err) {
        setValidationError(err);
        err.anchorEl?.focus();
        err.anchorEl?.scrollIntoView({ block: 'nearest', behavior: 'smooth' });
        return false;
      }
      setValidationError(null);
      return true;
    },
    []
  );

  // ── SAVE HANDLERS (explicit Save/Close, zero auto-close timers, live status re-fetch) ──

  const handleSaveCashfreeConfig = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const hasVaultedSecret = Boolean(gatewayStatus?.cashfree?.hasSecretKey);

    const isValid = validateForm(e.currentTarget, (form) => {
      if (!cfEnabled) return null;
      if (!cfAppId.trim()) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="cfAppId"]'),
          fieldLabel: 'Cashfree App ID',
          message: 'Enter Cashfree App ID',
        };
      }
      if (!cfSecretKey.trim() && !hasVaultedSecret) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="cfSecretKey"]'),
          fieldLabel: 'Cashfree Secret Key',
          message: 'Enter Cashfree Secret Key',
        };
      }
      return null;
    });
    if (!isValid) return;

    setConfigSaving(true);
    setConfigError(null);
    try {
      await apiClient('/api/payments/gateways/config', {
        method: 'PUT',
        body: JSON.stringify({
          gateway: 'cashfree',
          config: {
            enabled: cfEnabled,
            environment: cfEnvironment,
            appId: cfAppId.trim(),
            secretKey: cfSecretKey.trim(),
            webhookSecret: cfWebhookSecret.trim(),
            whatsappPayConfigName: cfWaPayConfig.trim(),
          },
        }),
      });
      setCfSecretKey('');
      setCfWebhookSecret('');
      await fetchStatuses(false);
      showNotice(
        cfEnabled ? 'Cashfree Payments configuration saved' : 'Cashfree Payments paused',
        'success'
      );
    } catch (err: unknown) {
      setConfigError(getErrorMessage(err, 'Failed to save Cashfree configuration'));
    } finally {
      setConfigSaving(false);
    }
  };

  const handleSaveRazorpayConfig = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const hasVaultedSecret = Boolean(
      gatewayStatus?.razorpay?.hasKeySecret || gatewayStatus?.razorpay?.hasSecretKey
    );

    const isValid = validateForm(e.currentTarget, (form) => {
      if (!rzpEnabled) return null;
      if (!rzpConfigKeyId.trim()) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="rzpKeyId"]'),
          fieldLabel: 'Razorpay Key ID',
          message: 'Enter Razorpay Key ID',
        };
      }
      if (!rzpConfigKeySecret.trim() && !hasVaultedSecret) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="rzpKeySecret"]'),
          fieldLabel: 'Razorpay Key Secret',
          message: 'Enter Razorpay Key Secret',
        };
      }
      return null;
    });
    if (!isValid) return;

    setConfigSaving(true);
    setConfigError(null);
    try {
      await apiClient('/api/payments/gateways/config', {
        method: 'PUT',
        body: JSON.stringify({
          gateway: 'razorpay',
          config: {
            enabled: rzpEnabled,
            keyId: rzpConfigKeyId.trim(),
            keySecret: rzpConfigKeySecret.trim(),
            webhookSecret: rzpConfigWebhookSecret.trim(),
          },
        }),
      });
      setRzpConfigKeySecret('');
      setRzpConfigWebhookSecret('');
      await fetchStatuses(false);
      showNotice(
        rzpEnabled ? 'Razorpay configuration saved' : 'Razorpay gateway disabled',
        'success'
      );
    } catch (err: unknown) {
      setConfigError(getErrorMessage(err, 'Failed to save Razorpay configuration'));
    } finally {
      setConfigSaving(false);
    }
  };

  const handleSaveStripeConfig = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const hasVaultedSecret = Boolean(gatewayStatus?.stripe?.hasSecretKey);

    const isValid = validateForm(e.currentTarget, (form) => {
      if (!stripeEnabled) return null;
      if (!stripePublishableKey.trim()) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="stripePublishableKey"]'),
          fieldLabel: 'Stripe Publishable Key',
          message: 'Enter Stripe Publishable Key',
        };
      }
      if (!stripeSecretKey.trim() && !hasVaultedSecret) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="stripeSecretKey"]'),
          fieldLabel: 'Stripe Secret Key',
          message: 'Enter Stripe Secret Key',
        };
      }
      return null;
    });
    if (!isValid) return;

    setConfigSaving(true);
    setConfigError(null);
    try {
      await apiClient('/api/payments/gateways/config', {
        method: 'PUT',
        body: JSON.stringify({
          gateway: 'stripe',
          config: {
            enabled: stripeEnabled,
            publishableKey: stripePublishableKey.trim(),
            secretKey: stripeSecretKey.trim(),
            webhookSecret: stripeWebhookSecret.trim(),
          },
        }),
      });
      setStripeSecretKey('');
      setStripeWebhookSecret('');
      await fetchStatuses(false);
      showNotice(
        stripeEnabled ? 'Stripe configuration saved' : 'Stripe gateway disabled',
        'success'
      );
    } catch (err: unknown) {
      setConfigError(getErrorMessage(err, 'Failed to save Stripe configuration'));
    } finally {
      setConfigSaving(false);
    }
  };

  const handleSaveUpiConfig = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const isValid = validateForm(e.currentTarget, (form) => {
      if (!upiEnabled) return null;
      const trimmedVpa = upiVpa.trim();
      if (!trimmedVpa) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="upiVpa"]'),
          fieldLabel: 'Merchant UPI VPA',
          message: 'Enter Merchant UPI VPA',
        };
      }
      if (!UPI_VPA_REGEX.test(trimmedVpa)) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="upiVpa"]'),
          fieldLabel: 'Merchant UPI VPA',
          message: 'Use a valid VPA like merchant@upi',
        };
      }
      if (!upiPayee.trim()) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="upiPayee"]'),
          fieldLabel: 'Payee Display Name',
          message: 'Enter Payee Display Name',
        };
      }
      return null;
    });
    if (!isValid) return;

    setConfigSaving(true);
    setConfigError(null);
    try {
      await apiClient('/api/payments/gateways/config', {
        method: 'PUT',
        body: JSON.stringify({
          gateway: 'upiDirect',
          config: {
            enabled: upiEnabled,
            vpa: upiVpa.trim(),
            payeeName: upiPayee.trim(),
          },
        }),
      });
      await fetchStatuses(false);
      showNotice(
        upiEnabled ? 'Direct UPI configuration saved' : 'Direct UPI gateway disabled',
        'success'
      );
    } catch (err: unknown) {
      setConfigError(getErrorMessage(err, 'Failed to save UPI configuration'));
    } finally {
      setConfigSaving(false);
    }
  };

  const handleSaveMetaCapiConfig = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const hasVaultedToken = Boolean(metaStatus?.hasAccessToken);
    const hasExistingPixel = Boolean(metaStatus?.configured || metaStatus?.rawPixelId);

    const isValid = validateForm(e.currentTarget, (form) => {
      if (!metaEnabled) return null;
      if (!metaPixelId.trim() && !hasExistingPixel) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="metaPixelId"]'),
          fieldLabel: 'Meta Pixel ID',
          message: 'Enter Meta Pixel ID',
        };
      }
      if (!metaAccessToken.trim() && !hasVaultedToken) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="metaAccessToken"]'),
          fieldLabel: 'Conversions API Access Token',
          message: 'Enter Conversions API Access Token',
        };
      }
      return null;
    });
    if (!isValid) return;

    setConfigSaving(true);
    setConfigError(null);
    try {
      await apiClient('/api/meta-ads/config', {
        method: 'PUT',
        body: JSON.stringify({
          enabled: metaEnabled,
          pixelId: metaPixelId.trim() || undefined,
          accessToken: metaAccessToken.trim(),
          testEventCode: metaTestCode.trim(),
        }),
      });
      setMetaAccessToken('');
      await fetchStatuses(false);
      showNotice(
        metaEnabled ? 'Meta Ads & CAPI configuration saved' : 'Meta Ads & CAPI disabled',
        'success'
      );
    } catch (err: unknown) {
      setConfigError(getErrorMessage(err, 'Failed to save Meta CAPI configuration'));
    } finally {
      setConfigSaving(false);
    }
  };

  const handleSaveTelephonyConfig = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const isValid = validateForm(e.currentTarget, (form) => {
      if (telephonyProviderTab === 'plivo') {
        const hasVaultedPlivoToken = Boolean(telephonyStatus?.hasPlivoToken);
        const isManagedLine = Boolean(telephonyStatus?.didActive || telephonyStatus?.plivoConfigured);
        if (!plivoAuthId.trim() && !isManagedLine) {
          return {
            anchorEl: form.querySelector<HTMLElement>('[name="plivoAuthId"]'),
            fieldLabel: 'Plivo Auth ID',
            message: 'Enter Plivo Auth ID',
          };
        }
        if (!plivoAuthToken.trim() && !hasVaultedPlivoToken && !isManagedLine) {
          return {
            anchorEl: form.querySelector<HTMLElement>('[name="plivoAuthToken"]'),
            fieldLabel: 'Plivo Auth Token',
            message: 'Enter Plivo Auth Token',
          };
        }
        if (!plivoPhoneNumber.trim() && !isManagedLine) {
          return {
            anchorEl: form.querySelector<HTMLElement>('[name="plivoPhoneNumber"]'),
            fieldLabel: 'Plivo Caller ID',
            message: 'Enter Plivo Caller ID',
          };
        }
        return null;
      }

      const hasVaultedTwilioToken = Boolean(telephonyStatus?.hasTwilioToken);
      if (!twilioSid.trim()) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="twilioAccountSid"]'),
          fieldLabel: 'Twilio Account SID',
          message: 'Enter Twilio Account SID',
        };
      }
      if (!twilioAuthToken.trim() && !hasVaultedTwilioToken) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="twilioAuthToken"]'),
          fieldLabel: 'Twilio Auth Token',
          message: 'Enter Twilio Auth Token',
        };
      }
      if (!twilioPhoneNum.trim()) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="twilioPhoneNumber"]'),
          fieldLabel: 'Twilio Caller ID',
          message: 'Enter Twilio Caller ID',
        };
      }
      return null;
    });
    if (!isValid) return;

    setConfigSaving(true);
    setConfigError(null);
    try {
      const payload =
        telephonyProviderTab === 'plivo'
          ? {
              provider: 'plivo',
              plivoAuthId: plivoAuthId.trim(),
              plivoAuthToken: plivoAuthToken.trim(),
              plivoAppId: plivoAppId.trim(),
              plivoPhoneNumber: plivoPhoneNumber.trim(),
              simForwardingEnabled,
            }
          : {
              provider: 'twilio',
              twilioAccountSid: twilioSid.trim(),
              twilioAuthToken: twilioAuthToken.trim(),
              twilioPhoneNumber: twilioPhoneNum.trim(),
            };

      await apiClient('/api/telephony/config', {
        method: 'PUT',
        body: JSON.stringify(payload),
      });

      setPlivoAuthToken('');
      setTwilioAuthToken('');
      await fetchStatuses(false);
      onRefreshWallet?.();
      showNotice(
        telephonyProviderTab === 'plivo'
          ? 'Plivo India telephony settings saved'
          : 'Twilio fallback settings saved',
        'success'
      );
    } catch (err: unknown) {
      setConfigError(getErrorMessage(err, 'Failed to save telephony configuration'));
    } finally {
      setConfigSaving(false);
    }
  };

  // ── TEST RUNNERS ───────────────────────────────────────────────────────────

  const handleGenerateCashfreeLink = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const isValid = validateForm(e.currentTarget, (form) => {
      const amt = Number(cfAmount);
      if (!Number.isFinite(amt) || amt <= 0) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="cfTestAmount"]'),
          fieldLabel: 'Amount (INR)',
          message: 'Enter an amount greater than 0',
        };
      }
      return null;
    });
    if (!isValid) return;

    setCfLoading(true);
    setCfResult(null);
    try {
      const res = await apiClient<{
        success?: boolean;
        paymentLink?: CashfreeTestResult;
        error?: string;
      }>('/api/payments/cashfree/create-link', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(cfAmount),
          description: cfDesc.trim(),
          customerPhone: cfPhone.trim() || undefined,
          notifyViaWhatsApp: false,
        }),
      });
      if (res?.error || !res?.paymentLink?.linkUrl) {
        setCfResult({ error: res?.error || 'Could not generate Cashfree payment link' });
      } else {
        setCfResult(res.paymentLink);
      }
    } catch (err: unknown) {
      setCfResult({ error: getErrorMessage(err, 'Could not generate Cashfree link') });
    } finally {
      setCfLoading(false);
    }
  };

  const handleCheckCashfreeEligibility = async () => {
    setCfLoading(true);
    setCfResult(null);
    try {
      const res = await apiClient<{
        environment?: string;
        eligibleMethods?: Array<{ entity_value?: string; eligibility?: boolean }>;
        error?: string;
      }>('/api/payments/cashfree/eligible-methods', {
        method: 'POST',
        body: JSON.stringify({ amount: Math.max(1, Number(cfAmount) || 100) }),
      });
      setCfResult({
        environment: res?.environment,
        eligibleMethods: Array.isArray(res?.eligibleMethods) ? res.eligibleMethods : [],
      });
    } catch (err: unknown) {
      setCfResult({ error: getErrorMessage(err, 'Could not fetch eligible Cashfree methods') });
    } finally {
      setCfLoading(false);
    }
  };

  const handleGenerateRazorpayLink = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const isValid = validateForm(e.currentTarget, (form) => {
      const amt = Number(rzpAmount);
      if (!Number.isFinite(amt) || amt <= 0) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="rzpTestAmount"]'),
          fieldLabel: 'Amount (INR)',
          message: 'Enter an amount greater than 0',
        };
      }
      return null;
    });
    if (!isValid) return;

    setRzpLoading(true);
    setRzpResult(null);
    try {
      const res = await apiClient<{
        success?: boolean;
        paymentLink?: RazorpayTestResult;
        error?: string;
      }>('/api/payments/razorpay/create-link', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(rzpAmount),
          description: rzpDesc.trim(),
          customerPhone: rzpPhone.trim() || undefined,
          notifyViaWhatsApp: false,
        }),
      });
      if (res?.error || !res?.paymentLink?.shortUrl) {
        setRzpResult({ error: res?.error || 'Could not generate Razorpay link' });
      } else {
        setRzpResult(res.paymentLink);
      }
    } catch (err: unknown) {
      setRzpResult({ error: getErrorMessage(err, 'Could not generate Razorpay link') });
    } finally {
      setRzpLoading(false);
    }
  };

  const handleGenerateStripeSession = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const isValid = validateForm(e.currentTarget, (form) => {
      const amt = Number(stripeAmount);
      if (!Number.isFinite(amt) || amt <= 0) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="stripeTestAmount"]'),
          fieldLabel: 'Amount',
          message: 'Enter an amount greater than 0',
        };
      }
      return null;
    });
    if (!isValid) return;

    setStripeLoading(true);
    setStripeResult(null);
    try {
      const res = await apiClient<{
        success?: boolean;
        checkoutSession?: StripeTestResult;
        error?: string;
      }>('/api/payments/stripe/create-link', {
        method: 'POST',
        body: JSON.stringify({
          amount: Number(stripeAmount),
          currency: stripeCurrency,
          title: stripeTitle.trim(),
          notifyViaWhatsApp: false,
        }),
      });
      if (res?.error || !res?.checkoutSession?.url) {
        setStripeResult({ error: res?.error || 'Could not create Stripe session' });
      } else {
        setStripeResult(res.checkoutSession);
      }
    } catch (err: unknown) {
      setStripeResult({ error: getErrorMessage(err, 'Could not create Stripe session') });
    } finally {
      setStripeLoading(false);
    }
  };

  const handleGenerateUpiQr = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const isValid = validateForm(e.currentTarget, (form) => {
      const trimmedVpa = upiTestVpa.trim();
      if (!UPI_VPA_REGEX.test(trimmedVpa)) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="upiTestVpa"]'),
          fieldLabel: 'Merchant UPI VPA',
          message: 'Use a valid VPA like merchant@upi',
        };
      }
      const amt = Number(upiTestAmount);
      if (!Number.isFinite(amt) || amt <= 0) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="upiTestAmount"]'),
          fieldLabel: 'Amount (INR)',
          message: 'Enter an amount greater than 0',
        };
      }
      return null;
    });
    if (!isValid) return;

    setUpiTestLoading(true);
    setUpiTestResult(null);
    try {
      const res = await apiClient<{
        success?: boolean;
        upi?: UpiTestResult;
        error?: string;
      }>('/api/payments/upi/create-qr', {
        method: 'POST',
        body: JSON.stringify({
          merchantVpa: upiTestVpa.trim(),
          merchantName: upiTestPayee.trim(),
          amount: Number(upiTestAmount),
          note: upiTestNote.trim() || 'Service Payment',
        }),
      });
      if (!res?.success || res?.error || !res?.upi?.qrImageUrl) {
        setUpiTestResult({ error: res?.error || 'Could not generate UPI QR code' });
      } else {
        setUpiTestResult(res.upi);
      }
    } catch (err: unknown) {
      setUpiTestResult({ error: getErrorMessage(err, 'Could not generate UPI QR code') });
    } finally {
      setUpiTestLoading(false);
    }
  };

  const handleDispatchCAPI = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    const isValid = validateForm(e.currentTarget, (form) => {
      const val = Number(capiValue);
      if (capiValue.trim() !== '' && (!Number.isFinite(val) || val < 0)) {
        return {
          anchorEl: form.querySelector<HTMLElement>('[name="capiValue"]'),
          fieldLabel: 'Conversion Value',
          message: 'Enter a valid non-negative value',
        };
      }
      return null;
    });
    if (!isValid) return;

    setCapiLoading(true);
    setCapiResult(null);
    try {
      const res = await apiClient<{
        success?: boolean;
        error?: string;
        result?: {
          success?: boolean;
          eventsReceived?: number;
          error?: string;
        };
      }>('/api/meta-ads/capi/event', {
        method: 'POST',
        body: JSON.stringify({
          eventName: capiEvent,
          userPhone: capiPhone.trim(),
          leadId: capiLeadId.trim() || undefined,
          value: Number(capiValue || 0),
          currency: 'INR',
        }),
      });

      const isConfirmedSuccess =
        res?.success === true && !res?.error && res?.result?.success !== false;

      if (!isConfirmedSuccess) {
        setCapiResult({
          success: false,
          error:
            res?.error ||
            res?.result?.error ||
            'Meta Conversions API rejected the event',
        });
      } else {
        setCapiResult({
          success: true,
          eventsReceived: res.result?.eventsReceived,
          eventName: capiEvent,
          matchSource: capiLeadId.trim()
            ? 'Leadgen ID + SHA-256 phone'
            : 'SHA-256 hashed phone',
        });
      }
    } catch (err: unknown) {
      setCapiResult({
        success: false,
        error: getErrorMessage(err, 'Failed to dispatch CAPI event'),
      });
    } finally {
      setCapiLoading(false);
    }
  };

  const handleTriggerTelephony = async (e: React.FormEvent<HTMLFormElement>) => {
    e.preventDefault();
    if (!validateForm(e.currentTarget)) return;

    setTelephonyLoading(true);
    setTelephonyResult(null);
    try {
      if (callType === 'whatsapp_button') {
        const res = await apiClient<TelephonyTestResult>(
          '/api/telephony/whatsapp/send-call-invite',
          {
            method: 'POST',
            body: JSON.stringify({
              tenantId: tenant?.id,
              toPhone: telephonyPhone.trim(),
              agentName: 'Care Specialist',
              slotText: 'today between 3:00 PM - 5:00 PM',
            }),
          }
        );
        if (res?.success === false || res?.error) {
          setTelephonyResult({
            success: false,
            error: res?.error || 'WhatsApp call invite failed',
            isOnWhatsApp: res?.isOnWhatsApp,
          });
        } else {
          setTelephonyResult({ ...res, success: true });
        }
      } else {
        const resolvedProvider: 'plivo' | 'twilio' =
          telephonyStatus?.plivoConfigured && telephonyStatus?.twilioConfigured
            ? selectedCallProvider
            : telephonyStatus?.plivoConfigured
            ? 'plivo'
            : telephonyStatus?.twilioConfigured
            ? 'twilio'
            : selectedCallProvider;

        const res = await apiClient<TelephonyTestResult>('/api/telephony/call', {
          method: 'POST',
          body: JSON.stringify({
            tenantId: tenant?.id,
            toPhone: telephonyPhone.trim(),
            contactName: 'Test Contact',
            provider: resolvedProvider,
          }),
        });
        if (res?.success === false || res?.error) {
          setTelephonyResult({
            success: false,
            error: res?.error || res?.message || 'Outbound call dispatch failed',
          });
        } else {
          setTelephonyResult({
            ...res,
            success: true,
            provider: res?.provider || resolvedProvider,
          });
          onRefreshWallet?.();
        }
      }
    } catch (err: unknown) {
      const errorData =
        typeof err === 'object' && err !== null && 'data' in err
          ? ((err as { data?: { isOnWhatsApp?: boolean } }).data ?? undefined)
          : undefined;
      setTelephonyResult({
        success: false,
        error: getErrorMessage(err, 'Telephony dispatch failed'),
        isOnWhatsApp: errorData?.isOnWhatsApp,
      });
    } finally {
      setTelephonyLoading(false);
    }
  };

  // ── DERIVED CONNECTOR STATUSES & CARDS ─────────────────────────────────────

  const backendOrigin = useMemo(
    () => getBackendOrigin(metaStatus?.webhookUrl),
    [metaStatus?.webhookUrl]
  );

  const razorpayWebhookUrl = `${backendOrigin}/api/payments/razorpay/webhook`;
  const cashfreeWebhookUrl = `${backendOrigin}/api/payments/cashfree/webhook`;
  const stripeWebhookUrl = `${backendOrigin}/api/payments/stripe/webhook`;
  const metaWebhookUrl = metaStatus?.webhookUrl || `${backendOrigin}/api/meta-ads/webhook`;
  const metaVerifyToken = metaStatus?.verifyToken || '';

  const connectors = useMemo<ConnectorCardItem[]>(() => {
    const cf = gatewayStatus?.cashfree;
    const cfStatus: ConnectorStatusTone = fetchErrors.gateways
      ? 'unavailable'
      : !cf?.configured && !cf?.appId && !cf?.appIdMasked
      ? 'not_configured'
      : cf?.enabled === false
      ? 'disabled'
      : 'connected';

    const rzp = gatewayStatus?.razorpay;
    const rzpStatus: ConnectorStatusTone = fetchErrors.gateways
      ? 'unavailable'
      : !rzp?.configured && !rzp?.keyId && !rzp?.keyIdMasked
      ? 'not_configured'
      : rzp?.enabled === false
      ? 'disabled'
      : 'connected';

    const stripe = gatewayStatus?.stripe;
    const stripeStatus: ConnectorStatusTone = fetchErrors.gateways
      ? 'unavailable'
      : !stripe?.configured &&
        !stripe?.publishableKey &&
        !stripe?.publishableKeyMasked &&
        !stripe?.hasSecretKey
      ? 'not_configured'
      : stripe?.enabled === false
      ? 'disabled'
      : 'connected';

    const upi = gatewayStatus?.upiDirect;
    const upiStatus: ConnectorStatusTone = fetchErrors.gateways
      ? 'unavailable'
      : !upi?.configured && !upi?.vpa
      ? 'not_configured'
      : upi?.enabled === false
      ? 'disabled'
      : 'connected';

    const capiStatus: ConnectorStatusTone = fetchErrors.meta
      ? 'unavailable'
      : !metaStatus?.configured
      ? 'not_configured'
      : metaStatus?.enabled === false
      ? 'disabled'
      : 'connected';

    const hasTelephonyLine = Boolean(
      telephonyStatus?.plivoConfigured ||
        telephonyStatus?.didActive ||
        telephonyStatus?.twilioConfigured
    );
    const telStatus: ConnectorStatusTone = fetchErrors.telephony
      ? 'unavailable'
      : hasTelephonyLine
      ? 'connected'
      : 'not_configured';

    const telephonyDetail =
      telephonyStatus?.plivoConfigured || telephonyStatus?.didActive
        ? `Plivo India · ${telephonyStatus.plivoPhoneNumber || telephonyStatus.phoneNumber || '+91 Line'}`
        : telephonyStatus?.twilioConfigured
        ? `Twilio Fallback · ${telephonyStatus.twilioPhoneNumber || telephonyStatus.phoneNumber || 'Active'}`
        : undefined;

    return [
      {
        id: 'cashfree',
        name: 'Cashfree Payments',
        provider: 'Cashfree (India Primary)',
        category: 'payments',
        status: cfStatus,
        statusDetail: cf?.appIdMasked
          ? `${cf.environment === 'production' ? 'Prod' : 'Sandbox'} · ${cf.appIdMasked}`
          : undefined,
        icon: <CreditCard className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
        iconBg:
          'bg-emerald-50/90 dark:bg-emerald-950/40 border border-slate-200/80 dark:border-white/10',
        tagline:
          'Collect UPI Intent, Cards, Netbanking & WhatsApp Pay via Cashfree v6 (2026-01-01) with auto-invoice & booking reconciliation.',
        specs: ['API 2026-01-01', 'WhatsApp Pay', 'Auto-Reconcile'],
        testLabel: 'Test Link',
        configPanelKey: 'config-cashfree',
        testPanelKey: 'test-cashfree',
      },
      {
        id: 'razorpay',
        name: 'Razorpay Gateway',
        provider: 'Razorpay',
        category: 'payments',
        status: rzpStatus,
        statusDetail: rzp?.keyIdMasked || undefined,
        icon: <CreditCard className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />,
        iconBg:
          'bg-indigo-50/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10',
        tagline:
          'Collect domestic UPI Intent, Google Pay, PhonePe, and cards directly inside WhatsApp conversations.',
        specs: ['UPI Intent', 'T+1 Settlement', 'CAPI Sync'],
        testLabel: 'Test Link',
        configPanelKey: 'config-razorpay',
        testPanelKey: 'test-razorpay',
      },
      {
        id: 'stripe',
        name: 'Stripe International',
        provider: 'Stripe',
        category: 'payments',
        status: stripeStatus,
        statusDetail: stripe?.publishableKeyMasked || undefined,
        icon: <Globe className="w-5 h-5 text-purple-600 dark:text-purple-400" />,
        iconBg:
          'bg-purple-50/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10',
        tagline:
          'Accept cross-border checkout sessions across 135+ currencies with Apple Pay and tokenized cards.',
        specs: ['135+ Currencies', 'Apple Pay', 'PCI-DSS Level 1'],
        testLabel: 'Test Checkout',
        configPanelKey: 'config-stripe',
        testPanelKey: 'test-stripe',
      },
      {
        id: 'upi',
        name: 'Direct NPCI UPI',
        provider: 'NPCI UPI',
        category: 'payments',
        status: upiStatus,
        statusDetail: upi?.vpa || undefined,
        icon: <QrCode className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
        iconBg:
          'bg-amber-50/90 dark:bg-amber-950/40 border border-slate-200/80 dark:border-white/10',
        tagline:
          'Generate instant peer-to-merchant UPI deep links and dynamic 300x300 QR codes straight to your VPA.',
        specs: ['0% Gateway Fee', 'Direct VPA', 'Instant Credit'],
        testLabel: 'Test QR Code',
        configPanelKey: 'config-upi',
        testPanelKey: 'test-upi',
      },
      {
        id: 'meta',
        name: 'Meta Ads & CAPI',
        provider: 'Meta Platforms',
        category: 'marketing',
        status: capiStatus,
        statusDetail: metaStatus?.pixelId ? `Pixel ${metaStatus.pixelId}` : undefined,
        icon: <Target className="w-5 h-5 text-blue-600 dark:text-blue-400" />,
        iconBg:
          'bg-blue-50/90 dark:bg-blue-950/40 border border-slate-200/80 dark:border-white/10',
        tagline:
          'Send server-side conversion signals to improve Meta Ads attribution and qualify inbound leads rapidly.',
        specs: ['SHA-256 Match', 'Leadgen Webhook', 'Graph v22.0'],
        testLabel: 'Test CAPI Event',
        configPanelKey: 'config-meta',
        testPanelKey: 'test-meta',
      },
      {
        id: 'telephony',
        name: 'Telephony & Voice',
        provider: 'Plivo & Twilio',
        category: 'voice',
        status: telStatus,
        statusDetail: telephonyDetail,
        icon: <PhoneCall className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
        iconBg:
          'bg-teal-50/90 dark:bg-teal-950/40 border border-slate-200/80 dark:border-white/10',
        tagline:
          'Plivo India +91 browser dialer (₹279/mo + ₹400 setup, 70m included) with Soniox and Gemini AI call notes.',
        specs: ['+91 Cloud WebRTC', 'Soniox + Gemini AI', '12 Cr/min Calling'],
        testLabel: 'Simulate Call',
        configPanelKey: 'config-telephony',
        testPanelKey: 'test-telephony',
      },
      {
        id: 'google_sheets',
        name: 'Google Sheets (Flagship)',
        provider: 'Google Workspace',
        category: 'ecosystem',
        status: fetchErrors.ecosystem
          ? 'unavailable'
          : ecosystemStatus?.googleSheets?.enabled &&
            (ecosystemStatus.googleSheets.spreadsheetId || ecosystemStatus.googleSheets.webhookUrl)
          ? 'connected'
          : ecosystemStatus?.googleSheets?.enabled === false && ecosystemStatus.googleSheets.spreadsheetId
          ? 'disabled'
          : 'not_configured',
        statusDetail: ecosystemStatus?.googleSheets?.spreadsheetId
          ? `${ecosystemStatus.googleSheets.sheetName} · ${ecosystemStatus.googleSheets.spreadsheetId.slice(0, 14)}…`
          : undefined,
        icon: <FileSpreadsheet className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
        iconBg: 'bg-emerald-50/90 dark:bg-emerald-950/40 border border-slate-200/80 dark:border-white/10',
        tagline:
          'Two-way lead capture & live row sync from WhatsApp Bot Studio flows and inbound rows without CSV downloads.',
        specs: ['2-Way Row Sync', 'Upsert by Phone', 'Apps Script / SA'],
        testLabel: 'Test Row Sync',
        configPanelKey: 'config-google-sheets',
        testPanelKey: 'test-google-sheets',
      },
      {
        id: 'meta_catalog',
        name: 'Meta Commerce Catalog',
        provider: 'Meta Commerce',
        category: 'ecosystem',
        status: fetchErrors.ecosystem
          ? 'unavailable'
          : ecosystemStatus?.metaCatalog?.enabled && ecosystemStatus.metaCatalog.catalogId
          ? 'connected'
          : 'not_configured',
        statusDetail: ecosystemStatus?.metaCatalog?.catalogId
          ? `Catalog ${ecosystemStatus.metaCatalog.catalogId}`
          : undefined,
        icon: <ShoppingBag className="w-5 h-5 text-blue-600 dark:text-blue-400" />,
        iconBg: 'bg-blue-50/90 dark:bg-blue-950/40 border border-slate-200/80 dark:border-white/10',
        tagline:
          'Send Multi-Product & Single-Product native WhatsApp catalog cards directly inside chats and workflows.',
        specs: ['Native Carts', 'MPM / SPM Cards', 'WhatsApp Shop'],
        testLabel: 'Configure Catalog',
        configPanelKey: 'config-meta-catalog',
        testPanelKey: 'config-meta-catalog',
      },
      {
        id: 'tally',
        name: 'TallyPrime GST Export',
        provider: 'Tally XML',
        category: 'ecosystem',
        status: fetchErrors.ecosystem
          ? 'unavailable'
          : ecosystemStatus?.tally?.enabled && ecosystemStatus.tally.gstin
          ? 'connected'
          : 'not_configured',
        statusDetail: ecosystemStatus?.tally?.gstin || ecosystemStatus?.tally?.companyName || undefined,
        icon: <Download className="w-5 h-5 text-teal-600 dark:text-teal-400" />,
        iconBg: 'bg-teal-50/90 dark:bg-teal-950/40 border border-slate-200/80 dark:border-white/10',
        tagline:
          'Generate valid TallyPrime Vouchers XML with CGST/SGST party ledgers directly from POS & WhatsApp receipts.',
        specs: ['Vouchers XML', '18% GST Ledgers', '1-Click Export'],
        testLabel: 'Export XML',
        configPanelKey: 'config-tally',
        testPanelKey: 'test-tally',
      },
      {
        id: 'google_calendar',
        name: 'Google Calendar',
        provider: 'Google Workspace',
        category: 'ecosystem',
        status: fetchErrors.ecosystem
          ? 'unavailable'
          : ecosystemStatus?.googleCalendar?.enabled && ecosystemStatus.googleCalendar.calendarId
          ? 'connected'
          : 'not_configured',
        statusDetail: ecosystemStatus?.googleCalendar?.calendarId || undefined,
        icon: <Calendar className="w-5 h-5 text-indigo-600 dark:text-indigo-400" />,
        iconBg: 'bg-indigo-50/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10',
        tagline:
          'Mirror confirmed appointments and site visits to your team calendar with automatic conflict checks.',
        specs: ['2-Way Slot Sync', 'IST Reminders', 'Zero Double-Book'],
        testLabel: 'Configure Calendar',
        configPanelKey: 'config-google-calendar',
        testPanelKey: 'config-google-calendar',
      },
      {
        id: 'google_reviews',
        name: 'Google Reviews Proxy',
        provider: 'Google Business',
        category: 'ecosystem',
        status: fetchErrors.ecosystem
          ? 'unavailable'
          : ecosystemStatus?.googleReviews?.enabled &&
            (ecosystemStatus.googleReviews.placeId || ecosystemStatus.googleReviews.reviewUrl)
          ? 'connected'
          : 'not_configured',
        statusDetail: ecosystemStatus?.googleReviews?.placeId || undefined,
        icon: <Star className="w-5 h-5 text-amber-600 dark:text-amber-400" />,
        iconBg: 'bg-amber-50/90 dark:bg-amber-950/40 border border-slate-200/80 dark:border-white/10',
        tagline:
          'Auto-route happy post-visit WhatsApp customers to your Google Review link while logging feedback privately.',
        specs: ['Post-Visit Hook', 'Review Tracking', 'Reputation Lift'],
        testLabel: 'Configure Reviews',
        configPanelKey: 'config-google-reviews',
        testPanelKey: 'config-google-reviews',
      },
      {
        id: 'zapier_pabbly',
        name: 'Zapier & Pabbly Connect',
        provider: 'Webhooks',
        category: 'ecosystem',
        status: fetchErrors.ecosystem
          ? 'unavailable'
          : ecosystemStatus?.zapierPabbly?.enabled && ecosystemStatus.zapierPabbly.inboundHookUrl
          ? 'connected'
          : 'not_configured',
        statusDetail: ecosystemStatus?.zapierPabbly?.inboundHookUrl ? 'Webhook Armed' : undefined,
        icon: <Webhook className="w-5 h-5 text-orange-600 dark:text-orange-400" />,
        iconBg: 'bg-orange-50/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10',
        tagline:
          'Forward verified inbound leads & payment confirmations to 5,000+ Zapier or Pabbly apps via SSRF-safe HTTPS.',
        specs: ['Inbound & Outbound', 'SSRF Guarded', 'Instant JSON'],
        testLabel: 'Configure Hook',
        configPanelKey: 'config-zapier-pabbly',
        testPanelKey: 'config-zapier-pabbly',
      },
      {
        id: 'web_widget',
        name: 'Web Chat Widget v2',
        provider: 'Tharo Embed',
        category: 'ecosystem',
        status: tenant?.slug ? 'connected' : 'not_configured',
        statusDetail: tenant?.slug ? `/api/widget/${tenant.slug}/embed.js` : undefined,
        icon: <MessageSquare className="w-5 h-5 text-emerald-600 dark:text-emerald-400" />,
        iconBg: 'bg-emerald-50/90 dark:bg-emerald-950/40 border border-slate-200/80 dark:border-white/10',
        tagline:
          'Embed two-way live web chat + 1-click WhatsApp handoff on your website with signed SSE visitor sessions.',
        specs: ['Live SSE Chat', 'WhatsApp Handoff', 'HMAC Session'],
        testLabel: 'Get Embed Code',
        configPanelKey: 'config-web-widget',
        testPanelKey: 'config-web-widget',
      },
    ];
  }, [ecosystemStatus, fetchErrors, gatewayStatus, metaStatus, telephonyStatus, tenant?.slug]);

  const filteredConnectors = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return connectors.filter((item) => {
      if (activeCategory !== 'all' && item.category !== activeCategory) {
        return false;
      }
      if (!q) return true;
      const haystack = [
        item.name,
        item.provider,
        item.tagline,
        item.statusDetail || '',
        ...item.specs,
      ]
        .join(' ')
        .toLowerCase();
      return haystack.includes(q);
    });
  }, [activeCategory, connectors, searchQuery]);

  const hasAnyFetchError = Boolean(
    fetchErrors.gateways || fetchErrors.meta || fetchErrors.telephony
  );

  // Active Inspector header & footer metadata
  const activePanelMeta = useMemo(() => {
    switch (activePanel) {
      case 'config-cashfree':
        return {
          title: 'Configure Cashfree Payments',
          subtitle: 'Connect Cashfree PG v6 (2026-01-01) credentials and HMAC webhook verification.',
          icon: <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          iconBg: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'connector-cf-form',
          submitLabel: configSaving ? 'Saving' : 'Save Cashfree',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-razorpay':
        return {
          title: 'Configure Razorpay',
          subtitle: 'Connect your business Razorpay merchant keys and webhook secret.',
          icon: <CreditCard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
          iconBg: 'bg-indigo-50/90 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10',
          formId: 'connector-rzp-form',
          submitLabel: configSaving ? 'Saving' : 'Save Razorpay',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-stripe':
        return {
          title: 'Configure Stripe',
          subtitle: 'Connect international card checkout and Apple Pay keys.',
          icon: <Globe className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
          iconBg: 'bg-purple-50/90 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10',
          formId: 'connector-stripe-form',
          submitLabel: configSaving ? 'Saving' : 'Save Stripe',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-upi':
        return {
          title: 'Configure Direct NPCI UPI',
          subtitle: 'Collect zero-commission UPI payments directly to your merchant VPA.',
          icon: <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
          iconBg: 'bg-amber-50/90 dark:bg-amber-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'connector-upi-form',
          submitLabel: configSaving ? 'Saving' : 'Save UPI Settings',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-meta':
        return {
          title: 'Configure Meta Ads & CAPI',
          subtitle: 'Connect your Meta Pixel ID and Graph v22.0 Conversions API token.',
          icon: <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
          iconBg: 'bg-blue-50/90 dark:bg-blue-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'connector-meta-form',
          submitLabel: configSaving ? 'Saving' : 'Save Meta CAPI',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-telephony':
        return {
          title: 'Configure Telephony & Voice',
          subtitle: 'Manage Plivo India +91 voice trunks or optional Twilio fallback.',
          icon: <PhoneCall className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
          iconBg: 'bg-teal-50/90 dark:bg-teal-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'connector-telephony-form',
          submitLabel: configSaving
            ? 'Saving'
            : telephonyProviderTab === 'plivo'
            ? 'Save Plivo Settings'
            : 'Save Twilio Settings',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'test-cashfree':
        return {
          title: 'Test Cashfree Payment Link',
          subtitle: 'Create a Sandbox or Live Cashfree payment link and inspect eligible payment modes.',
          icon: <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          iconBg: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'test-cashfree-form',
          submitLabel: cfLoading ? 'Generating' : 'Generate Payment Link',
          submitBusy: cfLoading,
          submitIcon: <Sparkles className="w-3.5 h-3.5" />,
        };
      case 'test-razorpay':
        return {
          title: 'Test Razorpay Payment Link',
          subtitle: 'Generate a live payment link and verify gateway credentials.',
          icon: <CreditCard className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
          iconBg: 'bg-indigo-50/90 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10',
          formId: 'test-razorpay-form',
          submitLabel: rzpLoading ? 'Generating' : 'Generate Payment Link',
          submitBusy: rzpLoading,
          submitIcon: <Sparkles className="w-3.5 h-3.5" />,
        };
      case 'test-stripe':
        return {
          title: 'Test Stripe Checkout',
          subtitle: 'Create an international checkout session in any supported currency.',
          icon: <Globe className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
          iconBg: 'bg-purple-50/90 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10',
          formId: 'test-stripe-form',
          submitLabel: stripeLoading ? 'Creating' : 'Create Checkout Session',
          submitBusy: stripeLoading,
          submitIcon: <Sparkles className="w-3.5 h-3.5" />,
        };
      case 'test-upi':
        return {
          title: 'Test Direct UPI QR Code',
          subtitle: 'Generate a scannable NPCI UPI QR code and app intent deep links.',
          icon: <QrCode className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
          iconBg: 'bg-amber-50/90 dark:bg-amber-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'test-upi-form',
          submitLabel: upiTestLoading ? 'Generating' : 'Generate UPI QR',
          submitBusy: upiTestLoading,
          submitIcon: <QrCode className="w-3.5 h-3.5" />,
        };
      case 'test-meta':
        return {
          title: 'Test Meta CAPI Event',
          subtitle: 'Dispatch a SHA-256 hashed server conversion event via Graph v22.0.',
          icon: <Target className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
          iconBg: 'bg-blue-50/90 dark:bg-blue-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'test-meta-form',
          submitLabel: capiLoading ? 'Sending' : 'Send Test Event',
          submitBusy: capiLoading,
          submitIcon: <Send className="w-3.5 h-3.5" />,
        };
      case 'test-telephony':
        return {
          title: 'Simulate Cloud Calling',
          subtitle: 'Place a test outbound call or send a WhatsApp call invite.',
          icon: <PhoneCall className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
          iconBg: 'bg-teal-50/90 dark:bg-teal-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'test-telephony-form',
          submitLabel: telephonyLoading ? 'Dispatching' : 'Run Call Test',
          submitBusy: telephonyLoading,
          submitIcon: <Phone className="w-3.5 h-3.5" />,
        };
      case 'config-google-sheets':
        return {
          title: 'Configure Google Sheets (Flagship)',
          subtitle: 'Two-way sync between WhatsApp conversations, Bot Studio & Google Sheets.',
          icon: <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          iconBg: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'connector-gs-form',
          submitLabel: configSaving ? 'Saving' : 'Save Google Sheets',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'test-google-sheets':
        return {
          title: 'Test Google Sheets Sync',
          subtitle: 'Dry-run or dispatch a row append / upsert to your configured sheet.',
          icon: <FileSpreadsheet className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          iconBg: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'test-gs-form',
          submitLabel: gsTestLoading ? 'Syncing' : 'Run Row Test',
          submitBusy: gsTestLoading,
          submitIcon: <Send className="w-3.5 h-3.5" />,
        };
      case 'config-meta-catalog':
        return {
          title: 'Meta Commerce Catalog',
          subtitle: 'Bind your Meta Commerce Catalog ID for WhatsApp MPM/SPM product cards.',
          icon: <ShoppingBag className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
          iconBg: 'bg-blue-50/90 dark:bg-blue-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'connector-mc-form',
          submitLabel: configSaving ? 'Saving' : 'Save Catalog',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-tally':
      case 'test-tally':
        return {
          title: 'TallyPrime GST Export',
          subtitle: 'Configure GSTIN ledger mapping and download TallyPrime Vouchers XML.',
          icon: <Download className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
          iconBg: 'bg-teal-50/90 dark:bg-teal-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'connector-tally-form',
          submitLabel: configSaving ? 'Saving' : 'Save Tally Settings',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-google-calendar':
        return {
          title: 'Google Calendar Sync',
          subtitle: 'Connect Google Calendar ID for appointment & site-visit mirroring.',
          icon: <Calendar className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
          iconBg: 'bg-indigo-50/90 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10',
          formId: 'connector-gcal-form',
          submitLabel: configSaving ? 'Saving' : 'Save Calendar',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-google-reviews':
        return {
          title: 'Google Reviews Proxy',
          subtitle: 'Configure Place ID & review URL for automated post-visit review collection.',
          icon: <Star className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
          iconBg: 'bg-amber-50/90 dark:bg-amber-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'connector-grev-form',
          submitLabel: configSaving ? 'Saving' : 'Save Reviews',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-zapier-pabbly':
        return {
          title: 'Zapier & Pabbly Connect',
          subtitle: 'Send real-time WhatsApp lead and payment webhooks to external workflows.',
          icon: <Webhook className="w-4 h-4 text-orange-600 dark:text-orange-400" />,
          iconBg: 'bg-orange-50/90 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10',
          formId: 'connector-zp-form',
          submitLabel: configSaving ? 'Saving' : 'Save Webhook',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-web-widget':
        return {
          title: 'Web Chat Widget v2 Embed',
          subtitle: 'Copy this one-line script to launch live visitor chat + WhatsApp handoff.',
          icon: <Code2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          iconBg: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'connector-widget-form',
          submitLabel: 'Copy Script Tag',
          submitBusy: false,
          submitIcon: <Copy className="w-3.5 h-3.5" />,
        };
      case 'config-shopify':
        return {
          title: 'Shopify (Opt-In)',
          subtitle: 'Optional storefront sync (disabled by default unless explicitly opted in).',
          icon: <Store className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          iconBg: 'bg-emerald-50/90 dark:bg-emerald-950/40 border-slate-200/80 dark:border-white/10',
          formId: 'connector-shopify-form',
          submitLabel: configSaving ? 'Saving' : 'Save Shopify',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      case 'config-woocommerce':
        return {
          title: 'WooCommerce (Opt-In)',
          subtitle: 'Optional WordPress storefront sync (disabled by default unless opted in).',
          icon: <Store className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
          iconBg: 'bg-purple-50/90 dark:bg-white/[0.06] border-slate-200/80 dark:border-white/10',
          formId: 'connector-woo-form',
          submitLabel: configSaving ? 'Saving' : 'Save WooCommerce',
          submitBusy: configSaving,
          submitIcon: <Lock className="w-3.5 h-3.5" />,
        };
      default:
        return null;
    }
  }, [
    activePanel,
    capiLoading,
    cfLoading,
    configSaving,
    gsTestLoading,
    rzpLoading,
    stripeLoading,
    telephonyLoading,
    telephonyProviderTab,
    upiTestLoading,
  ]);

  const callingCreditsTotal = useMemo(() => {
    const monthly = Number(telephonyStatus?.callingCredits?.monthlyRemaining || 0);
    const topUp = Number(telephonyStatus?.callingCredits?.topUpBalance || 0);
    return Math.max(0, monthly) + Math.max(0, topUp);
  }, [telephonyStatus?.callingCredits]);

  const hasBothVoiceProviders = Boolean(
    telephonyStatus?.plivoConfigured && telephonyStatus?.twilioConfigured
  );

  return (
    <MotionConfig reducedMotion="user">
      <div
        id="connectors-workspace"
        data-tahoe-tooltip-scope="true"
        className="@container relative flex-1 min-h-0 min-w-0 flex flex-col overflow-hidden salon-tahoe-canvas text-slate-900 dark:text-zinc-100 font-sans"
      >
        <TahoeDelegatedTooltips />

        {/* Classic Non-Sticky Upper Action Header */}
        <header className="px-3 sm:px-6 py-2.5 bg-white/75 dark:bg-[#121215]/80 backdrop-blur-xl border-b border-white/60 dark:border-white/10 flex flex-col md:flex-row md:items-center justify-between gap-2.5 sm:gap-3 min-w-0 shrink-0">
          <div className="min-w-0 py-0.5">
            <h1 className="text-xl sm:text-2xl font-bold tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              Connectors
            </h1>
            <p className="text-xs sm:text-[13px] font-medium text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
              Manage payment gateways, Meta Conversions API, and cloud voice trunks for your workspace.
            </p>
          </div>
        </header>

        {/* Main Workspace Body + Adaptive Split Inspector */}
        <div className="flex-1 min-h-0 flex flex-col overflow-hidden px-3 sm:px-5 pt-2.5 sm:pt-3 pb-3 sm:pb-4">
          <div className="relative flex flex-1 min-h-0 items-stretch overflow-hidden min-w-0">
            {/* Primary Column: Detached Tahoe Toolbar + Connector Grid */}
            <div className="flex-1 min-w-0 flex flex-col min-h-0 overflow-hidden gap-3">
              <SalonToolbarBar workspaceId="connectors-workspace" className="shrink-0">
                <div className="flex items-center gap-2 min-w-0">
                  <SalonSegmentedControl
                    layoutId="connectors-category-filter"
                    ariaLabel="Filter connectors by category"
                    equalWidth={false}
                    value={activeCategory}
                    onChange={(val) => setActiveCategory(val as CategoryFilter)}
                    options={[
                      { value: 'all', label: 'All' },
                      { value: 'payments', label: 'Payments' },
                      { value: 'marketing', label: 'Marketing & CAPI' },
                      { value: 'voice', label: 'Telephony' },
                      { value: 'ecosystem', label: 'Ecosystem' },
                    ]}
                  />
                </div>

                <div className="flex items-center gap-1.5 min-w-0 ml-auto">
                  <SalonToolbarSearch
                    value={searchQuery}
                    onChange={setSearchQuery}
                    placeholder="Search connectors"
                    ariaLabel="Search connectors"
                    className="w-44 sm:w-56 min-w-0"
                  />
                  <SalonToolbarIconButton
                    icon={
                      <RefreshCw
                        className={`w-3.5 h-3.5 ${
                          isRefreshing ? 'animate-spin text-[#0f766e] dark:text-teal-400' : ''
                        }`}
                      />
                    }
                    label="Refresh connector status"
                    title="Refresh connector status"
                    onClick={() => void fetchStatuses(true)}
                    disabled={isRefreshing}
                  />
                </div>
              </SalonToolbarBar>

              {/* Scrollable Grid Canvas */}
              <div className="@container flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none pb-24 lg:pb-2 space-y-3">
                {/* Honest Network Error Retry Banner */}
                {!isLoading && hasAnyFetchError && (
                  <div className="p-3 rounded-2xl bg-white/85 dark:bg-white/[0.06] border border-amber-300/70 dark:border-amber-500/30 flex flex-wrap items-center justify-between gap-2.5 text-xs">
                    <div className="flex items-center gap-2 text-amber-800 dark:text-amber-300 min-w-0">
                      <AlertCircle className="w-4 h-4 shrink-0" />
                      <span className="leading-snug">
                        Live status could not be loaded for one or more connectors.
                      </span>
                    </div>
                    <button
                      type="button"
                      onClick={() => void fetchStatuses(true)}
                      disabled={isRefreshing}
                      className="h-7 px-2.5 rounded-lg bg-slate-900/[0.06] hover:bg-slate-900/[0.11] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-slate-200/80 dark:border-white/12 text-slate-800 dark:text-zinc-100 text-[11px] font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                    >
                      <RefreshCw className={`w-3 h-3 ${isRefreshing ? 'animate-spin' : ''}`} />
                      <span>Retry</span>
                    </button>
                  </div>
                )}

                {isLoading ? (
                  <div
                    aria-label="Loading connector statuses"
                    className="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-3"
                  >
                    {Array.from({ length: 5 }).map((_, idx) => (
                      <div
                        key={`skeleton-${idx}`}
                        className="salon-tahoe-grid-card rounded-2xl p-4 flex flex-col gap-3 animate-pulse"
                      >
                        <div className="flex items-start gap-3">
                          <div className="w-10 h-10 rounded-xl bg-slate-200/80 dark:bg-white/[0.08] shrink-0" />
                          <div className="flex-1 min-w-0 space-y-2 pt-0.5">
                            <div className="h-3.5 w-32 rounded-md bg-slate-200/80 dark:bg-white/[0.08]" />
                            <div className="h-5 w-24 rounded-full bg-slate-200/70 dark:bg-white/[0.06]" />
                          </div>
                        </div>
                        <div className="space-y-1.5">
                          <div className="h-3 w-full rounded bg-slate-200/70 dark:bg-white/[0.06]" />
                          <div className="h-3 w-4/5 rounded bg-slate-200/70 dark:bg-white/[0.06]" />
                        </div>
                        <div className="h-3 w-2/3 rounded bg-slate-200/60 dark:bg-white/[0.05]" />
                        <div className="mt-auto pt-3 border-t border-slate-200/70 dark:border-white/[0.08] grid grid-cols-2 gap-2">
                          <div className="h-8 rounded-xl bg-slate-200/75 dark:bg-white/[0.07]" />
                          <div className="h-8 rounded-xl bg-slate-200/65 dark:bg-white/[0.05]" />
                        </div>
                      </div>
                    ))}
                  </div>
                ) : filteredConnectors.length === 0 ? (
                  <div className="salon-tahoe-grid-card rounded-2xl p-10 text-center flex flex-col items-center justify-center gap-2">
                    <div className="w-10 h-10 rounded-xl bg-slate-100/90 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 flex items-center justify-center text-slate-500 dark:text-zinc-400">
                      <SearchX className="w-5 h-5" />
                    </div>
                    <h2 className="text-sm font-semibold text-slate-900 dark:text-white">
                      No matching connectors
                    </h2>
                    <p className="text-xs text-slate-500 dark:text-zinc-400 max-w-xs">
                      Adjust your search query or switch back to all connector categories.
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setSearchQuery('');
                        setActiveCategory('all');
                      }}
                      className="mt-1 h-8 px-3 rounded-xl bg-slate-900/[0.06] hover:bg-slate-900/[0.11] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-slate-200/85 dark:border-white/12 text-slate-800 dark:text-zinc-100 text-xs font-semibold cursor-pointer transition"
                    >
                      Reset filters
                    </button>
                  </div>
                ) : (
                  <div className="grid grid-cols-1 @[560px]:grid-cols-2 @[900px]:grid-cols-3 gap-3">
                    {filteredConnectors.map((connector) => {
                      const statusMeta = STATUS_META[connector.status];
                      const isConfigActive = activePanel === connector.configPanelKey;
                      const isTestActive = activePanel === connector.testPanelKey;
                      const isCardSelected = isConfigActive || isTestActive;

                      return (
                        <article
                          key={connector.id}
                          className={`salon-tahoe-grid-card rounded-2xl p-4 flex flex-col min-w-0 ${
                            isCardSelected
                              ? 'ring-1 ring-[#0f766e]/45 dark:ring-teal-400/45'
                              : ''
                          }`}
                        >
                          <div className="space-y-3 flex-1">
                            {/* Header Row */}
                            <div className="flex items-start gap-3 min-w-0">
                              <div
                                className={`w-10 h-10 rounded-xl flex items-center justify-center shrink-0 ${connector.iconBg}`}
                              >
                                {connector.icon}
                              </div>
                              <div className="min-w-0 flex-1">
                                <h2 className="font-semibold text-sm text-slate-900 dark:text-zinc-100 leading-snug whitespace-normal break-words">
                                  {connector.name}
                                </h2>
                                <div className="mt-1 flex items-center flex-wrap gap-1.5">
                                  <span
                                    className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-full border text-[11px] font-medium leading-tight ${statusMeta.badgeClass}`}
                                  >
                                    {statusMeta.icon}
                                    <span>{statusMeta.label}</span>
                                  </span>
                                </div>
                              </div>
                            </div>

                            {/* Description */}
                            <p className="text-xs text-slate-600 dark:text-zinc-400 leading-relaxed">
                              {connector.tagline}
                            </p>

                            {/* Live Identifier Tray (when configured) */}
                            {connector.statusDetail && connector.status !== 'unavailable' && (
                              <div
                                title={connector.statusDetail}
                                data-tahoe-tooltip={connector.statusDetail}
                                className="salon-tahoe-inset-well rounded-xl px-2.5 py-1.5 text-[11px] font-mono text-slate-700 dark:text-zinc-300 truncate tabular-nums"
                              >
                                {connector.statusDetail}
                              </div>
                            )}

                            {/* Spec Metadata */}
                            <div className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums leading-snug">
                              {connector.specs.join(' · ')}
                            </div>
                          </div>

                          {/* Calm Monochrome Action Bar */}
                          <div className="mt-auto pt-3 border-t border-slate-200/70 dark:border-white/[0.08] grid grid-cols-2 gap-2">
                            <button
                              type="button"
                              onClick={() => openPanel(connector.configPanelKey)}
                              aria-pressed={isConfigActive}
                              className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                                isConfigActive
                                  ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
                                  : 'bg-slate-900/[0.055] hover:bg-slate-900/[0.10] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border-slate-200/90 dark:border-white/[0.12] text-slate-900 dark:text-zinc-100'
                              }`}
                            >
                              <Key className="w-3.5 h-3.5 shrink-0" />
                              <span className="truncate">Configure</span>
                            </button>

                            {connector.status === 'unavailable' ? (
                              <button
                                type="button"
                                onClick={() => void fetchStatuses(true)}
                                disabled={isRefreshing}
                                className="h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border bg-white/80 hover:bg-white dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border-slate-200/80 dark:border-white/[0.09] text-slate-700 dark:text-zinc-200 transition cursor-pointer disabled:opacity-50"
                              >
                                <RefreshCw
                                  className={`w-3.5 h-3.5 shrink-0 ${
                                    isRefreshing ? 'animate-spin' : ''
                                  }`}
                                />
                                <span className="truncate">Retry</span>
                              </button>
                            ) : (
                              <button
                                type="button"
                                onClick={() => openPanel(connector.testPanelKey)}
                                aria-pressed={isTestActive}
                                className={`h-8 px-2.5 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 border transition cursor-pointer ${
                                  isTestActive
                                    ? 'bg-slate-900 text-white border-slate-900 dark:bg-white dark:text-slate-950 dark:border-white'
                                    : 'bg-white/80 hover:bg-white dark:bg-white/[0.04] dark:hover:bg-white/[0.09] border-slate-200/80 dark:border-white/[0.09] text-slate-700 dark:text-zinc-200'
                                }`}
                              >
                                <Sparkles className="w-3.5 h-3.5 shrink-0 opacity-80" />
                                <span className="truncate">{connector.testLabel}</span>
                              </button>
                            )}
                          </div>
                        </article>
                      );
                    })}
                  </div>
                )}

                {/* Collapsed-by-default Opt-In Storefront Connectors (Disabled by default) */}
                {!isLoading && (activeCategory === 'all' || activeCategory === 'ecosystem') && (
                  <div className="salon-tahoe-grid-card rounded-2xl p-3.5 space-y-3">
                    <button
                      type="button"
                      onClick={() => setShowOptInStorefronts((prev) => !prev)}
                      className="w-full flex items-center justify-between gap-2 text-left cursor-pointer"
                    >
                      <div className="flex items-center gap-2 min-w-0">
                        <Store className="w-4 h-4 text-slate-600 dark:text-zinc-300 shrink-0" />
                        <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                          Opt-In Storefront Connectors (Disabled by Default)
                        </span>
                        <span className="px-2 py-0.5 rounded-full text-[10px] font-semibold bg-slate-100 dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300">
                          Shopify &amp; WooCommerce
                        </span>
                      </div>
                      <ChevronDown
                        className={`w-4 h-4 text-slate-500 transition-transform ${
                          showOptInStorefronts ? 'rotate-180' : ''
                        }`}
                      />
                    </button>

                    {showOptInStorefronts && (
                      <div className="grid grid-cols-1 @[560px]:grid-cols-2 gap-3 pt-1">
                        <div className="salon-tahoe-inset-well rounded-xl p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                              Shopify Storefront
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {ecosystemStatus?.shopify?.optInEnabled
                                ? `Opted In · ${ecosystemStatus.shopify.shopDomain || 'Connected'}`
                                : 'Off by default · Opt in only for D2C retail stores'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openPanel('config-shopify')}
                            className="h-8 px-3 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer shrink-0"
                          >
                            Configure
                          </button>
                        </div>

                        <div className="salon-tahoe-inset-well rounded-xl p-3 flex items-center justify-between gap-3">
                          <div className="min-w-0">
                            <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                              WooCommerce
                            </div>
                            <div className="text-[11px] text-slate-500 dark:text-zinc-400">
                              {ecosystemStatus?.woocommerce?.optInEnabled
                                ? `Opted In · ${ecosystemStatus.woocommerce.storeUrl || 'Connected'}`
                                : 'Off by default · Opt in only for WordPress stores'}
                            </div>
                          </div>
                          <button
                            type="button"
                            onClick={() => openPanel('config-woocommerce')}
                            className="h-8 px-3 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/85 dark:bg-white/[0.06] text-xs font-semibold text-slate-800 dark:text-zinc-100 cursor-pointer shrink-0"
                          >
                            Configure
                          </button>
                        </div>
                      </div>
                    )}
                  </div>
                )}
              </div>
            </div>

            {/* Unified Adaptive Split Inspector (Configure + Test Drawers) */}
            <SalonSplitInspector
              workspaceId="connectors-workspace"
              surface="glass"
              size="wide"
              isOpen={activePanel !== null}
              panelKey={activePanel}
              onClose={closePanel}
              ariaLabel={activePanelMeta?.title || 'Connector Inspector'}
            >
              {activePanel && activePanelMeta && (
                <div className="flex flex-col flex-initial min-h-0 max-h-full overflow-hidden">
                  {/* Pinned Drawer Header */}
                  <div className="px-4 py-3 border-b border-slate-200/70 dark:border-white/[0.08] flex items-start justify-between gap-2.5 shrink-0">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <div
                        className={`w-8 h-8 rounded-xl border flex items-center justify-center shrink-0 mt-0.5 ${activePanelMeta.iconBg}`}
                      >
                        {activePanelMeta.icon}
                      </div>
                      <div className="min-w-0">
                        <h3 className="text-sm font-bold text-slate-950 dark:text-white leading-snug whitespace-normal break-words">
                          {activePanelMeta.title}
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5 leading-snug whitespace-normal break-words">
                          {activePanelMeta.subtitle}
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={closePanel}
                      aria-label="Close panel"
                      data-tahoe-tooltip="Close panel"
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] transition cursor-pointer shrink-0"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Scrollable Drawer Content */}
                  <div className="flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none px-4 py-3.5 space-y-3.5 text-xs">
                    {/* ── CONFIG 0: CASHFREE PAYMENTS (2026-01-01) ── */}
                    {activePanel === 'config-cashfree' && (
                      <>
                        <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 dark:text-zinc-200">
                              Setup Guide (PG API v6 · 2026-01-01)
                            </span>
                            <a
                              href="https://merchant.cashfree.com/auth/login/pg/developers/api-keys"
                              target="_blank"
                              rel="noreferrer"
                              data-tahoe-tooltip="Open Cashfree API Keys in a new tab"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 hover:underline"
                            >
                              <span>Cashfree Dashboard</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                            <li>Open Cashfree Dashboard → Developers → API Keys (Sandbox or Production).</li>
                            <li>Copy App ID and Secret Key below (also set env vars in production).</li>
                            <li>
                              Add webhook URL below (version <code className="font-mono">2025-01-01</code>) and subscribe to{' '}
                              <code className="font-mono">PAYMENT_SUCCESS_WEBHOOK</code> &amp;{' '}
                              <code className="font-mono">PAYMENT_LINK_EVENT</code>.
                            </li>
                          </ol>
                        </div>

                        <div className="space-y-1">
                          <label className={FIELD_LABEL_CLASS}>Cashfree Webhook Endpoint</label>
                          <div className="flex items-center gap-2">
                            <div
                              title={cashfreeWebhookUrl}
                              data-tahoe-tooltip={cashfreeWebhookUrl}
                              className="flex-1 min-w-0 px-2.5 py-2 rounded-xl salon-tahoe-inset-well font-mono text-[11px] text-slate-900 dark:text-zinc-100 truncate"
                            >
                              {cashfreeWebhookUrl}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void copyToClipboard(
                                  cashfreeWebhookUrl,
                                  'cf_webhook',
                                  'Cashfree webhook URL copied'
                                )
                              }
                              data-tahoe-tooltip="Copy Cashfree webhook URL"
                              className={COPY_MINI_BTN}
                            >
                              {copiedKey === 'cf_webhook' ? (
                                <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedKey === 'cf_webhook' ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>

                        <form
                          id="connector-cf-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleSaveCashfreeConfig}
                          className="space-y-3"
                        >
                          <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                            <TahoeSwitchRow
                              checked={cfEnabled}
                              onChange={setCfEnabled}
                              title="Enable Cashfree Payments"
                              description="Primary India gateway for UPI, Cards, Netbanking & WhatsApp Pay"
                              size="mini"
                            />
                          </div>

                          <div>
                            <label htmlFor="cf-env" className={FIELD_LABEL_CLASS}>
                              Environment
                            </label>
                            <SalonSelect
                              id="cf-env"
                              aria-label="Cashfree environment"
                              value={cfEnvironment}
                              onValueChange={(val) =>
                                setCfEnvironment(val === 'production' ? 'production' : 'sandbox')
                              }
                              className={FIELD_INPUT_CLASS}
                            >
                              <option value="sandbox">Sandbox (sandbox.cashfree.com)</option>
                              <option value="production">Production (api.cashfree.com)</option>
                            </SalonSelect>
                          </div>

                          <div>
                            <label htmlFor="cf-app-id" className={FIELD_LABEL_CLASS}>
                              Cashfree App ID (x-client-id)
                            </label>
                            <input
                              id="cf-app-id"
                              name="cfAppId"
                              type="text"
                              data-field-label="Cashfree App ID"
                              placeholder="Enter Cashfree App ID"
                              value={cfAppId}
                              onChange={(e) => setCfAppId(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} font-mono`}
                            />
                          </div>

                          <div>
                            <label htmlFor="cf-secret-key" className={FIELD_LABEL_CLASS}>
                              Cashfree Secret Key (x-client-secret)
                            </label>
                            <div className="relative">
                              <input
                                id="cf-secret-key"
                                name="cfSecretKey"
                                type={showCfSecret ? 'text' : 'password'}
                                autoComplete="off"
                                data-field-label="Cashfree Secret Key"
                                placeholder={
                                  gatewayStatus?.cashfree?.hasSecretKey
                                    ? 'Leave blank to keep vaulted secret'
                                    : 'Enter Cashfree secret key'
                                }
                                value={cfSecretKey}
                                onChange={(e) => setCfSecretKey(e.target.value)}
                                className={`${FIELD_INPUT_CLASS} font-mono pr-9`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowCfSecret((v) => !v)}
                                aria-label={showCfSecret ? 'Hide Cashfree secret key' : 'Show Cashfree secret key'}
                                aria-pressed={showCfSecret}
                                data-tahoe-tooltip={showCfSecret ? 'Hide secret' : 'Show secret'}
                                className={SECRET_TOGGLE_BTN_CLASS}
                              >
                                {showCfSecret ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label htmlFor="cf-webhook-secret" className={FIELD_LABEL_CLASS}>
                              Webhook Secret (Optional — defaults to Secret Key)
                            </label>
                            <div className="relative">
                              <input
                                id="cf-webhook-secret"
                                name="cfWebhookSecret"
                                type={showCfWebhookSecret ? 'text' : 'password'}
                                autoComplete="off"
                                placeholder={
                                  gatewayStatus?.cashfree?.hasWebhookSecret
                                    ? 'Leave blank to keep vaulted secret'
                                    : 'Defaults to Secret Key'
                                }
                                value={cfWebhookSecret}
                                onChange={(e) => setCfWebhookSecret(e.target.value)}
                                className={`${FIELD_INPUT_CLASS} font-mono pr-9`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowCfWebhookSecret((v) => !v)}
                                aria-label={showCfWebhookSecret ? 'Hide webhook secret' : 'Show webhook secret'}
                                aria-pressed={showCfWebhookSecret}
                                data-tahoe-tooltip={showCfWebhookSecret ? 'Hide secret' : 'Show secret'}
                                className={SECRET_TOGGLE_BTN_CLASS}
                              >
                                {showCfWebhookSecret ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                          </div>

                          <div>
                            <label htmlFor="cf-wa-pay" className={FIELD_LABEL_CLASS}>
                              Meta WhatsApp Pay Config Name (Optional)
                            </label>
                            <input
                              id="cf-wa-pay"
                              name="cfWaPayConfig"
                              type="text"
                              placeholder="e.g. cashfree-prod-config"
                              value={cfWaPayConfig}
                              onChange={(e) => setCfWaPayConfig(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} font-mono`}
                            />
                          </div>

                          {configError && (
                            <div className={ERROR_BANNER_CLASS}>
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>{configError}</span>
                            </div>
                          )}
                        </form>
                      </>
                    )}

                    {/* ── CONFIG 1: RAZORPAY ── */}
                    {activePanel === 'config-razorpay' && (
                      <>
                        <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 dark:text-zinc-200">
                              Setup Guide
                            </span>
                            <a
                              href="https://dashboard.razorpay.com/app/keys"
                              target="_blank"
                              rel="noreferrer"
                              data-tahoe-tooltip="Open Razorpay API Keys in a new tab"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 hover:underline"
                            >
                              <span>Razorpay Keys</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                            <li>Open Razorpay Dashboard, go to Settings, API Keys, and generate keys.</li>
                            <li>Paste your Key ID and Key Secret below.</li>
                            <li>
                              Add a webhook using the endpoint below and subscribe to{' '}
                              <code className="font-mono">payment_link.paid</code>,{' '}
                              <code className="font-mono">order.paid</code>, and{' '}
                              <code className="font-mono">payment.captured</code>.
                            </li>
                          </ol>
                        </div>

                        <div className="space-y-1">
                          <label className={FIELD_LABEL_CLASS}>Webhook Endpoint</label>
                          <div className="flex items-center gap-2">
                            <div
                              title={razorpayWebhookUrl}
                              data-tahoe-tooltip={razorpayWebhookUrl}
                              className="flex-1 min-w-0 px-2.5 py-2 rounded-xl salon-tahoe-inset-well font-mono text-[11px] text-slate-900 dark:text-zinc-100 truncate"
                            >
                              {razorpayWebhookUrl}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void copyToClipboard(
                                  razorpayWebhookUrl,
                                  'rzp_webhook',
                                  'Razorpay webhook URL copied'
                                )
                              }
                              data-tahoe-tooltip="Copy Razorpay webhook URL"
                              className={COPY_MINI_BTN}
                            >
                              {copiedKey === 'rzp_webhook' ? (
                                <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedKey === 'rzp_webhook' ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>

                        <form
                          id="connector-rzp-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleSaveRazorpayConfig}
                          className="space-y-3"
                        >
                          <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                            <TahoeSwitchRow
                              checked={rzpEnabled}
                              onChange={setRzpEnabled}
                              title="Enable Razorpay Gateway"
                              description="Turn off to pause payment links without deleting vaulted keys."
                              size="mini"
                            />
                          </div>

                          <div>
                            <label htmlFor="rzp-key-id" className={FIELD_LABEL_CLASS}>
                              Razorpay Key ID
                            </label>
                            <input
                              id="rzp-key-id"
                              name="rzpKeyId"
                              type="text"
                              data-field-label="Razorpay Key ID"
                              placeholder="rzp_live_..."
                              value={rzpConfigKeyId}
                              onChange={(e) => setRzpConfigKeyId(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} font-mono`}
                            />
                          </div>

                          <div>
                            <label htmlFor="rzp-key-secret" className={FIELD_LABEL_CLASS}>
                              Razorpay Key Secret
                            </label>
                            <div className="relative">
                              <input
                                id="rzp-key-secret"
                                name="rzpKeySecret"
                                type={showRzpSecret ? 'text' : 'password'}
                                autoComplete="off"
                                data-field-label="Razorpay Key Secret"
                                placeholder={
                                  gatewayStatus?.razorpay?.hasKeySecret ||
                                  gatewayStatus?.razorpay?.hasSecretKey
                                    ? 'Leave blank to keep vaulted secret'
                                    : 'Enter key secret'
                                }
                                value={rzpConfigKeySecret}
                                onChange={(e) => setRzpConfigKeySecret(e.target.value)}
                                className={`${FIELD_INPUT_CLASS} font-mono pr-9`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowRzpSecret((v) => !v)}
                                aria-label={showRzpSecret ? 'Hide Razorpay key secret' : 'Show Razorpay key secret'}
                                aria-pressed={showRzpSecret}
                                data-tahoe-tooltip={showRzpSecret ? 'Hide secret' : 'Show secret'}
                                className={SECRET_TOGGLE_BTN_CLASS}
                              >
                                {showRzpSecret ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            {(gatewayStatus?.razorpay?.hasKeySecret ||
                              gatewayStatus?.razorpay?.hasSecretKey) && (
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                Saved secret vaulted — leave blank to keep existing
                              </p>
                            )}
                          </div>

                          <div>
                            <label htmlFor="rzp-webhook-secret" className={FIELD_LABEL_CLASS}>
                              Webhook Secret (HMAC-SHA256)
                            </label>
                            <div className="relative">
                              <input
                                id="rzp-webhook-secret"
                                name="rzpWebhookSecret"
                                type={showRzpWebhookSecret ? 'text' : 'password'}
                                autoComplete="off"
                                data-field-label="Webhook Secret"
                                placeholder={
                                  gatewayStatus?.razorpay?.hasWebhookSecret
                                    ? 'Leave blank to keep vaulted secret'
                                    : 'Optional webhook signing secret'
                                }
                                value={rzpConfigWebhookSecret}
                                onChange={(e) => setRzpConfigWebhookSecret(e.target.value)}
                                className={`${FIELD_INPUT_CLASS} font-mono pr-9`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowRzpWebhookSecret((v) => !v)}
                                aria-label={
                                  showRzpWebhookSecret
                                    ? 'Hide Razorpay webhook secret'
                                    : 'Show Razorpay webhook secret'
                                }
                                aria-pressed={showRzpWebhookSecret}
                                data-tahoe-tooltip={
                                  showRzpWebhookSecret ? 'Hide secret' : 'Show secret'
                                }
                                className={SECRET_TOGGLE_BTN_CLASS}
                              >
                                {showRzpWebhookSecret ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            {gatewayStatus?.razorpay?.hasWebhookSecret && (
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                Saved secret vaulted — leave blank to keep existing
                              </p>
                            )}
                          </div>

                          {configError && (
                            <div className={ERROR_BANNER_CLASS}>
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>{configError}</span>
                            </div>
                          )}
                        </form>
                      </>
                    )}

                    {/* ── CONFIG 2: STRIPE ── */}
                    {activePanel === 'config-stripe' && (
                      <>
                        <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 dark:text-zinc-200">
                              Setup Guide
                            </span>
                            <a
                              href="https://dashboard.stripe.com/apikeys"
                              target="_blank"
                              rel="noreferrer"
                              data-tahoe-tooltip="Open Stripe API Keys in a new tab"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 hover:underline"
                            >
                              <span>Stripe API Keys</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                            <li>Open Stripe Dashboard under Developers and API Keys.</li>
                            <li>
                              Copy your Publishable key (<code className="font-mono">pk_live</code>)
                              and Secret key (<code className="font-mono">sk_live</code>).
                            </li>
                            <li>
                              Create a webhook endpoint with the URL below and listen for{' '}
                              <code className="font-mono">checkout.session.completed</code> and{' '}
                              <code className="font-mono">payment_intent.succeeded</code>.
                            </li>
                          </ol>
                        </div>

                        <div className="space-y-1">
                          <label className={FIELD_LABEL_CLASS}>Stripe Webhook Endpoint</label>
                          <div className="flex items-center gap-2">
                            <div
                              title={stripeWebhookUrl}
                              data-tahoe-tooltip={stripeWebhookUrl}
                              className="flex-1 min-w-0 px-2.5 py-2 rounded-xl salon-tahoe-inset-well font-mono text-[11px] text-slate-900 dark:text-zinc-100 truncate"
                            >
                              {stripeWebhookUrl}
                            </div>
                            <button
                              type="button"
                              onClick={() =>
                                void copyToClipboard(
                                  stripeWebhookUrl,
                                  'stripe_webhook',
                                  'Stripe webhook URL copied'
                                )
                              }
                              data-tahoe-tooltip="Copy Stripe webhook URL"
                              className={COPY_MINI_BTN}
                            >
                              {copiedKey === 'stripe_webhook' ? (
                                <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                              ) : (
                                <Copy className="w-3.5 h-3.5" />
                              )}
                              <span>{copiedKey === 'stripe_webhook' ? 'Copied' : 'Copy'}</span>
                            </button>
                          </div>
                        </div>

                        <form
                          id="connector-stripe-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleSaveStripeConfig}
                          className="space-y-3"
                        >
                          <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                            <TahoeSwitchRow
                              checked={stripeEnabled}
                              onChange={setStripeEnabled}
                              title="Enable Stripe International"
                              description="Turn off to disable cross-border checkout without clearing saved keys."
                              size="mini"
                            />
                          </div>

                          <div>
                            <label htmlFor="stripe-pub-key" className={FIELD_LABEL_CLASS}>
                              Stripe Publishable Key
                            </label>
                            <input
                              id="stripe-pub-key"
                              name="stripePublishableKey"
                              type="text"
                              data-field-label="Stripe Publishable Key"
                              placeholder="pk_live_..."
                              value={stripePublishableKey}
                              onChange={(e) => setStripePublishableKey(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} font-mono`}
                            />
                          </div>

                          <div>
                            <label htmlFor="stripe-secret-key" className={FIELD_LABEL_CLASS}>
                              Stripe Secret Key
                            </label>
                            <div className="relative">
                              <input
                                id="stripe-secret-key"
                                name="stripeSecretKey"
                                type={showStripeSecret ? 'text' : 'password'}
                                autoComplete="off"
                                data-field-label="Stripe Secret Key"
                                placeholder={
                                  gatewayStatus?.stripe?.hasSecretKey
                                    ? 'Leave blank to keep vaulted secret'
                                    : 'sk_live_...'
                                }
                                value={stripeSecretKey}
                                onChange={(e) => setStripeSecretKey(e.target.value)}
                                className={`${FIELD_INPUT_CLASS} font-mono pr-9`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowStripeSecret((v) => !v)}
                                aria-label={
                                  showStripeSecret
                                    ? 'Hide Stripe secret key'
                                    : 'Show Stripe secret key'
                                }
                                aria-pressed={showStripeSecret}
                                data-tahoe-tooltip={
                                  showStripeSecret ? 'Hide secret' : 'Show secret'
                                }
                                className={SECRET_TOGGLE_BTN_CLASS}
                              >
                                {showStripeSecret ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            {gatewayStatus?.stripe?.hasSecretKey && (
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                Saved secret vaulted — leave blank to keep existing
                              </p>
                            )}
                          </div>

                          <div>
                            <label htmlFor="stripe-webhook-secret" className={FIELD_LABEL_CLASS}>
                              Signing Secret (whsec)
                            </label>
                            <div className="relative">
                              <input
                                id="stripe-webhook-secret"
                                name="stripeWebhookSecret"
                                type={showStripeWebhookSecret ? 'text' : 'password'}
                                autoComplete="off"
                                data-field-label="Stripe Signing Secret"
                                placeholder={
                                  gatewayStatus?.stripe?.hasWebhookSecret
                                    ? 'Leave blank to keep vaulted secret'
                                    : 'whsec_...'
                                }
                                value={stripeWebhookSecret}
                                onChange={(e) => setStripeWebhookSecret(e.target.value)}
                                className={`${FIELD_INPUT_CLASS} font-mono pr-9`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowStripeWebhookSecret((v) => !v)}
                                aria-label={
                                  showStripeWebhookSecret
                                    ? 'Hide Stripe signing secret'
                                    : 'Show Stripe signing secret'
                                }
                                aria-pressed={showStripeWebhookSecret}
                                data-tahoe-tooltip={
                                  showStripeWebhookSecret ? 'Hide secret' : 'Show secret'
                                }
                                className={SECRET_TOGGLE_BTN_CLASS}
                              >
                                {showStripeWebhookSecret ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            {gatewayStatus?.stripe?.hasWebhookSecret && (
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                Saved secret vaulted — leave blank to keep existing
                              </p>
                            )}
                          </div>

                          {configError && (
                            <div className={ERROR_BANNER_CLASS}>
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>{configError}</span>
                            </div>
                          )}
                        </form>
                      </>
                    )}

                    {/* ── CONFIG 3: DIRECT NPCI UPI ── */}
                    {activePanel === 'config-upi' && (
                      <form
                        id="connector-upi-form"
                        ref={activeFormRef}
                        noValidate
                        onSubmit={handleSaveUpiConfig}
                        className="space-y-3"
                      >
                        <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                          <TahoeSwitchRow
                            checked={upiEnabled}
                            onChange={setUpiEnabled}
                            title="Enable Direct NPCI UPI"
                            description="Generate zero-commission UPI QR codes and deep links to your VPA."
                            size="mini"
                          />
                        </div>

                        <div>
                          <label htmlFor="upi-vpa" className={FIELD_LABEL_CLASS}>
                            Merchant UPI VPA (Virtual Payment Address)
                          </label>
                          <input
                            id="upi-vpa"
                            name="upiVpa"
                            type="text"
                            data-field-label="Merchant UPI VPA"
                            placeholder="merchant@upi"
                            value={upiVpa}
                            onChange={(e) => setUpiVpa(e.target.value)}
                            className={`${FIELD_INPUT_CLASS} font-mono`}
                          />
                        </div>

                        <div>
                          <label htmlFor="upi-payee" className={FIELD_LABEL_CLASS}>
                            Payee Display Name
                          </label>
                          <input
                            id="upi-payee"
                            name="upiPayee"
                            type="text"
                            data-field-label="Payee Display Name"
                            placeholder="Business Name"
                            value={upiPayee}
                            onChange={(e) => setUpiPayee(e.target.value)}
                            className={FIELD_INPUT_CLASS}
                          />
                        </div>

                        {configError && (
                          <div className={ERROR_BANNER_CLASS}>
                            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                            <span>{configError}</span>
                          </div>
                        )}
                      </form>
                    )}

                    {/* ── CONFIG 4: META ADS & CAPI ── */}
                    {activePanel === 'config-meta' && (
                      <>
                        <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1.5">
                          <div className="flex items-center justify-between gap-2">
                            <span className="font-semibold text-slate-800 dark:text-zinc-200">
                              Meta Setup Guide (Graph v22.0)
                            </span>
                            <a
                              href="https://business.facebook.com/events_manager2"
                              target="_blank"
                              rel="noreferrer"
                              data-tahoe-tooltip="Open Meta Events Manager in a new tab"
                              className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 hover:underline"
                            >
                              <span>Events Manager</span>
                              <ExternalLink className="w-3 h-3" />
                            </a>
                          </div>
                          <ol className="list-decimal pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                            <li>Open Events Manager, choose your Dataset or Pixel, and open Settings.</li>
                            <li>Under Conversions API, generate a System User Access Token.</li>
                            <li>
                              In Meta App Dashboard Webhooks, subscribe to{' '}
                              <code className="font-mono">leadgen</code> using the URL and verify token below.
                            </li>
                          </ol>
                        </div>

                        <div className="space-y-2.5">
                          <div>
                            <label className={FIELD_LABEL_CLASS}>Lead Ads Webhook URL</label>
                            <div className="flex items-center gap-2">
                              <div
                                title={metaWebhookUrl}
                                data-tahoe-tooltip={metaWebhookUrl}
                                className="flex-1 min-w-0 px-2.5 py-2 rounded-xl salon-tahoe-inset-well font-mono text-[11px] text-slate-900 dark:text-zinc-100 truncate"
                              >
                                {metaWebhookUrl}
                              </div>
                              <button
                                type="button"
                                onClick={() =>
                                  void copyToClipboard(
                                    metaWebhookUrl,
                                    'meta_webhook',
                                    'Meta webhook URL copied'
                                  )
                                }
                                data-tahoe-tooltip="Copy Meta Lead Ads webhook URL"
                                className={COPY_MINI_BTN}
                              >
                                {copiedKey === 'meta_webhook' ? (
                                  <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{copiedKey === 'meta_webhook' ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                          </div>

                          <div>
                            <label className={FIELD_LABEL_CLASS}>Webhook Verify Token</label>
                            <div className="flex items-center gap-2">
                              <div
                                title={metaVerifyToken || 'Unavailable'}
                                data-tahoe-tooltip={metaVerifyToken || 'Unavailable'}
                                className="flex-1 min-w-0 px-2.5 py-2 rounded-xl salon-tahoe-inset-well font-mono text-[11px] text-slate-900 dark:text-zinc-100 truncate"
                              >
                                {metaVerifyToken || 'Unavailable until status loads'}
                              </div>
                              <button
                                type="button"
                                disabled={!metaVerifyToken}
                                onClick={() =>
                                  void copyToClipboard(
                                    metaVerifyToken,
                                    'meta_verify_token',
                                    'Webhook verify token copied'
                                  )
                                }
                                data-tahoe-tooltip="Copy Meta webhook verify token"
                                className={`${COPY_MINI_BTN} disabled:opacity-45 disabled:cursor-not-allowed`}
                              >
                                {copiedKey === 'meta_verify_token' ? (
                                  <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                                ) : (
                                  <Copy className="w-3.5 h-3.5" />
                                )}
                                <span>{copiedKey === 'meta_verify_token' ? 'Copied' : 'Copy'}</span>
                              </button>
                            </div>
                          </div>
                        </div>

                        <form
                          id="connector-meta-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleSaveMetaCapiConfig}
                          className="space-y-3"
                        >
                          <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                            <TahoeSwitchRow
                              checked={metaEnabled}
                              onChange={setMetaEnabled}
                              title="Enable Meta Conversions API"
                              description="Turn off to pause server-side conversion dispatches."
                              size="mini"
                            />
                          </div>

                          <div>
                            <label htmlFor="meta-pixel-id" className={FIELD_LABEL_CLASS}>
                              Meta Pixel ID / Dataset ID
                            </label>
                            <input
                              id="meta-pixel-id"
                              name="metaPixelId"
                              type="text"
                              data-field-label="Meta Pixel ID"
                              placeholder="192830192830192"
                              value={metaPixelId}
                              onChange={(e) => setMetaPixelId(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
                            />
                          </div>

                          <div>
                            <label htmlFor="meta-access-token" className={FIELD_LABEL_CLASS}>
                              Conversions API Access Token
                            </label>
                            <div className="relative">
                              <input
                                id="meta-access-token"
                                name="metaAccessToken"
                                type={showMetaToken ? 'text' : 'password'}
                                autoComplete="off"
                                data-field-label="Conversions API Access Token"
                                placeholder={
                                  metaStatus?.hasAccessToken
                                    ? 'Leave blank to keep vaulted token'
                                    : 'EAAG...'
                                }
                                value={metaAccessToken}
                                onChange={(e) => setMetaAccessToken(e.target.value)}
                                className={`${FIELD_INPUT_CLASS} font-mono pr-9`}
                              />
                              <button
                                type="button"
                                onClick={() => setShowMetaToken((v) => !v)}
                                aria-label={
                                  showMetaToken
                                    ? 'Hide Meta access token'
                                    : 'Show Meta access token'
                                }
                                aria-pressed={showMetaToken}
                                data-tahoe-tooltip={showMetaToken ? 'Hide secret' : 'Show secret'}
                                className={SECRET_TOGGLE_BTN_CLASS}
                              >
                                {showMetaToken ? (
                                  <EyeOff className="w-3.5 h-3.5" />
                                ) : (
                                  <Eye className="w-3.5 h-3.5" />
                                )}
                              </button>
                            </div>
                            {metaStatus?.hasAccessToken && (
                              <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                Saved secret vaulted — leave blank to keep existing
                              </p>
                            )}
                          </div>

                          <div>
                            <label htmlFor="meta-test-code" className={FIELD_LABEL_CLASS}>
                              Test Event Code (Optional)
                            </label>
                            <input
                              id="meta-test-code"
                              name="metaTestCode"
                              type="text"
                              data-field-label="Test Event Code"
                              placeholder="TEST12345"
                              value={metaTestCode}
                              onChange={(e) => setMetaTestCode(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} font-mono`}
                            />
                          </div>

                          {configError && (
                            <div className={ERROR_BANNER_CLASS}>
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>{configError}</span>
                            </div>
                          )}
                        </form>
                      </>
                    )}

                    {/* ── CONFIG 5: TELEPHONY (PLIVO | TWILIO) ── */}
                    {activePanel === 'config-telephony' && (
                      <>
                        <div className="space-y-1.5">
                          <label className={FIELD_LABEL_CLASS}>Voice Trunk Provider</label>
                          <SalonSegmentedControl
                            layoutId="connector-telephony-provider-tab"
                            ariaLabel="Select telephony provider"
                            equalWidth
                            value={telephonyProviderTab}
                            onChange={(val) => {
                              setTelephonyProviderTab(val as 'plivo' | 'twilio');
                              setConfigError(null);
                              setValidationError(null);
                            }}
                            options={[
                              { value: 'plivo', label: 'Plivo' },
                              { value: 'twilio', label: 'Twilio' },
                            ]}
                          />
                        </div>

                        {telephonyProviderTab === 'plivo' ? (
                          <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                Plivo India Managed Line
                              </span>
                              <a
                                href="https://console.plivo.com"
                                target="_blank"
                                rel="noreferrer"
                                data-tahoe-tooltip="Open Plivo Console in a new tab"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 hover:underline"
                              >
                                <span>Plivo Console</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                            <ul className="list-disc pl-4 space-y-0.5 text-[11px] text-slate-600 dark:text-zinc-400 tabular-nums leading-relaxed">
                              <li>
                                Dedicated +91 line: ₹279/mo + ₹400 one-time KYC setup, includes 840
                                Calling Credits (70 mins/mo at 12 Cr/min).
                              </li>
                              <li>
                                Calling Credits available:{' '}
                                <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                  {callingCreditsTotal.toLocaleString('en-IN')} Cr
                                </span>
                                {telephonyStatus?.didActive ? ' · Managed DID Active' : ''}
                              </li>
                              <li>
                                Free native recording with Soniox STT and Gemini AI call notes.
                              </li>
                            </ul>
                          </div>
                        ) : (
                          <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1.5">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                Twilio Fallback Credentials
                              </span>
                              <a
                                href="https://console.twilio.com"
                                target="_blank"
                                rel="noreferrer"
                                data-tahoe-tooltip="Open Twilio Console in a new tab"
                                className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 hover:underline"
                              >
                                <span>Twilio Console</span>
                                <ExternalLink className="w-3 h-3" />
                              </a>
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                              Connect your own Twilio Account SID, Auth Token, and voice-enabled
                              caller ID for international routing or fallback trunks.
                            </p>
                          </div>
                        )}

                        <form
                          id="connector-telephony-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleSaveTelephonyConfig}
                          className="space-y-3"
                        >
                          {telephonyProviderTab === 'plivo' ? (
                            <>
                              <div>
                                <label htmlFor="plivo-auth-id" className={FIELD_LABEL_CLASS}>
                                  Plivo Auth ID
                                </label>
                                <input
                                  id="plivo-auth-id"
                                  name="plivoAuthId"
                                  type="text"
                                  data-field-label="Plivo Auth ID"
                                  placeholder="MA..."
                                  value={plivoAuthId}
                                  onChange={(e) => setPlivoAuthId(e.target.value)}
                                  className={`${FIELD_INPUT_CLASS} font-mono`}
                                />
                              </div>

                              <div>
                                <label htmlFor="plivo-auth-token" className={FIELD_LABEL_CLASS}>
                                  Plivo Auth Token
                                </label>
                                <div className="relative">
                                  <input
                                    id="plivo-auth-token"
                                    name="plivoAuthToken"
                                    type={showPlivoToken ? 'text' : 'password'}
                                    autoComplete="off"
                                    data-field-label="Plivo Auth Token"
                                    placeholder={
                                      telephonyStatus?.hasPlivoToken
                                        ? 'Leave blank to keep vaulted token'
                                        : 'Enter Plivo auth token'
                                    }
                                    value={plivoAuthToken}
                                    onChange={(e) => setPlivoAuthToken(e.target.value)}
                                    className={`${FIELD_INPUT_CLASS} font-mono pr-9`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowPlivoToken((v) => !v)}
                                    aria-label={
                                      showPlivoToken
                                        ? 'Hide Plivo auth token'
                                        : 'Show Plivo auth token'
                                    }
                                    aria-pressed={showPlivoToken}
                                    data-tahoe-tooltip={
                                      showPlivoToken ? 'Hide secret' : 'Show secret'
                                    }
                                    className={SECRET_TOGGLE_BTN_CLASS}
                                  >
                                    {showPlivoToken ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                                {telephonyStatus?.hasPlivoToken && (
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                    Saved secret vaulted — leave blank to keep existing
                                  </p>
                                )}
                              </div>

                              <div>
                                <label htmlFor="plivo-app-id" className={FIELD_LABEL_CLASS}>
                                  Plivo Voice App ID (Optional)
                                </label>
                                <input
                                  id="plivo-app-id"
                                  name="plivoAppId"
                                  type="text"
                                  data-field-label="Plivo Voice App ID"
                                  placeholder="Optional Plivo XML App ID"
                                  value={plivoAppId}
                                  onChange={(e) => setPlivoAppId(e.target.value)}
                                  className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
                                />
                              </div>

                              <div>
                                <label htmlFor="plivo-phone" className={FIELD_LABEL_CLASS}>
                                  Plivo Outbound Caller ID
                                </label>
                                <input
                                  id="plivo-phone"
                                  name="plivoPhoneNumber"
                                  type="text"
                                  data-field-label="Plivo Caller ID"
                                  placeholder="+91 80 4568 0000"
                                  value={plivoPhoneNumber}
                                  onChange={(e) => setPlivoPhoneNumber(e.target.value)}
                                  className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
                                />
                              </div>

                              <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                                <TahoeSwitchRow
                                  checked={simForwardingEnabled}
                                  onChange={setSimForwardingEnabled}
                                  title="SIM Bridge Forwarding"
                                  description="Bridge calls to mobile SIM when browser WebRTC is unavailable."
                                  size="mini"
                                />
                              </div>
                            </>
                          ) : (
                            <>
                              <div>
                                <label htmlFor="twilio-sid" className={FIELD_LABEL_CLASS}>
                                  Twilio Account SID
                                </label>
                                <input
                                  id="twilio-sid"
                                  name="twilioAccountSid"
                                  type="text"
                                  data-field-label="Twilio Account SID"
                                  placeholder="AC..."
                                  value={twilioSid}
                                  onChange={(e) => setTwilioSid(e.target.value)}
                                  className={`${FIELD_INPUT_CLASS} font-mono`}
                                />
                              </div>

                              <div>
                                <label htmlFor="twilio-token" className={FIELD_LABEL_CLASS}>
                                  Twilio Auth Token
                                </label>
                                <div className="relative">
                                  <input
                                    id="twilio-token"
                                    name="twilioAuthToken"
                                    type={showTwilioToken ? 'text' : 'password'}
                                    autoComplete="off"
                                    data-field-label="Twilio Auth Token"
                                    placeholder={
                                      telephonyStatus?.hasTwilioToken
                                        ? 'Leave blank to keep vaulted token'
                                        : 'Enter Twilio auth token'
                                    }
                                    value={twilioAuthToken}
                                    onChange={(e) => setTwilioAuthToken(e.target.value)}
                                    className={`${FIELD_INPUT_CLASS} font-mono pr-9`}
                                  />
                                  <button
                                    type="button"
                                    onClick={() => setShowTwilioToken((v) => !v)}
                                    aria-label={
                                      showTwilioToken
                                        ? 'Hide Twilio auth token'
                                        : 'Show Twilio auth token'
                                    }
                                    aria-pressed={showTwilioToken}
                                    data-tahoe-tooltip={
                                      showTwilioToken ? 'Hide secret' : 'Show secret'
                                    }
                                    className={SECRET_TOGGLE_BTN_CLASS}
                                  >
                                    {showTwilioToken ? (
                                      <EyeOff className="w-3.5 h-3.5" />
                                    ) : (
                                      <Eye className="w-3.5 h-3.5" />
                                    )}
                                  </button>
                                </div>
                                {telephonyStatus?.hasTwilioToken && (
                                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-1">
                                    Saved secret vaulted — leave blank to keep existing
                                  </p>
                                )}
                              </div>

                              <div>
                                <label htmlFor="twilio-phone" className={FIELD_LABEL_CLASS}>
                                  Outbound Caller ID
                                </label>
                                <input
                                  id="twilio-phone"
                                  name="twilioPhoneNumber"
                                  type="text"
                                  data-field-label="Twilio Caller ID"
                                  placeholder="+91 80 4568 0000"
                                  value={twilioPhoneNum}
                                  onChange={(e) => setTwilioPhoneNum(e.target.value)}
                                  className={`${FIELD_INPUT_CLASS} font-mono tabular-nums`}
                                />
                              </div>
                            </>
                          )}

                          {configError && (
                            <div className={ERROR_BANNER_CLASS}>
                              <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                              <span>{configError}</span>
                            </div>
                          )}
                        </form>
                      </>
                    )}

                    {/* ── TEST 0: CASHFREE PAYMENT LINK & ELIGIBILITY ── */}
                    {activePanel === 'test-cashfree' && (
                      <>
                        <form
                          id="test-cashfree-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleGenerateCashfreeLink}
                          className="space-y-3"
                        >
                          <div>
                            <label htmlFor="cf-test-amount" className={FIELD_LABEL_CLASS}>
                              Amount (INR ₹)
                            </label>
                            <input
                              id="cf-test-amount"
                              name="cfTestAmount"
                              type="number"
                              min={1}
                              step="any"
                              required
                              data-field-label="Amount (INR)"
                              value={cfAmount}
                              onChange={(e) => setCfAmount(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} tabular-nums`}
                            />
                          </div>

                          <div>
                            <label htmlFor="cf-test-desc" className={FIELD_LABEL_CLASS}>
                              Payment Description
                            </label>
                            <input
                              id="cf-test-desc"
                              name="cfTestDesc"
                              type="text"
                              required
                              data-field-label="Payment Description"
                              placeholder="Service Payment"
                              value={cfDesc}
                              onChange={(e) => setCfDesc(e.target.value)}
                              className={FIELD_INPUT_CLASS}
                            />
                          </div>

                          <div>
                            <label htmlFor="cf-test-phone" className={FIELD_LABEL_CLASS}>
                              Customer Phone (Optional)
                            </label>
                            <input
                              id="cf-test-phone"
                              name="cfTestPhone"
                              type="tel"
                              data-field-label="Customer Phone"
                              placeholder="+919876543210"
                              value={cfPhone}
                              onChange={(e) => setCfPhone(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} tabular-nums`}
                            />
                          </div>

                          <div className="flex justify-end">
                            <button
                              type="button"
                              disabled={cfLoading}
                              onClick={() => void handleCheckCashfreeEligibility()}
                              className="h-8 px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-slate-700 dark:text-zinc-200 hover:bg-white cursor-pointer disabled:opacity-50"
                            >
                              Check Eligible Payment Modes
                            </button>
                          </div>
                        </form>

                        {cfResult && (
                          <div className="space-y-2">
                            {cfResult.error ? (
                              <div className={ERROR_BANNER_CLASS}>
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{cfResult.error}</span>
                              </div>
                            ) : Array.isArray(cfResult.eligibleMethods) ? (
                              <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1.5">
                                <div className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                                  <span>
                                    Enabled Payment Modes ({cfResult.environment || 'sandbox'})
                                  </span>
                                </div>
                                <div className="flex flex-wrap gap-1.5 pt-0.5">
                                  {cfResult.eligibleMethods.length === 0 ? (
                                    <span className="text-[11px] text-slate-500">
                                      No eligible payment modes returned
                                    </span>
                                  ) : (
                                    cfResult.eligibleMethods.map((m, i) => (
                                      <span
                                        key={`${m.entity_value || i}`}
                                        className="px-2 py-0.5 rounded-md bg-white/90 dark:bg-[#14161c] border border-slate-200/80 dark:border-white/10 text-[11px] font-semibold text-slate-800 dark:text-zinc-200"
                                      >
                                        {m.entity_value}
                                      </span>
                                    ))
                                  )}
                                </div>
                              </div>
                            ) : (
                              <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                                    <span>Cashfree Link Ready</span>
                                  </span>
                                  {cfResult.linkUrl && (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void copyToClipboard(
                                            cfResult.linkUrl || '',
                                            'cf_link',
                                            'Cashfree link copied'
                                          )
                                        }
                                        className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 inline-flex items-center gap-1 cursor-pointer hover:underline"
                                      >
                                        {copiedKey === 'cf_link' ? <Check className="w-3 h-3" /> : <Copy className="w-3 h-3" />}
                                        <span>{copiedKey === 'cf_link' ? 'Copied' : 'Copy'}</span>
                                      </button>
                                      <a
                                        href={cfResult.linkUrl}
                                        target="_blank"
                                        rel="noreferrer"
                                        className="text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white inline-flex items-center"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </a>
                                    </div>
                                  )}
                                </div>
                                <div className="px-2.5 py-2 rounded-lg bg-white/90 dark:bg-[#14161c] border border-slate-200/80 dark:border-white/10 font-mono text-[11px] truncate text-slate-900 dark:text-zinc-100">
                                  {cfResult.linkUrl}
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-zinc-400 tabular-nums">
                                  Status:{' '}
                                  <span className="font-semibold text-[#0f766e] dark:text-teal-400">
                                    {cfResult.status || 'ACTIVE'}
                                  </span>
                                  {cfResult.linkId ? ` · ID: ${cfResult.linkId}` : ''}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* ── TEST 1: RAZORPAY PAYMENT LINK ── */}
                    {activePanel === 'test-razorpay' && (
                      <>
                        <form
                          id="test-razorpay-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleGenerateRazorpayLink}
                          className="space-y-3"
                        >
                          <div>
                            <label htmlFor="rzp-test-amount" className={FIELD_LABEL_CLASS}>
                              Amount (INR ₹)
                            </label>
                            <input
                              id="rzp-test-amount"
                              name="rzpTestAmount"
                              type="number"
                              min={1}
                              step="any"
                              required
                              data-field-label="Amount (INR)"
                              value={rzpAmount}
                              onChange={(e) => setRzpAmount(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} tabular-nums`}
                            />
                          </div>

                          <div>
                            <label htmlFor="rzp-test-desc" className={FIELD_LABEL_CLASS}>
                              Payment Description
                            </label>
                            <input
                              id="rzp-test-desc"
                              name="rzpTestDesc"
                              type="text"
                              required
                              data-field-label="Payment Description"
                              placeholder="Service Payment"
                              value={rzpDesc}
                              onChange={(e) => setRzpDesc(e.target.value)}
                              className={FIELD_INPUT_CLASS}
                            />
                          </div>

                          <div>
                            <label htmlFor="rzp-test-phone" className={FIELD_LABEL_CLASS}>
                              Customer Phone (Optional)
                            </label>
                            <input
                              id="rzp-test-phone"
                              name="rzpTestPhone"
                              type="tel"
                              data-field-label="Customer Phone"
                              placeholder="+919876543210"
                              value={rzpPhone}
                              onChange={(e) => setRzpPhone(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} tabular-nums`}
                            />
                          </div>
                        </form>

                        {rzpResult && (
                          <div className="space-y-2">
                            {rzpResult.error ? (
                              <div className={ERROR_BANNER_CLASS}>
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{rzpResult.error}</span>
                              </div>
                            ) : (
                              <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                                    <span>Payment Link Ready</span>
                                  </span>
                                  <div className="flex items-center gap-1.5">
                                    {rzpResult.shortUrl && (
                                      <>
                                        <button
                                          type="button"
                                          onClick={() =>
                                            void copyToClipboard(
                                              rzpResult.shortUrl || '',
                                              'rzp_link',
                                              'Razorpay link copied'
                                            )
                                          }
                                          data-tahoe-tooltip="Copy payment link"
                                          className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 inline-flex items-center gap-1 cursor-pointer hover:underline"
                                        >
                                          {copiedKey === 'rzp_link' ? (
                                            <Check className="w-3 h-3" />
                                          ) : (
                                            <Copy className="w-3 h-3" />
                                          )}
                                          <span>{copiedKey === 'rzp_link' ? 'Copied' : 'Copy'}</span>
                                        </button>
                                        <a
                                          href={rzpResult.shortUrl}
                                          target="_blank"
                                          rel="noreferrer"
                                          data-tahoe-tooltip="Open Razorpay link in a new tab"
                                          className="text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white inline-flex items-center"
                                        >
                                          <ExternalLink className="w-3.5 h-3.5" />
                                        </a>
                                      </>
                                    )}
                                  </div>
                                </div>
                                <div
                                  title={rzpResult.shortUrl}
                                  data-tahoe-tooltip={rzpResult.shortUrl}
                                  className="px-2.5 py-2 rounded-lg bg-white/90 dark:bg-[#14161c] border border-slate-200/80 dark:border-white/10 font-mono text-[11px] truncate text-slate-900 dark:text-zinc-100"
                                >
                                  {rzpResult.shortUrl}
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-zinc-400 tabular-nums">
                                  Status:{' '}
                                  <span className="font-semibold text-[#0f766e] dark:text-teal-400">
                                    {rzpResult.status || 'created'}
                                  </span>
                                  {rzpResult.paymentLinkId ? ` · ID: ${rzpResult.paymentLinkId}` : ''}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* ── TEST 2: STRIPE CHECKOUT ── */}
                    {activePanel === 'test-stripe' && (
                      <>
                        <form
                          id="test-stripe-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleGenerateStripeSession}
                          className="space-y-3"
                        >
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label htmlFor="stripe-test-amount" className={FIELD_LABEL_CLASS}>
                                Amount
                              </label>
                              <input
                                id="stripe-test-amount"
                                name="stripeTestAmount"
                                type="number"
                                min={1}
                                step="any"
                                required
                                data-field-label="Amount"
                                value={stripeAmount}
                                onChange={(e) => setStripeAmount(e.target.value)}
                                className={`${FIELD_INPUT_CLASS} tabular-nums`}
                              />
                            </div>
                            <div>
                              <label htmlFor="stripe-test-currency" className={FIELD_LABEL_CLASS}>
                                Currency
                              </label>
                              <SalonSelect
                                id="stripe-test-currency"
                                aria-label="Currency"
                                hoverHighlightTone="default"
                                value={stripeCurrency}
                                onValueChange={setStripeCurrency}
                                className={`${FIELD_INPUT_CLASS} cursor-pointer`}
                              >
                                <option value="usd">USD ($)</option>
                                <option value="inr">INR (₹)</option>
                                <option value="eur">EUR (€)</option>
                                <option value="gbp">GBP (£)</option>
                                <option value="aed">AED (د.إ)</option>
                                <option value="sgd">SGD (S$)</option>
                              </SalonSelect>
                            </div>
                          </div>

                          <div>
                            <label htmlFor="stripe-test-title" className={FIELD_LABEL_CLASS}>
                              Service Title
                            </label>
                            <input
                              id="stripe-test-title"
                              name="stripeTestTitle"
                              type="text"
                              required
                              data-field-label="Service Title"
                              placeholder="Service Payment"
                              value={stripeTitle}
                              onChange={(e) => setStripeTitle(e.target.value)}
                              className={FIELD_INPUT_CLASS}
                            />
                          </div>
                        </form>

                        {stripeResult && (
                          <div className="space-y-2">
                            {stripeResult.error ? (
                              <div className={ERROR_BANNER_CLASS}>
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{stripeResult.error}</span>
                              </div>
                            ) : (
                              <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-2">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                                    <span>Checkout Session Ready</span>
                                  </span>
                                  {stripeResult.url && (
                                    <div className="flex items-center gap-1.5">
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void copyToClipboard(
                                            stripeResult.url || '',
                                            'stripe_link',
                                            'Stripe checkout URL copied'
                                          )
                                        }
                                        data-tahoe-tooltip="Copy checkout URL"
                                        className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 inline-flex items-center gap-1 cursor-pointer hover:underline"
                                      >
                                        {copiedKey === 'stripe_link' ? (
                                          <Check className="w-3 h-3" />
                                        ) : (
                                          <Copy className="w-3 h-3" />
                                        )}
                                        <span>{copiedKey === 'stripe_link' ? 'Copied' : 'Copy'}</span>
                                      </button>
                                      <a
                                        href={stripeResult.url}
                                        target="_blank"
                                        rel="noreferrer"
                                        data-tahoe-tooltip="Open Stripe Checkout in a new tab"
                                        className="text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white inline-flex items-center"
                                      >
                                        <ExternalLink className="w-3.5 h-3.5" />
                                      </a>
                                    </div>
                                  )}
                                </div>
                                <div
                                  title={stripeResult.url}
                                  data-tahoe-tooltip={stripeResult.url}
                                  className="px-2.5 py-2 rounded-lg bg-white/90 dark:bg-[#14161c] border border-slate-200/80 dark:border-white/10 font-mono text-[11px] truncate text-slate-900 dark:text-zinc-100"
                                >
                                  {stripeResult.url}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* ── TEST 3: DIRECT NPCI UPI QR CODE (REAL /api/payments/upi/create-qr) ── */}
                    {activePanel === 'test-upi' && (
                      <>
                        <form
                          id="test-upi-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleGenerateUpiQr}
                          className="space-y-3"
                        >
                          <div>
                            <div className="flex items-center justify-between mb-1">
                              <label htmlFor="upi-test-vpa" className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                                Merchant UPI VPA
                              </label>
                              {!gatewayStatus?.upiDirect?.vpa && (
                                <button
                                  type="button"
                                  onClick={() => openPanel('config-upi')}
                                  className="text-[11px] font-semibold text-[#0f766e] dark:text-teal-400 hover:underline cursor-pointer"
                                >
                                  Save default VPA
                                </button>
                              )}
                            </div>
                            <input
                              id="upi-test-vpa"
                              name="upiTestVpa"
                              type="text"
                              required
                              data-field-label="Merchant UPI VPA"
                              placeholder="merchant@upi"
                              value={upiTestVpa}
                              onChange={(e) => setUpiTestVpa(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} font-mono`}
                            />
                          </div>

                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label htmlFor="upi-test-payee" className={FIELD_LABEL_CLASS}>
                                Payee Name
                              </label>
                              <input
                                id="upi-test-payee"
                                name="upiTestPayee"
                                type="text"
                                required
                                data-field-label="Payee Name"
                                placeholder="Business Name"
                                value={upiTestPayee}
                                onChange={(e) => setUpiTestPayee(e.target.value)}
                                className={FIELD_INPUT_CLASS}
                              />
                            </div>
                            <div>
                              <label htmlFor="upi-test-amount" className={FIELD_LABEL_CLASS}>
                                Amount (INR ₹)
                              </label>
                              <input
                                id="upi-test-amount"
                                name="upiTestAmount"
                                type="number"
                                min={1}
                                step="any"
                                required
                                data-field-label="Amount (INR)"
                                value={upiTestAmount}
                                onChange={(e) => setUpiTestAmount(e.target.value)}
                                className={`${FIELD_INPUT_CLASS} tabular-nums`}
                              />
                            </div>
                          </div>

                          <div>
                            <label htmlFor="upi-test-note" className={FIELD_LABEL_CLASS}>
                              Transaction Note
                            </label>
                            <input
                              id="upi-test-note"
                              name="upiTestNote"
                              type="text"
                              data-field-label="Transaction Note"
                              placeholder="Service Payment"
                              value={upiTestNote}
                              onChange={(e) => setUpiTestNote(e.target.value)}
                              className={FIELD_INPUT_CLASS}
                            />
                          </div>
                        </form>

                        {upiTestResult && (
                          <div className="space-y-2.5">
                            {upiTestResult.error ? (
                              <div className={ERROR_BANNER_CLASS}>
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>{upiTestResult.error}</span>
                              </div>
                            ) : (
                              <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-3">
                                <div className="flex items-center justify-between gap-2">
                                  <span className="font-semibold text-slate-900 dark:text-zinc-100 flex items-center gap-1.5">
                                    <CheckCircle2 className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                                    <span>Scannable UPI QR Ready</span>
                                  </span>
                                  <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300 tabular-nums">
                                    ₹{Number(upiTestAmount || 0).toLocaleString('en-IN')}
                                  </span>
                                </div>

                                {upiTestResult.qrImageUrl && (
                                  <div className="flex justify-center">
                                    <div className="p-2.5 rounded-xl bg-white border border-slate-200/80 shadow-2xs">
                                      {/* eslint-disable-next-line @next/next/no-img-element */}
                                      <img
                                        src={upiTestResult.qrImageUrl}
                                        alt="Direct NPCI UPI Payment QR Code"
                                        width={180}
                                        height={180}
                                        className="w-[180px] h-[180px] block rounded-md"
                                      />
                                    </div>
                                  </div>
                                )}

                                {/* Universal Intent URL */}
                                {upiTestResult.intentUrl && (
                                  <div className="space-y-1">
                                    <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
                                      Universal UPI Intent
                                    </span>
                                    <div className="flex items-center gap-1.5">
                                      <div
                                        title={upiTestResult.intentUrl}
                                        data-tahoe-tooltip={upiTestResult.intentUrl}
                                        className="flex-1 min-w-0 px-2.5 py-1.5 rounded-lg bg-white/90 dark:bg-[#14161c] border border-slate-200/80 dark:border-white/10 font-mono text-[10.5px] truncate text-slate-800 dark:text-zinc-200"
                                      >
                                        {upiTestResult.intentUrl}
                                      </div>
                                      <button
                                        type="button"
                                        onClick={() =>
                                          void copyToClipboard(
                                            upiTestResult.intentUrl || '',
                                            'upi_intent',
                                            'UPI intent link copied'
                                          )
                                        }
                                        data-tahoe-tooltip="Copy universal UPI intent link"
                                        className={COPY_MINI_BTN}
                                      >
                                        {copiedKey === 'upi_intent' ? (
                                          <Check className="w-3.5 h-3.5 text-[#0f766e] dark:text-teal-400" />
                                        ) : (
                                          <Copy className="w-3.5 h-3.5" />
                                        )}
                                        <span>{copiedKey === 'upi_intent' ? 'Copied' : 'Intent'}</span>
                                      </button>
                                    </div>
                                  </div>
                                )}

                                {/* 1-Click App Deep Links Copy Row */}
                                <div className="grid grid-cols-3 gap-1.5">
                                  {[
                                    { key: 'upi_gpay', label: 'GPay', url: upiTestResult.gpayUrl },
                                    {
                                      key: 'upi_phonepe',
                                      label: 'PhonePe',
                                      url: upiTestResult.phonepeUrl,
                                    },
                                    {
                                      key: 'upi_paytm',
                                      label: 'Paytm',
                                      url: upiTestResult.paytmUrl,
                                    },
                                  ].map((item) => (
                                    <button
                                      key={item.key}
                                      type="button"
                                      disabled={!item.url}
                                      onClick={() =>
                                        void copyToClipboard(
                                          item.url || '',
                                          item.key,
                                          `${item.label} UPI link copied`
                                        )
                                      }
                                      data-tahoe-tooltip={
                                        item.url
                                          ? `Copy ${item.label} deep link`
                                          : `${item.label} link unavailable`
                                      }
                                      className="h-8 px-2 rounded-xl bg-white/90 hover:bg-white dark:bg-white/[0.06] dark:hover:bg-white/[0.12] border border-slate-200/85 dark:border-white/12 text-slate-700 dark:text-zinc-200 text-[11px] font-semibold inline-flex items-center justify-center gap-1 transition cursor-pointer disabled:opacity-45"
                                    >
                                      {copiedKey === item.key ? (
                                        <Check className="w-3 h-3 text-[#0f766e] dark:text-teal-400" />
                                      ) : (
                                        <Copy className="w-3 h-3" />
                                      )}
                                      <span>
                                        {copiedKey === item.key ? 'Copied' : item.label}
                                      </span>
                                    </button>
                                  ))}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* ── TEST 4: META CAPI EVENT ── */}
                    {activePanel === 'test-meta' && (
                      <>
                        <form
                          id="test-meta-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleDispatchCAPI}
                          className="space-y-3"
                        >
                          <div className="grid grid-cols-2 gap-2.5">
                            <div>
                              <label htmlFor="capi-event-name" className={FIELD_LABEL_CLASS}>
                                Event Name
                              </label>
                              <SalonSelect
                                id="capi-event-name"
                                aria-label="Conversion Event Name"
                                hoverHighlightTone="default"
                                value={capiEvent}
                                onValueChange={setCapiEvent}
                                className={`${FIELD_INPUT_CLASS} cursor-pointer`}
                              >
                                <option value="Lead">Lead</option>
                                <option value="QualifiedLead">QualifiedLead</option>
                                <option value="Purchase">Purchase</option>
                                <option value="Schedule">Schedule</option>
                              </SalonSelect>
                            </div>
                            <div>
                              <label htmlFor="capi-value" className={FIELD_LABEL_CLASS}>
                                Value (INR ₹)
                              </label>
                              <input
                                id="capi-value"
                                name="capiValue"
                                type="number"
                                min={0}
                                step="any"
                                data-field-label="Conversion Value"
                                value={capiValue}
                                onChange={(e) => setCapiValue(e.target.value)}
                                className={`${FIELD_INPUT_CLASS} tabular-nums`}
                              />
                            </div>
                          </div>

                          <div>
                            <label htmlFor="capi-phone" className={FIELD_LABEL_CLASS}>
                              Customer Phone (SHA-256 Hashed)
                            </label>
                            <input
                              id="capi-phone"
                              name="capiPhone"
                              type="tel"
                              required
                              data-field-label="Customer Phone"
                              placeholder="+919876543210"
                              value={capiPhone}
                              onChange={(e) => setCapiPhone(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} tabular-nums`}
                            />
                          </div>

                          <div>
                            <label htmlFor="capi-lead-id" className={FIELD_LABEL_CLASS}>
                              Meta Leadgen ID (Optional)
                            </label>
                            <input
                              id="capi-lead-id"
                              name="capiLeadId"
                              type="text"
                              data-field-label="Meta Leadgen ID"
                              placeholder="Optional leadgen ID for CRM match"
                              value={capiLeadId}
                              onChange={(e) => setCapiLeadId(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} font-mono`}
                            />
                          </div>
                        </form>

                        {capiResult && (
                          <div className="space-y-2">
                            {capiResult.error || capiResult.success === false ? (
                              <div className={ERROR_BANNER_CLASS}>
                                <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                <span>
                                  {capiResult.error || 'Meta Conversions API rejected the event'}
                                </span>
                              </div>
                            ) : (
                              <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1">
                                <div className="font-semibold text-[#0f766e] dark:text-teal-400 flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                                  <span>Meta Conversions API Event Accepted</span>
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-zinc-400 tabular-nums">
                                  Event:{' '}
                                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                    {capiResult.eventName || capiEvent}
                                  </span>
                                  {typeof capiResult.eventsReceived === 'number'
                                    ? ` · Events received: ${capiResult.eventsReceived}`
                                    : ''}
                                  {capiResult.matchSource ? ` · ${capiResult.matchSource}` : ''}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* ── TEST 5: TELEPHONY SIMULATOR ── */}
                    {activePanel === 'test-telephony' && (
                      <>
                        <form
                          id="test-telephony-form"
                          ref={activeFormRef}
                          noValidate
                          onSubmit={handleTriggerTelephony}
                          className="space-y-3"
                        >
                          {telephonyStatus?.whatsappVoipEnabled === true ? (
                            <div>
                              <label className={FIELD_LABEL_CLASS}>Calling Strategy</label>
                              <SalonSegmentedControl
                                layoutId="connector-telephony-test-type"
                                equalWidth
                                ariaLabel="Select calling test strategy"
                                value={callType}
                                onChange={(val) => {
                                  setCallType(val as 'outbound_cloud' | 'whatsapp_button');
                                  setTelephonyResult(null);
                                }}
                                options={[
                                  { value: 'outbound_cloud', label: 'Cloud Voice' },
                                  { value: 'whatsapp_button', label: 'WhatsApp Invite' },
                                ]}
                              />
                            </div>
                          ) : null}

                          {callType === 'outbound_cloud' && (
                            hasBothVoiceProviders ? (
                              <div>
                                <label className={FIELD_LABEL_CLASS}>Outbound Trunk</label>
                                <SalonSegmentedControl
                                  layoutId="connector-telephony-test-provider"
                                  equalWidth
                                  ariaLabel="Select outbound voice trunk"
                                  value={selectedCallProvider}
                                  onChange={(val) =>
                                    setSelectedCallProvider(val as 'plivo' | 'twilio')
                                  }
                                  options={[
                                    { value: 'plivo', label: 'Plivo (+91)' },
                                    { value: 'twilio', label: 'Twilio' },
                                  ]}
                                />
                              </div>
                            ) : (
                              <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5 flex items-center justify-between gap-2">
                                <span className="font-semibold text-slate-800 dark:text-zinc-200">
                                  {telephonyStatus?.plivoConfigured
                                    ? 'Plivo India Cloud Voice (+91)'
                                    : telephonyStatus?.twilioConfigured
                                    ? 'Twilio Outbound Trunk'
                                    : 'Cloud Direct Voice'}
                                </span>
                                <span className="text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                                  {telephonyStatus?.plivoConfigured
                                    ? '12 Cr/min'
                                    : telephonyStatus?.twilioConfigured
                                    ? 'INR Wallet'
                                    : 'Setup Needed'}
                                </span>
                              </div>
                            )
                          )}

                          <div>
                            <label htmlFor="telephony-test-phone" className={FIELD_LABEL_CLASS}>
                              Target Phone Number
                            </label>
                            <input
                              id="telephony-test-phone"
                              name="telephonyTestPhone"
                              type="tel"
                              required
                              data-field-label="Target Phone Number"
                              placeholder="+919876543210"
                              value={telephonyPhone}
                              onChange={(e) => setTelephonyPhone(e.target.value)}
                              className={`${FIELD_INPUT_CLASS} tabular-nums`}
                            />
                          </div>
                        </form>

                        {telephonyResult && (
                          <div className="space-y-2">
                            {telephonyResult.error || telephonyResult.success === false ? (
                              <div className={`${ERROR_BANNER_CLASS} flex-col`}>
                                <div className="flex items-start gap-2 w-full">
                                  <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" />
                                  <span className="flex-1">
                                    {telephonyResult.error || 'Telephony dispatch failed'}
                                  </span>
                                </div>
                                {callType === 'whatsapp_button' &&
                                  (telephonyResult.isOnWhatsApp === false ||
                                    (telephonyResult.error || '')
                                      .toLowerCase()
                                      .includes('not registered on whatsapp') ||
                                    (telephonyResult.error || '')
                                      .toLowerCase()
                                      .includes('not on whatsapp')) && (
                                    <div className="w-full pt-2 border-t border-amber-300/60 dark:border-amber-500/25 flex items-center justify-between gap-2">
                                      <span className="text-[11px] text-slate-600 dark:text-zinc-300">
                                        Fallback to PSTN voice trunk:
                                      </span>
                                      <button
                                        type="button"
                                        onClick={() => {
                                          setCallType('outbound_cloud');
                                          setTelephonyResult(null);
                                        }}
                                        className="h-7 px-2.5 rounded-lg bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold text-[11px] cursor-pointer shrink-0 transition"
                                      >
                                        Switch to Cloud Voice
                                      </button>
                                    </div>
                                  )}
                              </div>
                            ) : (
                              <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-1">
                                <div className="font-semibold text-[#0f766e] dark:text-teal-400 flex items-center gap-1.5">
                                  <CheckCircle2 className="w-4 h-4 shrink-0" />
                                  <span>Call Action Dispatched</span>
                                </div>
                                <div className="text-[11px] text-slate-600 dark:text-zinc-400 tabular-nums">
                                  Route:{' '}
                                  <span className="font-semibold text-slate-900 dark:text-zinc-100">
                                    {callType === 'whatsapp_button'
                                      ? 'WhatsApp Call Invite'
                                      : telephonyResult.provider === 'twilio'
                                      ? 'Twilio Outbound Trunk'
                                      : 'Plivo Cloud Voice (+91)'}
                                  </span>
                                  {telephonyResult.callSid ? ` · SID: ${telephonyResult.callSid}` : ''}
                                </div>
                              </div>
                            )}
                          </div>
                        )}
                      </>
                    )}

                    {/* ── ECOSYSTEM INSPECTOR FORMS (Google Sheets, Catalog, Tally, Calendar, Reviews, Zapier, Widget, Opt-In Storefronts) ── */}
                    {activePanel === 'config-google-sheets' && (
                      <form
                        id="connector-gs-form"
                        ref={activeFormRef}
                        onSubmit={(e) =>
                          void handleSaveEcosystemConfig(
                            e,
                            '/api/connectors/ecosystem/google-sheets',
                            {
                              enabled: gsEnabled,
                              spreadsheetId: gsSpreadsheetId.trim(),
                              sheetName: gsSheetName.trim() || 'Leads',
                              serviceAccountEmail: gsServiceAccountEmail.trim(),
                              ...(gsPrivateKey.trim() ? { privateKey: gsPrivateKey.trim() } : {}),
                              webhookUrl: gsWebhookUrl.trim(),
                            },
                            'Google Sheets connector saved'
                          )
                        }
                        className="space-y-3"
                      >
                        <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                          <TahoeSwitchRow title="Enable 2-Way Google Sheets Sync" checked={gsEnabled} onChange={setGsEnabled} size="mini" />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Spreadsheet ID</label>
                          <input value={gsSpreadsheetId} onChange={(e) => setGsSpreadsheetId(e.target.value)} placeholder="1BxiMVs0XRA5nFMdKvBdBZjgmUUqptlbs74OgvE2upms" className={FIELD_INPUT_CLASS} />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Sheet Tab Name</label>
                          <input value={gsSheetName} onChange={(e) => setGsSheetName(e.target.value)} placeholder="Leads" className={FIELD_INPUT_CLASS} />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Apps Script / Webhook URL (HTTPS)</label>
                          <input value={gsWebhookUrl} onChange={(e) => setGsWebhookUrl(e.target.value)} placeholder="https://script.google.com/macros/s/..." className={FIELD_INPUT_CLASS} />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Service Account Email</label>
                          <input value={gsServiceAccountEmail} onChange={(e) => setGsServiceAccountEmail(e.target.value)} placeholder="sheets-bot@project.iam.gserviceaccount.com" className={FIELD_INPUT_CLASS} />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Service Account Private Key {ecosystemStatus?.googleSheets?.hasCredentials ? '(Encrypted Key Saved)' : ''}</label>
                          <textarea rows={3} value={gsPrivateKey} onChange={(e) => setGsPrivateKey(e.target.value)} placeholder="-----BEGIN PRIVATE KEY-----..." className={`${FIELD_INPUT_CLASS} h-auto py-2 font-mono text-[11px]`} />
                        </div>
                      </form>
                    )}

                    {activePanel === 'test-google-sheets' && (
                      <form id="test-gs-form" onSubmit={(e) => void handleTestGoogleSheets(e)} className="space-y-3">
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Row Operation</label>
                          <SalonSelect value={gsTestOp} onValueChange={(v) => setGsTestOp(v as 'append' | 'upsert' | 'lookup')} className={FIELD_INPUT_CLASS}>
                            <option value="append">Append Row</option>
                            <option value="upsert">Upsert by Phone</option>
                            <option value="lookup">Lookup Row</option>
                          </SalonSelect>
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Customer Phone</label>
                          <input value={gsTestPhone} onChange={(e) => setGsTestPhone(e.target.value)} className={FIELD_INPUT_CLASS} />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Customer Name</label>
                          <input value={gsTestName} onChange={(e) => setGsTestName(e.target.value)} className={FIELD_INPUT_CLASS} />
                        </div>
                        {gsTestResult && (
                          <div className="salon-tahoe-inset-well rounded-xl p-2.5 text-xs text-slate-700 dark:text-zinc-200">{gsTestResult}</div>
                        )}
                      </form>
                    )}

                    {activePanel === 'config-meta-catalog' && (
                      <form
                        id="connector-mc-form"
                        onSubmit={(e) =>
                          void handleSaveEcosystemConfig(
                            e,
                            '/api/connectors/ecosystem/meta-catalog',
                            { enabled: mcEnabled, catalogId: mcCatalogId.trim() },
                            'Meta Commerce Catalog saved'
                          )
                        }
                        className="space-y-3"
                      >
                        <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                          <TahoeSwitchRow title="Enable Meta Commerce Catalog" checked={mcEnabled} onChange={setMcEnabled} size="mini" />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Meta Catalog ID</label>
                          <input value={mcCatalogId} onChange={(e) => setMcCatalogId(e.target.value)} placeholder="123456789012345" className={FIELD_INPUT_CLASS} />
                        </div>
                      </form>
                    )}

                    {(activePanel === 'config-tally' || activePanel === 'test-tally') && (
                      <form
                        id="connector-tally-form"
                        onSubmit={(e) =>
                          void handleSaveEcosystemConfig(
                            e,
                            '/api/connectors/ecosystem/tally',
                            { enabled: tallyEnabled, companyName: tallyCompanyName.trim(), gstin: tallyGstin.trim() },
                            'TallyPrime GST settings saved'
                          )
                        }
                        className="space-y-3"
                      >
                        <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                          <TahoeSwitchRow title="Enable TallyPrime XML Mapping" checked={tallyEnabled} onChange={setTallyEnabled} size="mini" />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Tally Company Name</label>
                          <input value={tallyCompanyName} onChange={(e) => setTallyCompanyName(e.target.value)} className={FIELD_INPUT_CLASS} />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Business GSTIN</label>
                          <input value={tallyGstin} onChange={(e) => setTallyGstin(e.target.value.toUpperCase())} placeholder="27ABCDE1234F1Z5" className={`${FIELD_INPUT_CLASS} uppercase font-mono`} />
                        </div>
                        <button
                          type="button"
                          onClick={() => void handleDownloadTallyXml()}
                          disabled={tallyExporting}
                          className="w-full h-9 rounded-xl bg-slate-900/[0.06] hover:bg-slate-900/[0.11] dark:bg-white/[0.08] dark:hover:bg-white/[0.14] border border-slate-200/80 dark:border-white/12 text-xs font-semibold text-slate-900 dark:text-zinc-100 inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
                        >
                          <Download className="w-3.5 h-3.5" />
                          <span>{tallyExporting ? 'Generating XML' : 'Download TallyPrime Vouchers XML'}</span>
                        </button>
                      </form>
                    )}

                    {activePanel === 'config-google-calendar' && (
                      <form
                        id="connector-gcal-form"
                        onSubmit={(e) =>
                          void handleSaveEcosystemConfig(
                            e,
                            '/api/connectors/ecosystem/google-calendar',
                            { enabled: gcalEnabled, calendarId: gcalId.trim() },
                            'Google Calendar saved'
                          )
                        }
                        className="space-y-3"
                      >
                        <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                          <TahoeSwitchRow title="Enable Calendar Slot Sync" checked={gcalEnabled} onChange={setGcalEnabled} size="mini" />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Google Calendar ID</label>
                          <input value={gcalId} onChange={(e) => setGcalId(e.target.value)} placeholder="primary or bookings@domain.com" className={FIELD_INPUT_CLASS} />
                        </div>
                      </form>
                    )}

                    {activePanel === 'config-google-reviews' && (
                      <form
                        id="connector-grev-form"
                        onSubmit={(e) =>
                          void handleSaveEcosystemConfig(
                            e,
                            '/api/connectors/ecosystem/google-reviews',
                            { enabled: grevEnabled, placeId: grevPlaceId.trim(), reviewUrl: grevUrl.trim() },
                            'Google Reviews settings saved'
                          )
                        }
                        className="space-y-3"
                      >
                        <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                          <TahoeSwitchRow title="Enable Google Reviews Proxy" checked={grevEnabled} onChange={setGrevEnabled} size="mini" />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Google Place ID</label>
                          <input value={grevPlaceId} onChange={(e) => setGrevPlaceId(e.target.value)} placeholder="ChIJ..." className={FIELD_INPUT_CLASS} />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Direct Review URL (HTTPS)</label>
                          <input value={grevUrl} onChange={(e) => setGrevUrl(e.target.value)} placeholder="https://g.page/r/.../review" className={FIELD_INPUT_CLASS} />
                        </div>
                      </form>
                    )}

                    {activePanel === 'config-zapier-pabbly' && (
                      <form
                        id="connector-zp-form"
                        onSubmit={(e) =>
                          void handleSaveEcosystemConfig(
                            e,
                            '/api/connectors/ecosystem/zapier-pabbly',
                            { enabled: zpEnabled, inboundHookUrl: zpHookUrl.trim() },
                            'Zapier / Pabbly webhook saved'
                          )
                        }
                        className="space-y-3"
                      >
                        <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                          <TahoeSwitchRow title="Enable Zapier / Pabbly Hook" checked={zpEnabled} onChange={setZpEnabled} size="mini" />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Webhook Destination URL (HTTPS)</label>
                          <input value={zpHookUrl} onChange={(e) => setZpHookUrl(e.target.value)} placeholder="https://hooks.zapier.com/hooks/catch/..." className={FIELD_INPUT_CLASS} />
                        </div>
                      </form>
                    )}

                    {activePanel === 'config-web-widget' && (
                      <form
                        id="connector-widget-form"
                        onSubmit={(e) => {
                          e.preventDefault();
                          const apiOrigin =
                            process.env.NEXT_PUBLIC_API_URL ||
                            (typeof window !== 'undefined' ? window.location.origin : '');
                          const snippet = `<script src="${apiOrigin}/api/widget/${tenant?.slug || 'workspace'}/embed.js" async></script>`;
                          void copyToClipboard(snippet, 'widget-embed-code', 'Widget embed tag copied');
                        }}
                        className="space-y-3"
                      >
                        <div className="salon-tahoe-inset-well rounded-xl p-3 space-y-2">
                          <div className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                            One-Line Embed Snippet
                          </div>
                          <pre className="text-[11px] font-mono text-slate-700 dark:text-zinc-300 whitespace-pre-wrap break-all">
                            {`<script src="${process.env.NEXT_PUBLIC_API_URL || ''}/api/widget/${tenant?.slug || 'workspace'}/embed.js" async></script>`}
                          </pre>
                        </div>
                      </form>
                    )}

                    {activePanel === 'config-shopify' && (
                      <form
                        id="connector-shopify-form"
                        onSubmit={(e) =>
                          void handleSaveEcosystemConfig(
                            e,
                            '/api/connectors/ecosystem/opt-in/shopify',
                            {
                              optInEnabled: shopifyOptIn,
                              shopDomain: shopifyDomain.trim(),
                              ...(shopifyToken.trim() ? { accessToken: shopifyToken.trim() } : {}),
                            },
                            'Shopify opt-in connector updated'
                          )
                        }
                        className="space-y-3"
                      >
                        <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                          <TahoeSwitchRow title="Opt In to Shopify Sync" checked={shopifyOptIn} onChange={setShopifyOptIn} size="mini" />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Shop Domain</label>
                          <input value={shopifyDomain} onChange={(e) => setShopifyDomain(e.target.value)} placeholder="store-name.myshopify.com" className={FIELD_INPUT_CLASS} />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Admin API Access Token {ecosystemStatus?.shopify?.hasToken ? '(Saved)' : ''}</label>
                          <input type="password" value={shopifyToken} onChange={(e) => setShopifyToken(e.target.value)} placeholder="shpat_..." className={FIELD_INPUT_CLASS} />
                        </div>
                      </form>
                    )}

                    {activePanel === 'config-woocommerce' && (
                      <form
                        id="connector-woo-form"
                        onSubmit={(e) =>
                          void handleSaveEcosystemConfig(
                            e,
                            '/api/connectors/ecosystem/opt-in/woocommerce',
                            {
                              optInEnabled: wooOptIn,
                              storeUrl: wooUrl.trim(),
                              ...(wooCk.trim() ? { consumerKey: wooCk.trim() } : {}),
                              ...(wooCs.trim() ? { consumerSecret: wooCs.trim() } : {}),
                            },
                            'WooCommerce opt-in connector updated'
                          )
                        }
                        className="space-y-3"
                      >
                        <div className="salon-tahoe-inset-well rounded-xl px-3 py-2.5">
                          <TahoeSwitchRow title="Opt In to WooCommerce Sync" checked={wooOptIn} onChange={setWooOptIn} size="mini" />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Store HTTPS URL</label>
                          <input value={wooUrl} onChange={(e) => setWooUrl(e.target.value)} placeholder="https://shop.example.com" className={FIELD_INPUT_CLASS} />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Consumer Key</label>
                          <input value={wooCk} onChange={(e) => setWooCk(e.target.value)} placeholder="ck_..." className={FIELD_INPUT_CLASS} />
                        </div>
                        <div>
                          <label className={FIELD_LABEL_CLASS}>Consumer Secret</label>
                          <input type="password" value={wooCs} onChange={(e) => setWooCs(e.target.value)} placeholder="cs_..." className={FIELD_INPUT_CLASS} />
                        </div>
                      </form>
                    )}
                  </div>

                  {/* Pinned Drawer Footer (Explicit Save / Run / Close) */}
                  <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/[0.08] flex items-center justify-end gap-2 shrink-0">
                    <button
                      type="button"
                      onClick={closePanel}
                      className={DRAWER_SECONDARY_BTN}
                    >
                      Close
                    </button>
                    <button
                      type="submit"
                      form={activePanelMeta.formId}
                      disabled={activePanelMeta.submitBusy}
                      className={DRAWER_PRIMARY_BTN}
                    >
                      {activePanelMeta.submitBusy ? (
                        <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                      ) : (
                        activePanelMeta.submitIcon
                      )}
                      <span>{activePanelMeta.submitLabel}</span>
                    </button>
                  </div>
                </div>
              )}
            </SalonSplitInspector>
          </div>
        </div>

        {/* Tahoe Validation Popover & Notice Toast */}
        <SalonValidationPopover
          error={validationError}
          onDismiss={() => setValidationError(null)}
        />
        <SalonNoticeToast notice={notice} onDismiss={() => setNotice(null)} />
      </div>
    </MotionConfig>
  );
};
