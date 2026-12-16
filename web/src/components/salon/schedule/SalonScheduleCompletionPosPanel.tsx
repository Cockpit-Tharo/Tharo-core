'use client';

import React, { useCallback, useMemo, useState } from 'react';
import {
  CheckCircle2,
  Minus,
  Package,
  Plus,
  Printer,
  QrCode,
  Scissors,
  Send,
  Star,
  Trash2,
  X,
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { generateUpiUri } from '@/lib/qrCode';
import {
  SalonAppointment,
  SalonAppointmentServiceItem,
  SalonCartItem,
  SalonClient,
  SalonInvoice,
  SalonProduct,
  SalonService,
  SalonStaff,
} from '@/types/salon';
import { SalonSelect } from '../shared/SalonSelect';
import { SalonDatePicker } from '../shared/SalonDatePicker';
import { SalonTimePicker } from '../shared/SalonTimePicker';

function escapeHtml(raw: unknown): string {
  return String(raw ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}
import { SalonPagedForm, SalonPagedFormBlock } from '../shared/SalonPagedForm';
import { SalonQrSvg } from '../shared/SalonQrSvg';
import {
  SalonClientTierName,
  resolveClientMembershipTier,
} from '../shared/SalonClientTierBadge';
import {
  resolveProductRetailCommissionRate,
  resolveStaffServiceCommissionRate,
} from '../staff/salonStaffHelpers';
import { computeCartTaxBreakdown } from '../inventory/inventoryHelpers';

export type CompletionActionChoice =
  | 'complete_only'
  | 'thank_you_only'
  | 'review_and_thank_you'
  | 'schedule_followup'
  | 'followup_and_review'
  | 'complete_all_three';

interface SalonScheduleCompletionPosPanelProps {
  appointment: SalonAppointment;
  salonName: string;
  salonMeta: {
    branchName: string;
    gstin: string;
    address: string;
    upiVpa: string;
  };
  servicesCatalog: SalonService[];
  productsCatalog: SalonProduct[];
  staffList: SalonStaff[];
  clientsList: SalonClient[];
  savedReviewUrl: string;
  minBookingDate: string;
  getDateStatus: (dateIso: string) => { isClosed?: boolean; isHalfDay?: boolean; label?: string } | null;
  onReviewUrlSaved: (url: string) => void;
  onClose: () => void;
  onInvoicePaid: (invoice: SalonInvoice, updatedAppointment?: SalonAppointment | null) => void;
  onFinalizeVisit: (params: {
    appointment: SalonAppointment;
    completionAction: CompletionActionChoice;
    customMessage?: string;
    followUpBooking?: {
      date: string;
      time: string;
      serviceName: string;
      stylistName: string;
      chairNumber: string;
    };
  }) => Promise<void>;
  onToast: (msg: string, tone?: 'info' | 'success' | 'error') => void;
}

function getFollowUpPresetDate(preset: '2w' | '1m' | '3m'): string {
  const d = new Date();
  if (preset === '2w') d.setDate(d.getDate() + 14);
  else if (preset === '1m') d.setMonth(d.getMonth() + 1);
  else d.setMonth(d.getMonth() + 3);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

function buildPostVisitMessage(params: {
  appt: SalonAppointment;
  salonName: string;
  action: CompletionActionChoice;
  followUpDate: string;
  followUpTime: string;
  followUpService: string;
  reviewUrl: string;
  invoice?: SalonInvoice | null;
}): string {
  const { appt, salonName, action, followUpDate, followUpTime, followUpService, reviewUrl, invoice } = params;
  const cleanReview = reviewUrl.trim() || 'https://g.page/r/tharo-salon-review';
  const billNote = invoice
    ? ` Your bill ${invoice.invoiceId} (₹${Number(invoice.totalAmount || 0).toLocaleString('en-IN')}) is settled.`
    : '';
  if (action === 'complete_only') return '';
  if (action === 'thank_you_only') {
    return `Hello ${appt.clientName}, thank you for visiting ${salonName} today for your ${appt.serviceName} with ${appt.stylistName}.${billNote} We look forward to hosting you again soon.`;
  }
  if (action === 'review_and_thank_you') {
    return `Hello ${appt.clientName}, thank you for visiting ${salonName} today for your ${appt.serviceName} with ${appt.stylistName}.${billNote} We'd love your quick feedback here: ${cleanReview}`;
  }
  if (action === 'schedule_followup') {
    return `Hello ${appt.clientName}, this is from ${salonName}.${billNote} Your follow-up booking for ${followUpService} with ${appt.stylistName} is set for ${followUpDate} at ${followUpTime}. Reply YES to confirm.`;
  }
  if (action === 'followup_and_review') {
    return `Hello ${appt.clientName}, from ${salonName}.${billNote} Follow-up booked: ${followUpService} on ${followUpDate} at ${followUpTime}. Share a quick review of today's visit here: ${cleanReview}`;
  }
  return `Hello ${appt.clientName}, thank you for visiting ${salonName}.${billNote} Follow-up: ${followUpService} on ${followUpDate} at ${followUpTime}. Review today's visit here: ${cleanReview}`;
}

export const SalonScheduleCompletionPosPanel: React.FC<SalonScheduleCompletionPosPanelProps> = ({
  appointment,
  salonName,
  salonMeta,
  servicesCatalog,
  productsCatalog,
  staffList,
  clientsList,
  savedReviewUrl,
  minBookingDate,
  getDateStatus,
  onReviewUrlSaved,
  onClose,
  onInvoicePaid,
  onFinalizeVisit,
  onToast,
}) => {
  const matchedClient = useMemo(() => {
    const cleanPhone = appointment.clientPhone.replace(/\D/g, '').slice(-10);
    return (
      clientsList.find(
        (c) =>
          (appointment.clientId && c._id === appointment.clientId) ||
          (cleanPhone && c.phone.replace(/\D/g, '').slice(-10) === cleanPhone) ||
          c.name.trim().toLowerCase() === appointment.clientName.trim().toLowerCase()
      ) || null
    );
  }, [clientsList, appointment]);

  const clientTier = useMemo(
    () =>
      resolveClientMembershipTier(clientsList, {
        clientId: appointment.clientId,
        clientPhone: appointment.clientPhone,
        fallbackTier: appointment.membershipTier,
      }),
    [clientsList, appointment.clientId, appointment.clientPhone, appointment.membershipTier]
  );

  const matchedStaff = useMemo(() => {
    const normName = (appointment.stylistName || '').trim().toLowerCase();
    return (
      staffList.find(
        (s) =>
          (appointment.stylistId && s._id === appointment.stylistId) ||
          s.name.trim().toLowerCase() === normName
      ) || staffList[0] || null
    );
  }, [staffList, appointment]);

  const [cartItems, setCartItems] = useState<SalonCartItem[]>(() => {
    const rawSegs: SalonAppointmentServiceItem[] =
      Array.isArray(appointment.services) && appointment.services.length > 0
        ? appointment.services
        : [
            {
              serviceId: appointment.serviceId,
              serviceName: appointment.serviceName,
              category: appointment.serviceCategory,
              stylistId: appointment.stylistId,
              stylistName: appointment.stylistName,
              price: appointment.price,
              durationMinutes: appointment.durationMinutes,
            },
          ];
    return rawSegs.map((seg, idx) => {
      const matchedSvc = servicesCatalog.find(
        (s) =>
          (seg.serviceId && s._id === seg.serviceId) ||
          s.name.trim().toLowerCase() === (seg.serviceName || '').trim().toLowerCase()
      );
      const segStaff =
        staffList.find(
          (st) =>
            (seg.stylistId && st._id === seg.stylistId) ||
            st.name.trim().toLowerCase() === (seg.stylistName || '').trim().toLowerCase()
        ) || matchedStaff;
      const cat = seg.category || appointment.serviceCategory || matchedSvc?.category || 'General';
      const legRate = resolveStaffServiceCommissionRate(segStaff, {
        itemId: matchedSvc?._id || seg.serviceId,
        itemName: seg.serviceName || matchedSvc?.name || appointment.serviceName,
        category: cat,
      });
      const legPrice = Number(seg.price ?? matchedSvc?.price ?? appointment.price ?? 0);
      return {
        id: `appt_init_${appointment._id}_${idx}`,
        itemId: matchedSvc?._id || seg.serviceId || appointment._id,
        itemType: 'service' as const,
        name: seg.serviceName || matchedSvc?.name || appointment.serviceName,
        category: cat,
        quantity: 1,
        unitPrice: legPrice,
        totalPrice: legPrice,
        staffId: segStaff?._id || seg.stylistId,
        staffName: segStaff?.name || seg.stylistName || appointment.stylistName,
        commissionRate: legRate,
        gstRate: seg.gstRate ?? matchedSvc?.gstRate,
        taxInclusive: seg.taxInclusive ?? matchedSvc?.taxInclusive,
        hsnSac: matchedSvc?.hsnSac || matchedSvc?.sacCode,
      };
    });
  });

  const [discountType, setDiscountType] = useState<'fixed' | 'percentage'>('fixed');
  const [discountValue, setDiscountValue] = useState<number>(0);
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'card' | 'wallet' | 'split'>('upi');
  const [splitCash, setSplitCash] = useState<number>(0);
  const [splitOnline, setSplitOnline] = useState<number>(0);
  const [showQr, setShowQr] = useState<boolean>(false);
  const [isPaying, setIsPaying] = useState<boolean>(false);

  const [phase, setPhase] = useState<'pos' | 'review'>('pos');
  const [posError, setPosError] = useState<string | null>(null);
  const [reviewError, setReviewError] = useState<string | null>(null);
  const [generatedInvoice, setGeneratedInvoice] = useState<SalonInvoice | null>(null);
  const [isSendingReceiptWa, setIsSendingReceiptWa] = useState<boolean>(false);

  // Post-payment Review, Thank You & Optional Follow-Up
  const defaultFollowDate = useMemo(() => getFollowUpPresetDate('1m'), []);
  const [completionAction, setCompletionAction] =
    useState<CompletionActionChoice>('review_and_thank_you');
  const [reviewUrlDraft, setReviewUrlDraft] = useState<string>(savedReviewUrl);
  const [isSavingReviewUrl, setIsSavingReviewUrl] = useState<boolean>(false);
  const [followUpPreset, setFollowUpPreset] = useState<'2w' | '1m' | '3m' | 'custom'>('1m');
  const [followUpDate, setFollowUpDate] = useState<string>(defaultFollowDate);
  const [followUpTime, setFollowUpTime] = useState<string>('15:00');
  const [followUpService, setFollowUpService] = useState<string>(
    `Follow-up: ${appointment.serviceName}`
  );
  const [customMessage, setCustomMessage] = useState<string>(() =>
    buildPostVisitMessage({
      appt: appointment,
      salonName,
      action: 'review_and_thank_you',
      followUpDate: defaultFollowDate,
      followUpTime: '15:00',
      followUpService: `Follow-up: ${appointment.serviceName}`,
      reviewUrl: savedReviewUrl,
    })
  );
  const [isFinalizing, setIsFinalizing] = useState<boolean>(false);

  const retailProducts = useMemo(
    () => productsCatalog.filter((p) => p.category === 'Retail'),
    [productsCatalog]
  );

  const subtotal = useMemo(
    () => cartItems.reduce((sum, item) => sum + Number(item.totalPrice || 0), 0),
    [cartItems]
  );
  const discountAmount = useMemo(() => {
    if (!discountValue || discountValue <= 0) return 0;
    const raw =
      discountType === 'percentage'
        ? (subtotal * Math.min(100, discountValue)) / 100
        : discountValue;
    return Math.min(subtotal, Math.round(raw * 100) / 100);
  }, [subtotal, discountType, discountValue]);
  const schTax = useMemo(
    () =>
      computeCartTaxBreakdown({
        items: cartItems,
        discountAmount,
        applyGst: true,
      }),
    [cartItems, discountAmount]
  );
  const { cgstAmount, sgstAmount, taxPercentage, totalAmount: grandTotal } = schTax;

  const { upiVpa } = salonMeta;
  const dynamicUpiUri = useMemo(() => {
    if (!upiVpa?.trim()) return '';
    return generateUpiUri({
      pa: upiVpa.trim(),
      pn: salonMeta.branchName || salonName,
      am: grandTotal > 0 ? grandTotal : undefined,
      tn: `${appointment.clientName} Salon Bill`,
      cu: 'INR',
    });
  }, [upiVpa, salonMeta.branchName, salonName, grandTotal, appointment.clientName]);

  const handleAddCatalogSelection = useCallback((encoded: string) => {
    if (!encoded) return;
    if (encoded.startsWith('srv::')) {
      const idOrName = encoded.slice(5);
      const srv = servicesCatalog.find((s) => s._id === idOrName || s.name === idOrName);
      if (!srv) return;
      setCartItems((prev) => {
        const existingIdx = prev.findIndex((c) => c.itemId === srv._id && c.itemType === 'service');
        if (existingIdx >= 0) {
          const copy = [...prev];
          copy[existingIdx] = {
            ...copy[existingIdx],
            quantity: copy[existingIdx].quantity + 1,
            totalPrice: (copy[existingIdx].quantity + 1) * copy[existingIdx].unitPrice,
          };
          return copy;
        }
        const rate = resolveStaffServiceCommissionRate(matchedStaff, {
          itemId: srv._id,
          itemName: srv.name,
          category: srv.category,
        });
        return [
          ...prev,
          {
            id: `srv_${srv._id}_${Date.now()}`,
            itemId: srv._id,
            itemType: 'service',
            name: srv.name,
            category: srv.category,
            quantity: 1,
            unitPrice: srv.price,
            totalPrice: srv.price,
            staffId: matchedStaff?._id || appointment.stylistId,
            staffName: matchedStaff?.name || appointment.stylistName,
            commissionRate: rate,
          },
        ];
      });
    } else if (encoded.startsWith('prod::')) {
      const prodId = encoded.slice(6);
      const prod = retailProducts.find((p) => p._id === prodId);
      if (!prod) return;
      if (prod.stockLevel <= 0) {
        onToast(`"${prod.name}" is out of stock`, 'error');
        return;
      }
      setCartItems((prev) => {
        const existingIdx = prev.findIndex((c) => c.itemId === prod._id && c.itemType === 'product');
        if (existingIdx >= 0) {
          if (prev[existingIdx].quantity >= prod.stockLevel) {
            onToast(`Only ${prod.stockLevel} unit(s) available in stock`, 'error');
            return prev;
          }
          const copy = [...prev];
          copy[existingIdx] = {
            ...copy[existingIdx],
            quantity: copy[existingIdx].quantity + 1,
            totalPrice: (copy[existingIdx].quantity + 1) * copy[existingIdx].unitPrice,
          };
          return copy;
        }
        const prodRate = resolveProductRetailCommissionRate(prod);
        const sellPrice = Number(prod.sellingPrice || prod.price || 0);
        const mrpVal = Math.max(sellPrice, Number(prod.mrp || sellPrice));
        return [
          ...prev,
          {
            id: `prod_${prod._id}_${Date.now()}`,
            itemId: prod._id,
            itemType: 'product',
            name: prod.name,
            category: prod.category,
            quantity: 1,
            unitPrice: sellPrice,
            mrp: mrpVal,
            totalPrice: sellPrice,
            gstRate: Number(prod.gstRate ?? 18),
            taxInclusive: prod.taxInclusive !== false,
            hsnSac: prod.hsnCode || '3305',
            staffId: matchedStaff?._id || appointment.stylistId,
            staffName: matchedStaff?.name || appointment.stylistName,
            commissionRate: prodRate,
          },
        ];
      });
    }
  }, [appointment.stylistId, appointment.stylistName, matchedStaff, onToast, retailProducts, servicesCatalog]);

  const handleQtyDelta = useCallback((lineId: string, delta: number) => {
    setCartItems((prev) => {
      const target = prev.find((i) => i.id === lineId);
      if (!target) return prev;
      if (delta > 0 && target.itemType === 'product') {
        const prod = retailProducts.find((p) => p._id === target.itemId);
        if (prod && target.quantity + delta > prod.stockLevel) {
          onToast(`Only ${prod.stockLevel} unit(s) available`, 'error');
          return prev;
        }
      }
      return prev
        .map((item) => {
          if (item.id !== lineId) return item;
          const nextQty = item.quantity + delta;
          if (nextQty <= 0) return null;
          return { ...item, quantity: nextQty, totalPrice: nextQty * item.unitPrice };
        })
        .filter(Boolean) as SalonCartItem[];
    });
  }, [onToast, retailProducts]);

  const handleChangeLineStylist = useCallback((lineId: string, nextStaffName: string) => {
    const st = staffList.find((s) => s.name === nextStaffName);
    setCartItems((prev) =>
      prev.map((item) => {
        if (item.id !== lineId) return item;
        if (item.itemType === 'product') {
          const prod = retailProducts.find((p) => p._id === item.itemId);
          return {
            ...item,
            staffId: st?._id,
            staffName: nextStaffName,
            commissionRate: prod ? resolveProductRetailCommissionRate(prod) : item.commissionRate ?? 0,
          };
        }
        return {
          ...item,
          staffId: st?._id,
          staffName: nextStaffName,
          commissionRate: resolveStaffServiceCommissionRate(st, {
            itemId: item.itemId,
            itemName: item.name,
            category: item.category,
          }),
        };
      })
    );
  }, [retailProducts, staffList]);

  const enterReviewPhase = useCallback((invoice: SalonInvoice | null) => {
    setPosError(null);
    setReviewError(null);
    setGeneratedInvoice(invoice);
    setCustomMessage(
      buildPostVisitMessage({
        appt: appointment,
        salonName,
        action: completionAction,
        followUpDate,
        followUpTime,
        followUpService,
        reviewUrl: reviewUrlDraft,
        invoice,
      })
    );
    setPhase('review');
  }, [appointment, completionAction, followUpDate, followUpService, followUpTime, reviewUrlDraft, salonName]);

  const handleCompletePayment = async (e: React.FormEvent) => {
    e.preventDefault();
    if (cartItems.length === 0) {
      const msg = 'Add at least one service or product to checkout';
      setPosError(msg);
      onToast(msg, 'error');
      return;
    }
    setPosError(null);
    setIsPaying(true);
    try {
      const payload = {
        clientId: matchedClient?._id || appointment.clientId,
        appointmentId: appointment._id,
        clientName: appointment.clientName,
        clientPhone: appointment.clientPhone,
        clientEmail: matchedClient?.email,
        lineItems: cartItems,
        subtotal,
        discountType,
        discountValue,
        discountAmount,
        taxPercentage,
        cgstAmount,
        sgstAmount,
        totalAmount: grandTotal,
        paymentMethod,
        splitDetails:
          paymentMethod === 'split' ? { cash: splitCash, upi: splitOnline } : undefined,
        notes: `Schedule Checkout (${appointment.chairNumber})`,
      };
      const res = await apiClient<{
        success: boolean;
        invoice?: SalonInvoice;
        appointment?: SalonAppointment;
      }>('/api/salon/invoices', {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (res?.success && res.invoice) {
        onInvoicePaid(res.invoice, res.appointment || null);
        onToast(`Paid ₹${Number(res.invoice.totalAmount || 0).toLocaleString('en-IN')} · Commissions synced`, 'success');
        enterReviewPhase(res.invoice);
      }
    } catch (err: unknown) {
      const msg = err instanceof Error ? err.message : 'Payment failed. Check wallet or details.';
      setPosError(msg);
      onToast(msg, 'error');
    } finally {
      setIsPaying(false);
    }
  };

  const handlePrintReceipt = useCallback((inv: SalonInvoice) => {
    if (typeof window === 'undefined') return;
    const win = window.open('', '_blank', 'width=380,height=640');
    if (!win) {
      window.print();
      return;
    }
    const itemsHtml = (inv.lineItems || [])
      .map(
        (item) =>
          `<tr><td style="padding:4px 0;">${Number(item.quantity || 0)}x ${escapeHtml(item.name)}</td><td style="text-align:right;padding:4px 0;">₹${Number(item.totalPrice || 0).toLocaleString('en-IN')}</td></tr>`
      )
      .join('');
    const invoiceIdHtml = escapeHtml(inv.invoiceId);
    const branchHtml = escapeHtml(salonMeta.branchName || salonName);
    const addressHtml = salonMeta.address ? escapeHtml(salonMeta.address) : '';
    const gstinHtml = salonMeta.gstin ? escapeHtml(salonMeta.gstin) : '';
    const clientNameHtml = escapeHtml(inv.clientName);
    const clientPhoneHtml = escapeHtml(inv.clientPhone);
    const paymentMethodHtml = escapeHtml(String(inv.paymentMethod || 'upi').toUpperCase());
    win.document.write(`<!doctype html><html><head><title>${invoiceIdHtml}</title></head><body style="font-family: -apple-system, BlinkMacSystemFont, sans-serif; padding: 18px; color: #0f172a; font-size: 12px;">
      <div style="text-align:center; border-bottom: 1px dashed #cbd5e1; padding-bottom: 10px; margin-bottom: 10px;">
        <div style="font-size:15px;font-weight:700;">${branchHtml}</div>
        ${addressHtml ? `<div style="font-size:10px;color:#475569;margin-top:2px;">${addressHtml}</div>` : ''}
        ${gstinHtml ? `<div style="font-size:10px;color:#475569;margin-top:2px;">GSTIN: ${gstinHtml}</div>` : ''}
        <div style="font-size:11px;margin-top:6px;">Invoice: ${invoiceIdHtml}</div>
        <div style="font-size:11px;">Client: ${clientNameHtml} (${clientPhoneHtml})</div>
      </div>
      <table style="width:100%; border-collapse: collapse; font-size:12px;">${itemsHtml}</table>
      <div style="border-top: 1px dashed #cbd5e1; margin-top: 10px; padding-top: 8px;">
        <div style="display:flex;justify-content:space-between;"><span>Subtotal</span><span>₹${Number(inv.subtotal || 0).toLocaleString('en-IN')}</span></div>
        ${inv.discountAmount > 0 ? `<div style="display:flex;justify-content:space-between;"><span>Discount</span><span>-₹${Number(inv.discountAmount).toLocaleString('en-IN')}</span></div>` : ''}
        <div style="display:flex;justify-content:space-between;"><span>CGST + SGST (${Number(inv.taxPercentage ?? (Number(inv.cgstAmount || 0) + Number(inv.sgstAmount || 0) > 0 ? 18 : 0))}%)</span><span>₹${(Number(inv.cgstAmount || 0) + Number(inv.sgstAmount || 0)).toFixed(2)}</span></div>
        <div style="display:flex;justify-content:space-between;font-weight:700;font-size:14px;margin-top:6px;border-top:1px solid #e2e8f0;padding-top:6px;"><span>Grand Total</span><span>₹${Number(inv.totalAmount || 0).toLocaleString('en-IN')}</span></div>
        <div style="font-size:10px;color:#64748b;margin-top:8px;text-align:center;">Settled via ${paymentMethodHtml}</div>
      </div>
      <script>window.onload = function(){ window.print(); };</script>
    </body></html>`);
    win.document.close();
  }, [salonMeta.address, salonMeta.branchName, salonMeta.gstin, salonName]);

  const handleSendReceiptWhatsApp = useCallback(async () => {
    if (!generatedInvoice) return;
    setIsSendingReceiptWa(true);
    try {
      const res = await apiClient<{ success: boolean }>(`/api/salon/invoices/${generatedInvoice._id}/send-whatsapp`, {
        method: 'POST',
      });
      if (res?.success) {
        setGeneratedInvoice((prev) => (prev ? { ...prev, whatsappReceiptSent: true } : null));
        onToast(`WhatsApp bill sent to ${generatedInvoice.clientPhone}`, 'success');
      }
    } catch {
      onToast('Could not dispatch WhatsApp receipt', 'error');
    } finally {
      setIsSendingReceiptWa(false);
    }
  }, [generatedInvoice, onToast]);

  const handleSaveDefaultReviewUrl = useCallback(async () => {
    const clean = reviewUrlDraft.trim();
    if (!clean) {
      onToast('Enter a valid Google Review link first', 'error');
      return;
    }
    setIsSavingReviewUrl(true);
    try {
      await apiClient('/api/salon/reputation', {
        method: 'PUT',
        body: JSON.stringify({ reviewUrl: clean }),
      });
      onReviewUrlSaved(clean);
      onToast('Saved default Google Review link', 'success');
    } catch {
      onToast('Could not save review link', 'error');
    } finally {
      setIsSavingReviewUrl(false);
    }
  }, [onReviewUrlSaved, onToast, reviewUrlDraft]);

  const handleFinalizeSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setReviewError(null);
    setIsFinalizing(true);
    const hasFollowUp = ['schedule_followup', 'followup_and_review', 'complete_all_three'].includes(
      completionAction
    );
    const hasReview = ['review_and_thank_you', 'followup_and_review', 'complete_all_three'].includes(
      completionAction
    );
    if (hasReview && reviewUrlDraft.trim() && reviewUrlDraft.trim() !== savedReviewUrl.trim()) {
      onReviewUrlSaved(reviewUrlDraft.trim());
      apiClient('/api/salon/reputation', {
        method: 'PUT',
        body: JSON.stringify({ reviewUrl: reviewUrlDraft.trim() }),
      }).catch(() => {});
    }
    try {
      await onFinalizeVisit({
        appointment,
        completionAction,
        customMessage: completionAction !== 'complete_only' ? customMessage : undefined,
        followUpBooking:
          hasFollowUp && followUpDate
            ? {
                date: followUpDate,
                time: followUpTime,
                serviceName: followUpService || `Follow-up: ${appointment.serviceName}`,
                stylistName: appointment.stylistName,
                chairNumber: appointment.chairNumber,
              }
            : undefined,
      });
    } catch (err: unknown) {
      setReviewError(err instanceof Error ? err.message : 'Could not complete visit. Please try again.');
    } finally {
      setIsFinalizing(false);
    }
  };

  const posFormBlocks = useMemo<SalonPagedFormBlock[]>(() => {
    const chunkSize = 2;
    const itemChunks: SalonCartItem[][] = [];
    for (let i = 0; i < cartItems.length; i += chunkSize) {
      itemChunks.push(cartItems.slice(i, i + chunkSize));
    }
    if (itemChunks.length === 0) {
      itemChunks.push([]);
    }

    const itemBlocks: SalonPagedFormBlock[] = itemChunks.map((chunk, chunkIdx) => ({
      id: `sch-pos-items-${chunkIdx}-n${chunk.length}`,
      content: (
        <div className="space-y-1.5">
          {chunkIdx === 0 && (
            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
              <span className="font-bold text-slate-700 dark:text-slate-300">
                Services &amp; Retail Items ({cartItems.length})
              </span>
              <span className="font-bold tabular-nums text-teal-700 dark:text-teal-400">
                Subtotal ₹{subtotal.toLocaleString('en-IN')}
              </span>
            </div>
          )}
          {chunk.length === 0 ? (
            <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 text-[11px] text-slate-500 dark:text-slate-400 text-center">
              Add a service or retail product below
            </div>
          ) : (
            <div className="space-y-1.5">
              {chunk.map((item) => (
                <div
                  key={item.id}
                  className="p-2 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-1.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-start gap-1.5 min-w-0 flex-1">
                      {item.itemType === 'service' ? (
                        <Scissors className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0 mt-0.5" />
                      ) : (
                        <Package className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400 shrink-0 mt-0.5" />
                      )}
                      <span className="text-[11px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
                        {item.name}
                      </span>
                    </div>
                    <button
                      type="button"
                      disabled={cartItems.length <= 1}
                      onClick={() => setCartItems((p) => p.filter((c) => c.id !== item.id))}
                      aria-label={`Remove ${item.name}`}
                      className="tahoe-touch-target relative w-7 h-7 lg:w-5 lg:h-5 flex items-center justify-center rounded text-slate-400 hover:text-rose-600 disabled:opacity-30 cursor-pointer shrink-0"
                    >
                      <Trash2 className="w-3.5 h-3.5 lg:w-3 lg:h-3" />
                    </button>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-x-2 gap-y-2">
                    <div className="flex items-center gap-1.5 min-w-0 flex-1 basis-[155px]">
                      <SalonSelect
                        value={item.staffName || ''}
                        onChange={(e) => handleChangeLineStylist(item.id, e.target.value)}
                        className="h-9 lg:h-7 px-2 rounded-lg text-base lg:text-[10.5px] font-semibold bg-white/90 dark:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 text-teal-700 dark:text-teal-300 cursor-pointer min-w-0 flex-1 max-w-full sm:max-w-[140px]"
                      >
                        {staffList.map((st) => (
                          <option key={st._id} value={st.name}>
                            {st.name}
                          </option>
                        ))}
                      </SalonSelect>
                      <span className="text-[10px] font-semibold tabular-nums text-slate-500 dark:text-slate-400 shrink-0">
                        {item.commissionRate ?? 0}% comm
                      </span>
                    </div>

                    <div className="flex items-center gap-2 shrink-0 ml-auto">
                      <div className="inline-flex items-center gap-1 lg:gap-0.5 bg-white dark:bg-[#181920]/85 border border-slate-200/80 dark:border-white/10 rounded-lg px-1 py-0.5">
                        <button
                          type="button"
                          onClick={() => handleQtyDelta(item.id, -1)}
                          aria-label="Decrease quantity"
                          className="tahoe-touch-target relative w-7 h-7 lg:w-4 lg:h-4 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                        >
                          <Minus className="w-3 h-3 lg:w-2.5 lg:h-2.5" />
                        </button>
                        <span className="text-[11px] font-bold tabular-nums min-w-[20px] text-center px-0.5">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleQtyDelta(item.id, 1)}
                          aria-label="Increase quantity"
                          className="tahoe-touch-target relative w-7 h-7 lg:w-4 lg:h-4 flex items-center justify-center text-slate-500 hover:text-slate-800 dark:hover:text-white cursor-pointer"
                        >
                          <Plus className="w-3 h-3 lg:w-2.5 lg:h-2.5" />
                        </button>
                      </div>
                      <span className="text-[11.5px] font-bold tabular-nums text-slate-900 dark:text-white min-w-[46px] text-right">
                        ₹{item.totalPrice.toLocaleString('en-IN')}
                      </span>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      ),
    }));

    return [
      {
        id: 'sch-pos-context',
        content: (
          <div className="p-2.5 rounded-xl bg-white/75 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 flex flex-wrap items-center justify-between gap-2 text-[11px]">
            <div className="min-w-0 flex-1 space-y-0.5">
              <div className="whitespace-normal break-words leading-snug">
                <SalonClientTierName name={appointment.clientName} tier={clientTier} variant="card" />
              </div>
              <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums whitespace-normal break-words">
                {appointment.clientPhone} · {appointment.chairNumber}
              </div>
            </div>
            {matchedClient && (
              <div className="flex items-center gap-1.5 shrink-0 tabular-nums">
                {(matchedClient.loyaltyPoints || 0) > 0 && (
                  <span className="text-[10px] font-semibold text-slate-600 dark:text-zinc-300">
                    {matchedClient.loyaltyPoints.toLocaleString('en-IN')} pts
                  </span>
                )}
                <span className="text-[10px] font-semibold px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/70 dark:border-teal-800/60">
                  Wallet ₹{(matchedClient.walletBalance || 0).toLocaleString('en-IN')}
                </span>
              </div>
            )}
          </div>
        ),
      },
      ...itemBlocks,
      {
        id: 'sch-pos-add-extra',
        content: (
          <div>
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
              Add Extra Service or Retail Product
            </label>
            <SalonSelect
              value=""
              onChange={(e) => {
                if (e.target.value) handleAddCatalogSelection(e.target.value);
              }}
              className="w-full h-10 lg:h-9 px-3 rounded-xl text-base lg:text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              <option value="">+ Add extra service or product to bill</option>
              {servicesCatalog.length > 0 && (
                <optgroup label="Extra Services">
                  {servicesCatalog.map((s) => (
                    <option key={`add_srv_${s._id}`} value={`srv::${s._id}`}>
                      {s.name} — ₹{s.price.toLocaleString('en-IN')}
                    </option>
                  ))}
                </optgroup>
              )}
              {retailProducts.length > 0 && (
                <optgroup label="Retail Products">
                  {retailProducts.map((p) => (
                    <option key={`add_prod_${p._id}`} value={`prod::${p._id}`}>
                      {p.name} — ₹{Number(p.sellingPrice || p.price || 0).toLocaleString('en-IN')} ({p.stockLevel} {p.unitOfMeasure || 'pcs'} left
                      {p.commissionRate ? ` · ${p.commissionRate}%` : ''})
                    </option>
                  ))}
                </optgroup>
              )}
            </SalonSelect>
          </div>
        ),
      },
      {
        id: 'sch-pos-summary',
        content: (
          <div className="p-3 rounded-xl bg-white/80 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 space-y-2 text-[11px] tabular-nums">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-1.5">
                <span className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400">Discount</span>
                <div className="inline-flex rounded-lg border border-slate-200/80 dark:border-white/10 overflow-hidden bg-white dark:bg-[#181920]">
                  {(['fixed', 'percentage'] as const).map((t) => (
                    <button
                      key={t}
                      type="button"
                      onClick={() => setDiscountType(t)}
                      className={`tahoe-touch-target relative min-h-[30px] lg:min-h-0 px-2.5 lg:px-2 py-0.5 text-[10.5px] lg:text-[10px] font-bold cursor-pointer ${
                        discountType === t
                          ? 'bg-teal-700 text-white'
                          : 'text-slate-600 dark:text-slate-400'
                      }`}
                    >
                      {t === 'fixed' ? '₹' : '%'}
                    </button>
                  ))}
                </div>
              </div>
              <input
                type="number"
                min="0"
                placeholder="0"
                value={discountValue || ''}
                onChange={(e) => setDiscountValue(Math.max(0, Number(e.target.value) || 0))}
                className="w-24 lg:w-20 h-9 lg:h-7 px-2 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/10 text-right text-base lg:text-xs font-semibold tabular-nums text-slate-900 dark:text-white"
              />
            </div>

            <div className="space-y-1 pt-1.5 border-t border-slate-200/70 dark:border-white/10">
              <div className="flex flex-wrap justify-between gap-x-2 text-slate-600 dark:text-slate-400">
                <span>Subtotal ({cartItems.reduce((a, b) => a + b.quantity, 0)} items)</span>
                <span className="font-semibold text-slate-800 dark:text-slate-200">
                  ₹{subtotal.toLocaleString('en-IN')}
                </span>
              </div>
              {discountAmount > 0 && (
                <div className="flex flex-wrap justify-between gap-x-2 text-emerald-700 dark:text-emerald-400">
                  <span>Discount</span>
                  <span>-₹{discountAmount.toLocaleString('en-IN')}</span>
                </div>
              )}
              <div className="flex flex-wrap justify-between gap-x-2 text-slate-500 dark:text-slate-400">
                <span>CGST + SGST ({taxPercentage}% eff.)</span>
                <span>₹{(cgstAmount + sgstAmount).toFixed(2)}</span>
              </div>
              <div className="flex flex-wrap justify-between gap-x-2 pt-1.5 border-t border-slate-200/80 dark:border-white/10 text-xs font-bold text-slate-900 dark:text-white">
                <span>Total Payable</span>
                <span className="text-sm text-teal-700 dark:text-teal-300">
                  ₹{grandTotal.toLocaleString('en-IN')}
                </span>
              </div>
            </div>
          </div>
        ),
      },
      {
        id: `sch-pos-method-${paymentMethod}-${showQr ? 'qr' : 'noqr'}`,
        content: (
          <div className="space-y-2">
            <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300">
              Payment Method
            </label>
            <div className="grid grid-cols-3 sm:grid-cols-5 gap-2 sm:gap-1">
              {(['upi', 'cash', 'card', 'wallet', 'split'] as const).map((m) => (
                <button
                  key={m}
                  type="button"
                  onClick={() => {
                    setPaymentMethod(m);
                    if (m === 'split') {
                      setSplitCash(Math.round(grandTotal / 2));
                      setSplitOnline(Math.max(0, Math.round((grandTotal - Math.round(grandTotal / 2)) * 100) / 100));
                    }
                  }}
                  className={`min-h-[44px] lg:min-h-0 lg:h-8 rounded-xl text-[11px] font-bold transition cursor-pointer ${
                    paymentMethod === m
                      ? 'bg-teal-700 text-white shadow-2xs dark:bg-teal-600'
                      : 'bg-white/80 dark:bg-white/[0.06] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-slate-300 hover:bg-white'
                  }`}
                >
                  {m === 'upi' ? 'UPI' : m.charAt(0).toUpperCase() + m.slice(1)}
                </button>
              ))}
            </div>

            {paymentMethod === 'upi' && dynamicUpiUri && (
              <div className="p-2.5 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-2">
                <div className="flex flex-wrap items-center justify-between gap-2 text-[11px]">
                  <span className="font-semibold text-slate-700 dark:text-slate-300 flex items-center gap-1.5 min-w-0">
                    <QrCode className="w-3.5 h-3.5 text-teal-600 shrink-0" />
                    <span className="whitespace-normal break-words">{upiVpa}</span>
                  </span>
                  <button
                    type="button"
                    onClick={() => setShowQr((v) => !v)}
                    className="tahoe-touch-target relative min-h-[32px] lg:min-h-0 px-2.5 lg:px-2 py-1 rounded-lg bg-teal-700 text-white text-[10.5px] font-semibold shrink-0 cursor-pointer"
                  >
                    {showQr ? 'Hide QR' : 'Show QR'}
                  </button>
                </div>
                {showQr && (
                  <div className="flex justify-center p-2 bg-white rounded-xl border border-slate-200">
                    <SalonQrSvg
                      value={dynamicUpiUri}
                      size={128}
                      fgColor="#0f172a"
                      bgColor="#ffffff"
                      accentColor="#0f766e"
                    />
                  </div>
                )}
              </div>
            )}

            {paymentMethod === 'split' && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                <div className="min-w-0">
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">Cash (₹)</label>
                  <input
                    type="number"
                    min="0"
                    max={grandTotal}
                    value={splitCash}
                    onChange={(e) => {
                      const v = Math.min(grandTotal, Math.max(0, Number(e.target.value) || 0));
                      setSplitCash(v);
                      setSplitOnline(Math.max(0, Math.round((grandTotal - v) * 100) / 100));
                    }}
                    className="w-full h-10 lg:h-8 px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-base lg:text-xs tabular-nums"
                  />
                </div>
                <div className="min-w-0">
                  <label className="block text-[10px] font-semibold text-slate-500 mb-1">UPI / Card (₹)</label>
                  <input
                    type="number"
                    min="0"
                    max={grandTotal}
                    value={splitOnline}
                    onChange={(e) => {
                      const v = Math.min(grandTotal, Math.max(0, Number(e.target.value) || 0));
                      setSplitOnline(v);
                      setSplitCash(Math.max(0, Math.round((grandTotal - v) * 100) / 100));
                    }}
                    className="w-full h-10 lg:h-8 px-2.5 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-base lg:text-xs tabular-nums"
                  />
                </div>
              </div>
            )}
          </div>
        ),
      },
    ];
  }, [
    appointment.chairNumber,
    appointment.clientName,
    appointment.clientPhone,
    cartItems,
    cgstAmount,
    clientTier,
    discountAmount,
    discountType,
    discountValue,
    dynamicUpiUri,
    grandTotal,
    taxPercentage,
    handleAddCatalogSelection,
    handleChangeLineStylist,
    handleQtyDelta,
    matchedClient,
    paymentMethod,
    retailProducts,
    upiVpa,
    servicesCatalog,
    sgstAmount,
    showQr,
    splitCash,
    splitOnline,
    staffList,
    subtotal,
  ]);

  const hasFollowUp = ['schedule_followup', 'followup_and_review', 'complete_all_three'].includes(
    completionAction
  );
  const hasReview = ['review_and_thank_you', 'followup_and_review', 'complete_all_three'].includes(
    completionAction
  );

  const reviewFormBlocks = useMemo<SalonPagedFormBlock[]>(() => {
    const blocks: SalonPagedFormBlock[] = [];

    if (generatedInvoice) {
      const lineItems = generatedInvoice.lineItems || [];
      if (lineItems.length <= 3) {
        blocks.push({
          id: `sch-rev-receipt-${generatedInvoice._id}-${generatedInvoice.whatsappReceiptSent ? 'sent' : 'unsent'}`,
          content: (
            <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-emerald-200/85 dark:border-emerald-800/60 space-y-2 tabular-nums text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 min-w-0">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="break-words">Receipt · {generatedInvoice.invoiceId}</span>
                </span>
                <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/70 shrink-0">
                  {generatedInvoice.paymentMethod}
                </span>
              </div>

              <div className="space-y-1 text-[11px] border-t border-dashed border-slate-200 dark:border-white/10 pt-1.5">
                {lineItems.map((li, idx) => (
                  <div key={idx} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300 whitespace-normal break-words min-w-0">
                      {li.quantity}x {li.name}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white shrink-0">
                      ₹{Number(li.totalPrice || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>

              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 dark:border-white/10 font-bold text-slate-900 dark:text-white">
                <span>Grand Total (incl. {Number(generatedInvoice.taxPercentage ?? taxPercentage)}% GST)</span>
                <span className="text-teal-700 dark:text-teal-300">
                  ₹{Number(generatedInvoice.totalAmount || 0).toLocaleString('en-IN')}
                </span>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={handleSendReceiptWhatsApp}
                  disabled={isSendingReceiptWa}
                  className={`min-h-[44px] lg:min-h-0 lg:h-7 px-2 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition ${
                    generatedInvoice.whatsappReceiptSent
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  <Send className="w-3 h-3" />
                  <span>{generatedInvoice.whatsappReceiptSent ? 'Bill Sent' : 'WhatsApp Bill'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintReceipt(generatedInvoice)}
                  className="min-h-[44px] lg:min-h-0 lg:h-7 px-2 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer hover:bg-slate-50"
                >
                  <Printer className="w-3 h-3" />
                  <span>Print</span>
                </button>
              </div>
            </div>
          ),
        });
      } else {
        blocks.push({
          id: `sch-rev-receipt-summary-${generatedInvoice._id}-${generatedInvoice.whatsappReceiptSent ? 'sent' : 'unsent'}`,
          content: (
            <div className="p-3 rounded-xl bg-white/85 dark:bg-white/[0.06] border border-emerald-200/85 dark:border-emerald-800/60 space-y-2 tabular-nums text-xs">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <span className="font-bold text-emerald-800 dark:text-emerald-300 flex items-center gap-1.5 min-w-0">
                  <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                  <span className="break-words">Receipt · {generatedInvoice.invoiceId}</span>
                </span>
                <span className="text-[10px] font-semibold uppercase px-1.5 py-0.5 rounded bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/70 dark:border-emerald-800/70 shrink-0">
                  {generatedInvoice.paymentMethod}
                </span>
              </div>
              <div className="flex flex-wrap items-center justify-between gap-2 pt-1.5 border-t border-slate-200/80 dark:border-white/10 font-bold text-slate-900 dark:text-white">
                <span>Grand Total ({lineItems.length} items · {Number(generatedInvoice.taxPercentage ?? taxPercentage)}% GST)</span>
                <span className="text-teal-700 dark:text-teal-300">
                  ₹{Number(generatedInvoice.totalAmount || 0).toLocaleString('en-IN')}
                </span>
              </div>
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5 pt-1">
                <button
                  type="button"
                  onClick={handleSendReceiptWhatsApp}
                  disabled={isSendingReceiptWa}
                  className={`min-h-[44px] lg:min-h-0 lg:h-7 px-2 rounded-lg text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer transition ${
                    generatedInvoice.whatsappReceiptSent
                      ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300'
                      : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                  }`}
                >
                  <Send className="w-3 h-3" />
                  <span>{generatedInvoice.whatsappReceiptSent ? 'Bill Sent' : 'WhatsApp Bill'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handlePrintReceipt(generatedInvoice)}
                  className="min-h-[44px] lg:min-h-0 lg:h-7 px-2 rounded-lg bg-white dark:bg-white/[0.08] border border-slate-200/85 dark:border-white/10 text-slate-700 dark:text-slate-200 text-[10.5px] font-semibold flex items-center justify-center gap-1 cursor-pointer hover:bg-slate-50"
                >
                  <Printer className="w-3 h-3" />
                  <span>Print</span>
                </button>
              </div>
            </div>
          ),
        });
        for (let i = 0; i < lineItems.length; i += 3) {
          const chunk = lineItems.slice(i, i + 3);
          const chunkIdx = i / 3;
          blocks.push({
            id: `sch-rev-receipt-lines-${chunkIdx}-n${chunk.length}`,
            content: (
              <div className="p-2.5 rounded-xl bg-white/80 dark:bg-white/[0.05] border border-slate-200/85 dark:border-white/10 space-y-1 text-[11px] tabular-nums">
                {chunkIdx === 0 && (
                  <div className="text-[10.5px] font-semibold text-slate-500 dark:text-slate-400 pb-0.5">
                    Billed Line Items ({lineItems.length})
                  </div>
                )}
                {chunk.map((li, idx) => (
                  <div key={idx} className="flex flex-wrap items-center justify-between gap-2">
                    <span className="text-slate-700 dark:text-slate-300 whitespace-normal break-words min-w-0">
                      {li.quantity}x {li.name}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white shrink-0">
                      ₹{Number(li.totalPrice || 0).toLocaleString('en-IN')}
                    </span>
                  </div>
                ))}
              </div>
            ),
          });
        }
      }
    }

    blocks.push({
      id: 'sch-rev-dispatch',
      content: (
        <div className="space-y-1.5">
          <label className="text-[11px] font-bold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
            <Star className="w-3.5 h-3.5 text-amber-500 shrink-0" />
            <span>Thank You &amp; Review Dispatch *</span>
          </label>
          <SalonSelect
            required
            aria-label="Thank You & Review Dispatch"
            value={completionAction}
            onChange={(e) => {
              const nextAct = e.target.value as CompletionActionChoice;
              setCompletionAction(nextAct);
              setCustomMessage(
                buildPostVisitMessage({
                  appt: appointment,
                  salonName,
                  action: nextAct,
                  followUpDate,
                  followUpTime,
                  followUpService,
                  reviewUrl: reviewUrlDraft,
                  invoice: generatedInvoice,
                })
              );
            }}
            className="w-full h-10 lg:h-9 px-2.5 rounded-xl text-base lg:text-xs bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white font-semibold cursor-pointer"
          >
            <option value="review_and_thank_you">Send Thank You &amp; Google Review Link</option>
            <option value="thank_you_only">Send Thank You Message Only</option>
            <option value="followup_and_review">Schedule Follow-Up &amp; Review Link</option>
            <option value="schedule_followup">Schedule Follow-Up Only</option>
            <option value="complete_all_three">Thank You, Review Link &amp; Follow-Up</option>
            <option value="complete_only">No Message (Complete Only)</option>
          </SalonSelect>
        </div>
      ),
    });

    if (hasFollowUp) {
      blocks.push({
        id: `sch-rev-followup-${completionAction}`,
        content: (
          <div className="p-2.5 rounded-xl bg-teal-500/8 dark:bg-teal-500/10 border border-teal-200/60 dark:border-teal-800/40 space-y-2">
            <div className="grid grid-cols-3 gap-1 p-0.5 rounded-lg bg-slate-100 dark:bg-white/[0.06]">
              {(['2w', '1m', '3m'] as const).map((preset) => (
                <button
                  key={preset}
                  type="button"
                  onClick={() => {
                    setFollowUpPreset(preset);
                    const d = getFollowUpPresetDate(preset);
                    setFollowUpDate(d);
                    setCustomMessage(
                      buildPostVisitMessage({
                        appt: appointment,
                        salonName,
                        action: completionAction,
                        followUpDate: d,
                        followUpTime,
                        followUpService,
                        reviewUrl: reviewUrlDraft,
                        invoice: generatedInvoice,
                      })
                    );
                  }}
                  className={`min-h-[36px] lg:min-h-0 py-1.5 lg:py-1 rounded-md text-[10.5px] font-semibold cursor-pointer ${
                    followUpPreset === preset
                      ? 'bg-white dark:bg-[#22242c] text-slate-900 dark:text-white shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {preset === '2w' ? '2 Weeks' : preset === '1m' ? '1 Month' : '3 Months'}
                </button>
              ))}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-1.5">
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Follow-Up Date *
                </label>
                <SalonDatePicker
                  required
                  aria-label="Follow-Up Date"
                  min={minBookingDate}
                  disableClosedDates
                  value={followUpDate}
                  onValueChange={(val) => {
                    if (!val) return;
                    setFollowUpPreset('custom');
                    setFollowUpDate(val);
                    setCustomMessage(
                      buildPostVisitMessage({
                        appt: appointment,
                        salonName,
                        action: completionAction,
                        followUpDate: val,
                        followUpTime,
                        followUpService,
                        reviewUrl: reviewUrlDraft,
                        invoice: generatedInvoice,
                      })
                    );
                  }}
                  getDateStatus={getDateStatus}
                  className="w-full h-10 lg:h-8 px-2 rounded-lg text-base lg:text-[11px] bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10"
                />
              </div>
              <div>
                <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                  Time *
                </label>
                <SalonTimePicker
                  required
                  aria-label="Follow-Up Time"
                  step={300}
                  value={followUpTime}
                  onValueChange={(val) => {
                    setFollowUpTime(val);
                    setCustomMessage(
                      buildPostVisitMessage({
                        appt: appointment,
                        salonName,
                        action: completionAction,
                        followUpDate,
                        followUpTime: val,
                        followUpService,
                        reviewUrl: reviewUrlDraft,
                        invoice: generatedInvoice,
                      })
                    );
                  }}
                  align="right"
                  className="w-full h-10 lg:h-8 px-2 rounded-lg text-base lg:text-[11px] bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10"
                />
              </div>
            </div>
            <div>
              <label className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1">
                Follow-Up Service *
              </label>
              <input
                type="text"
                required
                aria-label="Follow-Up Service"
                value={followUpService}
                onChange={(e) => {
                  const v = e.target.value;
                  setFollowUpService(v);
                  setCustomMessage(
                    buildPostVisitMessage({
                      appt: appointment,
                      salonName,
                      action: completionAction,
                      followUpDate,
                      followUpTime,
                      followUpService: v,
                      reviewUrl: reviewUrlDraft,
                      invoice: generatedInvoice,
                    })
                  );
                }}
                placeholder="Follow-up service"
                className="w-full h-10 lg:h-8 px-2.5 rounded-lg text-base lg:text-[11px] bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white"
              />
            </div>
          </div>
        ),
      });
    }

    if (hasReview) {
      blocks.push({
        id: `sch-rev-url-${completionAction}`,
        content: (
          <div className="space-y-1">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <label
                htmlFor="sch-rev-url-input"
                className="text-[10.5px] font-semibold text-slate-600 dark:text-slate-400"
              >
                Google Review Link
              </label>
              <button
                type="button"
                disabled={isSavingReviewUrl || !reviewUrlDraft.trim()}
                onClick={handleSaveDefaultReviewUrl}
                className="tahoe-touch-target relative min-h-[28px] lg:min-h-0 inline-flex items-center text-[10.5px] font-semibold text-teal-700 dark:text-teal-400 hover:underline disabled:opacity-45 cursor-pointer"
              >
                {isSavingReviewUrl ? 'Saving' : 'Save default'}
              </button>
            </div>
            <input
              id="sch-rev-url-input"
              type="url"
              placeholder="https://g.page/r/your-salon/review"
              value={reviewUrlDraft}
              onChange={(e) => {
                const nextUrl = e.target.value;
                setReviewUrlDraft(nextUrl);
                setCustomMessage(
                  buildPostVisitMessage({
                    appt: appointment,
                    salonName,
                    action: completionAction,
                    followUpDate,
                    followUpTime,
                    followUpService,
                    reviewUrl: nextUrl,
                    invoice: generatedInvoice,
                  })
                );
              }}
              className="w-full h-10 lg:h-8 px-2.5 rounded-xl text-base lg:text-[11px] bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white"
            />
          </div>
        ),
      });
    }

    if (completionAction !== 'complete_only') {
      blocks.push({
        id: `sch-rev-note-${completionAction}`,
        content: (
          <div>
            <label
              htmlFor="sch-rev-message-input"
              className="block text-[10.5px] font-semibold text-slate-600 dark:text-slate-400 mb-1"
            >
              Thank You &amp; Review Message *
            </label>
            <textarea
              id="sch-rev-message-input"
              required
              rows={3}
              value={customMessage}
              onChange={(e) => setCustomMessage(e.target.value)}
              className="w-full p-2.5 rounded-xl text-base lg:text-[11px] bg-white/85 dark:bg-white/[0.06] border border-slate-200/85 dark:border-white/10 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-slate-400 resize-none"
            />
          </div>
        ),
      });
    }

    return blocks;
  }, [
    appointment,
    completionAction,
    customMessage,
    followUpDate,
    followUpPreset,
    followUpService,
    followUpTime,
    generatedInvoice,
    getDateStatus,
    handlePrintReceipt,
    handleSaveDefaultReviewUrl,
    handleSendReceiptWhatsApp,
    hasFollowUp,
    taxPercentage,
    hasReview,
    isSavingReviewUrl,
    isSendingReceiptWa,
    minBookingDate,
    reviewUrlDraft,
    salonName,
  ]);

  if (phase === 'pos') {
    return (
      <div className="flex flex-col flex-1 min-h-0 max-h-full overflow-hidden">
        {/* Borderless Slate Header */}
        <div className="px-4 pt-3.5 pb-1.5 flex items-start justify-between gap-2 shrink-0">
          <div className="min-w-0">
            <h3 className="text-[14px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
              Complete &amp; Checkout
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 whitespace-normal break-words leading-snug flex flex-wrap items-center gap-1 mt-0.5">
              <SalonClientTierName name={appointment.clientName} tier={clientTier} variant="compact" />
              <span>· {appointment.stylistName}</span>
            </p>
          </div>
          <div className="flex items-center gap-1.5 shrink-0">
            <button
              type="button"
              onClick={() => enterReviewPhase(null)}
              className="tahoe-touch-target relative h-8 lg:h-7 px-2.5 lg:px-2 rounded-lg text-[10.5px] font-semibold text-slate-600 dark:text-slate-300 hover:bg-white/80 dark:hover:bg-white/[0.08] border border-slate-200/80 dark:border-white/10 transition cursor-pointer"
            >
              Skip Billing
            </button>
            <button
              type="button"
              onClick={onClose}
              aria-label="Close checkout"
              className="tahoe-touch-target relative w-9 h-9 lg:w-7 lg:h-7 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <SalonPagedForm
          resetKey={`sch-pos-${appointment._id}`}
          blocks={posFormBlocks}
          onSubmit={handleCompletePayment}
          onCancel={onClose}
          submitLabel={`Pay ₹${grandTotal.toLocaleString('en-IN')} & Continue`}
          submittingLabel="Processing"
          isSubmitting={isPaying}
          submitIcon={<CheckCircle2 className="w-3.5 h-3.5" />}
          topBanner={
            posError ? (
              <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 font-medium">
                {posError}
              </div>
            ) : undefined
          }
          footerClassName="!bg-transparent !border-t-0"
        />
      </div>
    );
  }

  // =========================================================================
  // PHASE 2 — Receipt + Review & Thank You (Zero-Scroll SalonPagedForm)
  // =========================================================================
  return (
    <div className="flex flex-col flex-1 min-h-0 max-h-full overflow-hidden">
      {/* Borderless Slate Header */}
      <div className="px-4 pt-3.5 pb-1.5 flex items-start justify-between gap-2 shrink-0">
        <div className="min-w-0">
          <h3 className="text-[14px] font-bold text-slate-900 dark:text-white whitespace-normal break-words leading-snug">
            Receipt &amp; Review
          </h3>
          <p className="text-[11px] text-teal-700 dark:text-teal-400 whitespace-normal break-words leading-snug flex flex-wrap items-center gap-1 mt-0.5">
            <SalonClientTierName name={appointment.clientName} tier={clientTier} variant="compact" />
            <span>· {generatedInvoice ? `Paid (${generatedInvoice.invoiceId})` : 'Ready to Complete'}</span>
          </p>
        </div>
        <button
          type="button"
          onClick={onClose}
          aria-label="Close completion screen"
          className="tahoe-touch-target relative w-9 h-9 lg:w-7 lg:h-7 flex items-center justify-center rounded-xl text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 hover:bg-white/70 dark:hover:bg-white/[0.08] transition shrink-0 cursor-pointer"
        >
          <X className="w-4 h-4" />
        </button>
      </div>

      <SalonPagedForm
        resetKey={`sch-rev-${appointment._id}-${generatedInvoice?._id || 'skip'}`}
        blocks={reviewFormBlocks}
        onSubmit={handleFinalizeSubmit}
        onCancel={onClose}
        cancelLabel={generatedInvoice ? 'Done' : 'Cancel'}
        submitLabel={completionAction === 'complete_only' ? 'Finish Visit' : 'Send & Finish'}
        submittingLabel="Sending"
        isSubmitting={isFinalizing}
        submitIcon={<Send className="w-3.5 h-3.5" />}
        topBanner={
          reviewError ? (
            <div className="px-3 py-2 rounded-xl bg-white/85 dark:bg-white/[0.07] border border-amber-300/70 dark:border-amber-500/30 text-xs text-amber-900 dark:text-amber-200 font-medium">
              {reviewError}
            </div>
          ) : undefined
        }
        footerClassName="!bg-transparent !border-t-0"
      />
    </div>
  );
};
