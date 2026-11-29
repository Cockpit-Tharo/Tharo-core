'use client';

import React, { useEffect, useState } from 'react';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  Phone,
  PhoneCall,
  Smartphone,
  AlertCircle,
  CheckCircle2,
  RefreshCw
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

export const CallCustomerModal: React.FC<CallCustomerModalProps> = ({
  tenant,
  customer,
  onClose,
  onSuccess,
}) => {
  const [activeCallType, setActiveCallType] = useState<'twilio' | 'whatsapp'>('twilio');
  const [isLoading, setIsLoading] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);
  const [successMsg, setSuccessMsg] = useState<string | null>(null);
  const [waCheckStatus, setWaCheckStatus] = useState<'idle' | 'checking' | 'valid' | 'invalid'>('idle');
  const [waCheckDetails, setWaCheckDetails] = useState<string | null>(null);
  const [telephonyConfig, setTelephonyConfig] = useState<{
    whatsappVoipEnabled?: boolean;
    plivoConfigured?: boolean;
    callingCredits?: {
      totalAvailable: number;
      estimatedMinutesRemaining: number;
    };
  } | null>(null);

  useEffect(() => {
    if (!customer) return;
    let active = true;
    apiClient('/api/telephony/config')
      .then((res) => {
        if (active && res?.success) {
          setTelephonyConfig(res);
          if (!res.whatsappVoipEnabled) {
            setActiveCallType('twilio');
          }
        }
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [customer]);

  if (!customer) return null;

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
        setWaCheckDetails(res.error || `Phone number +${res.phone} is not registered on WhatsApp.`);
      }
    } catch (err: any) {
      setWaCheckStatus('invalid');
      setWaCheckDetails(err.message || 'Phone number is not on WhatsApp.');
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

      setSuccessMsg(`Outbound Cloud Voice call initiated! Call SID: ${res.callSid || 'Dialing'}`);
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 2500);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to initiate outbound Cloud Voice call.');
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
          agentName: 'Senior Care Specialist',
          slotText: 'right now'
        })
      });

      setSuccessMsg('WhatsApp 1-tap Call button sent directly to customer!');
      setWaCheckStatus('valid');
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 2500);
    } catch (err: any) {
      const msg = err.message || 'Failed to dispatch WhatsApp call invite.';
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
      handleInitiateTwilioCall();
    } else {
      if (waCheckStatus === 'invalid') {
        setErrorMsg(`Cannot call via WhatsApp: ${waCheckDetails || 'This phone number is not registered on WhatsApp.'} Switch to Cloud Direct Voice.`);
        return;
      }
      handleInitiateWhatsAppCallInvite();
    }
  };

  const isNotOnWhatsAppError = errorMsg && (
    errorMsg.toLowerCase().includes('not registered on whatsapp') ||
    errorMsg.toLowerCase().includes('not on whatsapp') ||
    waCheckStatus === 'invalid'
  );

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
            disabled={isLoading}
            className={RE_BTN_SECONDARY}
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCall}
            disabled={isLoading}
            className={RE_BTN_PRIMARY}
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{activeCallType === 'twilio' ? 'Dialing Cloud Voice' : 'Sending WhatsApp Invite'}</span>
              </>
            ) : (
              <>
                <Phone className="w-3.5 h-3.5" />
                <span>{activeCallType === 'twilio' ? 'Place Outbound Call' : 'Send Call Invite'}</span>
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
                  Fallback available: Direct mobile or landline call via Cloud Voice.
                </span>
                <button
                  type="button"
                  onClick={() => {
                    setActiveCallType('twilio');
                    setErrorMsg(null);
                    handleInitiateTwilioCall();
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

        {telephonyConfig?.whatsappVoipEnabled === true && (
          <SalonSegmentedControl
            layoutId="call-customer-channel"
            compact={false}
            equalWidth
            ariaLabel="Select calling channel"
            value={activeCallType}
            onChange={(val) => !isLoading && setActiveCallType(val as 'twilio' | 'whatsapp')}
            options={[
              { value: 'twilio', label: 'Cloud Voice (+91)' },
              { value: 'whatsapp', label: 'WhatsApp Call' }
            ]}
          />
        )}

        {activeCallType === 'twilio' || telephonyConfig?.whatsappVoipEnabled !== true ? (
          <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white/82 dark:bg-white/[0.04] flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#0f766e] dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
              <PhoneCall className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0 space-y-1">
              <div className="flex items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  Cloud Direct Voice (+91)
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums shrink-0">
                  12 Cr/min
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                Direct mobile/landline call with Soniox + Whisper backup transcription and Gemini 2.5 Flash-Lite AI summary. Works on any Indian or international phone number.
              </p>
            </div>
          </div>
        ) : (
          <div className="p-3.5 rounded-xl border border-slate-200/80 dark:border-white/[0.10] bg-white/82 dark:bg-white/[0.04] flex items-start gap-3">
            <div className="w-8 h-8 rounded-xl bg-[#0f766e] dark:bg-teal-600 text-white flex items-center justify-center shrink-0">
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0 space-y-1.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
                  WhatsApp Call (Cloud API VoIP)
                </span>
                <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400 tabular-nums">
                  ₹0.3885/min
                </span>
              </div>
              <p className="text-[11px] text-slate-600 dark:text-zinc-400 leading-relaxed">
                Official Meta WhatsApp Business Calling rate (billed at ₹0.3885/min in 6s pulses).
              </p>
              <div className="flex items-center gap-2 pt-0.5 text-[11px]">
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
