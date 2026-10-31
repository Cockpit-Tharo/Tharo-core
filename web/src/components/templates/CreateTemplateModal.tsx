'use client';

import React, { useState } from 'react';
import { apiClient } from '@/lib/api';
import { X, Plus, Check } from 'lucide-react';

interface CreateTemplateModalProps {
  tenantSlug: string;
  onClose: () => void;
  onSuccess: () => void;
}

export const CreateTemplateModal: React.FC<CreateTemplateModalProps> = ({
  tenantSlug,
  onClose,
  onSuccess
}) => {
  const [name, setName] = useState('');
  const [displayName, setDisplayName] = useState('');
  const [category, setCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>('UTILITY');
  const [language, setLanguage] = useState('en');
  const [headerType, setHeaderType] = useState<'NONE' | 'TEXT' | 'IMAGE' | 'DOCUMENT'>('TEXT');
  const [headerText, setHeaderText] = useState('Notice');
  const [bodyText, setBodyText] = useState('Hello {{1}}, your appointment with {{2}} is confirmed on {{3}} at {{4}}.');
  const [footerText, setFooterText] = useState('Reply STOP to opt out');
  const [btn1Type, setBtn1Type] = useState<'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER'>('QUICK_REPLY');
  const [btn1Text, setBtn1Text] = useState('Confirm');
  const [btn2Type, setBtn2Type] = useState<'QUICK_REPLY' | 'URL' | 'PHONE_NUMBER'>('QUICK_REPLY');
  const [btn2Text, setBtn2Text] = useState('Reschedule');
  const [isSubmitting, setIsSubmitting] = useState(false);
  const [errorMsg, setErrorMsg] = useState('');

  const handleAddVariable = () => {
    const matches = bodyText.match(/\{\{\d+\}\}/g) || [];
    const nextIndex = matches.length + 1;
    setBodyText(bodyText + ` {{${nextIndex}}}`);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !bodyText.trim()) {
      setErrorMsg('Template identifier and body text are required.');
      return;
    }

    const buttons = [];
    if (btn1Text.trim()) {
      buttons.push({ type: btn1Type, text: btn1Text.trim() });
    }
    if (btn2Text.trim()) {
      buttons.push({ type: btn2Type, text: btn2Text.trim() });
    }

    setIsSubmitting(true);
    setErrorMsg('');

    try {
      await apiClient(`/api/tenants/${tenantSlug}/templates`, {
        method: 'POST',
        body: JSON.stringify({
          name: name.trim().toLowerCase().replace(/[^a-z0-9_]/g, '_'),
          displayName: displayName.trim() || name.trim(),
          category,
          language,
          headerType,
          headerText: headerType === 'TEXT' ? headerText.trim() : undefined,
          bodyText: bodyText.trim(),
          footerText: footerText.trim() || undefined,
          buttons
        })
      });
      onSuccess();
    } catch (err: any) {
      setErrorMsg(err.message || 'Failed to save template.');
    } finally {
      setIsSubmitting(false);
    }
  };

  return (
    <div className="fixed inset-0 bg-black/40 backdrop-blur-xs flex items-center justify-center z-50 p-4">
      <div className="bg-white dark:bg-[#111b21] rounded-xl shadow-xl w-full max-w-[840px] flex flex-col max-h-[90vh] overflow-hidden border border-[#e9edef] dark:border-[#202c33] transition-colors">
        {/* Modal Header */}
        <div className="px-6 py-3.5 border-b border-[#e9edef] dark:border-[#202c33] flex items-center justify-between shrink-0">
          <div>
            <h3 className="font-bold text-[16px] text-[#111b21] dark:text-[#e9edef] m-0">Create WhatsApp Template</h3>
            <p className="text-[12px] text-[#667781] dark:text-[#8696a0] m-0">
              Draft a new message template compliant with Meta WhatsApp Business messaging policies.
            </p>
          </div>
          <button
            onClick={onClose}
            className="p-1 rounded-full text-[#667781] dark:text-[#8696a0] hover:bg-[#f0f2f5] dark:hover:bg-[#202c33] hover:text-[#111b21] dark:hover:text-[#e9edef] transition"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Modal Body: Split Form & Live Mockup */}
        <div className="flex-1 grid grid-cols-[1fr_320px] gap-6 p-6 overflow-y-auto">
          {/* Form Side */}
          <form onSubmit={handleSubmit} className="space-y-3.5 text-[12px]">
            {errorMsg && (
              <div className="p-2 bg-red-50 dark:bg-red-950/40 text-red-600 dark:text-red-300 rounded text-[11px] font-medium border border-red-200 dark:border-red-900">
                {errorMsg}
              </div>
            )}

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-[#111b21] dark:text-[#e9edef] block mb-1">
                  Identifier (snake_case):
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value.toLowerCase().replace(/[^a-z0-9_]/g, '_'))}
                  placeholder="e.g. appointment_followup_v2"
                  className="w-full px-2.5 py-1.5 border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded focus:border-[#008069] outline-none"
                />
              </div>
              <div>
                <label className="font-bold text-[#111b21] dark:text-[#e9edef] block mb-1">Display Title:</label>
                <input
                  type="text"
                  value={displayName}
                  onChange={(e) => setDisplayName(e.target.value)}
                  placeholder="e.g. Appointment Confirmation"
                  className="w-full px-2.5 py-1.5 border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded focus:border-[#008069] outline-none"
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-[#111b21] dark:text-[#e9edef] block mb-1">Category:</label>
                <select
                  value={category}
                  onChange={(e) => setCategory(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 border border-[#d1d7db] dark:border-[#374248] rounded focus:border-[#008069] outline-none bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef]"
                >
                  <option value="UTILITY">Utility (Transactional & Alerts)</option>
                  <option value="MARKETING">Marketing (Offers & Promos)</option>
                  <option value="AUTHENTICATION">Authentication (OTP codes)</option>
                </select>
              </div>
              <div>
                <label className="font-bold text-[#111b21] dark:text-[#e9edef] block mb-1">Language:</label>
                <select
                  value={language}
                  onChange={(e) => setLanguage(e.target.value)}
                  className="w-full px-2.5 py-1.5 border border-[#d1d7db] dark:border-[#374248] rounded focus:border-[#008069] outline-none bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef]"
                >
                  <option value="en">English (en)</option>
                  <option value="hi">Hindi (hi)</option>
                  <option value="gu">Gujarati (gu)</option>
                  <option value="mr">Marathi (mr)</option>
                  <option value="es">Spanish (es)</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="font-bold text-[#111b21] dark:text-[#e9edef] block mb-1">Header Type:</label>
                <select
                  value={headerType}
                  onChange={(e) => setHeaderType(e.target.value as any)}
                  className="w-full px-2.5 py-1.5 border border-[#d1d7db] dark:border-[#374248] rounded focus:border-[#008069] outline-none bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef]"
                >
                  <option value="NONE">None</option>
                  <option value="TEXT">Text Header</option>
                  <option value="IMAGE">Image</option>
                  <option value="DOCUMENT">Document (PDF)</option>
                </select>
              </div>
              {headerType === 'TEXT' && (
                <div>
                  <label className="font-bold text-[#111b21] dark:text-[#e9edef] block mb-1">Header Text:</label>
                  <input
                    type="text"
                    value={headerText}
                    onChange={(e) => setHeaderText(e.target.value)}
                    placeholder="e.g. Booking Notice"
                    className="w-full px-2.5 py-1.5 border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded focus:border-[#008069] outline-none"
                  />
                </div>
              )}
            </div>

            <div>
              <div className="flex items-center justify-between mb-1">
                <label className="font-bold text-[#111b21] dark:text-[#e9edef]">Body Text:</label>
                <button
                  type="button"
                  onClick={handleAddVariable}
                  className="flex items-center gap-1 text-[11px] font-bold text-[#008069] dark:text-[#00a884] hover:underline"
                >
                  <Plus className="w-3 h-3" />
                  <span>Add Variable</span>
                </button>
              </div>
              <textarea
                rows={3}
                required
                value={bodyText}
                onChange={(e) => setBodyText(e.target.value)}
                placeholder="Enter template message text with {{1}}, {{2}} placeholders..."
                className="w-full px-2.5 py-1.5 border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded focus:border-[#008069] outline-none font-sans"
              />
            </div>

            <div>
              <label className="font-bold text-[#111b21] dark:text-[#e9edef] block mb-1">Footer Text (Optional):</label>
              <input
                type="text"
                value={footerText}
                onChange={(e) => setFooterText(e.target.value)}
                placeholder="e.g. Reply STOP to opt out"
                className="w-full px-2.5 py-1.5 border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded focus:border-[#008069] outline-none"
              />
            </div>

            <div>
              <label className="font-bold text-[#111b21] dark:text-[#e9edef] block mb-1">Action Buttons:</label>
              <div className="grid grid-cols-[110px_1fr] gap-2 mb-2">
                <select
                  value={btn1Type}
                  onChange={(e) => setBtn1Type(e.target.value as any)}
                  className="px-2 py-1 border border-[#d1d7db] dark:border-[#374248] rounded bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] text-[11px]"
                >
                  <option value="QUICK_REPLY">Quick Reply</option>
                  <option value="URL">Website Link</option>
                  <option value="PHONE_NUMBER">Phone Call</option>
                </select>
                <input
                  type="text"
                  value={btn1Text}
                  onChange={(e) => setBtn1Text(e.target.value)}
                  placeholder="Button 1 Label"
                  className="px-2 py-1 border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded text-[11px]"
                />
              </div>

              <div className="grid grid-cols-[110px_1fr] gap-2">
                <select
                  value={btn2Type}
                  onChange={(e) => setBtn2Type(e.target.value as any)}
                  className="px-2 py-1 border border-[#d1d7db] dark:border-[#374248] rounded bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] text-[11px]"
                >
                  <option value="QUICK_REPLY">Quick Reply</option>
                  <option value="URL">Website Link</option>
                  <option value="PHONE_NUMBER">Phone Call</option>
                </select>
                <input
                  type="text"
                  value={btn2Text}
                  onChange={(e) => setBtn2Text(e.target.value)}
                  placeholder="Button 2 Label (Optional)"
                  className="px-2 py-1 border border-[#d1d7db] dark:border-[#374248] bg-white dark:bg-[#202c33] text-[#111b21] dark:text-[#e9edef] rounded text-[11px]"
                />
              </div>
            </div>
          </form>

          {/* Right: Live Side-by-Side Preview */}
          <div className="bg-[#efeae2] dark:bg-[#0b141a] rounded-xl border border-[#d1d7db] dark:border-[#202c33] p-3.5 flex flex-col justify-start overflow-hidden">
            <div className="text-[11px] font-bold text-[#008069] dark:text-[#00a884] mb-2 uppercase tracking-wider text-center">
              Phone Preview
            </div>

            <div className="bg-[#d9fdd3] dark:bg-[#005c4b] rounded-lg p-3 shadow-xs border border-[#cbeec5]/60 dark:border-[#005c4b] text-[12px] text-[#111b21] dark:text-[#e9edef]">
              {headerType === 'TEXT' && headerText && (
                <div className="font-bold text-[12.5px] mb-1 pb-1 border-b border-black/5 dark:border-white/10">
                  {headerText}
                </div>
              )}
              {headerType === 'IMAGE' && (
                <div className="bg-black/5 dark:bg-black/30 rounded p-4 text-center text-[#667781] dark:text-[#8696a0] text-[11px] mb-2 font-medium">
                  Image Attachment Header
                </div>
              )}
              {headerType === 'DOCUMENT' && (
                <div className="bg-black/5 dark:bg-black/30 rounded p-3 text-center text-[#667781] dark:text-[#8696a0] text-[11px] mb-2 font-medium">
                  PDF Document Header
                </div>
              )}

              <div className="leading-relaxed whitespace-pre-wrap">{bodyText}</div>

              {footerText && (
                <div className="text-[10px] text-[#667781] dark:text-[#8696a0] mt-1.5">{footerText}</div>
              )}

              <div className="flex items-center justify-end gap-1 mt-1 text-[9px] text-[#667781] dark:text-[#8696a0]">
                <span>10:45 AM</span>
                <span className="flex">
                  <Check className="w-2.5 h-2.5 text-[#53bdeb] stroke-[2.5]" />
                  <Check className="w-2.5 h-2.5 text-[#53bdeb] stroke-[2.5] -ml-1.5" />
                </span>
              </div>

              {(btn1Text || btn2Text) && (
                <div className="mt-2 pt-1.5 border-t border-black/8 dark:border-white/10 space-y-1">
                  {btn1Text && (
                    <div className="bg-white dark:bg-[#202c33] border border-[#d1d7db] dark:border-[#374248] text-[#008069] dark:text-[#00a884] text-[11px] font-bold py-1 px-2 rounded text-center">
                      {btn1Text}
                    </div>
                  )}
                  {btn2Text && (
                    <div className="bg-white dark:bg-[#202c33] border border-[#d1d7db] dark:border-[#374248] text-[#008069] dark:text-[#00a884] text-[11px] font-bold py-1 px-2 rounded text-center">
                      {btn2Text}
                    </div>
                  )}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Modal Footer */}
        <div className="px-6 py-3 bg-[#f7f8fa] dark:bg-[#202c33] border-t border-[#e9edef] dark:border-[#202c33] flex items-center justify-end gap-3 shrink-0 transition-colors">
          <button
            onClick={onClose}
            className="px-4 py-1.5 text-[12px] font-semibold text-[#54656f] dark:text-[#8696a0] hover:text-[#111b21] dark:hover:text-[#e9edef] transition"
          >
            Cancel
          </button>
          <button
            onClick={handleSubmit}
            disabled={isSubmitting}
            className="px-4 py-1.5 text-[12px] font-semibold bg-[#008069] hover:bg-[#006a56] text-white rounded-md shadow-sm transition-all disabled:opacity-50"
          >
            {isSubmitting ? 'Submitting to Meta...' : 'Save & Submit Template'}
          </button>
        </div>
      </div>
    </div>
  );
};
