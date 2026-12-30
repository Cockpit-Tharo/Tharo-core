'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CheckCheck,
  ExternalLink,
  ImagePlus,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  WEDDING_SLATE_INPUT_CLASS,
  WEDDING_SLATE_TEXTAREA_CLASS,
  WeddingTahoeToggle,
} from './WeddingFormControls';
import type { WeddingTemplateItem } from './weddingTopBarShared';
import { normalizeApiTemplate } from './weddingTopBarShared';

interface WeddingPaperTemplateEditorProps {
  initialTemplate?: WeddingTemplateItem | null;
  weddingId?: string;
  weddingTitle?: string;
  samplePortalUrl?: string;
  isReadOnly?: boolean;
  onNavigateWeddingSubTab?: (subTab: string) => void;
  onSaved: (saved: WeddingTemplateItem, message: string) => Promise<void> | void;
  onClose: () => void;
}

const VARIABLE_CHIPS = [
  { label: 'Family Name', token: '{{household_name}}' },
  { label: 'Salutation', token: '{{salutation}}' },
  { label: 'Ceremony', token: '{{ceremony_title}}' },
  { label: 'Venue', token: '{{venue}}' },
  { label: 'Time', token: '{{start_time}}' },
  { label: 'Invite Link', token: '{{portal_link}}' },
];

