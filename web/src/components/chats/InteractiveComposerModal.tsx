'use client';

import React, { useState } from 'react';
import {
  X,
  Plus,
  Trash2,
  Send,
  ExternalLink,
  ListChecks,
  Layers,
  ShoppingBag,
  MapPin,
  Contact,
  CreditCard,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WhatsAppThreadPreview } from './WhatsAppThreadPreview';

export type InteractiveComposerMode =
  | 'cta_url'
  | 'list'
  | 'carousel'
  | 'catalog_message'
  | 'location_request_message'
  | 'contacts';

export interface InteractiveDispatchPayload {
  interactive?: {
    type:
      | 'cta_url'
      | 'list'
      | 'carousel'
      | 'catalog_message'
      | 'location_request_message';
    headerText?: string;
    bodyText: string;
    footerText?: string;
    action: Record<string, unknown>;
  };
  contacts?: Array<{
    name: { formatted_name: string; first_name?: string };
    phones?: Array<{ phone: string; type?: string }>;
    emails?: Array<{ email: string; type?: string }>;
    org?: { company?: string; title?: string };
  }>;
}

interface InteractiveComposerModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSend: (payload: InteractiveDispatchPayload) => Promise<void>;
  businessName?: string;
  isDarkMode?: boolean;
  activeVertical?: string;
  tenantSlug?: string;
  customer?: { _id?: string; name?: string; phone?: string } | null;
}

