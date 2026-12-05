'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  Phone,
  PhoneCall,
  Smartphone,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ShieldCheck
} from 'lucide-react';
import {
  ReModal,
  RE_BTN_PRIMARY,
  RE_BTN_SECONDARY
} from '@/components/real_estate/shared/RealEstatePrimitives';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';

interface CallCustomerModalProps {
  tenant: Tenant | null;
  customer: Customer | null;
  onClose: () => void;
  onSuccess: () => void;
}

interface WaEligibilityState {
  loading: boolean;
  checked: boolean;
  eligible: boolean;
  eligibleChannels: Array<{ channelId?: string; phoneNumberId?: string; label?: string }>;
  error?: string;
}

interface WaPermissionState {
  loading: boolean;
  checked: boolean;
  callPermissionGranted: boolean;
  callPermissionUpdatedAt?: string | null;
  optOut?: boolean;
  error?: string;
}

interface TelephonyConfigState {
  success?: boolean;
  whatsappVoipEnabled?: boolean;
  plivoConfigured?: boolean;
  callingCredits?: {
    totalAvailable: number;
    estimatedMinutesRemaining: number;
  };
}

function getCallErrorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export const CallCustomerModal: React.FC<CallCustomerModalProps> = ({
  tenant,
  customer,
  onClose,
  onSuccess,
}) => {
  const [activeCallType, setActiveCallType] = useState<'twilio' | 'whatsapp'>('twilio');
  const [isLoading, setIsLoading] = useState(false);
  const [isRequestingPermission, setIsRequestingPermission] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [waCheckStatus, setWaCheckStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle');
  const [waCheckDetails, setWaCheckDetails] = useState<string | null>(null);
  const [telephonyConfig, setTelephonyConfig] = useState<TelephonyConfigState | null>(null);
  const [waEligibility, setWaEligibility] = useState<WaEligibilityState>({
    loading: Boolean(customer),
    checked: false,
    eligible: false,
    eligibleChannels: [],
  });
  const [waPermission, setWaPermission] = useState<WaPermissionState>({
    loading: false,
    checked: false,
    callPermissionGranted: false,
  });
  const [trackedCustomerId, setTrackedCustomerId] = useState<string | null>(customer?._id ?? null);
  const currentCustomerId = customer?._id ?? null;
  if (trackedCustomerId !== currentCustomerId) {
    setTrackedCustomerId(currentCustomerId);
    setErrorMsg(null);
    setSuccessMsg(null);
    setWaCheckStatus('idle');
    setWaCheckDetails(null);
    setWaEligibility({
      loading: Boolean(currentCustomerId),
      checked: false,
      eligible: false,
      eligibleChannels: [],
    });
    setWaPermission({ loading: false, checked: false, callPermissionGranted: false });
  }

  const fetchWaPermission = useCallback(async (customerId: string) => {
    setWaPermission((prev) => ({ ...prev, loading: true, error: undefined }));
    try {
      const res = await apiClient<{
        callPermissionGranted?: boolean;
        callPermissionUpdatedAt?: string | null;
        optOut?: boolean;
      }>(`/api/whatsapp-calling/call-permissions/${encodeURIComponent(customerId)}`);
      setWaPermission({
        loading: false,
        checked: true,
        callPermissionGranted: Boolean(res?.callPermissionGranted),
        callPermissionUpdatedAt: res?.callPermissionUpdatedAt || null,
        optOut: Boolean(res?.optOut),
      });
    } catch (err: unknown) {
      setWaPermission({
        loading: false,
        checked: true,
        callPermissionGranted: false,
        error: getCallErrorMessage(err, 'Unable to check WhatsApp call permission'),
      });
    }
  }, []);

  useEffect(() => {
    if (!customer) return;
    let active = true;

    apiClient<TelephonyConfigState>('/api/telephony/config')
      .then((res) => {
        if (active && res?.success) {
          setTelephonyConfig(res);
        }
      })
      .catch(() => {});

    apiClient<{
      eligible?: boolean;
      eligibleChannels?: Array<{ channelId?: string; phoneNumberId?: string; label?: string }>;
      error?: string;
    }>(`/api/whatsapp-calling/eligibility?customerId=${encodeURIComponent(customer._id)}`)
      .then((res) => {
        if (!active) return;
        const eligible = Boolean(res?.eligible);
        setWaEligibility({
          loading: false,
          checked: true,
          eligible,
          eligibleChannels: Array.isArray(res?.eligibleChannels) ? res.eligibleChannels : [],
        });
        if (eligible) {
          void fetchWaPermission(customer._id);
        }
      })
      .catch((err: unknown) => {
        if (!active) return;
        setWaEligibility({
          loading: false,
          checked: true,
          eligible: false,
          eligibleChannels: [],
          error: getCallErrorMessage(err, 'Unable to check WhatsApp calling eligibility'),
        });
      });

    return () => {
      active = false;
    };
  }, [customer, fetchWaPermission]);

  if (!customer) return null;

  const resolvedAgentName =
    (typeof window !== 'undefined' ? window.localStorage.getItem('tharo_user_name') : null)?.trim() ||
    customer.customFields?.assignedStaffName ||
    'Support Agent';

  const handleVerifyWhatsApp = async () => {
    setWaCheckStatus('checking');
    setWaCheckDetails(null);
    try {
      const res = await apiClient('/api/telephony/whatsapp/verify-number', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant?.id,
          phone: customer.phone
        })
      });
      if (res.isOnWhatsApp) {
        setWaCheckStatus('valid');
        setWaCheckDetails(`Verified on WhatsApp (ID: ${res.waId || res.phone})`);
      } else {
        setWaCheckStatus('invalid');
        setWaCheckDetails(res.error || `Phone number +${res.phone} is not registered on WhatsApp`);
      }
    } catch (err: unknown) {
      setWaCheckStatus('invalid');
      setWaCheckDetails(getCallErrorMessage(err, 'Phone number is not on WhatsApp'));
    }
  };

  const handleInitiateTwilioCall = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      const res = await apiClient('/api/telephony/call', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer._id,
          toPhone: customer.phone,
          tenantId: tenant?.id,
          contactName: customer.name,
          provider: telephonyConfig?.plivoConfigured ? 'plivo' : undefined
        })
      });

      setSuccessMsg(`Outbound Cloud Voice call initiated (Call SID: ${res.callSid || 'Dialing'})`);
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 2500);
    } catch (err: unknown) {
      setErrorMsg(getCallErrorMessage(err, 'Failed to initiate outbound Cloud Voice call'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleRequestWhatsAppCallPermission = async () => {
    setIsRequestingPermission(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      await apiClient('/api/whatsapp-calling/call-permissions/request', {
        method: 'POST',
        body: JSON.stringify({
          customerId: customer._id,
          tenantId: tenant?.id,
        }),
      });
      setSuccessMsg('WhatsApp call permission request sent to customer');
      await fetchWaPermission(customer._id);
    } catch (err: unknown) {
      setErrorMsg(getCallErrorMessage(err, 'Failed to request WhatsApp call permission'));
    } finally {
      setIsRequestingPermission(false);
    }
  };

  const handleInitiateWhatsAppVoipCall = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);
    try {
      const res = await apiClient<{ success?: boolean; callId?: string }>(
        '/api/whatsapp-calling/outbound',
        {
          method: 'POST',
          body: JSON.stringify({
            customerId: customer._id,
            tenantId: tenant?.id,
          }),
        }
      );
      setSuccessMsg(`Outbound WhatsApp VoIP call initiated (Call ID: ${res?.callId || 'Dialing'})`);
      setWaCheckStatus('valid');
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 2500);
    } catch (err: unknown) {
      setErrorMsg(getCallErrorMessage(err, 'Failed to place outbound WhatsApp VoIP call'));
    } finally {
      setIsLoading(false);
    }
  };

  const handleInitiateWhatsAppCallInvite = async () => {
    setIsLoading(true);
    setErrorMsg(null);
    setSuccessMsg(null);

    try {
      await apiClient('/api/telephony/whatsapp/send-call-invite', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant?.id,
          customerId: customer._id,
          toPhone: customer.phone,
          customerName: customer.name,
          agentName: resolvedAgentName,
          slotText: 'right now'
        })
      });

      setSuccessMsg('WhatsApp 1-tap Call button sent directly to customer');
      setWaCheckStatus('valid');
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 2500);
    } catch (err: unknown) {
      const msg = getCallErrorMessage(err, 'Failed to dispatch WhatsApp call invite');
      setErrorMsg(msg);
      if (msg.toLowerCase().includes('not registered on whatsapp') || msg.toLowerCase().includes('not on whatsapp')) {
        setWaCheckStatus('invalid');
        setWaCheckDetails(msg);
      }
    } finally {
      setIsLoading(false);
    }
  };

  const handleCall = () => {
    if (activeCallType === 'twilio') {
      void handleInitiateTwilioCall();
      return;
    }

    if (waCheckStatus === 'invalid') {
      setErrorMsg(`Cannot call via WhatsApp: ${waCheckDetails || 'This phone number is not registered on WhatsApp.'} Switch to Cloud Direct Voice.`);
      return;
    }

    if (waEligibility.eligible) {
      if (waPermission.callPermissionGranted) {
        void handleInitiateWhatsAppVoipCall();
      } else {
        void handleRequestWhatsAppCallPermission();
      }
      return;
    }

    if (telephonyConfig?.whatsappVoipEnabled) {
      void handleInitiateWhatsAppCallInvite();
    } else {
      setErrorMsg('WhatsApp Business Calling is not enabled on this channel yet. Switch to Cloud Direct Voice.');
    }
  };

  const isNotOnWhatsAppError = errorMsg && (
    errorMsg.toLowerCase().includes('not registered on whatsapp') ||
    errorMsg.toLowerCase().includes('not on whatsapp') ||
    waCheckStatus === 'invalid'
  );

  const primaryActionLabel = (() => {
    if (activeCallType === 'twilio') {
      return isLoading ? 'Dialing Cloud Voice' : 'Place Outbound Call';
    }
    if (waEligibility.eligible) {
      if (waPermission.callPermissionGranted) {
        return isLoading ? 'Dialing WhatsApp VoIP' : 'Place WhatsApp Call';
      }
      return isRequestingPermission ? 'Requesting Permission' : 'Request Call Permission';
    }
    if (telephonyConfig?.whatsappVoipEnabled) {
      return isLoading ? 'Sending WhatsApp Invite' : 'Send Call Invite';
    }
    return 'WhatsApp Call Unavailable';
  })();

  const isPrimaryDisabled =
    isLoading ||
    isRequestingPermission ||
    (activeCallType === 'whatsapp' && !waEligibility.eligible && !telephonyConfig?.whatsappVoipEnabled);

  return (
    <ReModal
      open={Boolean(customer)}
      onClose={onClose}
      title={`Call ${customer.name || 'Contact'}`}
      subtitle={customer.phone}
      maxWidthClass="max-w-md"
      footer={
        <>
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading || isRequestingPermission}
            className={RE_BTN_SECONDARY}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCall}
            disabled={isPrimaryDisabled}
            className={RE_BTN_PRIMARY}
          >
            {isLoading || isRequestingPermission ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{primaryActionLabel}</span>
              </>
            ) : (
              <>
                <Phone className="w-3.5 h-3.5" />
                <span>{primaryActionLabel}</span>
              </>
            )}
          </button>
        </>
      }
    >
      <div className="space-y-4 text-xs">
        {errorMsg && (
          <div className="p-3 bg-amber-50/80 dark:bg-amber-950/25 border border-amber-300/70 dark:border-amber-500/35 rounded-xl text-xs text-amber-800 dark:text-amber-300 space-y-2">
            <div className="flex items-start gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-amber-600 dark:text-amber-400 mt-0.5" />
              <span className="leading-relaxed font-medium">{errorMsg}</span>
            </div>
            {isNotOnWhatsAppError && (
              <div className="pt-1.5 border-t border-amber-300/60 dark:border-amber-500/30 flex items-center justify-between gap-2">
                <span className="text-[11px] text-amber-700 dark:text-amber-300">
                  Fallback available: Direct mobile or landline call via Cloud Voice
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCallType('twilio');
                    setErrorMsg(null);
                    void handleInitiateTwilioCall();
                  }}
                  className="h-7 px-2.5 text-[11px] font-semibold bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white rounded-lg transition cursor-pointer shrink-0"
                >
                  Switch to Cloud Voice
                </button>
              </div>
            )}
          </div>
        )}

        {successMsg && (
          <div className="p-3 bg-white/85 dark:bg-white/[0.06] border border-emerald-300/70 dark:border-teal-500/35 rounded-xl text-xs text-slate-800 dark:text-zinc-100 flex items-start gap-2">
            <CheckCircle2 className="w-4 h-4 shrink-0 text-[#0f766e] dark:text-teal-400 mt-0.5" />
            <span>{successMsg}</span>
          </div>
        )}

        <SalonSegmentedControl
          layoutId="call-customer-channel"
          compact={false}
          equalWidth
          ariaLabel="Select calling channel"
          value={activeCallType}
          onChange={(val) => !isLoading && !isRequestingPermission && setActiveCallType(val as 'twilio' | 'whatsapp')}
          options={[
            { value: 'twilio', label: 'Cloud Voice (+91)' },
            { value: 'whatsapp', label: 'WhatsApp Call' }
          ]}
        />

        {activeCallType === 'twilio' ? (
          <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white/82 dark:bg-white/[0.04] flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#0f766e] dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
              <PhoneCall className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  {telephonyConfig?.plivoConfigured ? 'Plivo Cloud Direct Voice (+91)' : 'Twilio / Cloud Direct Voice (+91)'}
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                  12 Cr/min
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                Direct mobile/landline call with Soniox + Whisper backup transcription and AI summary. Works on any Indian or international phone number.
              </p>
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white/82 dark:bg-white/[0.04] space-y-3">
            <div className="flex items-start gap-3">
              <div className="w-8 h-8 rounded-xl bg-[#0f766e] dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
                <Smartphone className="w-4 h-4" />
              </div>
              <div className="flex-1 min-w-0 space-y-1">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                    WhatsApp Business Calling (VoIP)
                  </span>
                  <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                    ₹0.3885/min
                  </span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                  Official Meta WhatsApp Business Calling VoIP (billed at ₹0.3885/min in 6s pulses)
                </p>
              </div>
            </div>

            {/* Eligibility & Call Permission Status */}
            <div className="pt-2.5 border-t border-slate-200/70 dark:border-white/[0.08] space-y-2 text-[11px]">
              <div className="flex items-center justify-between gap-2">
                <span className="text-slate-500 dark:text-zinc-400">Channel Eligibility</span>
                {waEligibility.loading ? (
                  <span className="inline-flex items-center gap-1 text-slate-600 dark:text-zinc-300 font-medium">
                    <RefreshCw className="w-3 h-3 animate-spin" /> Checking
                  </span>
                ) : waEligibility.eligible ? (
                  <span className="inline-flex items-center gap-1 font-semibold text-[#0f766e] dark:text-teal-400">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Eligible
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                    <AlertCircle className="w-3.5 h-3.5" /> Not Enabled
                  </span>
                )}
              </div>

              {waEligibility.eligible && (
                <div className="flex items-center justify-between gap-2">
                  <span className="text-slate-500 dark:text-zinc-400">Call Permission</span>
                  <div className="flex items-center gap-1.5">
                    {waPermission.loading ? (
                      <span className="inline-flex items-center gap-1 text-slate-600 dark:text-zinc-300 font-medium">
                        <RefreshCw className="w-3 h-3 animate-spin" /> Checking
                      </span>
                    ) : waPermission.callPermissionGranted ? (
                      <span className="inline-flex items-center gap-1 font-semibold text-[#0f766e] dark:text-teal-400">
                        <ShieldCheck className="w-3.5 h-3.5" /> Granted
                      </span>
                    ) : (
                      <span className="inline-flex items-center gap-1 font-semibold text-amber-700 dark:text-amber-400">
                        <AlertCircle className="w-3.5 h-3.5" /> Not Granted
                      </span>
                    )}
                    <button
                      type="button"
                      onClick={() => void fetchWaPermission(customer._id)}
                      disabled={waPermission.loading}
                      data-tahoe-tooltip="Refresh permission status"
                      aria-label="Refresh call permission status"
                      className="w-7 h-7 rounded-lg inline-flex items-center justify-center text-slate-500 hover:text-slate-800 dark:text-zinc-400 dark:hover:text-zinc-100 hover:bg-slate-900/[0.06] dark:hover:bg-white/[0.08] cursor-pointer"
                    >
                      <RefreshCw className={`w-3 h-3 ${waPermission.loading ? 'animate-spin' : ''}`} />
                    </button>
                  </div>
                </div>
              )}

              {waEligibility.checked && !waEligibility.eligible && (
                <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
                  {waEligibility.error ||
                    'Meta WhatsApp Business Calling VoIP is not enabled on this channel yet. You can still send a 1-tap Call Invite or switch to Cloud Direct Voice.'}
                </p>
              )}

              {/* Actions Row: Request Permission, 1-Tap Invite, Verify Number */}
              <div className="flex flex-wrap items-center gap-2 pt-1">
                {waEligibility.eligible && !waPermission.callPermissionGranted && (
                  <button
                    type="button"
                    onClick={() => void handleRequestWhatsAppCallPermission()}
                    disabled={isRequestingPermission || isLoading}
                    className="h-7 px-2.5 rounded-lg bg-[#0f766e] hover:bg-[#0d655e] dark:bg-teal-600 dark:hover:bg-teal-500 text-white font-semibold transition-colors cursor-pointer disabled:opacity-50"
                  >
                    {isRequestingPermission ? 'Requesting' : 'Request Call Permission'}
                  </button>
                )}

                {telephonyConfig?.whatsappVoipEnabled && (
                  <button
                    type="button"
                    onClick={() => void handleInitiateWhatsAppCallInvite()}
                    disabled={isLoading || isRequestingPermission}
                    className="h-7 px-2.5 rounded-lg bg-slate-900/6 dark:bg-white/[0.08] hover:bg-slate-900/12 dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 font-medium transition-colors cursor-pointer disabled:opacity-50"
                  >
                    Send 1-Tap Invite
                  </button>
                )}

                {waCheckStatus === 'valid' && (
                  <span className="inline-flex items-center gap-1 font-medium text-[#0f766e] dark:text-teal-400">
                    <CheckCircle2 className="w-3.5 h-3.5" /> Valid WhatsApp number
                  </span>
                )}
                {waCheckStatus === 'invalid' && (
                  <span className="inline-flex items-center gap-1 font-medium text-amber-700 dark:text-amber-400">
                    <AlertCircle className="w-3.5 h-3.5" /> Not on WhatsApp
                  </span>
                )}
                {waCheckStatus === 'checking' && (
                  <span className="inline-flex items-center gap-1 font-medium text-slate-600 dark:text-zinc-300">
                    <RefreshCw className="w-3.5 h-3.5 animate-spin" /> Checking
                  </span>
                )}
                {waCheckStatus === 'idle' && (
                  <button
                    type="button"
                    onClick={handleVerifyWhatsApp}
                    className="h-7 px-2.5 rounded-lg bg-slate-900/6 dark:bg-white/[0.08] hover:bg-slate-900/12 dark:hover:bg-white/[0.14] text-slate-700 dark:text-zinc-200 font-medium transition-colors cursor-pointer"
                  >
                    Verify Number
                  </button>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Balance Caption */}
        <div className="flex flex-wrap items-center justify-between gap-2 px-1 text-[11px] text-slate-500 dark:text-zinc-400 tabular-nums">
          <span>Calling Balance</span>
          <span className="font-semibold text-slate-800 dark:text-zinc-200">
            {telephonyConfig?.callingCredits
              ? `${telephonyConfig.callingCredits.totalAvailable.toLocaleString()} Cr (~${telephonyConfig.callingCredits.estimatedMinutesRemaining}m)`
              : 'Checking'}
            {' · '}Meta Direct Billing
          </span>
        </div>
      </div>
    </ReModal>
  );
};
