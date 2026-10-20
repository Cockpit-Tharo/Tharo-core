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
  Zap
} from 'lucide-react';

interface SimulatorViewProps {
  tenant: Tenant | null;
  onRefreshData?: () => void;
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

  return (
    <div className="flex-1 flex flex-col h-full bg-[#f0f2f5] select-none overflow-hidden">
      {/* Header */}
      <div className="px-4 py-2.5 sm:px-6 border-b border-[#e9edef] bg-white flex flex-wrap items-center justify-between gap-2.5 shrink-0 shadow-xs">
        <div className="flex items-center gap-2">
          <Play className="w-5 h-5 text-[#008069]" />
          <h1 className="text-[15px] sm:text-[17px] font-bold text-[#111b21] tracking-tight">
            Webhook & Queue Simulator
          </h1>
        </div>

        <div className="flex items-center gap-2">
          <button
            onClick={handleTriggerCron}
            disabled={isTriggeringCron}
            className="flex items-center gap-1.5 px-3 py-1.5 text-xs font-medium text-[#111b21] bg-[#f0f2f5] hover:bg-[#e9edef] rounded-lg border border-[#d1d7db] transition disabled:opacity-50"
          >
            <RotateCw className={`w-3.5 h-3.5 text-[#008069] ${isTriggeringCron ? 'animate-spin' : ''}`} />
            <span className="hidden sm:inline">{isTriggeringCron ? 'Running Queue...' : 'Run 1-Min Queue Dispatcher'}</span>
            <span className="sm:hidden">{isTriggeringCron ? 'Running...' : 'Dispatch Queue'}</span>
          </button>
        </div>
      </div>

      {/* Main Body */}
      <div className="flex-1 flex flex-col lg:flex-row overflow-y-auto lg:overflow-hidden p-3 md:p-4 gap-4">
        {/* Left Column: Test Ingestion Controls */}
        <div className="w-full lg:w-[480px] flex flex-col gap-4 lg:overflow-y-auto shrink-0">
          {/* Simulated Inbound Text Form */}
          <div className="bg-white p-4 rounded-xl border border-[#e9edef] shadow-xs space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-[#e9edef]">
              <Send className="w-4 h-4 text-[#008069]" />
              <h2 className="text-xs font-bold text-[#111b21] uppercase tracking-wider">
                Simulate Inbound Customer Message
              </h2>
            </div>

            <form onSubmit={handleSimulateInboundText} className="space-y-3">
              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
                    Customer Phone
                  </label>
                  <input
                    type="text"
                    value={phone}
                    onChange={(e) => setPhone(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                    required
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
                    Customer Name
                  </label>
                  <input
                    type="text"
                    value={customerName}
                    onChange={(e) => setCustomerName(e.target.value)}
                    className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  />
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
                  Message Body
                </label>
                <textarea
                  rows={2}
                  value={inboundText}
                  onChange={(e) => setInboundText(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isSendingText}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-lg shadow-xs transition disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSendingText ? 'Injecting Webhook...' : 'Inject Inbound Message'}</span>
              </button>
            </form>
          </div>

          {/* Simulated Inbound Button Reply Form */}
          <div className="bg-white p-4 rounded-xl border border-[#e9edef] shadow-xs space-y-3">
            <div className="flex items-center gap-2 pb-2 border-b border-[#e9edef]">
              <MousePointerClick className="w-4 h-4 text-[#008069]" />
              <h2 className="text-xs font-bold text-[#111b21] uppercase tracking-wider">
                Simulate Button Click (Interactive Reply)
              </h2>
            </div>

            <form onSubmit={handleSimulateButtonClick} className="space-y-3">
              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
                  Button Title Tapped
                </label>
                <input
                  type="text"
                  value={buttonTitle}
                  onChange={(e) => setButtonTitle(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <div>
                <label className="block text-[11px] font-semibold text-[#54656f] uppercase mb-1">
                  Button Payload ID
                </label>
                <input
                  type="text"
                  value={buttonId}
                  onChange={(e) => setButtonId(e.target.value)}
                  className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] rounded-lg focus:outline-none focus:border-[#008069]"
                  required
                />
              </div>

              <button
                type="submit"
                disabled={isSendingButton}
                className="w-full flex items-center justify-center gap-1.5 px-4 py-2 text-xs font-semibold text-[#111b21] bg-[#f0f2f5] hover:bg-[#e9edef] border border-[#d1d7db] rounded-lg shadow-xs transition disabled:opacity-50"
              >
                <MousePointerClick className="w-3.5 h-3.5 text-[#008069]" />
                <span>{isSendingButton ? 'Processing...' : 'Simulate Button Tap'}</span>
              </button>
            </form>
          </div>

          {/* Quick Info Box */}
          <div className="p-3 bg-[#e9edef]/60 rounded-xl border border-[#d1d7db] text-xs space-y-1 text-[#54656f]">
            <div className="font-semibold text-[#111b21]">Testing Note:</div>
            <p>
              Inbound messages trigger AI intent classification, customer 24-hour window renewal, SLA tracking, and auto-reply pipeline directly in memory.
            </p>
          </div>
        </div>

        {/* Right Column: Live Event Terminal */}
        <div className="flex-1 bg-white rounded-xl border border-[#e9edef] shadow-xs flex flex-col overflow-hidden">
          <div className="h-10 px-4 border-b border-[#e9edef] bg-[#f0f2f5] flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Terminal className="w-4 h-4 text-[#008069]" />
              <span className="text-xs font-semibold text-[#111b21]">Live Event Log</span>
            </div>
            <button
              onClick={() => setLogs([])}
              className="text-[#54656f] hover:text-red-500 p-1 rounded transition"
              title="Clear Logs"
            >
              <Trash2 className="w-3.5 h-3.5" />
            </button>
          </div>

          <div className="flex-1 overflow-y-auto p-4 space-y-3 font-mono text-xs bg-[#fafafa]">
            {logs.length === 0 ? (
              <div className="text-center text-[#8696a0] py-12">Log is empty.</div>
            ) : (
              logs.map((log) => (
                <div
                  key={log.id}
                  className={`p-3 rounded-lg border text-xs ${
                    log.type === 'success'
                      ? 'bg-emerald-50/60 border-emerald-200 text-emerald-950'
                      : log.type === 'error'
                      ? 'bg-red-50/60 border-red-200 text-red-950'
                      : 'bg-white border-[#e9edef] text-[#111b21]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span className="font-bold flex items-center gap-1.5">
                      {log.type === 'success' && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600" />}
                      {log.type === 'error' && <AlertCircle className="w-3.5 h-3.5 text-red-600" />}
                      {log.type === 'info' && <Zap className="w-3.5 h-3.5 text-[#008069]" />}
                      <span>{log.title}</span>
                    </span>
                    <span className="text-[10px] text-[#8696a0]">{log.timestamp}</span>
                  </div>
                  <pre className="text-[11px] overflow-x-auto p-2 bg-white/80 rounded border border-black/5 mt-1 leading-tight">
                    {JSON.stringify(log.details, null, 2)}
                  </pre>
                </div>
              ))
            )}
          </div>
        </div>
      </div>
    </div>
  );
};