export const InteractiveComposerModal: React.FC<InteractiveComposerModalProps> = ({
  isOpen,
  onClose,
  onSend,
  businessName = 'Tharo Business',
  isDarkMode = false,
  activeVertical,
  tenantSlug,
  customer,
}) => {
  const [mode, setMode] = useState<InteractiveComposerMode>('cta_url');
  const [headerText, setHeaderText] = useState('');
  const [bodyText, setBodyText] = useState('');
  const [footerText, setFooterText] = useState('');
  // CTA URL
  const [ctaLabel, setCtaLabel] = useState('Book Now');
  const [ctaUrl, setCtaUrl] = useState('https://');
  // List
  const [listButtonTitle, setListButtonTitle] = useState('Choose Option');
  const [listSectionTitle, setListSectionTitle] = useState('Services');
  const [listRows, setListRows] = useState<Array<{ id: string; title: string; description: string }>>([
    { id: 'opt_1', title: 'Option 1', description: '' },
    { id: 'opt_2', title: 'Option 2', description: '' },
  ]);
  // Carousel
  const [carouselCards, setCarouselCards] = useState<
    Array<{ headerMediaUrl: string; bodyText: string; buttonText: string; buttonUrl: string }>
  >([
    { headerMediaUrl: 'https://', bodyText: 'Card 1 highlight', buttonText: 'Explore', buttonUrl: 'https://' },
    { headerMediaUrl: 'https://', bodyText: 'Card 2 highlight', buttonText: 'Book Now', buttonUrl: 'https://' },
  ]);
  // Catalog
  const [catalogThumbSku, setCatalogThumbSku] = useState('');
  // Contact vCard
  const [vcardName, setVcardName] = useState('');
  const [vcardPhone, setVcardPhone] = useState('');
  const [vcardCompany, setVcardCompany] = useState('');
  const [vcardRole, setVcardRole] = useState('');

  const [isSending, setIsSending] = useState(false);
  const [isSendingDeposit, setIsSendingDeposit] = useState(false);
  const [error, setError] = useState<string | null>(null);

  if (!isOpen) return null;

  const handleSendSalonDepositLink = async () => {
    setError(null);
    setIsSendingDeposit(true);
    try {
      const origin = typeof window !== 'undefined' ? window.location.origin : '';
      const clientPhone = (customer?.phone || '').trim();
      const clientName = (customer?.name || '').trim() || 'there';

      let resolvedUrl = '';
      let amountLabel = '';

      if (clientPhone) {
        try {
          const invRes = await apiClient<{
            invoices?: Array<{ _id: string; invoiceId?: string; status?: string; totalAmount?: number }>;
          }>(`/api/salon/invoices?search=${encodeURIComponent(clientPhone)}`);
          const pendingInv = (invRes?.invoices || []).find(
            (inv) => inv.status === 'pending' || inv.status === 'draft' || inv.status === 'partial'
          );
          if (pendingInv?._id) {
            amountLabel = pendingInv.totalAmount
              ? ` of ₹${Number(pendingInv.totalAmount).toLocaleString('en-IN')}`
              : '';
            try {
              const orderRes = await apiClient<{
                paymentLink?: string;
                shortUrl?: string;
                url?: string;
              }>(`/api/salon/invoices/${pendingInv._id}/payment-order`, {
                method: 'POST',
                body: JSON.stringify({ mode: 'link' }),
              });
              resolvedUrl = orderRes?.shortUrl || orderRes?.paymentLink || orderRes?.url || '';
            } catch {
              // Fall back to direct Salon Pay page when gateway link is not configured
            }
            if (!resolvedUrl && origin) {
              resolvedUrl = `${origin}/pay/salon/${encodeURIComponent(pendingInv._id)}`;
            }
          }
        } catch {
          // Fall back to booking deposit link below
        }
      }

      if (!resolvedUrl && origin) {
        const params = new URLSearchParams({ deposit: '1' });
        if (customer?.name) params.set('name', customer.name);
        if (clientPhone) params.set('phone', clientPhone);
        resolvedUrl = `${origin}/book/${encodeURIComponent(tenantSlug || 'tharo-salon')}?${params.toString()}`;
      }

      await onSend({
        interactive: {
          type: 'cta_url',
          headerText: 'Appointment Deposit',
          bodyText: `Hi ${clientName}, please complete your appointment deposit${amountLabel} at ${businessName} using the secure link below to confirm your slot.`,
          footerText: businessName,
          action: {
            display_text: 'Pay Deposit Now',
            url: resolvedUrl,
          },
        },
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to send appointment deposit link.');
    } finally {
      setIsSendingDeposit(false);
    }
  };

  const handleDispatch = async (e: React.FormEvent) => {
    e.preventDefault();
    setError(null);

    if (mode === 'contacts') {
      if (!vcardName.trim() || !vcardPhone.trim()) {
        setError('Contact name and phone number are required.');
        return;
      }
      setIsSending(true);
      try {
        await onSend({
          contacts: [
            {
              name: {
                formatted_name: vcardName.trim(),
                first_name: vcardName.trim().split(/\s+/)[0],
              },
              phones: [{ phone: vcardPhone.trim(), type: 'WORK' }],
              ...(vcardCompany.trim() || vcardRole.trim()
                ? { org: { company: vcardCompany.trim(), title: vcardRole.trim() } }
                : {}),
            },
          ],
        });
        onClose();
      } catch (err: unknown) {
        setError(err instanceof Error ? err.message : 'Failed to send contact card.');
      } finally {
        setIsSending(false);
      }
      return;
    }

    if (!bodyText.trim()) {
      setError('Message body text is required.');
      return;
    }

    let action: Record<string, unknown> = {};
    if (mode === 'cta_url') {
      if (!ctaLabel.trim() || !/^https?:\/\//i.test(ctaUrl.trim())) {
        setError('Button label and valid https:// URL are required.');
        return;
      }
      action = { display_text: ctaLabel.trim().slice(0, 20), url: ctaUrl.trim() };
    } else if (mode === 'list') {
      const validRows = listRows.filter((r) => r.title.trim());
      if (validRows.length === 0) {
        setError('Add at least one list option.');
        return;
      }
      action = {
        buttonTitle: listButtonTitle.trim().slice(0, 20) || 'View Options',
        sections: [
          {
            title: listSectionTitle.trim() || 'Options',
            rows: validRows.slice(0, 10).map((r, i) => ({
              id: r.id || `row_${i + 1}`,
              title: r.title.trim().slice(0, 24),
              ...(r.description.trim() ? { description: r.description.trim().slice(0, 72) } : {}),
            })),
          },
        ],
      };
    } else if (mode === 'carousel') {
      if (carouselCards.length < 2) {
        setError('Carousel requires at least 2 cards.');
        return;
      }
      action = {
        cards: carouselCards.map((c, idx) => ({
          cardIndex: idx,
          headerMediaUrl: c.headerMediaUrl.trim(),
          headerMediaType: 'image',
          bodyText: c.bodyText.trim(),
          ctaType: 'cta_url',
          buttonText: c.buttonText.trim().slice(0, 20) || 'View',
          buttonUrl: c.buttonUrl.trim(),
        })),
      };
    } else if (mode === 'catalog_message') {
      action = catalogThumbSku.trim()
        ? { thumbnail_product_retailer_id: catalogThumbSku.trim() }
        : {};
    } else if (mode === 'location_request_message') {
      action = { name: 'send_location' };
    }

    setIsSending(true);
    try {
      await onSend({
        interactive: {
          type: mode,
          ...(headerText.trim() ? { headerText: headerText.trim().slice(0, 60) } : {}),
          bodyText: bodyText.trim(),
          ...(footerText.trim() ? { footerText: footerText.trim().slice(0, 60) } : {}),
          action,
        },
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Failed to dispatch interactive message.');
    } finally {
      setIsSending(false);
    }
  };

  const previewButtons =
    mode === 'cta_url'
      ? [{ type: 'URL', text: ctaLabel.trim() || 'Open Link' }]
      : mode === 'list'
      ? [{ type: 'QUICK_REPLY', text: listButtonTitle.trim() || 'Choose Option' }]
      : mode === 'location_request_message'
      ? [{ type: 'QUICK_REPLY', text: 'Send Location' }]
      : mode === 'catalog_message'
      ? [{ type: 'URL', text: 'View Catalog' }]
      : [];

  const previewBody =
    mode === 'contacts'
      ? `Shared Contact Card: ${vcardName || 'Advisor Name'} (${vcardPhone || '+91 98765 43210'})`
      : mode === 'carousel'
      ? `${bodyText || 'Explore our top options:'}\n\n${carouselCards
          .map((c, idx) => `Card ${idx + 1}: ${c.bodyText || '...'} [${c.buttonText || 'View'}]`)
          .join('\n')}`
      : bodyText || 'Configure your rich interactive message on the left';

  return (
    <div
      className="fixed inset-0 z-50 bg-black/[0.08] dark:bg-black/[0.2] flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isSending) onClose();
      }}
    >
      <div className="bg-[#eef1f6]/95 dark:bg-[#14161c]/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/80 dark:border-white/15 max-w-4xl w-full max-h-[88vh] flex flex-col shadow-2xl overflow-hidden">
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0 gap-3 flex-wrap">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-[#008069] text-white flex items-center justify-center">
              {mode === 'cta_url' ? (
                <ExternalLink className="w-3.5 h-3.5" />
              ) : mode === 'list' ? (
                <ListChecks className="w-3.5 h-3.5" />
              ) : mode === 'carousel' ? (
                <Layers className="w-3.5 h-3.5" />
              ) : mode === 'catalog_message' ? (
                <ShoppingBag className="w-3.5 h-3.5" />
              ) : mode === 'location_request_message' ? (
                <MapPin className="w-3.5 h-3.5" />
              ) : (
                <Contact className="w-3.5 h-3.5" />
              )}
            </div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
              Rich Interactive &amp; Commerce Composer
            </h3>
          </div>

          <button
            type="button"
            onClick={onClose}
            className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
            aria-label="Close"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="px-5 pt-3 shrink-0 overflow-x-auto scrollbar-none flex flex-wrap items-center justify-between gap-2">
          <SalonSegmentedControl<InteractiveComposerMode>
            layoutId="interactive-composer-mode"
            ariaLabel="Interactive message type"
            equalWidth={false}
            buttonClassName="px-2.5 text-[11px]"
            value={mode}
            onChange={(val) => {
              setMode(val);
              setError(null);
            }}
            options={[
              { value: 'cta_url', label: 'CTA URL' },
              { value: 'list', label: 'List Menu' },
              { value: 'carousel', label: 'Carousel' },
              { value: 'catalog_message', label: 'Catalog' },
              { value: 'location_request_message', label: 'Location Req' },
              { value: 'contacts', label: 'Contact Card' },
            ]}
          />
          {activeVertical === 'salon' && (
            <button
              type="button"
              disabled={isSendingDeposit || isSending}
              onClick={() => void handleSendSalonDepositLink()}
              className="h-8 px-3 rounded-xl bg-teal-600 hover:bg-teal-700 text-white text-[11px] font-semibold inline-flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0 disabled:opacity-50"
            >
              <CreditCard className="w-3.5 h-3.5 shrink-0" />
              <span>{isSendingDeposit ? 'Sending...' : 'Send Appointment Deposit Link'}</span>
            </button>
          )}
        </div>

        <form onSubmit={handleDispatch} className="flex-1 min-h-0 flex flex-col lg:flex-row overflow-hidden">
          <div className="flex-1 min-w-0 overflow-y-auto p-5 space-y-3.5">
            {error && (
              <div className="p-2.5 rounded-xl bg-amber-50/90 dark:bg-amber-500/10 border border-amber-200/80 dark:border-amber-400/25 text-xs text-amber-900 dark:text-amber-200">
                {error}
              </div>
            )}

            {mode === 'contacts' ? (
              <div className="space-y-3">
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                    Full Name <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={vcardName}
                    onChange={(e) => setVcardName(e.target.value)}
                    placeholder="e.g. Riya Sharma (Senior Stylist)"
                    className="w-full h-9 px-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs"
                  />
                </div>
                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                    Phone Number <span className="text-rose-500">*</span>
                  </label>
                  <input
                    type="text"
                    value={vcardPhone}
                    onChange={(e) => setVcardPhone(e.target.value)}
                    placeholder="+91 98765 43210"
                    className="w-full h-9 px-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs tabular-nums"
                  />
                </div>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                      Company / Branch
                    </label>
                    <input
                      type="text"
                      value={vcardCompany}
                      onChange={(e) => setVcardCompany(e.target.value)}
                      placeholder={businessName}
                      className="w-full h-9 px-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs"
                    />
                  </div>
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                      Role / Title
                    </label>
                    <input
                      type="text"
                      value={vcardRole}
                      onChange={(e) => setVcardRole(e.target.value)}
                      placeholder="Relationship Manager"
                      className="w-full h-9 px-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs"
                    />
                  </div>
                </div>
              </div>
            ) : (
              <>
                {mode !== 'location_request_message' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                      Header Text (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={headerText}
                      onChange={(e) => setHeaderText(e.target.value)}
                      placeholder="Bold headline above message"
                      className="w-full h-9 px-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs"
                    />
                  </div>
                )}

                <div>
                  <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                    Body Message <span className="text-rose-500">*</span>
                  </label>
                  <textarea
                    rows={3}
                    maxLength={1024}
                    value={bodyText}
                    onChange={(e) => setBodyText(e.target.value)}
                    placeholder={
                      mode === 'location_request_message'
                        ? 'Please tap Send Location so our team can reach your doorstep accurately.'
                        : 'Write your message text...'
                    }
                    className="w-full p-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs resize-none"
                  />
                </div>

                {mode === 'cta_url' && (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                        CTA Button Label (max 20)
                      </label>
                      <input
                        type="text"
                        maxLength={20}
                        value={ctaLabel}
                        onChange={(e) => setCtaLabel(e.target.value)}
                        className="w-full h-9 px-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs"
                      />
                    </div>
                    <div>
                      <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                        Destination URL (https://)
                      </label>
                      <input
                        type="url"
                        value={ctaUrl}
                        onChange={(e) => setCtaUrl(e.target.value)}
                        placeholder="https://book.tharo.app/..."
                        className="w-full h-9 px-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs"
                      />
                    </div>
                  </div>
                )}

                {mode === 'list' && (
                  <div className="space-y-2.5 p-3 rounded-xl bg-white/60 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10">
                    <div className="grid grid-cols-2 gap-2.5">
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300 mb-1">
                          Menu Button Label
                        </label>
                        <input
                          type="text"
                          maxLength={20}
                          value={listButtonTitle}
                          onChange={(e) => setListButtonTitle(e.target.value)}
                          className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs"
                        />
                      </div>
                      <div>
                        <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-zinc-300 mb-1">
                          Section Title
                        </label>
                        <input
                          type="text"
                          maxLength={24}
                          value={listSectionTitle}
                          onChange={(e) => setListSectionTitle(e.target.value)}
                          className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs"
                        />
                      </div>
                    </div>
                    <div className="space-y-1.5">
                      {listRows.map((row, idx) => (
                        <div key={idx} className="flex items-center gap-2">
                          <input
                            type="text"
                            maxLength={24}
                            value={row.title}
                            onChange={(e) =>
                              setListRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, title: e.target.value } : r))
                              )
                            }
                            placeholder={`Option ${idx + 1} title`}
                            className="flex-1 h-8 px-2.5 rounded-lg bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs"
                          />
                          <input
                            type="text"
                            maxLength={72}
                            value={row.description}
                            onChange={(e) =>
                              setListRows((prev) =>
                                prev.map((r, i) => (i === idx ? { ...r, description: e.target.value } : r))
                              )
                            }
                            placeholder="Optional subtext"
                            className="flex-1 h-8 px-2.5 rounded-lg bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs"
                          />
                          {listRows.length > 1 && (
                            <button
                              type="button"
                              onClick={() => setListRows((prev) => prev.filter((_, i) => i !== idx))}
                              className="p-1.5 rounded-lg text-rose-500 hover:bg-rose-500/10 cursor-pointer"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      ))}
                      {listRows.length < 10 && (
                        <button
                          type="button"
                          onClick={() =>
                            setListRows((prev) => [
                              ...prev,
                              { id: `opt_${prev.length + 1}`, title: '', description: '' },
                            ])
                          }
                          className="inline-flex items-center gap-1 text-[11px] font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer pt-1"
                        >
                          <Plus className="w-3 h-3" /> Add Option
                        </button>
                      )}
                    </div>
                  </div>
                )}

                {mode === 'carousel' && (
                  <div className="space-y-2.5">
                    {carouselCards.map((card, idx) => (
                      <div
                        key={idx}
                        className="p-3 rounded-xl bg-white/70 dark:bg-white/[0.04] border border-slate-200/70 dark:border-white/10 space-y-2"
                      >
                        <div className="flex items-center justify-between text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                          <span>Card {idx + 1}</span>
                          {carouselCards.length > 2 && (
                            <button
                              type="button"
                              onClick={() => setCarouselCards((prev) => prev.filter((_, i) => i !== idx))}
                              className="text-rose-500 hover:underline cursor-pointer"
                            >
                              Remove
                            </button>
                          )}
                        </div>
                        <input
                          type="url"
                          value={card.headerMediaUrl}
                          onChange={(e) =>
                            setCarouselCards((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, headerMediaUrl: e.target.value } : c))
                            )
                          }
                          placeholder="Image HTTPS URL"
                          className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs"
                        />
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                          <input
                            type="text"
                            value={card.bodyText}
                            onChange={(e) =>
                              setCarouselCards((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, bodyText: e.target.value } : c))
                              )
                            }
                            placeholder="Card text"
                            className="sm:col-span-2 h-8 px-2.5 rounded-lg bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs"
                          />
                          <input
                            type="text"
                            maxLength={20}
                            value={card.buttonText}
                            onChange={(e) =>
                              setCarouselCards((prev) =>
                                prev.map((c, i) => (i === idx ? { ...c, buttonText: e.target.value } : c))
                              )
                            }
                            placeholder="CTA Label"
                            className="h-8 px-2.5 rounded-lg bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs"
                          />
                        </div>
                        <input
                          type="url"
                          value={card.buttonUrl}
                          onChange={(e) =>
                            setCarouselCards((prev) =>
                              prev.map((c, i) => (i === idx ? { ...c, buttonUrl: e.target.value } : c))
                            )
                          }
                          placeholder="Button https:// URL"
                          className="w-full h-8 px-2.5 rounded-lg bg-white dark:bg-white/5 border border-slate-200/80 dark:border-white/10 text-xs"
                        />
                      </div>
                    ))}
                    {carouselCards.length < 10 && (
                      <button
                        type="button"
                        onClick={() =>
                          setCarouselCards((prev) => [
                            ...prev,
                            { headerMediaUrl: 'https://', bodyText: '', buttonText: 'Explore', buttonUrl: 'https://' },
                          ])
                        }
                        className="inline-flex items-center gap-1 text-xs font-semibold text-[#008069] dark:text-emerald-400 hover:underline cursor-pointer"
                      >
                        <Plus className="w-3.5 h-3.5" /> Add Carousel Card ({carouselCards.length}/10)
                      </button>
                    )}
                  </div>
                )}

                {mode === 'catalog_message' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                      Featured Product Retailer SKU (Optional)
                    </label>
                    <input
                      type="text"
                      value={catalogThumbSku}
                      onChange={(e) => setCatalogThumbSku(e.target.value)}
                      placeholder="e.g. SKU-KERASTASE-01"
                      className="w-full h-9 px-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs"
                    />
                  </div>
                )}

                {mode !== 'location_request_message' && (
                  <div>
                    <label className="block text-[11px] font-semibold text-slate-700 dark:text-zinc-200 mb-1">
                      Footer Text (Optional)
                    </label>
                    <input
                      type="text"
                      maxLength={60}
                      value={footerText}
                      onChange={(e) => setFooterText(e.target.value)}
                      placeholder="e.g. Reply STOP to opt out"
                      className="w-full h-9 px-3 rounded-xl bg-white/82 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-xs"
                    />
                  </div>
                )}
              </>
            )}

            <div className="pt-2 flex items-center justify-end gap-2">
              <button
                type="button"
                onClick={onClose}
                disabled={isSending}
                className="h-9 px-4 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-zinc-300 hover:bg-black/5 dark:hover:bg-white/10 cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSending}
                className="h-9 px-4 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold inline-flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
              >
                <Send className="w-3.5 h-3.5" />
                <span>{isSending ? 'Sending...' : 'Send Interactive Message'}</span>
              </button>
            </div>
          </div>

          <div className="w-full lg:w-[340px] shrink-0 p-4 border-t lg:border-t-0 lg:border-l border-slate-200/70 dark:border-white/10 flex flex-col justify-center">
            <WhatsAppThreadPreview
              businessName={businessName}
              headerFormat={headerText ? 'TEXT' : 'NONE'}
              headerText={headerText || undefined}
              bodyContent={previewBody}
              footerText={footerText || undefined}
              buttons={previewButtons}
              isDarkMode={isDarkMode}
              compact
            />
          </div>
        </form>
      </div>
    </div>
  );
};