export function WeddingPaperTemplateEditor({
  initialTemplate,
  weddingId,
  weddingTitle = 'Your Wedding Celebration',
  samplePortalUrl = 'https://weds.tharo.tech/your-wedding/g/sample',
  isReadOnly = false,
  onNavigateWeddingSubTab,
  onSaved,
  onClose,
}: WeddingPaperTemplateEditorProps) {
  const [title, setTitle] = useState(initialTemplate?.title || '');
  const [category, setCategory] = useState<'UTILITY' | 'MARKETING' | 'AUTHENTICATION'>(
    initialTemplate?.category || 'MARKETING'
  );
  const [language, setLanguage] = useState(initialTemplate?.language || 'en');
  const [headerMediaKey, setHeaderMediaKey] = useState(initialTemplate?.headerMediaKey || '');
  const [headerMediaUrl, setHeaderMediaUrl] = useState(initialTemplate?.headerMediaUrl || '');
  const [body, setBody] = useState(
    initialTemplate?.body ||
      'Namaste {{salutation}} {{household_name}}! You are warmly invited to {{ceremony_title}} at {{venue}} ({{start_time}}). View your personal itinerary & RSVP below:'
  );
  const [footerText, setFooterText] = useState(initialTemplate?.footerText || '');
  // Locked product default: Attach Personalized Guest Invite Link defaults to ON
  const [attachPortalLink, setAttachPortalLink] = useState<boolean>(
    initialTemplate ? initialTemplate.attachPortalLink !== false : true
  );
  const [uploading, setUploading] = useState(false);
  const [coverBusy, setCoverBusy] = useState(false);
  const [coverMissingHint, setCoverMissingHint] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const dirtyRef = useRef(false);
  const [discardConfirmAnchor, setDiscardConfirmAnchor] = useState<HTMLElement | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);
  const textareaRef = useRef<HTMLTextAreaElement | null>(null);
  const blobUrlRef = useRef<string | null>(null);

  useEffect(() => {
    return () => {
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
    };
  }, []);

  const insertToken = (token: string) => {
    if (isReadOnly) return;
    dirtyRef.current = true;
    const el = textareaRef.current;
    if (!el) {
      setBody((prev) => `${prev}${prev.endsWith(' ') ? '' : ' '}${token}`);
      return;
    }
    const start = el.selectionStart ?? body.length;
    const end = el.selectionEnd ?? body.length;
    const next = `${body.slice(0, start)}${token}${body.slice(end)}`.slice(0, 1024);
    setBody(next);
    window.requestAnimationFrame(() => {
      el.focus();
      el.setSelectionRange(start + token.length, start + token.length);
    });
  };

  const handleUseWeddingInviteCover = async () => {
    if (isReadOnly) return;
    if (!weddingId) {
      setCoverMissingHint('Select a wedding first to pull its invite cover artwork.');
      return;
    }
    setCoverBusy(true);
    setError(null);
    setCoverMissingHint(null);
    try {
      const res = await weddingApiFetch<any>(
        `/planner/weddings/${encodeURIComponent(weddingId)}/invite-cover-asset`
      );
      const coverUrl = String(res?.coverUrl || '').trim();
      if (!coverUrl) {
        setCoverMissingHint('No invite cover uploaded yet on this wedding.');
        return;
      }
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
        blobUrlRef.current = null;
      }
      dirtyRef.current = true;
      setHeaderMediaKey(String(res?.storageKey || ''));
      setHeaderMediaUrl(coverUrl);
    } catch (err: any) {
      if (err?.status === 404) {
        setCoverMissingHint('No invite cover uploaded yet on this wedding.');
      } else {
        setError(err?.message || 'Unable to load wedding invite cover.');
      }
    } finally {
      setCoverBusy(false);
    }
  };

  const requestClose = (anchorEl: HTMLElement | null) => {
    if (dirtyRef.current && !isReadOnly) {
      setDiscardConfirmAnchor(anchorEl);
      return;
    }
    onClose();
  };

  const handleUploadPhoto = async (file: File | null) => {
    if (!file || isReadOnly) return;
    setUploading(true);
    setError(null);
    setCoverMissingHint(null);
    try {
      const mimeType = file.type || 'image/webp';
      const meta = await weddingApiFetch('/planner/templates/header-upload-url', {
        method: 'POST',
        body: JSON.stringify({
          fileName: file.name,
          mimeType,
          fileSizeBytes: file.size,
        }),
      });
      const putRes = await fetch(meta.uploadUrl, {
        method: 'PUT',
        headers: { 'Content-Type': mimeType },
        body: file,
      });
      if (!putRes.ok) throw new Error('Could not upload header photo.');
      if (blobUrlRef.current) {
        URL.revokeObjectURL(blobUrlRef.current);
      }
      const nextBlob = URL.createObjectURL(file);
      blobUrlRef.current = nextBlob;
      dirtyRef.current = true;
      setHeaderMediaKey(meta.storageKey);
      setHeaderMediaUrl(nextBlob);
    } catch (err: any) {
      setError(err?.message || 'Header photo upload failed.');
    } finally {
      setUploading(false);
    }
  };

  const renderedPreview = useMemo(() => {
    return body
      .replaceAll('{{salutation}}', 'Dear')
      .replaceAll('{{household_name}}', 'Sharma Parivar')
      .replaceAll('{{member_name}}', 'Aarav Sharma')
      .replaceAll('{{wedding_title}}', weddingTitle)
      .replaceAll('{{ceremony_title}}', 'Sangeet Gala')
      .replaceAll('{{venue}}', 'Darbar Ballroom')
      .replaceAll('{{start_time}}', '7:30 PM')
      .replaceAll('{{dress_code}}', 'Royal Indo-Western')
      .replaceAll('{{portal_link}}', samplePortalUrl);
  }, [body, weddingTitle, samplePortalUrl]);

  const handleSave = async (submitToMeta: boolean) => {
    if (isReadOnly) return;
    if (!title.trim()) {
      setError('Please enter a template title.');
      return;
    }
    const trimmedBody = body.trim();
    if (!trimmedBody) {
      setError('Please enter the message copy.');
      return;
    }
    if (trimmedBody.length > 1024) {
      setError('WhatsApp message body cannot exceed 1024 characters.');
      return;
    }
    const openCount = (trimmedBody.match(/\{\{/g) || []).length;
    const closeCount = (trimmedBody.match(/\}\}/g) || []).length;
    if (openCount !== closeCount || /\{\{\s*\}\}/.test(trimmedBody)) {
      setError('Check your personalization placeholders — every {{token}} must be properly closed.');
      return;
    }
    const numericTokens = Array.from(trimmedBody.matchAll(/\{\{(\d+)\}\}/g)).map((m) => Number(m[1]));
    if (numericTokens.length > 0) {
      const sortedUnique = Array.from(new Set(numericTokens)).sort((a, b) => a - b);
      const validSeq = sortedUnique.every((n, idx) => n === idx + 1);
      if (!validSeq) {
        setError('Numbered Meta variables must start at {{1}} and increment sequentially ({{1}}, {{2}}, ...).');
        return;
      }
    }
    setSaving(true);
    setError(null);
    try {
      const res = await weddingApiFetch('/planner/templates', {
        method: 'POST',
        body: JSON.stringify({
          id: initialTemplate?.isCustom ? initialTemplate.id : undefined,
          name: initialTemplate?.isCustom ? initialTemplate.name : title.trim(),
          title: title.trim(),
          category,
          language,
          headerType: headerMediaKey || headerMediaUrl ? 'IMAGE' : 'NONE',
          headerMediaKey: headerMediaKey || undefined,
          attachPortalLink,
          body: trimmedBody,
          footerText: footerText.trim(),
          submitToMeta,
          status: submitToMeta ? 'PENDING_META' : 'DRAFT',
          buttons: attachPortalLink
            ? [{ type: 'URL', text: 'Open Wedding Invite', url: '{{portal_link}}' }]
            : [],
        }),
      });
      dirtyRef.current = false;
      await onSaved(
        normalizeApiTemplate(res.template),
        submitToMeta
          ? `"${title.trim()}" submitted for Meta approval`
          : `"${title.trim()}" saved as draft`
      );
    } catch (err: any) {
      setError(err?.message || 'Could not save template.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <div data-wedding-surface="true" className="flex-1 min-h-0 flex flex-col lg:overflow-hidden">
      {/* Full-Width Studio Header Bar */}
      <div className="shrink-0 pb-3 flex flex-wrap items-center justify-between gap-2.5 border-b border-slate-200/75 dark:border-white/[0.08]">
        <div className="flex items-center gap-2.5 min-w-0">
          <button
            type="button"
            onClick={(e) => requestClose(e.currentTarget)}
            className="h-9 min-h-[44px] sm:min-h-0 sm:h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer shrink-0"
          >
            <ArrowLeft className="w-3.5 h-3.5" />
            <span>Back to Templates</span>
          </button>
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-slate-900 dark:text-white truncate">
              {initialTemplate?.isCustom ? 'Edit Paper Template' : 'New Paper Template'}
            </h2>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 truncate">
              Write your wedding message on the left and preview the WhatsApp bubble on the right
            </p>
          </div>
        </div>
        <div className="hidden sm:flex items-center gap-2 shrink-0">
          <button
            type="button"
            disabled={isReadOnly || saving}
            onClick={() => void handleSave(false)}
            className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-900 dark:text-white cursor-pointer disabled:opacity-50"
          >
            {saving ? 'Saving' : 'Save Draft'}
          </button>
          <button
            type="button"
            disabled={isReadOnly || saving}
            onClick={() => void handleSave(true)}
            className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Send className="w-3.5 h-3.5" />
            <span>{saving ? 'Submitting' : 'Submit for Approval'}</span>
          </button>
        </div>
      </div>

      {/* 2-Pane Body: Editable Paper Sheet (Left) + Live WhatsApp Preview (Right) */}
      <div className="flex-1 min-h-0 lg:overflow-y-auto pt-3 pb-[calc(6rem+env(safe-area-inset-bottom))] lg:pb-4 scrollbar-none">
        <div className="grid grid-cols-1 lg:grid-cols-[minmax(0,1.2fr)_minmax(0,0.8fr)] gap-4 items-start">
          {/* Left Pane: Paper Sheet */}
          <div className="rounded-2xl bg-white/95 dark:bg-[#14151a] border border-slate-200/85 dark:border-white/10 p-4 sm:p-5 space-y-3.5 shadow-xs">
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Template Name
              </span>
              <input
                type="text"
                value={title}
                disabled={isReadOnly}
                onChange={(e) => {
                  dirtyRef.current = true;
                  setTitle(e.target.value);
                }}
                placeholder="e.g. Sangeet Invitation & Dress Code"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Purpose
                </span>
                <SalonSelect
                  value={category}
                  disabled={isReadOnly}
                  onChange={(e) => {
                    dirtyRef.current = true;
                    setCategory(e.target.value as any);
                  }}
                  className="w-full h-9 rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  <option value="MARKETING">Invitation &amp; Memories</option>
                  <option value="UTILITY">Schedule &amp; Hospitality</option>
                  <option value="AUTHENTICATION">OTP Check-In</option>
                </SalonSelect>
              </label>
              <label className="block space-y-1">
                <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                  Language
                </span>
                <SalonSelect
                  value={language}
                  disabled={isReadOnly}
                  onChange={(e) => {
                    dirtyRef.current = true;
                    setLanguage(e.target.value);
                  }}
                  className="w-full h-9 rounded-xl bg-white/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 px-2.5 text-base md:text-xs"
                >
                  <option value="en">English</option>
                  <option value="hi">Hindi</option>
                  <option value="gu">Gujarati</option>
                  <option value="pa">Punjabi</option>
                  <option value="mr">Marathi</option>
                </SalonSelect>
              </label>
            </div>

            {/* Direct R2 Header Photo Uploader + 1-Click Wedding Invite Cover */}
            <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
              <div className="flex items-center justify-between gap-2">
                <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                  Header Photo (Optional)
                </span>
                {(headerMediaKey || headerMediaUrl) && !isReadOnly && (
                  <button
                    type="button"
                    onClick={() => {
                      if (blobUrlRef.current) {
                        URL.revokeObjectURL(blobUrlRef.current);
                        blobUrlRef.current = null;
                      }
                      dirtyRef.current = true;
                      setHeaderMediaKey('');
                      setHeaderMediaUrl('');
                      setCoverMissingHint(null);
                    }}
                    className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 inline-flex items-center gap-1 cursor-pointer"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>Remove</span>
                  </button>
                )}
              </div>
              <input
                ref={fileInputRef}
                type="file"
                accept="image/webp,image/png,image/jpeg"
                className="hidden"
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  e.target.value = '';
                  void handleUploadPhoto(f);
                }}
              />
              <div className="flex flex-wrap items-center gap-2">
                <button
                  type="button"
                  disabled={isReadOnly || uploading}
                  onClick={() => fileInputRef.current?.click()}
                  className="min-h-[44px] sm:min-h-[36px] px-3 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/90 dark:border-white/15 text-xs font-semibold text-slate-800 dark:text-white inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <ImagePlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                  <span>
                    {uploading
                      ? 'Uploading'
                      : headerMediaUrl
                      ? 'Change Header Photo'
                      : 'Upload Invite Photo'}
                  </span>
                </button>
                <button
                  type="button"
                  disabled={isReadOnly || coverBusy || uploading}
                  onClick={() => void handleUseWeddingInviteCover()}
                  className="min-h-[44px] sm:min-h-[36px] px-3 rounded-xl border border-teal-500/35 bg-teal-500/10 hover:bg-teal-500/18 text-xs font-semibold text-teal-800 dark:text-teal-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                >
                  <Sparkles className="w-3.5 h-3.5 shrink-0" />
                  <span>{coverBusy ? 'Pulling Cover' : 'Use Wedding Invite Cover'}</span>
                </button>
              </div>
              {coverMissingHint && (
                <div className="rounded-lg border border-amber-500/30 bg-amber-500/[0.08] dark:bg-amber-500/[0.12] px-2.5 py-2 flex flex-wrap items-center justify-between gap-2 text-[11px] text-amber-900 dark:text-amber-200">
                  <span>{coverMissingHint}</span>
                  {onNavigateWeddingSubTab && (
                    <button
                      type="button"
                      onClick={() => onNavigateWeddingSubTab('theme_design')}
                      className="font-semibold text-teal-800 dark:text-teal-300 hover:underline cursor-pointer shrink-0"
                    >
                      Open Theme &amp; Invite Card
                    </button>
                  )}
                </div>
              )}
            </div>

            {/* Clickable Variable Chips */}
            <div className="space-y-1.5">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Insert Personalization Field
              </span>
              <div className="flex flex-wrap gap-1.5">
                {VARIABLE_CHIPS.map((chip) => (
                  <button
                    key={chip.token}
                    type="button"
                    disabled={isReadOnly}
                    onClick={() => insertToken(chip.token)}
                    className="min-h-[36px] px-2.5 py-1 rounded-lg bg-teal-500/12 hover:bg-teal-500/20 text-teal-800 dark:text-teal-200 text-[11px] font-semibold cursor-pointer transition disabled:opacity-50"
                  >
                    + {chip.label}
                  </button>
                ))}
              </div>
            </div>

            {/* Message Sheet */}
            <label className="block space-y-1">
              <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                <span>Message Body</span>
                <span
                  className={`tabular-nums ${
                    body.length >= 1024
                      ? 'text-rose-600 dark:text-rose-400 font-bold'
                      : body.length >= 960
                      ? 'text-amber-600 dark:text-amber-300 font-semibold'
                      : 'opacity-70'
                  }`}
                >
                  {body.length}/1024
                </span>
              </div>
              <textarea
                ref={textareaRef}
                rows={6}
                maxLength={1024}
                disabled={isReadOnly}
                value={body}
                onChange={(e) => {
                  dirtyRef.current = true;
                  setBody(e.target.value);
                }}
                className={WEDDING_SLATE_TEXTAREA_CLASS}
              />
            </label>

            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Footer Note (Optional)
              </span>
              <input
                type="text"
                maxLength={60}
                disabled={isReadOnly}
                value={footerText}
                onChange={(e) => {
                  dirtyRef.current = true;
                  setFooterText(e.target.value);
                }}
                placeholder="e.g. With love, Verma & Kapoor Families"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>

            <WeddingTahoeToggle
              compact
              checked={attachPortalLink}
              onChange={(next) => {
                if (isReadOnly) return;
                dirtyRef.current = true;
                setAttachPortalLink(next);
              }}
              label="Attach Personalized Guest Invite Link"
              description="Adds each family's private invite button below the message"
            />

            {error && (
              <p className="text-xs font-medium text-rose-700 dark:text-rose-300 bg-rose-50 dark:bg-rose-950/40 border border-rose-200 dark:border-rose-500/30 rounded-xl px-3 py-2">
                {error}
              </p>
            )}
          </div>

          {/* Right Pane: Live WhatsApp Bubble Preview */}
          <div className="rounded-2xl bg-[#ece5dd] dark:bg-[#131316] border border-slate-200/85 dark:border-white/10 p-4 sm:p-5 space-y-3 lg:sticky lg:top-0">
            <div className="flex items-center justify-between text-[11px] font-semibold text-slate-700 dark:text-zinc-300">
              <span className="inline-flex items-center gap-1.5">
                <Sparkles className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400" />
                <span>WhatsApp Guest Preview</span>
              </span>
              <span className="text-[10.5px] opacity-80">Sample: Sharma Parivar</span>
            </div>

            <div className="max-w-[320px] mx-auto rounded-2xl rounded-tl-md bg-white dark:bg-[#17181b] shadow-sm overflow-hidden border border-black/[0.06] dark:border-white/[0.08]">
              {headerMediaUrl && (
                <img
                  src={headerMediaUrl}
                  alt="Template header preview"
                  className="w-full max-h-[180px] object-cover block"
                />
              )}
              <div className="p-3.5 space-y-1.5">
                <p className="text-[12.5px] text-slate-900 dark:text-zinc-100 whitespace-pre-wrap break-words leading-relaxed">
                  {renderedPreview || 'Your message preview appears here'}
                </p>
                {footerText.trim() && (
                  <p className="text-[11px] text-slate-500 dark:text-zinc-400 pt-0.5">
                    {footerText.trim()}
                  </p>
                )}
                <div className="flex items-center justify-end gap-1 text-[10px] text-slate-400 tabular-nums">
                  <span>11:30 AM</span>
                  <CheckCheck className="w-3.5 h-3.5 text-sky-500" />
                </div>
              </div>
              {attachPortalLink && (
                <div className="border-t border-slate-200/80 dark:border-white/10 px-3 py-2 text-center">
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-[#027eb5] dark:text-[#53bdeb]">
                    <ExternalLink className="w-3.5 h-3.5" />
                    <span>Open Wedding Invite</span>
                  </span>
                </div>
              )}
            </div>
          </div>
        </div>
      </div>

      {/* Mobile / Sticky Footer Actions */}
      <div className="shrink-0 pt-2.5 sm:hidden flex items-center justify-end gap-2 border-t border-slate-200/75 dark:border-white/[0.08]">
        <button
          type="button"
          onClick={(e) => requestClose(e.currentTarget)}
          className="min-h-[44px] px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-700 dark:text-zinc-200 cursor-pointer"
        >
          Cancel
        </button>
        <button
          type="button"
          disabled={isReadOnly || saving}
          onClick={() => void handleSave(false)}
          className="min-h-[44px] px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-900 dark:text-white cursor-pointer disabled:opacity-50"
        >
          {saving ? 'Saving' : 'Save Draft'}
        </button>
        <button
          type="button"
          disabled={isReadOnly || saving}
          onClick={() => void handleSave(true)}
          className="flex-1 min-h-[44px] px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Send className="w-3.5 h-3.5" />
          <span>{saving ? 'Submitting' : 'Submit'}</span>
        </button>
      </div>

      <TahoeConfirmPopover
        open={Boolean(discardConfirmAnchor)}
        title="Discard Unsaved Template Draft?"
        description="You have unsaved changes in the template editor. Leave without saving?"
        confirmLabel="Discard Changes"
        tone="danger"
        anchorEl={discardConfirmAnchor}
        onConfirm={() => {
          dirtyRef.current = false;
          setDiscardConfirmAnchor(null);
          onClose();
        }}
        onCancel={() => setDiscardConfirmAnchor(null)}
      />
    </div>
  );
}
