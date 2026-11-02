'use client';

import React, { useState } from 'react';
import { Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  Play,
  Send,
  MousePointerClick,
  RotateCw,
  Terminal,
  CheckCircle2,
  AlertCircle,
  Trash2,
  Clock,
  Phone,
  User,
  Zap,
  ArrowLeft
} from 'lucide-react';

interface SimulatorViewProps {
  tenant: Tenant | null;
  onRefreshData?: () => void;
  onBack?: () => void;
}

interface LogEntry {
  id: string;
  timestamp: string;
  type: 'success' | 'error' | 'info';
  title: string;
  details: any;
}

export const SimulatorView: React.FC<SimulatorViewProps> = ({
  tenant,
  onRefreshData,
  onBack,
}) => {
  // Inbound Text State
  const [phone, setPhone] = useState('+919811122233');
  const [customerName, setCustomerName] = useState('Ananya Sen');
  const [inboundText, setInboundText] = useState('Hi, I need an appointment for tooth cleaning.');
  const [isSendingText, setIsSendingText] = useState(false);

  // Inbound Button Reply State
  const [buttonId, setButtonId] = useState('btn_confirm_slot_10am');
  const [buttonTitle, setButtonTitle] = useState('Confirm 10:00 AM Slot');
  const [isSendingButton, setIsSendingButton] = useState(false);

  // Queue Dispatcher State
  const [isTriggeringCron, setIsTriggeringCron] = useState(false);

  // Logs
  const [logs, setLogs] = useState<LogEntry[]>([
    {
      id: 'init',
      timestamp: new Date().toLocaleTimeString(),
      type: 'info',
      title: 'Simulator Initialized',
      details: { ready: true, environment: 'development/testing' },
    },
  ]);

  const addLog = (type: 'success' | 'error' | 'info', title: string, details: any) => {
    setLogs((prev) => [
      {
        id: `log_${Date.now()}_${Math.random()}`,
        timestamp: new Date().toLocaleTimeString(),
        type,
        title,
        details,
      },
      ...prev,
    ]);
  };

  const handleSimulateInboundText = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!inboundText.trim() || isSendingText) return;

    setIsSendingText(true);
    try {
      const res = await apiClient('/api/dev/simulate-inbound', {
        method: 'POST',
        body: JSON.stringify({
          fromPhone: phone.trim(),
          customerName: customerName.trim() || 'Simulated User',
          type: 'text',
          text: inboundText.trim(),
        }),
      });

      addLog('success', 'Inbound Message Ingested', res);
      onRefreshData?.();
    } catch (err: any) {
      addLog('error', 'Inbound Message Failed', { error: err.message });
    } finally {
      setIsSendingText(false);
    }
  };

  const handleSimulateButtonClick = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!buttonTitle.trim() || isSendingButton) return;

    setIsSendingButton(true);
    try {
      const res = await apiClient('/api/dev/simulate-inbound', {
        method: 'POST',
        body: JSON.stringify({
          fromPhone: phone.trim(),
          customerName: customerName.trim() || 'Simulated User',
          type: 'interactive',
          interactive: {
            type: 'button_reply',
            button_reply: {
              id: buttonId.trim(),
              title: buttonTitle.trim(),
            },
          },
        }),
      });

      addLog('success', 'Interactive Button Click Ingested', res);
      onRefreshData?.();
    } catch (err: any) {
      addLog('error', 'Button Click Ingestion Failed', { error: err.message });
    } finally {
      setIsSendingButton(false);
    }
  };

  const handleTriggerCron = async () => {
    if (isTriggeringCron) return;
    setIsTriggeringCron(true);
    try {
      const res = await apiClient('/api/dev/trigger-cron', {
        method: 'POST',
      });

      addLog('success', 'Queue Dispatcher & SLA Scan Run', res);
      onRefreshData?.();
    } catch (err: any) {
      addLog('error', 'Queue Dispatcher Failed', { error: err.message });
    } finally {
      setIsTriggeringCron(false);
    }
  };

  const [activeModule, setActiveModule] = useState<'all' | 'inbound' | 'buttons' | 'queue'>('all');

  return (
    <div className="flex-1 flex flex-col h-full bg-transparent overflow-y-auto select-none min-h-0">
      {/* ── 1. SUB-HEADER: MONOCHROME PILL & SEGMENTED HIERARCHY ── */}
      <div className="px-5 md:px-8 py-3.5 border-b border-slate-200/60 dark:border-slate-800/80 bg-white/70 dark:bg-[#0b141a]/70 backdrop-blur-md flex flex-col sm:flex-row sm:items-center justify-between gap-3 sticky top-0 z-20">
        <div className="flex items-center gap-2.5 overflow-x-auto scrollbar-none max-w-full">
          {onBack && (
            <button
              type="button"
              onClick={onBack}
              className="p-1.5 sm:px-2.5 sm:py-1 rounded-xl bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-700 transition shadow-2xs cursor-pointer flex items-center gap-1 text-xs font-semibold shrink-0 group"
              title="Go back to previous page"
            >
              <ArrowLeft className="w-3.5 h-3.5 text-slate-500 dark:text-slate-400 group-hover:text-slate-900 dark:group-hover:text-white transition" />
              <span className="hidden sm:inline">Back</span>
            </button>
          )}

          {/* Module Filter Pill */}
          <div className="flex items-center gap-1 p-1.5 rounded-[22px] bg-slate-100/80 dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 w-fit">
          {[
            { id: 'all', label: 'All Modules' },
            { id: 'inbound', label: 'Inbound Messages' },
            { id: 'buttons', label: 'Interactive Buttons' },
            { id: 'queue', label: 'Queue & Cron' },
          ].map((tab) => {
            const isActive = activeModule === tab.id;
            return (
              <button
                key={tab.id}
                onClick={() => setActiveModule(tab.id as any)}
                className={`px-4 py-2 text-xs sm:text-[13px] font-semibold rounded-[16px] transition-all duration-200 cursor-pointer whitespace-nowrap ${
                  isActive
                    ? 'bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] shadow-xs font-bold scale-[1.01]'
                    : 'text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white hover:bg-white/80 dark:hover:bg-slate-700/60'
                }`}
              >
                {tab.label}
              </button>
            );
          })}
        </div>
        </div>

        {/* Tactile Status Capsule & Queue Action */}
        <div className="flex items-center gap-2 flex-wrap text-xs">
          <div className="flex items-center gap-1.5 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-[11px] font-semibold text-slate-700 dark:text-slate-300">
            <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
            <span>Simulator Engine Active</span>
          </div>

          <div className="flex items-center gap-1 px-3 py-1.5 rounded-full bg-white dark:bg-slate-800/80 border border-slate-200/80 dark:border-slate-700/80 shadow-2xs text-[11px] font-semibold text-slate-500 dark:text-slate-400">
            <Terminal className="w-3.5 h-3.5 text-slate-500" />
            <span>{logs.length} Events</span>
          </div>

          <button
            onClick={handleTriggerCron}
            disabled={isTriggeringCron}
            className="flex items-center gap-1.5 px-4 py-2 rounded-xl text-xs font-semibold bg-[#111b21] hover:bg-black text-white dark:bg-white dark:text-[#111b21] dark:hover:bg-slate-100 shadow-xs transition cursor-pointer disabled:opacity-50 active:scale-97"
          >
            <RotateCw className={`w-3.5 h-3.5 ${isTriggeringCron ? 'animate-spin' : ''}`} />
            <span>{isTriggeringCron ? 'Running Queue...' : 'Trigger 1-Min Queue'}</span>
          </button>
        </div>
      </div>

      {/* ── 2. BENTO GRID CONTENT CONTAINER ── */}
      <div className="p-5 md:p-8 max-w-6xl w-full mx-auto flex-1">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          {/* Left Column: Test Ingestion Modules */}
          <div className="lg:col-span-6 space-y-5">
            {/* 1. Simulated Inbound Message Bento Card */}
            {(activeModule === 'all' || activeModule === 'inbound') && (
              <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200/70 dark:border-slate-800/80 p-6 shadow-bento space-y-4 relative overflow-hidden group">
                {/* Subtle Ambient Hover Glow */}
                <div className="pointer-events-none absolute -top-12 -right-12 w-28 h-28 bg-[#008069]/5 dark:bg-[#008069]/10 rounded-full blur-2xl group-hover:scale-150 transition-transform duration-500" />

                <div className="flex items-center gap-3 relative z-10">
                  <div className="w-11 h-11 rounded-2xl bg-emerald-50/90 dark:bg-emerald-950/40 border border-emerald-150/60 dark:border-emerald-800/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0 shadow-2xs">
                    <Send className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
                      Simulate Inbound Customer Message
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Inject incoming text to test AI intent classification & instant reply
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSimulateInboundText} className="space-y-3.5 relative z-10 pt-1">
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Customer Phone
                      </label>
                      <input
                        type="text"
                        value={phone}
                        onChange={(e) => setPhone(e.target.value)}
                        className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 text-slate-900 dark:text-white transition"
                        required
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                        Customer Name
                      </label>
                      <input
                        type="text"
                        value={customerName}
                        onChange={(e) => setCustomerName(e.target.value)}
                        className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 text-slate-900 dark:text-white transition"
                      />
                    </div>
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Message Body
                    </label>
                    <textarea
                      rows={2}
                      value={inboundText}
                      onChange={(e) => setInboundText(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 text-slate-900 dark:text-white transition resize-none"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSendingText}
                    className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-[#111b21] dark:bg-white text-white dark:text-[#111b21] hover:bg-black dark:hover:bg-slate-100 text-xs font-semibold transition active:scale-97 shadow-xs cursor-pointer disabled:opacity-50"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{isSendingText ? 'Injecting Webhook...' : 'Inject Inbound Message'}</span>
                  </button>
                </form>
              </div>
            )}

            {/* 2. Simulated Inbound Button Reply Bento Card */}
            {(activeModule === 'all' || activeModule === 'buttons') && (
              <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200/70 dark:border-slate-800/80 p-6 shadow-bento space-y-4 relative overflow-hidden group">
                <div className="pointer-events-none absolute -top-12 -right-12 w-28 h-28 bg-indigo-500/5 dark:bg-indigo-500/10 rounded-full blur-2xl group-hover:scale-150 transition-transform duration-500" />

                <div className="flex items-center gap-3 relative z-10">
                  <div className="w-11 h-11 rounded-2xl bg-indigo-50/90 dark:bg-indigo-950/40 border border-indigo-150/60 dark:border-indigo-800/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center shrink-0 shadow-2xs">
                    <MousePointerClick className="w-5 h-5" />
                  </div>
                  <div>
                    <h3 className="font-bold text-sm text-slate-900 dark:text-white tracking-tight">
                      Simulate Button Click (Interactive Reply)
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400">
                      Test interactive quick replies, slot confirmation, and menu options
                    </p>
                  </div>
                </div>

                <form onSubmit={handleSimulateButtonClick} className="space-y-3.5 relative z-10 pt-1">
                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Button Title Tapped
                    </label>
                    <input
                      type="text"
                      value={buttonTitle}
                      onChange={(e) => setButtonTitle(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 text-slate-900 dark:text-white transition"
                      required
                    />
                  </div>

                  <div>
                    <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1.5">
                      Button Payload ID
                    </label>
                    <input
                      type="text"
                      value={buttonId}
                      onChange={(e) => setButtonId(e.target.value)}
                      className="w-full px-3.5 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200/80 dark:border-slate-700/80 rounded-xl focus:outline-none focus:border-slate-400 dark:focus:border-slate-500 text-slate-900 dark:text-white transition"
                      required
                    />
                  </div>

                  <button
                    type="submit"
                    disabled={isSendingButton}
                    className="w-full flex items-center justify-center gap-1.5 py-2.5 px-4 rounded-xl bg-slate-100 hover:bg-slate-200/80 dark:bg-slate-800 dark:hover:bg-slate-700/80 text-slate-900 dark:text-white text-xs font-semibold border border-slate-200/80 dark:border-slate-700/80 transition active:scale-97 cursor-pointer disabled:opacity-50"
                  >
                    <MousePointerClick className="w-3.5 h-3.5 text-[#008069]" />
                    <span>{isSendingButton ? 'Processing...' : 'Simulate Button Tap'}</span>
                  </button>
                </form>
              </div>
            )}

            {/* 3. Diagnostics & SLA Info Bento Card */}
            <div className="bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200/70 dark:border-slate-800/80 p-5 shadow-bento space-y-3">
              <div className="flex items-center gap-2">
                <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300">
                  <Zap className="w-4 h-4" />
                </div>
                <div>
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">Pipeline Execution Protocol</h4>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400">Zero Cloud Delays</span>
                </div>
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                Inbound messages trigger AI intent classification, customer 24-hour window renewal, SLA tracking, and auto-reply pipelines directly in memory.
              </p>
              <div className="flex items-center gap-1.5 flex-wrap pt-0.5">
                {['Meta Graph v21.0', 'HMAC SHA-256', '24h Window', 'SLA Clock'].map((spec, sIdx) => (
                  <span
                    key={sIdx}
                    className="px-2.5 py-0.5 rounded-lg bg-slate-100/80 dark:bg-slate-800/80 text-slate-600 dark:text-slate-300 text-[10.5px] font-semibold border border-slate-200/50 dark:border-slate-700/50"
                  >
                    {spec}
                  </span>
                ))}
              </div>
            </div>
          </div>

          {/* Right Column: Sleek Terminal Event Stream */}
          <div className="lg:col-span-6 bg-white dark:bg-[#0f172a] rounded-3xl border border-slate-200/70 dark:border-slate-800/80 shadow-bento flex flex-col overflow-hidden min-h-[500px]">
            {/* Terminal Header */}
            <div className="px-5 py-4 border-b border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
              <div className="flex items-center gap-2.5">
                <div className="w-9 h-9 rounded-xl bg-slate-100 dark:bg-slate-800 flex items-center justify-center text-slate-700 dark:text-slate-300">
                  <Terminal className="w-4 h-4" />
                </div>
                <div>
                  <h3 className="text-xs font-bold text-slate-900 dark:text-white tracking-tight">
                    Live Webhook Event Stream
                  </h3>
                  <span className="text-[10.5px] text-slate-500 dark:text-slate-400 font-mono">
                    Real-time ingestion telemetry
                  </span>
                </div>
              </div>

              <button
                onClick={() => setLogs([])}
                className="w-8 h-8 rounded-full flex items-center justify-center text-slate-400 hover:text-red-500 hover:bg-red-50 dark:hover:bg-red-950/40 transition cursor-pointer"
                title="Clear Logs"
              >
                <Trash2 className="w-4 h-4" />
              </button>
            </div>

            {/* Terminal Stream Body */}
            <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs bg-slate-50/50 dark:bg-slate-900/40">
              {logs.length === 0 ? (
                <div className="text-center text-slate-400 py-24 flex flex-col items-center justify-center gap-2">
                  <Terminal className="w-6 h-6 opacity-40" />
                  <span>No events captured yet. Trigger a message or queue above.</span>
                </div>
              ) : (
                logs.map((log) => (
                  <div
                    key={log.id}
                    className={`p-3.5 rounded-2xl border text-xs shadow-2xs transition-all ${
                      log.type === 'success'
                        ? 'bg-emerald-50/60 dark:bg-emerald-950/30 border-emerald-200/80 dark:border-emerald-800/60 text-emerald-950 dark:text-emerald-200'
                        : log.type === 'error'
                        ? 'bg-red-50/60 dark:bg-red-950/30 border-red-200/80 dark:border-red-800/60 text-red-950 dark:text-red-200'
                        : 'bg-white dark:bg-slate-800/80 border-slate-200/80 dark:border-slate-700/80 text-slate-800 dark:text-slate-200'
                    }`}
                  >
                    <div className="flex items-center justify-between mb-1.5">
                      <span className="font-bold flex items-center gap-1.5">
                        {log.type === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />}
                        {log.type === 'error' && <AlertCircle className="w-3.5 h-3.5 text-red-600 dark:text-red-400 shrink-0" />}
                        {log.type === 'info' && <Zap className="w-3.5 h-3.5 text-slate-500 shrink-0" />}
                        <span className="tracking-tight">{log.title}</span>
                      </span>
                      <span className="text-[10px] text-slate-400 font-mono">{log.timestamp}</span>
                    </div>
                    <pre className="text-[11px] overflow-x-auto p-2.5 bg-white/90 dark:bg-slate-900/90 rounded-xl border border-black/5 dark:border-white/5 mt-1 leading-relaxed text-slate-700 dark:text-slate-300">
                      {JSON.stringify(log.details, null, 2)}
                    </pre>
                  </div>
                ))
              )}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
};

