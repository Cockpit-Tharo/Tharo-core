'use client';

import React, { useState } from 'react';
import { Customer, Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import { X, MousePointerClick, Plus, Trash2, Send, AlertCircle } from 'lucide-react';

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
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/40 backdrop-blur-sm p-4">
      <div className="bg-white dark:bg-[#111b21] rounded-xl shadow-2xl max-w-lg w-full flex flex-col max-h-[90vh] overflow-hidden border border-[#e9edef] dark:border-[#202c33] transition-colors">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-[#e9edef] dark:border-[#202c33] flex items-center justify-between bg-[#f0f2f5] dark:bg-[#202c33] transition-colors">
          <div className="flex items-center gap-2">
            <MousePointerClick className="w-4 h-4 text-[#008069] dark:text-[#00a884]" />
            <h2 className="text-[16px] font-semibold text-[#111b21] dark:text-[#e9edef]">Send Interactive Buttons</h2>
          </div>
          <button
            onClick={onClose}
            className="w-7 h-7 rounded-full flex items-center justify-center text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#2a3942] transition"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Content */}
        <form onSubmit={handleSend} className="flex-1 overflow-y-auto p-5 space-y-4">
          {errorMsg && (
            <div className="p-3 bg-red-50 dark:bg-red-950/40 border border-red-200 dark:border-red-900 rounded-lg text-xs text-red-700 dark:text-red-300 flex items-center gap-2">
              <AlertCircle className="w-4 h-4 shrink-0 text-red-600" />
              <span>{errorMsg}</span>
            </div>
          )}

          <div>
            <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
              Header Text (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Appointment Confirmation"
              value={headerText}
              onChange={(e) => setHeaderText(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
              Body Message Text *
            </label>
            <textarea
              rows={3}
              value={bodyText}
              onChange={(e) => setBodyText(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
              required
            />
          </div>

          <div>
            <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1">
              Footer Text (Optional)
            </label>
            <input
              type="text"
              placeholder="e.g. Select an option below"
              value={footerText}
              onChange={(e) => setFooterText(e.target.value)}
              className="w-full px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
            />
          </div>

          {/* Buttons List */}
          <div className="space-y-2">
            <div className="flex items-center justify-between">
              <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase">
                Interactive Buttons (Max 3)
              </label>
              {buttons.length < 3 && (
                <button
                  type="button"
                  onClick={handleAddButton}
                  className="flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-[#00a884] hover:underline"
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
                  className="flex-1 px-3 py-1.5 text-xs border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded-lg focus:outline-none focus:border-[#008069]"
                />
                {buttons.length > 1 && (
                  <button
                    type="button"
                    onClick={() => handleRemoveButton(idx)}
                    className="p-1.5 text-[#8696a0] hover:text-red-500 rounded transition"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>

          {/* Preview */}
          <div className="pt-2">
            <label className="block text-[11px] font-semibold text-[#54656f] dark:text-[#8696a0] uppercase mb-1.5">
              Customer Experience Preview
            </label>
            <div className="p-3 bg-[#efeae2] dark:bg-[#0b141a] rounded-xl border border-[#d1d7db] dark:border-[#202c33]">
              <div className="max-w-xs ml-auto bg-white dark:bg-[#202c33] rounded-lg shadow-sm border border-[#e9edef] dark:border-[#2a3942] overflow-hidden text-xs">
                <div className="p-3 space-y-1">
                  {headerText && <div className="font-semibold text-[#111b21] dark:text-[#e9edef]">{headerText}</div>}
                  <div className="text-[#111b21] dark:text-[#e9edef] leading-relaxed">{bodyText || 'Body text here'}</div>
                  {footerText && <div className="text-[10px] text-[#667781] dark:text-[#8696a0]">{footerText}</div>}
                </div>
                <div className="border-t border-[#e9edef] dark:border-[#2a3942] divide-y divide-[#e9edef] dark:divide-[#2a3942]">
                  {buttons.map((b, i) => (
                    <div
                      key={i}
                      className="py-2 text-center text-[#008069] dark:text-[#00a884] font-medium text-xs hover:bg-[#f0f2f5] dark:hover:bg-[#111b21] transition select-none"
                    >
                      {b || `Button ${i + 1}`}
                    </div>
                  ))}
                </div>
              </div>
            </div>
          </div>
        </form>

        {/* Footer */}
        <div className="px-5 py-3 border-t border-[#e9edef] dark:border-[#202c33] bg-[#f0f2f5] dark:bg-[#202c33] flex items-center justify-end gap-2 transition-colors">
          <button
            type="button"
            onClick={onClose}
            disabled={isSubmitting}
            className="px-3 py-1.5 text-xs text-[#54656f] dark:text-[#8696a0] hover:bg-[#e9edef] dark:hover:bg-[#202c33] rounded-md transition"
          >
            Cancel
          </button>
          <button
            onClick={handleSend}
            disabled={isSubmitting}
            className="flex items-center gap-1.5 px-4 py-1.5 text-xs font-medium text-white bg-[#008069] hover:bg-[#00725c] rounded-md shadow-sm transition disabled:opacity-50"
          >
            <Send className="w-3 h-3" />
            <span>{isSubmitting ? 'Sending...' : 'Send Interactive Message'}</span>
          </button>
        </div>
      </div>
    </div>
  );
};
