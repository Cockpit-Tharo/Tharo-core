'use client';

import React, { useState } from 'react';
import { Tenant } from '@/types';
import {
  X,
  User,
  Building,
  Phone,
  Wallet,
  ShieldCheck,
  CheckCircle2,
  Copy,
  Check,
  ExternalLink,
  Sparkles,
  Clock,
  Activity,
  Layers,
  ArrowUpRight,
  Lock,
  Radio,
  Cpu,
  RefreshCw,
  LogOut,
  Sliders,
  Terminal
} from 'lucide-react';
import { RoleGuard } from '../auth/RoleGuard';

interface UserProfileModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  isDarkMode?: boolean;
  onOpenSystemLogs?: () => void;
}

export const UserProfileModal: React.FC<UserProfileModalProps> = ({
  isOpen,
  onClose,
  tenant,
  isDarkMode,
  onOpenSystemLogs
}) => {
  const [activeTab, setActiveTab] = useState<'profile' | 'waba' | 'wallet' | 'security'>('profile');
  const [copiedField, setCopiedField] = useState<string | null>(null);
  const [agentStatus, setAgentStatus] = useState<'online' | 'busy' | 'away'>('online');
  const [walletNotice, setWalletNotice] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleCopy = (text: string, fieldId: string) => {
    navigator.clipboard.writeText(text);
    setCopiedField(fieldId);
    setTimeout(() => setCopiedField(null), 2000);
  };

  const handleTopUp = (amount: number) => {
    setWalletNotice(`Prepaid top-up simulated: +₹${amount} added to Meta balance!`);
    setTimeout(() => setWalletNotice(null), 4000);
  };

  const businessName = tenant?.name || 'Tharo Flagship Clinic & Salon';
  const wabaId = 'WABA-982341098273';
  const phoneNumberId = 'PNID-108293740192';
  const displayPhone = '+91 98765 43210';
  const walletBalance = (tenant?.walletBalance ?? 1450.50);

  return (
    <div className="fixed inset-0 z-60 flex items-center justify-center p-3 sm:p-4 md:p-6 bg-black/60 backdrop-blur-xs animate-in fade-in duration-200">
      <div 
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-2xl bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200/80 dark:border-slate-800 shadow-2xl overflow-hidden flex flex-col max-h-[92vh] animate-in zoom-in-95 duration-200"
      >
        {/* Modal Header */}
        <div className="relative px-5 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between bg-gradient-to-r from-emerald-50/50 via-white to-slate-50/50 dark:from-emerald-950/20 dark:via-[#0f172a] dark:to-slate-900/40">
          <div className="flex items-center gap-3">
            <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-[#008069] to-[#005c4b] text-white flex items-center justify-center font-bold text-base shadow-xs ring-4 ring-emerald-500/10">
              {businessName.charAt(0)}
            </div>
            <div>
              <div className="flex items-center gap-2">
                <h2 className="font-extrabold text-base text-slate-900 dark:text-white leading-tight">
                  Line & Operator Profile
                </h2>
                <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-full text-[10px] font-bold bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-300/60 dark:border-emerald-700/60">
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                  Live Verified
                </span>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Meta Cloud API • WABA Multi-Channel OS
              </p>
            </div>
          </div>

          <button
            onClick={onClose}
            className="w-8.5 h-8.5 rounded-full flex items-center justify-center text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
            aria-label="Close Profile"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Tab Navigation Pill Bar */}
        <div className="px-5 pt-3 border-b border-slate-100 dark:border-slate-800/80 flex items-center gap-1 overflow-x-auto scrollbar-none bg-slate-50/60 dark:bg-slate-900/40">
          <button
            onClick={() => setActiveTab('profile')}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'profile'
                ? 'border-[#008069] text-[#008069] dark:text-emerald-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <User className="w-3.5 h-3.5" />
            <span>Operator & Line</span>
          </button>

          <button
            onClick={() => setActiveTab('waba')}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'waba'
                ? 'border-[#008069] text-[#008069] dark:text-emerald-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <ShieldCheck className="w-3.5 h-3.5" />
            <span>WhatsApp WABA</span>
          </button>

          <button
            onClick={() => setActiveTab('wallet')}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'wallet'
                ? 'border-[#008069] text-[#008069] dark:text-emerald-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Wallet className="w-3.5 h-3.5" />
            <span>Billing & Credits</span>
          </button>

          <button
            onClick={() => setActiveTab('security')}
            className={`flex items-center gap-1.5 px-3 py-2 text-xs font-bold border-b-2 transition cursor-pointer whitespace-nowrap ${
              activeTab === 'security'
                ? 'border-[#008069] text-[#008069] dark:text-emerald-400'
                : 'border-transparent text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            <Lock className="w-3.5 h-3.5" />
            <span>Security & Session</span>
          </button>
        </div>

        {/* Modal Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {/* TAB 1: OPERATOR & BUSINESS LINE */}
          {activeTab === 'profile' && (
            <div className="space-y-4 animate-in fade-in duration-150">
              {/* Operator Identity Card */}
              <div className="p-4 rounded-2xl bg-slate-50 dark:bg-slate-800/50 border border-slate-200/80 dark:border-slate-700/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 shadow-2xs">
                <div className="flex items-center gap-3">
                  <div className="w-12 h-12 rounded-2xl bg-emerald-600 text-white font-extrabold text-lg flex items-center justify-center shrink-0 shadow-xs">
                    AM
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <span className="font-extrabold text-sm text-slate-900 dark:text-white">Dr. Aryan Mehta</span>
                      <span className="text-[10px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200 dark:border-indigo-800">
                        Line Super Admin
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      aryan@tharo.tech • Chief Medical & Operations Lead
                    </p>
                  </div>
                </div>

                {/* Status Switcher */}
                <div className="flex items-center gap-1 bg-white dark:bg-slate-800 p-1 rounded-xl border border-slate-200/80 dark:border-slate-700/80">
                  <button
                    onClick={() => setAgentStatus('online')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      agentStatus === 'online'
                        ? 'bg-emerald-500 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    <span>Online</span>
                  </button>

                  <button
                    onClick={() => setAgentStatus('busy')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      agentStatus === 'busy'
                        ? 'bg-amber-500 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    <span>In Clinic</span>
                  </button>

                  <button
                    onClick={() => setAgentStatus('away')}
                    className={`flex items-center gap-1 px-2.5 py-1 rounded-lg text-xs font-bold transition cursor-pointer ${
                      agentStatus === 'away'
                        ? 'bg-slate-600 text-white shadow-xs'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900'
                    }`}
                  >
                    <span className="w-1.5 h-1.5 rounded-full bg-white" />
                    <span>Away</span>
                  </button>
                </div>
              </div>

              {/* Business Account Overview Grid */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5 shadow-2xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Official Business Display
                  </div>
                  <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Building className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
                    <span className="truncate">{businessName}</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Vertical: <span className="font-semibold text-slate-800 dark:text-slate-200 capitalize">{tenant?.vertical || 'Healthcare EHR'}</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5 shadow-2xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Verified WhatsApp Number
                  </div>
                  <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center justify-between">
                    <div className="flex items-center gap-1.5 font-mono">
                      <Phone className="w-4 h-4 text-[#008069] dark:text-emerald-400 shrink-0" />
                      <span>{displayPhone}</span>
                    </div>
                    <CheckCircle2 className="w-4 h-4 text-emerald-500" />
                  </div>
                  <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold">
                    Official Business Account (OBA) Approved
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5 shadow-2xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Meta Messaging Limit
                  </div>
                  <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <Activity className="w-4 h-4 text-indigo-500 shrink-0" />
                    <span>Tier 10K (10,000 / 24h)</span>
                  </div>
                  <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                    <div className="bg-[#008069] h-full rounded-full w-[4.2%]" />
                  </div>
                  <div className="text-[10.5px] text-slate-500 flex justify-between">
                    <span>Used: 428 unique recipients</span>
                    <span className="font-semibold text-emerald-600">4.28%</span>
                  </div>
                </div>

                <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5 shadow-2xs">
                  <div className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    Meta Quality Score
                  </div>
                  <div className="font-extrabold text-sm text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span className="w-2.5 h-2.5 rounded-full bg-emerald-500" />
                    <span>HIGH (Green • 99.4%)</span>
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400">
                    Spam/Block Rate: &lt; 0.05% (Excellent standing)
                  </div>
                </div>
              </div>
            </div>
          )}

          {/* TAB 2: WHATSAPP WABA & CREDENTIALS */}
          {activeTab === 'waba' && (
            <div className="space-y-3.5 animate-in fade-in duration-150 text-xs">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 space-y-3 shadow-2xs">
                <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-2.5">
                  <div className="font-bold text-sm text-slate-900 dark:text-white flex items-center gap-2">
                    <ShieldCheck className="w-4 h-4 text-[#008069] dark:text-emerald-400" />
                    <span>Meta Cloud API Production Identifiers</span>
                  </div>
                  <span className="text-[10px] font-mono text-slate-400">Graph API v21.0</span>
                </div>

                {/* WABA ID */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">WhatsApp Business Account (WABA ID)</div>
                    <div className="font-mono text-xs font-bold text-slate-900 dark:text-white mt-0.5">{wabaId}</div>
                  </div>
                  <button
                    onClick={() => handleCopy(wabaId, 'waba')}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:text-[#008069] transition cursor-pointer"
                  >
                    {copiedField === 'waba' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedField === 'waba' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {/* Phone Number ID */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Phone Number ID (Graph Sender)</div>
                    <div className="font-mono text-xs font-bold text-slate-900 dark:text-white mt-0.5">{phoneNumberId}</div>
                  </div>
                  <button
                    onClick={() => handleCopy(phoneNumberId, 'pnid')}
                    className="flex items-center gap-1 px-2.5 py-1 rounded-lg bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-700 dark:text-slate-200 hover:text-[#008069] transition cursor-pointer"
                  >
                    {copiedField === 'pnid' ? <Check className="w-3.5 h-3.5 text-emerald-500" /> : <Copy className="w-3.5 h-3.5" />}
                    <span>{copiedField === 'pnid' ? 'Copied' : 'Copy'}</span>
                  </button>
                </div>

                {/* Webhook Endpoint */}
                <div className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50 dark:bg-slate-800/60 border border-slate-200/60 dark:border-slate-700/60">
                  <div>
                    <div className="text-[10px] font-bold text-slate-400 uppercase">Live Webhook Listener</div>
                    <div className="font-mono text-xs font-semibold text-slate-900 dark:text-white mt-0.5">https://api.tharo.tech/api/webhook</div>
                  </div>
                  <span className="flex items-center gap-1 text-[10px] font-bold text-emerald-600 bg-emerald-50 dark:bg-emerald-950/60 px-2 py-0.5 rounded-md border border-emerald-200 dark:border-emerald-800">
                    200 OK • 16ms
                  </span>
                </div>
              </div>

              {/* Safety & Cost Protocol */}
              <div className="p-3.5 rounded-2xl bg-emerald-50/70 dark:bg-emerald-950/30 border border-emerald-500/20 space-y-1">
                <div className="font-bold text-xs text-[#008069] dark:text-emerald-400 flex items-center gap-1.5">
                  <Sparkles className="w-3.5 h-3.5" />
                  <span>24-Hour Smart Cost Interceptor Active</span>
                </div>
                <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-relaxed">
                  Inside the 24-hour customer window, outbound template dispatches are automatically downgraded to free-form text at ₹0 Meta cost, saving ₹0.85 per message.
                </p>
              </div>
            </div>
          )}

          {/* TAB 3: BILLING & PREPAID CREDITS */}
          {activeTab === 'wallet' && (
            <div className="space-y-4 animate-in fade-in duration-150 text-xs">
              {walletNotice && (
                <div className="p-2.5 rounded-xl bg-emerald-100 text-emerald-900 dark:bg-emerald-950/80 dark:text-emerald-200 border border-emerald-300 dark:border-emerald-700 text-xs font-semibold flex items-center justify-between">
                  <span>{walletNotice}</span>
                  <button onClick={() => setWalletNotice(null)} className="font-bold ml-2 text-slate-500 hover:text-slate-800 transition">
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {/* Main Wallet Card */}
              <div className="p-5 rounded-3xl bg-gradient-to-br from-[#111b21] to-[#1e293b] text-white space-y-4 shadow-xl">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <Wallet className="w-5 h-5 text-emerald-400" />
                    <span className="text-xs font-semibold text-slate-300 uppercase tracking-wider">
                      Meta Prepaid Balance
                    </span>
                  </div>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-500/20 text-emerald-300 border border-emerald-500/30">
                    Auto-Recharge Active
                  </span>
                </div>

                <div className="text-3xl font-extrabold tracking-tight">
                  ₹{walletBalance.toFixed(2)}
                </div>

                <div className="grid grid-cols-2 gap-2 pt-2 border-t border-white/10 text-[11px] text-slate-300">
                  <div>Auto-recharge trigger: <span className="font-bold text-white">₹500.00</span></div>
                  <div className="text-right">Top-up amount: <span className="font-bold text-white">₹2,000.00</span></div>
                </div>
              </div>

              {/* Quick Add Funds Simulation */}
              <div>
                <label className="block text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase mb-2">
                  Quick Credit Top-up (Razorpay Gateway)
                </label>
                <div className="grid grid-cols-3 gap-2">
                  <button
                    onClick={() => handleTopUp(500)}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#008069] text-center font-bold text-xs transition cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs"
                  >
                    + ₹500
                  </button>
                  <button
                    onClick={() => handleTopUp(1000)}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#008069] text-center font-bold text-xs transition cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs"
                  >
                    + ₹1,000
                  </button>
                  <button
                    onClick={() => handleTopUp(2500)}
                    className="p-2.5 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 hover:border-[#008069] text-center font-bold text-xs transition cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-700 shadow-2xs text-[#008069] dark:text-emerald-400"
                  >
                    + ₹2,500
                  </button>
                </div>
              </div>

              {/* Unit Economics Breakdown */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 space-y-2">
                <div className="font-bold text-xs text-slate-900 dark:text-white">Cost Breakdown per Conversation</div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 text-[11px]">
                  <span className="text-slate-500">Marketing Template (Cold Outbound)</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">₹0.85</span>
                </div>
                <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800 text-[11px]">
                  <span className="text-slate-500">Utility / Authentication Template</span>
                  <span className="font-bold text-slate-800 dark:text-slate-200">₹0.35</span>
                </div>
                <div className="flex justify-between py-1 text-[11px]">
                  <span className="text-slate-500">Service Response (Inside 24h Window)</span>
                  <span className="font-bold text-emerald-600">₹0.00 (Free)</span>
                </div>
              </div>
            </div>
          )}

          {/* TAB 4: SECURITY & ACTIVE SESSION */}
          {activeTab === 'security' && (
            <div className="space-y-3.5 animate-in fade-in duration-150 text-xs">
              <div className="p-4 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 space-y-3 shadow-2xs">
                <div className="font-bold text-xs text-slate-900 dark:text-white">Active Session Details</div>
                
                <div className="space-y-2 text-[11px]">
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Authentication Protocol:</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">JWT HMAC-SHA256</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Client IP Address:</span>
                    <span className="font-mono font-semibold text-slate-800 dark:text-slate-200">127.0.0.1 (Localhost / Secured)</span>
                  </div>
                  <div className="flex justify-between py-1 border-b border-slate-100 dark:border-slate-800">
                    <span className="text-slate-500">Webhook Signature Verification:</span>
                    <span className="font-bold text-emerald-600">Enforced (SHA256 Match)</span>
                  </div>
                  <div className="flex justify-between py-1">
                    <span className="text-slate-500">Tenant Isolation Scope:</span>
                    <span className="font-mono font-bold text-slate-800 dark:text-slate-200">{tenant?.id || 'tharo-demo'}</span>
                  </div>
                </div>
              </div>

              {/* Circuit Breaker Status */}
              <div className="p-3.5 rounded-2xl bg-white dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 space-y-1.5 shadow-2xs">
                <div className="flex items-center justify-between">
                  <span className="font-bold text-xs text-slate-900 dark:text-white">Martin Fowler Circuit Breaker</span>
                  <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                    CLOSED (Healthy)
                  </span>
                </div>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  Protects outbound queues against Meta rate limits (130429) and account suspension (131031).
                </p>
              </div>

              {/* Super Admin System Audit & Resolution Logs */}
              <RoleGuard allowed={['SUPER_ADMIN']}>
                <div className="pt-1">
                  <button
                    type="button"
                    onClick={() => {
                      onClose();
                      onOpenSystemLogs?.();
                    }}
                    className="w-full p-3.5 rounded-2xl bg-indigo-50 hover:bg-indigo-100/80 dark:bg-indigo-950/40 dark:hover:bg-indigo-950/70 border border-indigo-200/80 dark:border-indigo-800/80 text-indigo-700 dark:text-indigo-300 font-bold text-xs flex items-center justify-between transition cursor-pointer shadow-2xs group"
                  >
                    <div className="flex items-center gap-2.5">
                      <div className="w-7 h-7 rounded-lg bg-indigo-200/60 dark:bg-indigo-900/60 flex items-center justify-center shrink-0">
                        <Terminal className="w-4 h-4 text-indigo-700 dark:text-indigo-300" />
                      </div>
                      <div className="text-left">
                        <div className="font-bold text-xs text-indigo-900 dark:text-indigo-200">System Audit & Error Logs</div>
                        <div className="text-[10px] font-normal text-indigo-600 dark:text-indigo-400">
                          Inspect major platform events, security audits & client playbooks
                        </div>
                      </div>
                    </div>
                    <ArrowUpRight className="w-4 h-4 text-indigo-500 group-hover:translate-x-0.5 group-hover:-translate-y-0.5 transition" />
                  </button>
                </div>
              </RoleGuard>
            </div>
          )}
        </div>

        {/* Modal Footer */}
        <div className="p-4 border-t border-slate-100 dark:border-slate-800/80 bg-slate-50/60 dark:bg-slate-900/40 flex items-center justify-between">
          <div className="flex items-center gap-1.5 text-[11px] text-slate-500 dark:text-slate-400 font-mono">
            <span>Kernel OS v2.0.0</span>
            <span>•</span>
            <span>All Systems Operational</span>
          </div>

          <button
            onClick={onClose}
            className="px-4 py-1.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white font-bold text-xs transition cursor-pointer shadow-xs hover:scale-105 active:scale-95"
          >
            Done
          </button>
        </div>
      </div>
    </div>
  );
};

