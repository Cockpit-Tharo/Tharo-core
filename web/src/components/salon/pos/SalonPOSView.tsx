'use client';

import React, { useState, useEffect, useMemo } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import {
  CreditCard,
  Plus,
  Minus,
  Trash2,
  Search,
  CheckCircle2,
  Scissors,
  Package,
  User,
  Phone,
  Sparkles,
  QrCode,
  DollarSign,
  Printer,
  Share2,
  FileText,
  X,
  RefreshCw,
  ShoppingBag,
  Percent,
  Tag,
  ShieldCheck,
  Send,
  AlertCircle,
  ArrowRight
} from 'lucide-react';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';
import { Tenant } from '@/types';
import { apiClient } from '@/lib/api';
import {
  SalonService,
  SalonProduct,
  SalonCartItem,
  SalonClient,
  SalonStaff,
  SalonInvoice
} from '@/types/salon';

interface SalonPOSViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: () => void;
  onBack?: () => void;
}

type CatalogTab = 'all' | 'services' | 'products';

const COUPON_CODES: Record<string, number> = {
  WELCOME10: 10,
  VIP20: 20,
  FESTIVE15: 15,
  THARO500: 500
};

export const SalonPOSView: React.FC<SalonPOSViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToChats,
  onBack
}) => {
  // State
  const [catalogTab, setCatalogTab] = useState<CatalogTab>('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [services, setServices] = useState<SalonService[]>([]);
  const [products, setProducts] = useState<SalonProduct[]>([]);
  const [clients, setClients] = useState<SalonClient[]>([]);
  const [staffList, setStaffList] = useState<SalonStaff[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Cart State
  const [cartItems, setCartItems] = useState<SalonCartItem[]>([]);
  const [selectedClient, setSelectedClient] = useState<SalonClient | null>(null);
  const [isWalkIn, setIsWalkIn] = useState(true);
  const [walkInName, setWalkInName] = useState('Walk-In Client');
  const [walkInPhone, setWalkInPhone] = useState('+91 98000 00000');

  // Pricing & Discounts
  const [couponInput, setCouponInput] = useState('');
  const [appliedCoupon, setAppliedCoupon] = useState<string | null>(null);
  const [customDiscountType, setCustomDiscountType] = useState<'percentage' | 'fixed'>('fixed');
  const [customDiscountValue, setCustomDiscountValue] = useState<number>(0);

  // Payment Method
  const [paymentMethod, setPaymentMethod] = useState<'upi' | 'cash' | 'card' | 'wallet' | 'split'>('upi');
  const [splitCashAmount, setSplitCashAmount] = useState<number>(0);
  const [splitOnlineAmount, setSplitOnlineAmount] = useState<number>(0);

  // UI Flow & Modals
  const [mobilePosTab, setMobilePosTab] = useState<'catalog' | 'cart'>('catalog');
  const [isCheckingOut, setIsCheckingOut] = useState(false);
  const [completedInvoice, setCompletedInvoice] = useState<SalonInvoice | null>(null);
  const [isReceiptModalOpen, setIsReceiptModalOpen] = useState(false);
  const [isUPIModalOpen, setIsUPIModalOpen] = useState(false);
  const [actionSuccessMsg, setActionSuccessMsg] = useState<string | null>(null);

  const showNotification = (msg: string) => {
    setActionSuccessMsg(msg);
    setTimeout(() => setActionSuccessMsg(null), 3500);
  };

  // Fetch Services, Products, Clients, and Staff
  const loadPOSData = async () => {
    setIsLoading(true);
    try {
      const [srvData, prodData, cliData, stData] = await Promise.all([
        apiClient<{ success: boolean; services: SalonService[] }>('/api/salon/services').catch(() => null),
        apiClient<{ success: boolean; products: SalonProduct[] }>('/api/salon/products').catch(() => null),
        apiClient<{ success: boolean; clients: SalonClient[] }>('/api/salon/clients').catch(() => null),
        apiClient<{ success: boolean; staff: SalonStaff[] }>('/api/salon/staff').catch(() => null)
      ]);

      if (srvData && srvData.services && srvData.services.length > 0) {
        setServices(srvData.services);
      }
      if (prodData && prodData.products && prodData.products.length > 0) {
        setProducts(prodData.products);
        try {
          const preselectId = sessionStorage.getItem('tharo_salon_pos_preselect_product');
          if (preselectId) {
            sessionStorage.removeItem('tharo_salon_pos_preselect_product');
            const targetProd = prodData.products.find(p => p._id === preselectId);
            if (targetProd && targetProd.stockLevel > 0) {
              setCatalogTab('products');
              handleAddToCart(targetProd, 'product', stData?.staff || staffList);
              showNotification(`Loaded "${targetProd.name}" into POS Cart`);
            }
          }
        } catch {}
      }
      if (cliData && cliData.clients && cliData.clients.length > 0) {
        setClients(cliData.clients);
      }
      if (stData && stData.staff && stData.staff.length > 0) {
        setStaffList(stData.staff);
      }
    } catch (err) {
      console.error('Failed to load POS data:', err);
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    loadPOSData();
    const handleInventorySync = () => {
      apiClient<{ success: boolean; products: SalonProduct[] }>('/api/salon/products')
        .then(d => d?.success && d.products && setProducts(d.products))
        .catch(() => {});
    };
    window.addEventListener('salon-inventory-updated', handleInventorySync);
    return () => window.removeEventListener('salon-inventory-updated', handleInventorySync);
  }, []);

  // Filter Catalog Items
  const filteredServices = useMemo(() => {
    if (catalogTab === 'products') return [];
    return services.filter(
      s =>
        s.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
        s.category.toLowerCase().includes(searchQuery.toLowerCase())
    );
  }, [services, catalogTab, searchQuery]);

  const filteredProducts = useMemo(() => {
    if (catalogTab === 'services') return [];
    return products.filter(
      p =>
        p.category === 'Retail' &&
        (p.name.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.category.toLowerCase().includes(searchQuery.toLowerCase()) ||
          p.sku.toLowerCase().includes(searchQuery.toLowerCase()) ||
          (p.brand && p.brand.toLowerCase().includes(searchQuery.toLowerCase())))
    );
  }, [products, catalogTab, searchQuery]);

  // Cart Operations
  const handleAddToCart = (
    item: SalonService | SalonProduct,
    itemType: 'service' | 'product',
    staffOverride?: SalonStaff[]
  ) => {
    if (itemType === 'product') {
      const prod = item as SalonProduct;
      if (prod.stockLevel <= 0) {
        showNotification(`"${prod.name}" is out of stock. Restock in Inventory first.`);
        return;
      }
      const existing = cartItems.find(ci => ci.itemId === prod._id && ci.itemType === 'product');
      if (existing && existing.quantity >= prod.stockLevel) {
        showNotification(`Only ${prod.stockLevel} unit(s) of "${prod.name}" available in stock.`);
        return;
      }
    }

    const activeStaff = staffOverride || staffList;
    setCartItems(prev => {
      const existingIdx = prev.findIndex(ci => ci.itemId === item._id && ci.itemType === itemType);
      if (existingIdx >= 0) {
        const copy = [...prev];
        copy[existingIdx].quantity += 1;
        copy[existingIdx].totalPrice = copy[existingIdx].quantity * copy[existingIdx].unitPrice;
        return copy;
      }

      // Default stylist attribution: pick first available stylist
      const defaultStylist = activeStaff[0]?.name || 'Rahul M.';
      const defaultStylistId = activeStaff[0]?._id;

      const newItem: SalonCartItem = {
        id: `cart_${Date.now()}_${Math.random().toString(36).substring(2, 6)}`,
        itemId: item._id,
        itemType,
        name: item.name,
        category: item.category,
        quantity: 1,
        unitPrice: item.price,
        totalPrice: item.price,
        staffId: defaultStylistId,
        staffName: defaultStylist,
        commissionRate: item.commissionRate || 15
      };

      return [...prev, newItem];
    });
  };

  const handleUpdateQty = (cartId: string, delta: number) => {
    const currentItem = cartItems.find(ci => ci.id === cartId);
    if (currentItem && delta > 0 && currentItem.itemType === 'product') {
      const prod = products.find(p => p._id === currentItem.itemId);
      if (prod && currentItem.quantity + delta > prod.stockLevel) {
        showNotification(`Only ${prod.stockLevel} unit(s) of "${prod.name}" available in stock.`);
        return;
      }
    }
    setCartItems(prev => {
      return prev
        .map(ci => {
          if (ci.id === cartId) {
            const newQty = ci.quantity + delta;
            if (newQty <= 0) return null;
            return {
              ...ci,
              quantity: newQty,
              totalPrice: newQty * ci.unitPrice
            };
          }
          return ci;
        })
        .filter(Boolean) as SalonCartItem[];
    });
  };

  const handleRemoveFromCart = (cartId: string) => {
    setCartItems(prev => prev.filter(ci => ci.id !== cartId));
  };

  const handleUpdateStaff = (cartId: string, staffName: string) => {
    const st = staffList.find(s => s.name === staffName);
    setCartItems(prev =>
      prev.map(ci => {
        if (ci.id === cartId) {
          return {
            ...ci,
            staffName,
            staffId: st?._id
          };
        }
        return ci;
      })
    );
  };

  // Bill Calculations
  const totalCartQuantity = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + item.quantity, 0);
  }, [cartItems]);

  const subtotal = useMemo(() => {
    return cartItems.reduce((acc, item) => acc + item.totalPrice, 0);
  }, [cartItems]);

  const discountAmount = useMemo(() => {
    let disc = 0;
    if (appliedCoupon && COUPON_CODES[appliedCoupon]) {
      const val = COUPON_CODES[appliedCoupon];
      if (val <= 100) {
        disc = (subtotal * val) / 100;
      } else {
        disc = val;
      }
    } else if (customDiscountValue > 0) {
      if (customDiscountType === 'percentage') {
        disc = (subtotal * customDiscountValue) / 100;
      } else {
        disc = customDiscountValue;
      }
    }
    return Math.min(disc, subtotal);
  }, [subtotal, appliedCoupon, customDiscountType, customDiscountValue]);

  const taxableAmount = Math.max(0, subtotal - discountAmount);
  const taxPercentage = 18;
  const cgstAmount = Math.round((taxableAmount * 0.09) * 100) / 100;
  const sgstAmount = Math.round((taxableAmount * 0.09) * 100) / 100;
  const totalAmount = Math.round((taxableAmount + cgstAmount + sgstAmount) * 100) / 100;

  // Apply Coupon
  const handleApplyCoupon = (e: React.FormEvent) => {
    e.preventDefault();
    const code = couponInput.trim().toUpperCase();
    if (COUPON_CODES[code]) {
      setAppliedCoupon(code);
      showNotification(`Coupon ${code} applied successfully!`);
      setCouponInput('');
    } else {
      showNotification(`Invalid promo code: ${code}`);
    }
  };

  // Complete Sale
  const handleCompleteSale = async () => {
    if (cartItems.length === 0) return;

    const clientName = isWalkIn ? walkInName : selectedClient?.name || 'Walk-In Client';
    const clientPhone = isWalkIn ? walkInPhone : selectedClient?.phone || '+91 98000 00000';
    const clientEmail = !isWalkIn ? selectedClient?.email : undefined;

    setIsCheckingOut(true);
    try {
      const payload = {
        clientId: !isWalkIn ? selectedClient?._id : undefined,
        clientName,
        clientPhone,
        clientEmail,
        lineItems: cartItems,
        subtotal,
        discountType: appliedCoupon ? 'percentage' : customDiscountType,
        discountValue: appliedCoupon ? COUPON_CODES[appliedCoupon] : customDiscountValue,
        discountAmount,
        couponCode: appliedCoupon || undefined,
        taxPercentage,
        cgstAmount,
        sgstAmount,
        totalAmount,
        paymentMethod,
        splitDetails:
          paymentMethod === 'split'
            ? { cash: splitCashAmount, upi: splitOnlineAmount }
            : undefined,
        notes: `POS Checkout completed via ${paymentMethod.toUpperCase()}`
      };

      const data = await apiClient<{ success: boolean; invoice: SalonInvoice }>('/api/salon/invoices', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      if (data.success && data.invoice) {
        setCompletedInvoice(data.invoice);
        setIsUPIModalOpen(false);
        setIsReceiptModalOpen(true);
        // Clear cart
        setCartItems([]);
        setAppliedCoupon(null);
        setCustomDiscountValue(0);
        showNotification(`Bill #${data.invoice.invoiceId} generated successfully!`);
        // Refresh products & broadcast inventory sync so Inventory tab reflects deductions
        apiClient<{ success: boolean; products: SalonProduct[] }>('/api/salon/products')
          .then(d => d.success && setProducts(d.products))
          .catch(() => {});
        if (payload.lineItems.some((li: any) => li.itemType === 'product')) {
          window.dispatchEvent(new CustomEvent('salon-inventory-updated'));
        }
      }
    } catch (err) {
      console.error('POS Checkout error:', err);
    } finally {
      setIsCheckingOut(false);
    }
  };

  // Send WhatsApp Receipt
  const handleSendWhatsAppReceipt = async () => {
    if (!completedInvoice) return;
    try {
      const data = await apiClient<{ success: boolean }>(`/api/salon/invoices/${completedInvoice._id}/send-whatsapp`, {
        method: 'POST'
      });
      if (data.success) {
        setCompletedInvoice(prev => (prev ? { ...prev, whatsappReceiptSent: true } : null));
        showNotification(`WhatsApp receipt sent to ${completedInvoice.clientPhone}!`);
      }
    } catch (err) {
      console.error('WhatsApp send error:', err);
    }
  };

  const isPosInspectorOpen = (isReceiptModalOpen && Boolean(completedInvoice)) || isUPIModalOpen;
  const posPanelKey =
    isReceiptModalOpen && completedInvoice
      ? `pos-receipt-${completedInvoice._id}`
      : isUPIModalOpen
      ? 'pos-upi'
      : null;

  const handleClosePosInspector = () => {
    setIsReceiptModalOpen(false);
    setIsUPIModalOpen(false);
  };

  return (
    <div className="flex items-start min-w-0">
      <div className="flex-1 min-w-0 space-y-4">
      {/* Toast Notification */}
      {actionSuccessMsg && (
        <div className="fixed top-5 right-5 z-50 bg-emerald-600 text-white px-4 py-2.5 rounded-xl text-xs font-semibold shadow-lg flex items-center gap-2 animate-in fade-in slide-in-from-top-2">
          <CheckCircle2 className="w-4 h-4" />
          <span>{actionSuccessMsg}</span>
        </div>
      )}

      {/* POS Top Header */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white">
            Point of Sale (POS) Cashier
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Quick cashier checkout, treatment bundling, retail product stock deduction & GST billing.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={loadPOSData}
            title="Refresh catalog"
            className="p-2 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 transition cursor-pointer shadow-2xs"
          >
            <RefreshCw className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Mobile Tab Switcher (Catalog vs Cart) */}
      <div className="lg:hidden flex items-center p-1 rounded-2xl bg-slate-100 dark:bg-slate-800 border border-slate-200/80 dark:border-slate-700 shadow-2xs">
        <button
          type="button"
          onClick={() => setMobilePosTab('catalog')}
          className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer ${
            mobilePosTab === 'catalog'
              ? 'bg-white dark:bg-[#0f172a] text-slate-900 dark:text-white shadow-2xs'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <Scissors className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
          <span>Catalog ({services.length + products.length})</span>
        </button>

        <button
          type="button"
          onClick={() => setMobilePosTab('cart')}
          className={`flex-1 py-2 px-3 rounded-xl font-bold text-xs transition flex items-center justify-center gap-1.5 cursor-pointer relative ${
            mobilePosTab === 'cart'
              ? 'bg-teal-600 text-white shadow-2xs'
              : 'text-slate-500 hover:text-slate-900 dark:hover:text-white'
          }`}
        >
          <ShoppingBag className="w-3.5 h-3.5" />
          <span>Cart ({totalCartQuantity})</span>
          {totalCartQuantity > 0 && (
            <span className="font-mono text-[11px] opacity-90">• ₹{totalAmount.toLocaleString('en-IN')}</span>
          )}
        </button>
      </div>

      {/* 2-Panel POS Layout: Left 62% Catalog, Right 38% Cart / Billing */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* ── LEFT PANEL: CATALOG SELECTOR (7 Cols) ────────────────────────────────── */}
        <div className={`${mobilePosTab === 'catalog' ? 'block' : 'hidden'} lg:block lg:col-span-7 space-y-3.5`}>
          {/* Search & Category Filter Bar */}
          <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-2.5">
            <div className="relative">
              <Search className="w-3.5 h-3.5 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                placeholder="Search treatments, styling, facials or retail products..."
                value={searchQuery}
                onChange={e => setSearchQuery(e.target.value)}
                className="w-full pl-8 pr-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200/80 dark:border-slate-800 focus:outline-none focus:ring-1 focus:ring-teal-500 text-slate-900 dark:text-white"
              />
            </div>

            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              <button
                type="button"
                onClick={() => setCatalogTab('all')}
                className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                  catalogTab === 'all'
                    ? 'bg-teal-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/60'
                }`}
              >
                All Items ({services.length + products.length})
              </button>
              <button
                type="button"
                onClick={() => setCatalogTab('services')}
                className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                  catalogTab === 'services'
                    ? 'bg-teal-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/60'
                }`}
              >
                <Scissors className="w-3 h-3" />
                <span>Services ({services.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setCatalogTab('products')}
                className={`px-3 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer flex items-center gap-1.5 ${
                  catalogTab === 'products'
                    ? 'bg-teal-600 text-white shadow-2xs'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-200/60'
                }`}
              >
                <Package className="w-3 h-3" />
                <span>Retail Products ({products.length})</span>
              </button>
            </div>
          </div>

          {/* Catalog Grid */}
          {isLoading ? (
            <div className="p-12 text-center text-xs text-slate-400">Loading salon catalog...</div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 xl:grid-cols-3 gap-3">
              {/* Render Services */}
              {filteredServices.map(srv => {
                const inCart = cartItems.find(ci => ci.itemId === srv._id && ci.itemType === 'service');
                return (
                  <div
                    key={`srv_${srv._id}`}
                    onClick={() => handleAddToCart(srv, 'service')}
                    className="p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs hover:border-teal-500/40 hover:shadow-sm transition cursor-pointer flex flex-col justify-between space-y-2.5 relative group"
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-1.5">
                        <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60 truncate max-w-[130px]">
                          {srv.category}
                        </span>
                        <span className="text-[10px] text-slate-400 font-medium">
                          {srv.durationMinutes}m
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                        {srv.name}
                      </h4>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                      <span className="text-xs font-bold font-mono text-slate-900 dark:text-white">
                        ₹{srv.price.toLocaleString('en-IN')}
                      </span>

                      {inCart ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-teal-600 text-white">
                          {inCart.quantity} in cart
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-teal-600 dark:text-teal-400 group-hover:underline">
                          + Add
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}

              {/* Render Products */}
              {filteredProducts.map(prod => {
                const inCart = cartItems.find(ci => ci.itemId === prod._id && ci.itemType === 'product');
                const isOutOfStock = prod.stockLevel <= 0;
                return (
                  <div
                    key={`prod_${prod._id}`}
                    onClick={() => handleAddToCart(prod, 'product')}
                    className={`p-3.5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs transition flex flex-col justify-between space-y-2.5 relative group ${
                      isOutOfStock
                        ? 'opacity-60 cursor-not-allowed'
                        : 'hover:border-teal-500/40 hover:shadow-sm cursor-pointer'
                    }`}
                  >
                    <div>
                      <div className="flex items-center justify-between gap-1.5 mb-1.5">
                        <span className="text-[9.5px] font-bold px-2 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60 truncate max-w-[130px]">
                          Retail • {prod.brand}
                        </span>
                        <span
                          className={`text-[9.5px] font-semibold px-1.5 py-0.2 rounded-md ${
                            prod.stockLevel <= prod.lowStockThreshold
                              ? 'bg-rose-50 text-rose-600 dark:bg-rose-950/50'
                              : 'bg-slate-100 text-slate-500 dark:bg-slate-800'
                          }`}
                        >
                          {prod.stockLevel} left
                        </span>
                      </div>
                      <h4 className="text-xs font-bold text-slate-900 dark:text-white line-clamp-2">
                        {prod.name}
                      </h4>
                    </div>

                    <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between">
                      <span className="text-xs font-bold font-mono text-slate-900 dark:text-white">
                        ₹{prod.price.toLocaleString('en-IN')}
                      </span>

                      {inCart ? (
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-indigo-600 text-white">
                          {inCart.quantity} in cart
                        </span>
                      ) : (
                        <span className="text-[10px] font-semibold text-indigo-600 dark:text-indigo-400 group-hover:underline">
                          + Add
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* ── RIGHT PANEL: BILLING CART & CASHIER (5 Cols) ─────────────────────────── */}
        <div className={`${mobilePosTab === 'cart' ? 'block' : 'hidden'} lg:block lg:col-span-5 space-y-3.5`}>
          {/* Mobile Back to Catalog Button */}
          <button
            type="button"
            onClick={() => setMobilePosTab('catalog')}
            className="lg:hidden w-full py-2.5 px-3 rounded-2xl border border-dashed border-teal-500/50 text-teal-700 dark:text-teal-300 bg-teal-50/60 dark:bg-teal-950/40 font-bold text-xs flex items-center justify-center gap-1.5 transition cursor-pointer active:scale-[0.99]"
          >
            <Scissors className="w-3.5 h-3.5" />
            <span>← Back to Catalog (Add Treatments/Retail)</span>
          </button>

          <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3.5">
            {/* Cart Header & Client Selection */}
            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <span className="text-xs font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                  <ShoppingBag className="w-3.5 h-3.5 text-teal-600" />
                  <span>Billing Cart</span>
                  <span className="text-[10px] font-mono px-1.5 py-0.2 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300">
                    {cartItems.reduce((sum, item) => sum + item.quantity, 0)} items
                  </span>
                </span>

                <div className="flex items-center gap-1 text-[11px]">
                  <button
                    type="button"
                    onClick={() => {
                      setIsWalkIn(true);
                      setSelectedClient(null);
                    }}
                    className={`px-2 py-0.5 rounded-lg font-semibold transition cursor-pointer ${
                      isWalkIn
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Walk-In
                  </button>
                  <button
                    type="button"
                    onClick={() => setIsWalkIn(false)}
                    className={`px-2 py-0.5 rounded-lg font-semibold transition cursor-pointer ${
                      !isWalkIn
                        ? 'bg-teal-600 text-white'
                        : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200'
                    }`}
                  >
                    Client CRM
                  </button>
                </div>
              </div>

              {/* Client Selector UI */}
              {!isWalkIn ? (
                <div className="space-y-1.5">
                  <SalonSelect
                    value={selectedClient?._id || ''}
                    onChange={e => {
                      const c = clients.find(item => item._id === e.target.value);
                      setSelectedClient(c || null);
                    }}
                    className="w-full px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white cursor-pointer focus:outline-none focus:ring-1 focus:ring-teal-500"
                  >
                    <option value="">Select registered client...</option>
                    {clients.map(c => (
                      <option key={c._id} value={c._id}>
                        {c.name} ({c.phone}) — {c.segment}
                      </option>
                    ))}
                  </SalonSelect>

                  {selectedClient && (
                    <div className="flex items-center justify-between p-2 rounded-xl bg-teal-50/60 dark:bg-teal-950/40 border border-teal-200/60 dark:border-teal-800/60 text-[11px]">
                      <div>
                        <span className="font-bold text-slate-900 dark:text-white block">
                          {selectedClient.name}
                        </span>
                        <span className="text-[10px] text-slate-500">{selectedClient.phone}</span>
                      </div>
                      <div className="text-right">
                        <span className="text-[10px] font-bold text-teal-700 dark:text-teal-300 block">
                          {selectedClient.membershipTier} Tier
                        </span>
                        <span className="text-[10px] text-slate-500">
                          Wallet: ₹{(selectedClient.walletBalance || 0).toLocaleString('en-IN')}
                        </span>
                      </div>
                    </div>
                  )}
                </div>
              ) : (
                <div className="grid grid-cols-2 gap-2">
                  <input
                    type="text"
                    value={walkInName}
                    onChange={e => setWalkInName(e.target.value)}
                    placeholder="Guest Name"
                    className="px-2.5 py-1 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-800 dark:text-slate-200"
                  />
                  <input
                    type="text"
                    value={walkInPhone}
                    onChange={e => setWalkInPhone(e.target.value)}
                    placeholder="Mobile (+91)"
                    className="px-2.5 py-1 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 font-mono text-slate-800 dark:text-slate-200"
                  />
                </div>
              )}
            </div>

            {/* Cart Items List */}
            <div className="space-y-2 max-h-[260px] overflow-y-auto pr-1">
              {cartItems.length === 0 ? (
                <div className="p-8 text-center text-xs text-slate-400 bg-slate-50/50 dark:bg-slate-900/40 rounded-xl border border-dashed border-slate-200 dark:border-slate-800">
                  <ShoppingBag className="w-6 h-6 mx-auto mb-1.5 text-slate-300 dark:text-slate-600" />
                  <span>Cart is empty. Click items from the catalog.</span>
                </div>
              ) : (
                cartItems.map(item => (
                  <div
                    key={item.id}
                    className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex items-start justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-1.5">
                        {item.itemType === 'service' ? (
                          <Scissors className="w-3 h-3 text-teal-600 shrink-0" />
                        ) : (
                          <Package className="w-3 h-3 text-indigo-600 shrink-0" />
                        )}
                        <h5 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {item.name}
                        </h5>
                      </div>

                      {/* Staff attribution selector */}
                      <div className="mt-1 flex items-center gap-1 text-[10px]">
                        <span className="text-slate-400">Stylist:</span>
                        <SalonSelect
                          value={item.staffName || ''}
                          onChange={e => handleUpdateStaff(item.id, e.target.value)}
                          className="bg-transparent font-semibold text-teal-700 dark:text-teal-300 focus:outline-none cursor-pointer"
                        >
                          {staffList.map(st => (
                            <option key={st._id} value={st.name}>
                              {st.name} ({st.chairNumber})
                            </option>
                          ))}
                        </SalonSelect>
                      </div>
                    </div>

                    {/* Qty & Price controls */}
                    <div className="flex items-center gap-2 shrink-0">
                      <div className="flex items-center gap-1 bg-white dark:bg-slate-800 px-1 py-0.5 rounded-lg border border-slate-200 dark:border-slate-700">
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.id, -1)}
                          className="w-4 h-4 flex items-center justify-center text-slate-500 hover:text-slate-800 transition cursor-pointer"
                        >
                          <Minus className="w-2.5 h-2.5" />
                        </button>
                        <span className="text-xs font-bold font-mono px-1">{item.quantity}</span>
                        <button
                          type="button"
                          onClick={() => handleUpdateQty(item.id, 1)}
                          className="w-4 h-4 flex items-center justify-center text-slate-500 hover:text-slate-800 transition cursor-pointer"
                        >
                          <Plus className="w-2.5 h-2.5" />
                        </button>
                      </div>

                      <span className="text-xs font-mono font-bold text-slate-900 dark:text-white min-w-[50px] text-right">
                        ₹{item.totalPrice.toLocaleString('en-IN')}
                      </span>

                      <button
                        type="button"
                        onClick={() => handleRemoveFromCart(item.id)}
                        className="text-slate-400 hover:text-rose-600 p-0.5 transition cursor-pointer"
                      >
                        <Trash2 className="w-3 h-3" />
                      </button>
                    </div>
                  </div>
                ))
              )}
            </div>

            {/* Promo Code Input */}
            <form onSubmit={handleApplyCoupon} className="flex items-center gap-1.5 pt-1">
              <input
                type="text"
                placeholder="Promo code (e.g. WELCOME10, VIP20)"
                value={couponInput}
                onChange={e => setCouponInput(e.target.value)}
                className="flex-1 px-3 py-1.5 rounded-xl text-xs bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 uppercase font-mono placeholder:normal-case focus:outline-none"
              />
              <button
                type="submit"
                className="px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 transition cursor-pointer"
              >
                Apply
              </button>
            </form>

            {appliedCoupon && (
              <div className="flex items-center justify-between px-2.5 py-1 rounded-lg bg-emerald-50 dark:bg-emerald-950/50 text-emerald-700 dark:text-emerald-300 text-xs font-semibold">
                <span className="flex items-center gap-1">
                  <Tag className="w-3 h-3" />
                  <span>Coupon {appliedCoupon} applied</span>
                </span>
                <button
                  type="button"
                  onClick={() => setAppliedCoupon(null)}
                  className="text-slate-400 hover:text-rose-600 text-xs"
                >
                  Remove
                </button>
              </div>
            )}

            {/* Calculations Breakdown */}
            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 space-y-1.5 text-xs text-slate-600 dark:text-slate-400">
              <div className="flex items-center justify-between">
                <span>Subtotal</span>
                <span className="font-mono font-medium text-slate-900 dark:text-white">
                  ₹{subtotal.toLocaleString('en-IN')}
                </span>
              </div>

              {discountAmount > 0 && (
                <div className="flex items-center justify-between text-emerald-600 dark:text-emerald-400 font-medium">
                  <span>Discount</span>
                  <span className="font-mono">-₹{discountAmount.toLocaleString('en-IN')}</span>
                </div>
              )}

              <div className="flex items-center justify-between text-[11px]">
                <span>CGST (9%) + SGST (9%)</span>
                <span className="font-mono font-medium text-slate-700 dark:text-slate-300">
                  ₹{(cgstAmount + sgstAmount).toFixed(2)}
                </span>
              </div>

              <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800/80 text-sm font-bold text-slate-900 dark:text-white">
                <span>Grand Total</span>
                <span className="text-base font-mono text-teal-700 dark:text-teal-300">
                  ₹{totalAmount.toLocaleString('en-IN')}
                </span>
              </div>
            </div>

            {/* Payment Method Selector */}
            <div className="space-y-1.5 pt-2 border-t border-slate-100 dark:border-slate-800/80">
              <span className="text-[11px] font-bold text-slate-500 uppercase tracking-wider block">
                Payment Method
              </span>
              <div className="grid grid-cols-5 gap-1">
                {(['upi', 'cash', 'card', 'wallet', 'split'] as const).map(m => (
                  <button
                    key={m}
                    type="button"
                    onClick={() => setPaymentMethod(m)}
                    className={`py-1.5 rounded-xl text-xs font-bold capitalize transition cursor-pointer text-center ${
                      paymentMethod === m
                        ? 'bg-teal-600 text-white shadow-2xs'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200/60'
                    }`}
                  >
                    {m}
                  </button>
                ))}
              </div>

              {/* Dynamic QR Code Modal trigger if UPI selected */}
              {paymentMethod === 'upi' && (
                <div className="p-2 rounded-xl bg-teal-50/70 dark:bg-teal-950/40 border border-teal-200/60 dark:border-teal-800/60 flex items-center justify-between text-xs">
                  <div className="flex items-center gap-1.5 text-teal-800 dark:text-teal-200 font-semibold">
                    <QrCode className="w-4 h-4 text-teal-600" />
                    <span>Dynamic UPI Soundbox QR</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setIsUPIModalOpen(true)}
                    className="px-2 py-0.5 rounded-lg bg-teal-600 text-white font-bold text-[10.5px]"
                  >
                    Display QR
                  </button>
                </div>
              )}
            </div>

            {/* Complete Sale Button */}
            <button
              type="button"
              disabled={cartItems.length === 0 || isCheckingOut}
              onClick={handleCompleteSale}
              className="w-full py-2.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center justify-center gap-2 shadow-sm transition cursor-pointer disabled:opacity-40"
            >
              <CheckCircle2 className="w-4 h-4" />
              <span>
                {isCheckingOut
                  ? 'Processing Checkout...'
                  : `Complete Checkout • ₹${totalAmount.toLocaleString('en-IN')}`}
              </span>
            </button>
          </div>
        </div>
      </div>

      {/* Floating Sticky Bottom Cart Action Bar on Mobile */}
      {mobilePosTab === 'catalog' && totalCartQuantity > 0 && (
        <div className="lg:hidden sticky bottom-2 z-20 mx-auto w-full px-1 animate-in slide-in-from-bottom-2 duration-200">
          <button
            type="button"
            onClick={() => setMobilePosTab('cart')}
            className="w-full bg-teal-600 hover:bg-teal-700 active:scale-[0.99] text-white p-3 rounded-2xl shadow-xl flex items-center justify-between font-bold text-xs border border-teal-400/30 backdrop-blur-md cursor-pointer"
          >
            <div className="flex items-center gap-2.5">
              <div className="w-8 h-8 rounded-xl bg-white/20 flex items-center justify-center shrink-0">
                <ShoppingBag className="w-4 h-4 text-white" />
              </div>
              <div className="text-left">
                <div className="font-black text-sm">{totalCartQuantity} {totalCartQuantity === 1 ? 'Item' : 'Items'} in Cart</div>
                <div className="text-[10px] text-teal-100 font-normal">Tap to review cart & checkout</div>
              </div>
            </div>
            <div className="flex items-center gap-2 font-mono shrink-0">
              <span className="text-sm font-black">₹{totalAmount.toLocaleString('en-IN')}</span>
              <ArrowRight className="w-4 h-4" />
            </div>
          </button>
        </div>
      )}
      </div>

      <SalonSplitInspector
        isOpen={isPosInspectorOpen}
        panelKey={posPanelKey}
        onClose={handleClosePosInspector}
        ariaLabel="POS Billing Inspector"
      >
      {/* ─────────────────────────────────────────────────────────────────────────────
          POST-CHECKOUT RECEIPT INSPECTOR
          ───────────────────────────────────────────────────────────────────────────── */}
      {isReceiptModalOpen && completedInvoice && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          {/* Header */}
          <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
                <CheckCircle2 className="w-4 h-4" />
              </div>
              <div className="min-w-0">
                <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">
                  Sale Completed Successfully
                </h3>
                <p className="text-[10px] font-mono text-slate-500 truncate">
                  {completedInvoice.invoiceId} • {completedInvoice.paymentMethod.toUpperCase()}
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={handleClosePosInspector}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          {/* Receipt Body */}
          <div className="p-4 space-y-3 font-mono text-xs overflow-y-auto overscroll-contain scrollbar-none flex-1">
              <div className="text-center pb-2 border-b border-dashed border-slate-200 dark:border-slate-800">
                <h4 className="font-bold text-sm text-slate-900 dark:text-white">THARO SALON & SPA</h4>
                <p className="text-[10px] text-slate-500 font-sans">
                  GSTIN: 27AABCT1234F1Z0 • Mumbai Flagship
                </p>
                <div className="mt-1 text-[11px] text-slate-600 dark:text-slate-300">
                  Client: {completedInvoice.clientName} ({completedInvoice.clientPhone})
                </div>
              </div>

              {/* Line Items */}
              <div className="space-y-1.5 py-1 text-[11px]">
                {completedInvoice.lineItems.map((item, idx) => (
                  <div key={idx} className="flex items-center justify-between">
                    <span className="truncate max-w-[200px]">
                      {item.quantity}x {item.name}
                    </span>
                    <span className="font-bold">₹{item.totalPrice.toLocaleString('en-IN')}</span>
                  </div>
                ))}
              </div>

              {/* Totals */}
              <div className="pt-2 border-t border-dashed border-slate-200 dark:border-slate-800 space-y-1 text-[11px]">
                <div className="flex justify-between">
                  <span>Subtotal:</span>
                  <span>₹{completedInvoice.subtotal.toLocaleString('en-IN')}</span>
                </div>
                {completedInvoice.discountAmount > 0 && (
                  <div className="flex justify-between text-emerald-600">
                    <span>Discount:</span>
                    <span>-₹{completedInvoice.discountAmount.toLocaleString('en-IN')}</span>
                  </div>
                )}
                <div className="flex justify-between text-slate-500">
                  <span>GST (18%):</span>
                  <span>₹{(completedInvoice.cgstAmount + completedInvoice.sgstAmount).toFixed(2)}</span>
                </div>
                <div className="flex justify-between text-sm font-bold text-slate-900 dark:text-white pt-1 border-t border-slate-200 dark:border-slate-800">
                  <span>Grand Total:</span>
                  <span>₹{completedInvoice.totalAmount.toLocaleString('en-IN')}</span>
                </div>
              </div>
            </div>

            {/* Actions */}
            <div className="p-4 bg-slate-50/70 dark:bg-slate-900/60 border-t border-slate-100 dark:border-slate-800 flex flex-col gap-2">
              <button
                type="button"
                onClick={handleSendWhatsAppReceipt}
                className={`w-full py-2 rounded-xl text-xs font-bold flex items-center justify-center gap-2 transition cursor-pointer ${
                  completedInvoice.whatsappReceiptSent
                    ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300'
                    : 'bg-emerald-600 hover:bg-emerald-700 text-white'
                }`}
              >
                <Send className="w-3.5 h-3.5" />
                <span>
                  {completedInvoice.whatsappReceiptSent
                    ? 'Receipt Dispatched via WhatsApp'
                    : 'Send WhatsApp Bill & Receipt'}
                </span>
              </button>

              <div className="grid grid-cols-2 gap-2">
                <button
                  type="button"
                  onClick={() => showNotification('Opening print dialog...')}
                  className="py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 text-xs font-semibold flex items-center justify-center gap-1.5 hover:bg-white transition cursor-pointer"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>Print Thermal</span>
                </button>

                <button
                  type="button"
                  onClick={handleClosePosInspector}
                  className="py-1.5 rounded-xl bg-slate-200 dark:bg-slate-800 text-slate-800 dark:text-slate-200 text-xs font-semibold transition cursor-pointer"
                >
                  Done
                </button>
              </div>
            </div>
        </div>
      )}

      {/* ─────────────────────────────────────────────────────────────────────────────
          DYNAMIC UPI QR INSPECTOR
          ───────────────────────────────────────────────────────────────────────────── */}
      {isUPIModalOpen && !isReceiptModalOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
            <div className="min-w-0">
              <h3 className="text-xs font-bold text-slate-900 dark:text-white truncate">Scan & Pay via Any UPI App</h3>
              <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">Google Pay • PhonePe • Paytm • BHIM</p>
            </div>
            <button
              type="button"
              onClick={handleClosePosInspector}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 transition cursor-pointer"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-5 flex-1 flex flex-col items-center justify-center text-center space-y-4 overflow-y-auto overscroll-contain scrollbar-none">
            <div className="w-48 h-48 mx-auto bg-white p-3 rounded-2xl border border-slate-200 flex flex-col items-center justify-center shadow-inner">
              <QrCode className="w-36 h-36 text-slate-900" />
              <span className="text-[10px] font-mono font-bold text-teal-700 mt-1">
                Amount: ₹{totalAmount.toLocaleString('en-IN')}
              </span>
            </div>

            <button
              type="button"
              onClick={handleClosePosInspector}
              className="w-full max-w-xs py-2 rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 text-xs font-semibold text-slate-700 dark:text-slate-300 transition cursor-pointer"
            >
              Close
            </button>
          </div>
        </div>
      )}
      </SalonSplitInspector>
    </div>
  );
};

export default SalonPOSView;
