'use client';

import React, { useState } from 'react';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import { X, MousePointerClick, Plus, Trash2, Send, AlertCircle } from 'lucide-react';
import { WhatsAppThreadPreview } from './WhatsAppThreadPreview';

interface QuickButtonsModalProps {
  tenant: Tenant | null;
  customer: Customer | null;
  onClose: () => void;
  onSuccess: () => void;
}

export const QuickButtonsModal: React.FC<QuickButtonsModalProps> = ({
  tenant,
  customer,
  onClose,
  onSuccess,
}) => {
  const [headerText, setHeaderText] = useState('');
  const [bodyText, setBodyText] = useState('How can we help you today?');
  const [footerText, setFooterText] = useState('Tharo Interactive Assistant');
  const [buttons, setButtons] = useState<string[]>([
    'Confirm Appointment',
    'Reschedule',
    'Speak to Agent',
  ]);
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState<string | null>(null);

  const handleAddButton = () => {
    if (buttons.length >= 3) return;
    setButtons([...buttons, `Option ${buttons.length + 1}`]);
  };

  const handleRemoveButton = (index: number) => {
    if (buttons.length <= 1) return;
    setButtons(buttons.filter((_, i) => i !== index));
  };

  const handleButtonChange = (index: number, val: string) => {
    const updated = [...buttons];
    updated[index] = val;
    setButtons(updated);
  };

  const handleSend = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tenant || !customer) return;
    if (!bodyText.trim()) {
      setErrorMsg('Body text is required.');
      return;
    }

    setIsSubmitting(true);
    setErrorMsg(null);

    try {
      const interactivePayload = {
        type: 'button',
        ...(headerText.trim() ? { headerText: headerText.trim() } : {}),
        bodyText: bodyText.trim(),
        ...(footerText.trim() ? { footerText: footerText.trim() } : {}),
        action: {
          buttons: buttons.map((title, idx) => ({
            id: `btn_${idx + 1}_${Date.now()}`,
            title: title.slice(0, 20), // Meta 20 char max
          })),
        },
      };

      await apiClient('/api/messages/send', {
        method: 'POST',
        body: JSON.stringify({
          tenantId: tenant.id,
          customerId: customer._id,
          to: customer.phone,
          interactive: interactivePayload,
        }),
      });

      onSuccess();
      onClose();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to send interactive button message.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/[0.08] dark:bg-black/[0.2] p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSubmitting) onClose();
      }}
    >
      <div className="bg-white/95 dark:bg-[#1a1a1e]/95 backdrop-blur-2xl rounded-[24px] shadow-2xl max-w-lg w-full flex flex-col max-h-[90vh] overflow-hidden border border-slate-200/80 dark:border-white/15">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between bg-white/60 dark:bg-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-[#008069] text-white flex items-center justify-center">
              <MousePointerClick className="w-3.5 h-3.5" />
            </div>
            <h2 className="text-[15px] font-semibold text-slate-900 dark:text-white">Send Interactive Buttons</h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="w-7 h-7 rounded-full flex items-center justify-center text-slate-500 dark:text-slate-400 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSend} className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-900 rounded-xl text-xs text-rose-700 dark:text-rose-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-rose-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Header Text (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Appointment Confirmation"
              value={headerText}
              onChange={(e) => setHeaderText(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Body Message Text *
            </label>
            <textarea
              rows={3}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
              required
            />
          </div>

          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1">
              Footer Text (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Select an option below"
              value={footerText}
              onChange={(e) => setFooterText(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
            />
          </div>

          {/* Buttons List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400">
                Interactive Buttons (Max 3)
              </label>
              {buttons.length < 3 && (
                <button
                  type="button"
                  onClick={handleAddButton}
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Button</span>
                </button>
              )}
            </div>

            {buttons.map((btn, idx) => (
              <div key={idx} className="flex items-center gap-2">
                <input
                  type="text"
                  maxLength={20}
                  value={btn}
                  onChange={(e) => handleButtonChange(idx, e.target.value)}
                  placeholder={`Button ${idx + 1}`}
                  className="flex-1 px-3 py-1.5 text-xs border border-slate-200/80 dark:border-white/10 bg-slate-100/70 dark:bg-white/5 text-slate-900 dark:text-white rounded-xl focus:outline-none focus:border-[#008069]"
                />
                {buttons.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveButton(idx)}
                    className="p-1.5 text-slate-400 hover:text-rose-500 rounded-lg transition cursor-pointer"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Shared Tahoe WhatsApp Preview */}
          <div className="pt-1">
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Live WhatsApp Preview
            </label>
            <WhatsAppThreadPreview
              compact
              showComposerPreview={false}
              businessName={tenant?.name || 'Tharo Business'}
              subtitle={customer?.phone || 'Interactive Reply Preview'}
              headerFormat={headerText.trim() ? 'TEXT' : 'NONE'}
              headerText={headerText.trim() || undefined}
              bodyContent={bodyText || 'Body text here'}
              footerText={footerText.trim() || undefined}
              buttons={buttons.map((b, i) => ({
                type: 'QUICK_REPLY',
                text: b || `Button ${i + 1}`,
              }))}
            />
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3.5 border-t border-slate-200/70 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02] flex items-center justify-end gap-2">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-3.5 py-1.5 text-xs font-medium text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 rounded-xl transition cursor-pointer"
          >
            Cancel
          </button>
          <button
            type="button"
            onClick={handleSend}
            disabled={isSubmitting}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-semibold text-white bg-[#008069] hover:bg-[#00725c] rounded-xl shadow-xs transition disabled:opacity-50 cursor-pointer"
          >
            <Send className="w-3 h-3" />
            <span>{isSubmitting ? 'Sending...' : 'Send Interactive Message'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
