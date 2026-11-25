'use client';

import React, { useState } from 'react';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  X,
  Phone,
  PhoneCall,
  Smartphone,
  AlertCircle,
  CheckCircle2,
  RefreshCw,
  ShieldAlert,
  Zap,
  Clock
} from 'lucide-react';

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
          tenantId: tenant?.id
        })
      });

      setSuccessMsg(`Outbound Twilio call initiated! Call SID: ${res.callSid || 'Dialing...'}`);
      setTimeout(() => {
        onSuccess();
        onClose();
      }, 2500);
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to initiate outbound Twilio voice call.');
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
        setErrorMsg(`Cannot call via WhatsApp: ${waCheckDetails || 'This phone number is not registered on WhatsApp.'} Please switch to Twilio Direct Voice.`);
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
    <div
      tabIndex={-1}
      onKeyDown={(e) => {
        if (e.key === 'Escape') onClose();
      }}
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/[0.08] dark:bg-black/[0.2] p-4"
    >
      <div className="bg-white/95 dark:bg-[#1a1a1e]/95 backdrop-blur-2xl rounded-[24px] shadow-[0_24px_64px_rgba(0,0,0,0.22)] max-w-md w-full flex flex-col overflow-hidden border border-slate-200/80 dark:border-white/15 transition-colors">
        {/* Header */}
        <div className="px-5 py-4 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between bg-white/60 dark:bg-white/[0.04] transition-colors">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-[10px] bg-[#008069]/12 dark:bg-emerald-500/15 text-[#008069] dark:text-emerald-400 flex items-center justify-center border border-[#008069]/20 dark:border-emerald-400/25">
              <Phone className="w-4 h-4" />
            </div>
            <div>
              <h2 className="text-[15px] font-semibold text-[#111b21] dark:text-[#e9edef] leading-tight">
                Call {customer.name || 'Contact'}
              </h2>
              <span className="text-[12px] text-[#54656f] dark:text-[#8696a0] tabular-nums">
                {customer.phone}
              </span>
            </div>
          </div>
          <button
            onClick={onClose}
            aria-label="Close"
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#54656f] dark:text-[#8696a0] hover:bg-black/5 dark:hover:bg-white/10 transition-colors"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content Body */}
        <div className="p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-xl text-xs text-red-700 dark:text-red-300 space-y-2">
              <div className="flex items-start gap-2">
                <AlertCircle className="w-4 h-4 shrink-0 text-red-600 mt-0.5" />
                <span className="leading-relaxed font-medium">{errorMsg}</span>
              </div>
              {isNotOnWhatsAppError && (
                <div className="pt-1 border-t border-red-200/60 dark:border-red-900/60 flex items-center justify-between">
                  <span className="text-[11px] text-red-600 dark:text-red-400">
                    Fallback available: Direct mobile/landline call via Twilio PSTN.
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      setActiveCallType('twilio');
                      setErrorMsg(null);
                      handleInitiateTwilioCall();
                    }}
                    className="px-2.5 py-1 text-[11px] font-semibold bg-red-600 hover:bg-red-700 text-white rounded-md shadow-xs transition cursor-pointer"
                  >
                    Switch to Twilio & Call
                  </button>
                </div>
              )}
            </div>
          )}

          {successMsg && (
            <div className="p-3 bg-emerald-50 dark:bg-emerald-950/40 border border-emerald-200 dark:border-emerald-900 rounded-xl text-xs text-emerald-700 dark:text-emerald-300 flex items-start gap-2">
              <CheckCircle2 className="w-4 h-4 shrink-0 text-emerald-600 mt-0.5" />
              <span>{successMsg}</span>
            </div>
          )}

          <div className="text-[12px] font-semibold text-[#54656f] dark:text-[#8696a0]">
            Select Calling Channel
          </div>

          {/* Option 1: Twilio Direct Voice Call */}
          <div
            onClick={() => !isLoading && setActiveCallType('twilio')}
            className={`p-3.5 rounded-xl border cursor-pointer transition flex items-start gap-3 ${
              activeCallType === 'twilio'
                ? 'border-[#008069] bg-[#008069]/5 dark:bg-[#008069]/10 dark:border-emerald-500 ring-1 ring-[#008069]/30'
                : 'border-[#e9edef] dark:border-[#202c33] hover:border-[#008069]/40 bg-white dark:bg-[#202c33]/40'
            }`}
          >
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              activeCallType === 'twilio'
                ? 'bg-[#008069] text-white'
                : 'bg-indigo-50 dark:bg-indigo-950/40 text-indigo-600 dark:text-indigo-400'
            }`}>
              <PhoneCall className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-xs font-bold text-[#111b21] dark:text-[#e9edef]">
                  Twilio Direct Voice (PSTN)
                </span>
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-indigo-100 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                  ₹1.80/min
                </span>
              </div>
              <p className="text-[11px] text-[#54656f] dark:text-[#8696a0] leading-relaxed">
                Direct phone call to mobile/landline with automatic Groq Whisper audio transcription and AI sentiment summary. Works on any mobile number.
              </p>
            </div>
          </div>

          {/* Option 2: WhatsApp Voice Call / Invite */}
          <div
            onClick={() => !isLoading && setActiveCallType('whatsapp')}
            className={`p-3.5 rounded-xl border cursor-pointer transition flex items-start gap-3 ${
              activeCallType === 'whatsapp'
                ? 'border-[#008069] bg-[#008069]/5 dark:bg-[#008069]/10 dark:border-emerald-500 ring-1 ring-[#008069]/30'
                : 'border-[#e9edef] dark:border-[#202c33] hover:border-[#008069]/40 bg-white dark:bg-[#202c33]/40'
            }`}
          >
            <div className={`w-9 h-9 rounded-lg flex items-center justify-center shrink-0 ${
              activeCallType === 'whatsapp'
                ? 'bg-[#008069] text-white'
                : 'bg-teal-50 dark:bg-teal-950/40 text-teal-600 dark:text-teal-400'
            }`}>
              <Smartphone className="w-4 h-4" />
            </div>
            <div className="flex-1 min-w-0">
              <div className="flex items-center justify-between mb-0.5">
                <span className="text-xs font-bold text-[#111b21] dark:text-[#e9edef]">
                  WhatsApp Call (Cloud API VoIP)
                </span>
                <div className="flex items-center gap-1.5">
                  {waCheckStatus === 'valid' && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 flex items-center gap-1">
                      <CheckCircle2 className="w-3 h-3" /> Valid WhatsApp
                    </span>
                  )}
                  {waCheckStatus === 'invalid' && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-red-100 dark:bg-red-950/60 text-red-700 dark:text-red-300 flex items-center gap-1">
                      <AlertCircle className="w-3 h-3" /> Not on WhatsApp
                    </span>
                  )}
                  {waCheckStatus === 'checking' && (
                    <span className="text-[10px] font-semibold px-1.5 py-0.5 rounded-full bg-teal-100 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 flex items-center gap-1">
                      <RefreshCw className="w-3 h-3 animate-spin" /> Checking...
                    </span>
                  )}
                  {waCheckStatus === 'idle' && (
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        handleVerifyWhatsApp();
                      }}
                      className="text-[10px] font-semibold text-teal-600 dark:text-teal-400 hover:underline px-1.5 py-0.5 rounded bg-teal-50 dark:bg-teal-950/40 border border-teal-200 dark:border-teal-800"
                    >
                      Verify Number
                    </button>
                  )}
                  <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-emerald-100 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300">
                    ₹0.3885/min
                  </span>
                </div>
              </div>
              <p className="text-[11px] text-[#54656f] dark:text-[#8696a0] leading-relaxed">
                Official Meta WhatsApp Business Calling rate (billed at ₹0.3885/min in 6s pulses). Automated backup verifies number existence on WhatsApp before connecting.
              </p>
            </div>
          </div>

          {/* Wallet Note */}
          <div className="p-2.5 rounded-lg bg-[#f0f2f5] dark:bg-[#202c33]/40 border border-[#e9edef] dark:border-[#2a3942] text-[11px] text-[#54656f] dark:text-[#8696a0] flex items-center justify-between">
            <span className="flex items-center gap-1.5">
              <Zap className="w-3.5 h-3.5 text-amber-500" />
              <span>Available Wallet Balance:</span>
            </span>
            <span className="font-bold text-[#111b21] dark:text-[#e9edef]">
              ₹{tenant?.walletBalance?.toFixed(2) || '0.00'}
            </span>
          </div>
        </div>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-white/10 bg-white/60 dark:bg-white/[0.04] flex items-center justify-end gap-2 transition-colors">
          <button
            type="button"
            onClick={onClose}
            disabled={isLoading}
            className="px-3.5 py-1.5 text-xs text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#202c33] rounded-lg transition"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleCall}
            disabled={isLoading}
            className="flex items-center gap-2 px-4 py-1.5 text-xs font-medium text-white bg-[#008069] hover:bg-[#00725c] rounded-lg shadow-sm transition disabled:opacity-50 cursor-pointer"
          >
            {isLoading ? (
              <>
                <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                <span>{activeCallType === 'twilio' ? 'Dialing Twilio...' : 'Sending WhatsApp Invite...'}</span>
              </>
            ) : (
              <>
                <Phone className="w-3.5 h-3.5" />
                <span>{activeCallType === 'twilio' ? 'Place Outbound Call' : 'Send Call Invite'}</span>
              </>
            )}
          </button>
        </div>
      </div>
    </div>
  );
};
