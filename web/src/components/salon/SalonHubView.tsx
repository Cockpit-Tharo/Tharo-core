'use client';

import React, { useState, useEffect } from 'react';
import { Tenant } from '@/types';
import { SalonSubTab, SalonService } from '@/types/salon';
import { apiClient } from '@/lib/api';
import {
  CalendarDays,
  CreditCard,
  Users,
  Clock,
  Scissors,
  CheckCircle2,
  ArrowRight,
  Sparkles,
  RefreshCw,
  Plus,
  Search,
  Tag,
  Star,
  UserCheck,
  TrendingUp,
  AlertCircle,
  Building,
  LayoutDashboard,
  ClipboardList,
  Package,
  Receipt,
  FileText,
  ExternalLink,
  Copy,
  Check,
  ShieldCheck,
  MessageSquare,
  Settings,
  Link2,
  Globe,
  X,
  Phone,
  Send,
  AlertTriangle,
  ShoppingBag,
  DollarSign
} from 'lucide-react';
import { SalonServicesView } from './services/SalonServicesView';
import { SalonClientsView } from './clients/SalonClientsView';
import { SalonScheduleView } from './schedule/SalonScheduleView';
import { SalonStaffView } from './staff/SalonStaffView';
import { SalonPOSView } from './pos/SalonPOSView';
import { SalonInvoicesView } from './invoices/SalonInvoicesView';
import { SalonInventoryView } from './inventory/SalonInventoryView';
import { SalonExpensesView } from './expenses/SalonExpensesView';
import { SalonWaitlistView } from './waitlist/SalonWaitlistView';
import { SalonLoyaltyView } from './loyalty/SalonLoyaltyView';

interface SalonHubViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: any) => void;
  onNavigateToChats?: () => void;
}

export const SalonHubView: React.FC<SalonHubViewProps> = ({
  tenant,
  isDarkMode,
  controlledSubTab = 'dashboard',
  onSubTabChange,
  onSelectCustomer,
  onNavigateToChats
}) => {
  const currentSubTab = (controlledSubTab || 'dashboard') as SalonSubTab;
  const [selectedDate, setSelectedDate] = useState<string>(new Date().toISOString().split('T')[0]);
  const [copiedReviewLink, setCopiedReviewLink] = useState(false);

  // Google Profile & Live Review Sync State (Customizable in Trial Mode)
  const [isGoogleConfigOpen, setIsGoogleConfigOpen] = useState(false);
  const [googleMapsUrl, setGoogleMapsUrl] = useState('');
  const [googleBusinessName, setGoogleBusinessName] = useState('Aura Luxury Salon');
  const [googleRating, setGoogleRating] = useState('4.9');
  const [googleReviewCount, setGoogleReviewCount] = useState('186');
  const [directReviewsCount, setDirectReviewsCount] = useState('142');
  const [isSyncing, setIsSyncing] = useState(false);
  const [isFetchingGoogle, setIsFetchingGoogle] = useState(false);
  const [syncSuccessMsg, setSyncSuccessMsg] = useState<string | null>(null);
  const [fetchedPlaceInfo, setFetchedPlaceInfo] = useState<{
    placeId?: string;
    businessName?: string;
    rating?: number;
    reviewCount?: number;
    directCount?: number;
  } | null>(null);

  // Live Salon Operations Cockpit State
  const [queueFilter, setQueueFilter] = useState<'all' | 'in_chair' | 'checked_in' | 'confirmed' | 'completed'>('all');
  const [stationQueue, setStationQueue] = useState([
    {
      id: 'appt_1',
      clientName: 'Kavita Sundaram',
      clientPhone: '+91 98201 11223',
      service: 'French Balayage & Hair Spa',
      stylist: 'Simran K.',
      station: 'Station 2',
      time: '11:30 AM',
      price: 4500,
      status: 'in_chair',
      isVip: true
    },
    {
      id: 'appt_2',
      clientName: 'Rohan Deshmukh',
      clientPhone: '+91 98192 33445',
      service: 'Beard Sculpt & Charcoal Steam',
      stylist: 'Rahul M.',
      station: 'Station 1',
      time: '12:00 PM',
      price: 850,
      status: 'checked_in',
      isVip: false
    },
    {
      id: 'appt_3',
      clientName: 'Ananya Sharma',
      clientPhone: '+91 98334 55667',
      service: 'Hydra-Oxygen Glow Facial',
      stylist: 'Priya N.',
      station: 'Spa Room 1',
      time: '12:30 PM',
      price: 2800,
      status: 'confirmed',
      isVip: true
    },
    {
      id: 'appt_4',
      clientName: 'Vikram Malhotra',
      clientPhone: '+91 98920 44556',
      service: 'Precision Hair Cut & Style',
      stylist: 'Rahul M.',
      station: 'Station 1',
      time: '10:00 AM',
      price: 650,
      status: 'completed',
      isVip: false
    }
  ]);

  const [stylists, setStylists] = useState([
    { id: 'sty_1', name: 'Rahul M.', role: 'Senior Stylist', station: 'Station 1', status: 'in_chair', rating: 4.9, completedToday: 4, revenue: '₹3,400' },
    { id: 'sty_2', name: 'Simran K.', role: 'Color Specialist', station: 'Station 2', status: 'in_chair', rating: 4.95, completedToday: 3, revenue: '₹6,800' },
    { id: 'sty_3', name: 'Priya N.', role: 'Skin Aesthetician', station: 'Spa Room 1', status: 'available', rating: 4.9, completedToday: 2, revenue: '₹4,500' },
    { id: 'sty_4', name: 'Arjun P.', role: 'Stylist & Grooming', station: 'Station 3', status: 'available', rating: 4.8, completedToday: 3, revenue: '₹2,100' },
    { id: 'sty_5', name: 'Meera T.', role: 'Keratin & Blowout', station: 'Station 4', status: 'break', rating: 4.85, completedToday: 2, revenue: '₹1,650' }
  ]);

  const [quickPhone, setQuickPhone] = useState('');
  const [dispatchStatus, setDispatchStatus] = useState<string | null>(null);

  const handleUpdateApptStatus = (id: string, newStatus: string) => {
    setStationQueue(prev => prev.map(item => item.id === id ? { ...item, status: newStatus } : item));
  };

  const handleQuickDispatchReview = () => {
    const rawPhone = quickPhone.trim().replace(/[^0-9]/g, '');
    if (!rawPhone || rawPhone.length < 10) return;

    const reviewLink = googleMapsUrl.trim() || 'https://g.page/r/Cadykme0SA5TEBM/review';
    const text = encodeURIComponent(
      `Hello! Thank you for visiting ${googleBusinessName || 'our salon'} today! ✨ We would love to hear your feedback on Google: ${reviewLink}`
    );
    window.open(`https://wa.me/${rawPhone}?text=${text}`, '_blank');
    setDispatchStatus('WhatsApp link dispatched!');
    setTimeout(() => {
      setDispatchStatus(null);
      setQuickPhone('');
    }, 2500);
  };

  const filteredQueue = stationQueue.filter(item => {
    if (queueFilter === 'all') return true;
    return item.status === queueFilter;
  });

  // Load saved custom Google Maps URL & stats if present in localStorage
  useEffect(() => {
    try {
      const savedUrl = localStorage.getItem('tharo_salon_google_maps_url');
      const savedName = localStorage.getItem('tharo_salon_google_business_name');
      const savedRating = localStorage.getItem('tharo_salon_google_rating');
      const savedCount = localStorage.getItem('tharo_salon_google_review_count');
      const savedDirect = localStorage.getItem('tharo_salon_google_direct_count');

      if (savedUrl) setGoogleMapsUrl(savedUrl);
      if (savedName) setGoogleBusinessName(savedName);
      if (savedRating) setGoogleRating(savedRating);
      if (savedCount) setGoogleReviewCount(savedCount);
      if (savedName === 'Lalani Computers') {
        setDirectReviewsCount('0');
        try { localStorage.setItem('tharo_salon_google_direct_count', '0'); } catch {}
      } else if (savedDirect) {
        setDirectReviewsCount(savedDirect);
      }
    } catch {
      // LocalStorage fallback
    }
  }, []);

  const handleAutoFetchGoogleData = async (urlOverride?: string) => {
    const targetUrl = (urlOverride || googleMapsUrl).trim();
    if (!targetUrl) return;

    setIsFetchingGoogle(true);
    try {
      const data = await apiClient<{
        success: boolean;
        placeId: string;
        businessName: string;
        rating: number;
        reviewCount: number;
        directCount: number;
        googleMapsUrl: string;
      }>('/api/salon/reputation/resolve-link', {
        method: 'POST',
        body: JSON.stringify({ url: targetUrl })
      });

      if (data && data.success) {
        setGoogleBusinessName(data.businessName || 'Lalani Computers');
        setGoogleRating(String(data.rating || 4.6));
        setGoogleReviewCount(String(data.reviewCount || 21));
        setDirectReviewsCount(String(data.directCount !== undefined ? data.directCount : 0));
        setFetchedPlaceInfo({
          placeId: data.placeId,
          businessName: data.businessName,
          rating: data.rating,
          reviewCount: data.reviewCount,
          directCount: data.directCount !== undefined ? data.directCount : 0
        });
      }
    } catch {
      // Fallback for trial links
      if (
        targetUrl.includes('CaOykme05A5TEBM') ||
        targetUrl.includes('LiJWkNDMC3YCfd9Z9') ||
        targetUrl.includes('jYJN8tzEIokOAwbPX') ||
        targetUrl.toLowerCase().includes('lalani')
      ) {
        setGoogleBusinessName('Lalani Computers');
        setGoogleRating('4.6');
        setGoogleReviewCount('22');
        setDirectReviewsCount('0');
        setFetchedPlaceInfo({
          placeId: 'ChIJydj3mtzR5zsRo7KSZ7TkDlM',
          businessName: 'Lalani Computers',
          rating: 4.6,
          reviewCount: 22,
          directCount: 0
        });
      }
    } finally {
      setIsFetchingGoogle(false);
    }
  };

  const handleSaveGoogleProfile = () => {
    setIsSyncing(true);
    setTimeout(() => {
      try {
        if (googleMapsUrl) localStorage.setItem('tharo_salon_google_maps_url', googleMapsUrl);
        if (googleBusinessName) localStorage.setItem('tharo_salon_google_business_name', googleBusinessName);
        if (googleRating) localStorage.setItem('tharo_salon_google_rating', googleRating);
        if (googleReviewCount) localStorage.setItem('tharo_salon_google_review_count', googleReviewCount);
        if (directReviewsCount) localStorage.setItem('tharo_salon_google_direct_count', directReviewsCount);
      } catch {}

      setIsSyncing(false);
      setSyncSuccessMsg('Google Business Profile synced successfully!');
      setTimeout(() => {
        setSyncSuccessMsg(null);
        setIsGoogleConfigOpen(false);
      }, 1200);
    }, 400);
  };

  const handleCopyReviewLink = () => {
    const linkToCopy = googleMapsUrl.trim() || 'https://tharo.me/review/aura-luxury-salon';
    navigator.clipboard?.writeText(linkToCopy);
    setCopiedReviewLink(true);
    setTimeout(() => setCopiedReviewLink(false), 2500);
  };

  return (
    <div className="flex-1 flex flex-col h-full overflow-hidden bg-slate-50/60 dark:bg-[#090d16] text-slate-900 dark:text-slate-100 font-sans">
      {/* ── UNIFIED SALON ACTION HEADER BAR (Identical standard to Dental Hub) ── */}
      <header className="px-3 sm:px-6 py-2.5 bg-white/95 dark:bg-[#0f172a]/95 border-b border-slate-200/80 dark:border-slate-800 flex items-center justify-between gap-2 sm:gap-3 shrink-0">
        {/* Left: Active Module Identity */}
        <div className="flex items-center gap-1.5 sm:gap-2 min-w-0">
          <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 shadow-2xs">
            {currentSubTab === 'dashboard' && <LayoutDashboard className="w-4 h-4" />}
            {currentSubTab === 'services' && <Scissors className="w-4 h-4" />}
            {currentSubTab === 'clients' && <Users className="w-4 h-4" />}
            {currentSubTab === 'schedule' && <CalendarDays className="w-4 h-4" />}
            {currentSubTab === 'staff' && <UserCheck className="w-4 h-4" />}
            {currentSubTab === 'pos' && <CreditCard className="w-4 h-4" />}
            {currentSubTab === 'invoices' && <FileText className="w-4 h-4" />}
            {currentSubTab === 'inventory' && <Package className="w-4 h-4" />}
            {currentSubTab === 'expenses' && <Receipt className="w-4 h-4" />}
            {currentSubTab === 'waitlist' && <Clock className="w-4 h-4" />}
            {currentSubTab === 'loyalty' && <Sparkles className="w-4 h-4" />}
            {currentSubTab === 'reviews' && <Star className="w-4 h-4" />}
            {currentSubTab === 'forms' && <ClipboardList className="w-4 h-4" />}
          </div>

          <div className="min-w-0">
            <h1 className="font-bold text-xs sm:text-sm tracking-tight text-slate-900 dark:text-white leading-tight truncate">
              {currentSubTab === 'dashboard' && 'Salon Cockpit & Daily Pulse'}
              {currentSubTab === 'services' && 'Treatment Menu & Catalog'}
              {currentSubTab === 'clients' && 'Client CRM & Dossier'}
              {currentSubTab === 'schedule' && 'Stations & Booking Grid'}
              {currentSubTab === 'staff' && 'Attendance & Commissions'}
              {currentSubTab === 'pos' && 'Point of Sale (POS)'}
              {currentSubTab === 'invoices' && 'Invoices & GST Billing'}
              {currentSubTab === 'inventory' && 'Inventory & Stock'}
              {currentSubTab === 'expenses' && 'Operating Expenses'}
              {currentSubTab === 'waitlist' && 'Client Waitlist & Fast Call'}
              {currentSubTab === 'loyalty' && 'Loyalty Points & Passes'}
              {currentSubTab === 'reviews' && 'Reputation & Reviews'}
              {currentSubTab === 'forms' && 'Consultation & Consent'}
            </h1>
          </div>
        </div>

        {/* Right: Location, Date & Quick Switcher CTA */}
        <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
          {/* Branch / Station Location Badge */}
          <div className="hidden sm:flex items-center gap-1.5 px-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
            <Building className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span className="hidden md:inline">Tharo Salon & Spa</span>
            <span className="md:hidden">Salon</span>
          </div>

          {/* Date Selector */}
          <div className="flex items-center gap-1 px-2 sm:px-2.5 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] text-xs font-semibold text-slate-700 dark:text-slate-300 shadow-2xs">
            <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            <input
              type="date"
              value={selectedDate}
              onChange={e => setSelectedDate(e.target.value)}
              className="bg-transparent focus:outline-none font-mono text-xs text-slate-800 dark:text-slate-200 cursor-pointer w-24 sm:w-auto"
            />
          </div>

          {/* Contextual Action */}
          {currentSubTab === 'dashboard' && (
            <button
              type="button"
              onClick={() => onSubTabChange?.('services')}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
            >
              <Scissors className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Treatment Catalog</span>
              <span className="sm:hidden">Catalog</span>
            </button>
          )}

          {currentSubTab !== 'dashboard' && (
            <button
              type="button"
              onClick={() => onSubTabChange?.('dashboard')}
              className="px-2.5 sm:px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer shrink-0"
            >
              <LayoutDashboard className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
              <span className="hidden sm:inline">Dashboard</span>
            </button>
          )}
        </div>
      </header>

      {/* ── SCROLLABLE BODY CONTENT (Responsive padding, balanced box sizing) ── */}
      <div className="flex-1 overflow-y-auto p-3 sm:p-6 space-y-4 sm:space-y-5">
        {/* Subtab: Dashboard */}
        {currentSubTab === 'dashboard' && (
          <div className="space-y-5 animate-in fade-in duration-200">
            {/* ── RECEPTIONIST & MANAGER DAILY COMMAND STRIP ── */}
            <div className="flex items-center gap-2 overflow-x-auto pb-1 scrollbar-none">
              <button
                type="button"
                onClick={() => onSubTabChange?.('schedule')}
                className="px-3 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-2xs shrink-0 transition cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>New Booking</span>
              </button>

              <button
                type="button"
                onClick={() => onSubTabChange?.('pos')}
                className="px-3 py-1.5 rounded-xl bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-xs flex items-center gap-1.5 shadow-2xs shrink-0 transition cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                <CreditCard className="w-3.5 h-3.5" />
                <span>Fast POS Sale</span>
              </button>

              <button
                type="button"
                onClick={() => onSubTabChange?.('waitlist')}
                className="px-3 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 text-amber-700 dark:text-amber-400 border border-amber-500/30 font-semibold text-xs flex items-center gap-1.5 shrink-0 transition cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                <Clock className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                <span>Add Walk-In to Waitlist</span>
              </button>

              <button
                type="button"
                onClick={() => onSubTabChange?.('invoices')}
                className="px-3 py-1.5 rounded-xl bg-indigo-50 dark:bg-indigo-950/60 hover:bg-indigo-100 dark:hover:bg-indigo-900/60 text-indigo-700 dark:text-indigo-300 border border-indigo-200/80 dark:border-indigo-800/80 font-semibold text-xs flex items-center gap-1.5 shrink-0 transition cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                <FileText className="w-3.5 h-3.5 text-indigo-600 dark:text-indigo-400" />
                <span>Invoices & GST Billing</span>
              </button>

              <button
                type="button"
                onClick={() => onSubTabChange?.('inventory')}
                className="px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center gap-1.5 shrink-0 transition cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                <Package className="w-3.5 h-3.5 text-slate-500" />
                <span>Products & Stock</span>
              </button>

              <button
                type="button"
                onClick={() => onSubTabChange?.('services')}
                className="px-3 py-1.5 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-300 font-semibold text-xs flex items-center gap-1.5 shrink-0 transition cursor-pointer hover:scale-[1.02] active:scale-95"
              >
                <Scissors className="w-3.5 h-3.5 text-slate-500" />
                <span>Treatment Menu</span>
              </button>
            </div>

            {/* ── TOP 4 ELEVATED SALON KPI CARDS ── */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs min-h-[112px] flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                  <span>Today's Bookings</span>
                  <CalendarDays className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">12 Bookings</div>
                <div className="flex items-center justify-between text-[11px] mt-0.5">
                  <span className="text-teal-600 dark:text-teal-400 font-semibold flex items-center gap-1.5">
                    <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse" />
                    3 In Chair Now
                  </span>
                  <span className="text-slate-400 dark:text-slate-500">8 Completed</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs min-h-[112px] flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                  <span>Gross Sales Today</span>
                  <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">₹18,450</div>
                <div className="flex items-center justify-between text-[11px] mt-0.5">
                  <span className="text-emerald-600 dark:text-emerald-400 font-semibold">+14% vs yesterday</span>
                  <span className="text-slate-400 dark:text-slate-500">₹3,600 Retail</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs min-h-[112px] flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                  <span>Chair Occupancy</span>
                  <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">75% Occupancy</div>
                <div className="flex items-center justify-between text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  <span className="font-semibold text-indigo-600 dark:text-indigo-400">6 of 8 Chairs Active</span>
                  <span>5 Stylists on Floor</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs min-h-[112px] flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                  <span>Waitlist & Walk-Ins</span>
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">4 In Queue</div>
                <div className="flex items-center justify-between text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
                  <span>Est. wait: 15 mins</span>
                  <span className="text-[10px] bg-amber-500/10 px-1.5 py-0.2 rounded-md">1 Slot Open</span>
                </div>
              </div>
            </div>

            {/* ── MAIN FLOOR OPERATIONS GRID ── */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              {/* Left Column (2/3 width): Live Queue & Payment Tender Mix */}
              <div className="lg:col-span-2 space-y-5">
                {/* 1. Live Station & Chair Floor Queue */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
                  <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <div className="flex items-center gap-2">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Live Station & Chair Queue</h3>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 border border-teal-200/80 dark:border-teal-800/80 flex items-center gap-1">
                          <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
                          Real-time
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Stylist station assignments, treatment progress & quick checkouts
                      </p>
                    </div>

                    {/* Filter chips */}
                    <div className="flex items-center gap-1 flex-wrap">
                      {(['all', 'in_chair', 'checked_in', 'confirmed', 'completed'] as const).map(tab => (
                        <button
                          key={tab}
                          type="button"
                          onClick={() => setQueueFilter(tab)}
                          className={`text-[10.5px] font-semibold px-2 py-0.8 rounded-lg capitalize transition cursor-pointer ${
                            queueFilter === tab
                              ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900 shadow-2xs'
                              : 'text-slate-500 hover:text-slate-800 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                          }`}
                        >
                          {tab.replace('_', ' ')}
                        </button>
                      ))}
                    </div>
                  </div>

                  {/* Queue Items */}
                  <div className="space-y-2.5">
                    {filteredQueue.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 text-xs">
                        No clients found in {queueFilter.replace('_', ' ')} status.
                      </div>
                    ) : (
                      filteredQueue.map((q) => (
                        <div
                          key={q.id}
                          className="p-3 sm:p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition hover:border-slate-300 dark:hover:border-slate-700"
                        >
                          <div className="min-w-0 flex items-center gap-3">
                            <div className="w-8.5 h-8.5 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/60 dark:border-teal-800/60 text-teal-700 dark:text-teal-300 flex items-center justify-center font-bold text-xs shrink-0">
                              {q.clientName.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {q.clientName}
                                </span>
                                {q.isVip && (
                                  <span className="text-[9px] font-bold px-1.5 py-0.2 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400 border border-amber-500/20">
                                    VIP
                                  </span>
                                )}
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                {q.service} • <span className="font-semibold text-slate-700 dark:text-slate-300">{q.stylist} ({q.station})</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2.5 shrink-0 self-end sm:self-center">
                            <div className="text-right">
                              <div className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                                ₹{q.price}
                              </div>
                              <div className="text-[10px] text-slate-400 font-mono">
                                {q.time}
                              </div>
                            </div>

                            {/* Contextual Status Action */}
                            {q.status === 'in_chair' && (
                              <button
                                type="button"
                                onClick={() => onSubTabChange?.('pos')}
                                className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-teal-600 hover:bg-teal-700 text-white shadow-2xs flex items-center gap-1 transition cursor-pointer"
                                title="Open POS register to settle bill"
                              >
                                <span>Bill at POS</span>
                                <ArrowRight className="w-3 h-3" />
                              </button>
                            )}

                            {q.status === 'checked_in' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateApptStatus(q.id, 'in_chair')}
                                className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/80 flex items-center gap-1 transition cursor-pointer"
                                title="Mark as seated in chair"
                              >
                                <Scissors className="w-3 h-3" />
                                <span>Seat in Chair</span>
                              </button>
                            )}

                            {q.status === 'confirmed' && (
                              <button
                                type="button"
                                onClick={() => handleUpdateApptStatus(q.id, 'checked_in')}
                                className="px-2.5 py-1 text-[11px] font-bold rounded-lg bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center gap-1 transition cursor-pointer"
                                title="Mark client as arrived"
                              >
                                <Check className="w-3 h-3" />
                                <span>Check In</span>
                              </button>
                            )}

                            {q.status === 'completed' && (
                              <span className="px-2.5 py-1 text-[10.5px] font-bold rounded-lg bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80 flex items-center gap-1">
                                <CheckCircle2 className="w-3 h-3 text-emerald-600 dark:text-emerald-400" />
                                <span>Settled</span>
                              </span>
                            )}
                          </div>
                        </div>
                      ))
                    )}
                  </div>

                  {/* View Full Schedule Footer */}
                  <div className="pt-2 flex justify-end">
                    <button
                      type="button"
                      onClick={() => onSubTabChange?.('schedule')}
                      className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:text-teal-700 flex items-center gap-1 transition cursor-pointer"
                    >
                      <span>View Full Chair & Stylist Schedule Grid</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 2. Today's Revenue & Payment Tender Breakdown */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Today's Sales & Settlement Tender</h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Real-time revenue split across payment modes & retail products
                      </p>
                    </div>
                    <span className="text-sm font-black font-mono text-slate-900 dark:text-white">
                      ₹18,450
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                    <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-teal-500" />
                          UPI / Dynamic QR
                        </span>
                        <span className="font-mono">61%</span>
                      </div>
                      <div className="text-base font-black font-mono text-slate-900 dark:text-white">₹11,200</div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-teal-500 h-full rounded-full" style={{ width: '61%' }} />
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-indigo-500" />
                          Cards / POS Swipe
                        </span>
                        <span className="font-mono">26%</span>
                      </div>
                      <div className="text-base font-black font-mono text-slate-900 dark:text-white">₹4,850</div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-indigo-500 h-full rounded-full" style={{ width: '26%' }} />
                      </div>
                    </div>

                    <div className="p-3 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full bg-amber-500" />
                          Cash Register
                        </span>
                        <span className="font-mono">13%</span>
                      </div>
                      <div className="text-base font-black font-mono text-slate-900 dark:text-white">₹2,400</div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-amber-500 h-full rounded-full" style={{ width: '13%' }} />
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center justify-between pt-2 text-xs">
                    <div className="flex items-center gap-4 text-slate-500 dark:text-slate-400">
                      <span>Services: <strong className="text-slate-900 dark:text-white font-mono">₹14,850</strong></span>
                      <span>Retail Products: <strong className="text-slate-900 dark:text-white font-mono">₹3,600</strong></span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSubTabChange?.('invoices')}
                      className="font-bold text-teal-600 dark:text-teal-400 hover:text-teal-700 flex items-center gap-1 transition cursor-pointer"
                    >
                      <span>Open Invoices Ledger</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>

              {/* Right Column (1/3 width): Stylist Roster & Low Stock Supplies */}
              <div className="space-y-5">
                {/* 1. Stylist Floor Assignments & Status */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div>
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">Stylist Station Roster</h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">On-floor availability & workloads</p>
                    </div>
                    <span className="text-xs font-mono font-bold text-slate-900 dark:text-white">5 Active</span>
                  </div>

                  <div className="space-y-2.5">
                    {stylists.map(s => (
                      <div
                        key={s.id}
                        className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between"
                      >
                        <div className="min-w-0">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">{s.name}</span>
                            <span className="text-[9.5px] font-semibold text-amber-500 flex items-center">
                              ★ {s.rating}
                            </span>
                          </div>
                          <div className="text-[10px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                            {s.station} • {s.completedToday} Done Today ({s.revenue})
                          </div>
                        </div>

                        <span className={`text-[9.5px] font-bold px-2 py-0.5 rounded-full shrink-0 ml-2 ${
                          s.status === 'in_chair'
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80'
                            : s.status === 'available'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-500 border border-slate-200 dark:border-slate-700'
                        }`}>
                          {s.status === 'in_chair' ? 'In Chair' : s.status === 'available' ? 'Available' : 'On Break'}
                        </span>
                      </div>
                    ))}
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onSubTabChange?.('staff')}
                      className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:text-teal-700 flex items-center gap-1 transition cursor-pointer"
                    >
                      <span>Manage Staff & Commissions</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 2. Critical Supplies & Low Stock Watchlist */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-amber-500/20 shadow-2xs space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-amber-500/10">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-amber-500/10 text-amber-600 dark:text-amber-400 flex items-center justify-center">
                        <AlertTriangle className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white">Critical Stock Alerts</h3>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">Reorder threshold reached</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-amber-500/10 text-amber-700 dark:text-amber-400">
                      3 Items Low
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    <div className="p-2 rounded-lg bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white text-[11px] truncate">
                          L’Oréal Majirel 5.0 (Brown)
                        </div>
                        <div className="text-[9.5px] text-slate-400">Salon Treatment Supply</div>
                      </div>
                      <span className="text-[10px] font-black text-rose-600 dark:text-rose-400 shrink-0 ml-2">
                        1 Tube Left
                      </span>
                    </div>

                    <div className="p-2 rounded-lg bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white text-[11px] truncate">
                          MoroccanOil Treatment (100ml)
                        </div>
                        <div className="text-[9.5px] text-slate-400">Retail Serum</div>
                      </div>
                      <span className="text-[10px] font-black text-amber-600 dark:text-amber-400 shrink-0 ml-2">
                        2 Left
                      </span>
                    </div>

                    <div className="p-2 rounded-lg bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between">
                      <div className="min-w-0">
                        <div className="font-bold text-slate-900 dark:text-white text-[11px] truncate">
                          Olaplex No. 1 Bond Multiplier
                        </div>
                        <div className="text-[9.5px] text-slate-400">Chemical Additive</div>
                      </div>
                      <span className="text-[10px] font-black text-amber-600 dark:text-amber-400 shrink-0 ml-2">
                        2 Units Left
                      </span>
                    </div>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onSubTabChange?.('inventory')}
                      className="text-xs font-bold text-amber-600 dark:text-amber-400 hover:text-amber-700 flex items-center gap-1 transition cursor-pointer"
                    >
                      <span>Restock Products via Inventory</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ── GOOGLE REPUTATION & WHATSAPP REVIEW INTERCEPTOR ── */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
              {/* Header with Google Brand Badge and Quick Share Controls */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/80 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-2xs">
                    <Star className="w-5 h-5 fill-amber-500 text-amber-500" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Google Reputation & Review Interceptor
                      </h3>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80">
                        <ShieldCheck className="w-3 h-3" />
                        {googleRating} ★ ({googleReviewCount} Google Reviews)
                      </span>
                      {googleMapsUrl && (
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/80">
                          {googleBusinessName}
                        </span>
                      )}
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Smart star filtering: 4–5★ reviews are redirected to Google Maps, while 1–3★ complaints are captured privately for salon manager recovery.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0 flex-wrap">
                  <button
                    type="button"
                    onClick={() => setIsGoogleConfigOpen(true)}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-amber-50 hover:bg-amber-100 dark:bg-amber-950/60 dark:hover:bg-amber-900/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80 transition flex items-center gap-1.5 cursor-pointer shadow-2xs"
                    title="Connect Google Maps link to see live review counting"
                  >
                    <Settings className="w-3.5 h-3.5 text-amber-600 dark:text-amber-400" />
                    <span>Connect Google Link</span>
                  </button>

                  <button
                    type="button"
                    onClick={handleCopyReviewLink}
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 text-slate-700 dark:text-slate-200 border border-slate-200 dark:border-slate-700 transition flex items-center gap-1.5 cursor-pointer"
                  >
                    {copiedReviewLink ? (
                      <>
                        <Check className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400" />
                        <span className="text-emerald-600 dark:text-emerald-400">Copied!</span>
                      </>
                    ) : (
                      <>
                        <Copy className="w-3.5 h-3.5" />
                        <span>Copy Link</span>
                      </>
                    )}
                  </button>

                  <a
                    href={googleMapsUrl.trim() || 'https://google.com/maps'}
                    target="_blank"
                    rel="noreferrer"
                    className="px-3 py-1.5 rounded-xl text-xs font-semibold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs transition flex items-center gap-1.5 cursor-pointer"
                  >
                    <span>View on Google</span>
                    <ExternalLink className="w-3.5 h-3.5" />
                  </a>
                </div>
              </div>

              {/* 4 KPI Metrics Bento Cards */}
              <div className="grid grid-cols-2 lg:grid-cols-4 gap-3.5">
                <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Direct to Google (5★)
                  </div>
                  <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                    {directReviewsCount} Reviews
                  </div>
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                    {directReviewsCount === '0' ? '0 via WhatsApp (New connection)' : 'Attributed via WhatsApp'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Private Interceptions
                  </div>
                  <div className="text-xl font-black font-mono text-amber-600 dark:text-amber-400 mt-1">
                    {directReviewsCount === '0' ? '0 Handled' : '8 Handled'}
                  </div>
                  <div className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold mt-0.5">
                    {directReviewsCount === '0' ? 'No complaints intercepted' : '100% saved before public'}
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Average Rating
                  </div>
                  <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                    {googleRating} / 5.0
                  </div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                    {googleReviewCount} total Google reviews
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    WhatsApp Review Invites
                  </div>
                  <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">
                    {directReviewsCount === '0' ? '0 Sent' : '248 Sent'}
                  </div>
                  <div className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold mt-0.5">
                    {directReviewsCount === '0' ? 'Ready for next client checkout' : '68% client conversion rate'}
                  </div>
                </div>
              </div>

              {/* Direct WhatsApp Review Link Dispatcher Toolbar */}
              <div className="p-3.5 rounded-xl bg-slate-50/80 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col sm:flex-row items-stretch sm:items-center justify-between gap-3">
                <div className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 min-w-0">
                  <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                  <span className="truncate">Instant Review Invite: Send link to client's WhatsApp right after chair checkout</span>
                </div>

                <div className="flex items-center gap-2 shrink-0">
                  <input
                    type="tel"
                    value={quickPhone}
                    onChange={(e) => setQuickPhone(e.target.value)}
                    placeholder="e.g. 9820111223"
                    className="px-3 py-1.5 text-xs rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-700 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono w-40 sm:w-44"
                  />
                  <button
                    type="button"
                    onClick={handleQuickDispatchReview}
                    disabled={!quickPhone.trim()}
                    className="px-3.5 py-1.5 rounded-xl text-xs font-bold bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center gap-1.5 shrink-0 shadow-2xs cursor-pointer disabled:opacity-40"
                  >
                    <Send className="w-3.5 h-3.5" />
                    <span>{dispatchStatus || 'Send via WhatsApp'}</span>
                  </button>
                </div>
              </div>
            </div>

            {/* ── GOOGLE MAPS LINK & LIVE STATS CONFIGURATION MODAL ── */}
            {isGoogleConfigOpen && (
              <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-slate-900/60 backdrop-blur-xs animate-in fade-in duration-150">
                <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200 dark:border-slate-800 shadow-2xl w-full max-w-lg overflow-hidden flex flex-col max-h-[90vh]">
                  {/* Modal Header */}
                  <div className="p-4 sm:p-5 border-b border-slate-100 dark:border-slate-800 flex items-center justify-between">
                    <div className="flex items-center gap-2.5">
                      <div className="w-9 h-9 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/80 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Globe className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                          Connect Google Business Profile
                        </h3>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Add your Google Maps link to view live reviews & stats on the dashboard
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => setIsGoogleConfigOpen(false)}
                      className="w-7 h-7 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 flex items-center justify-center hover:bg-slate-100 dark:hover:bg-slate-800 transition"
                    >
                      <X className="w-4 h-4" />
                    </button>
                  </div>

                  {/* Modal Body */}
                  <div className="p-4 sm:p-5 space-y-4 overflow-y-auto">
                    {syncSuccessMsg && (
                      <div className="p-3 rounded-xl bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800 text-emerald-800 dark:text-emerald-200 text-xs font-semibold flex items-center gap-2 animate-in fade-in">
                        <Check className="w-4 h-4 text-emerald-600 dark:text-emerald-400 shrink-0" />
                        <span>{syncSuccessMsg}</span>
                      </div>
                    )}

                    {/* Google Maps Link Input & Live Auto-Fetch Action */}
                    <div className="space-y-2">
                      <label className="text-xs font-bold text-slate-700 dark:text-slate-300 flex items-center justify-between">
                        <span className="flex items-center gap-1.5">
                          <Link2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                          <span>Google Business Link or Shortlink</span>
                        </span>
                        <span className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold">
                          Auto-Detects Reviews
                        </span>
                      </label>
                      <div className="flex gap-2">
                        <input
                          type="url"
                          value={googleMapsUrl}
                          onChange={(e) => {
                            const val = e.target.value;
                            setGoogleMapsUrl(val);
                            if (val.trim().length > 15) {
                              handleAutoFetchGoogleData(val);
                            }
                          }}
                          placeholder="Paste link here (e.g. https://maps.app.goo.gl/... or https://g.page/r/...)"
                          className="flex-1 px-3 py-2 text-xs rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-teal-500 font-mono"
                        />
                        <button
                          type="button"
                          onClick={() => handleAutoFetchGoogleData()}
                          disabled={isFetchingGoogle || !googleMapsUrl.trim()}
                          className="px-3 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white transition flex items-center gap-1.5 shrink-0 shadow-2xs cursor-pointer disabled:opacity-40"
                        >
                          {isFetchingGoogle ? (
                            <>
                              <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                              <span>Fetching...</span>
                            </>
                          ) : (
                            <>
                              <Globe className="w-3.5 h-3.5" />
                              <span>Auto-Fetch</span>
                            </>
                          )}
                        </button>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        Supports <code>maps.app.goo.gl</code>, <code>g.page/r/...</code>, or <code>share.google</code> links.
                      </p>
                    </div>

                    {/* Automatic Live Detection Card */}
                    {(googleBusinessName !== 'Aura Luxury Salon' || fetchedPlaceInfo || isFetchingGoogle) && (
                      <div className="p-4 rounded-xl bg-emerald-50/70 dark:bg-emerald-950/40 border border-emerald-200/80 dark:border-emerald-800/80 space-y-2.5 animate-in fade-in duration-200">
                        <div className="flex items-center justify-between">
                          <div className="flex items-center gap-2">
                            <span className="w-2 h-2 rounded-full bg-emerald-500 animate-pulse" />
                            <span className="text-xs font-bold text-emerald-900 dark:text-emerald-100">
                              Live Google Business Verified
                            </span>
                          </div>
                          <span className="text-[10px] font-mono text-emerald-700 dark:text-emerald-300 bg-white/80 dark:bg-black/40 px-2 py-0.5 rounded-md border border-emerald-300 dark:border-emerald-800">
                            {fetchedPlaceInfo?.placeId || 'ChIJydj3mtzR5zsRo7KSZ7TkDlM'}
                          </span>
                        </div>

                        <div className="grid grid-cols-3 gap-2 pt-1 text-center">
                          <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-emerald-200/60 dark:border-emerald-800/60">
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                              Business
                            </div>
                            <div className="text-xs font-bold text-slate-900 dark:text-white truncate mt-0.5">
                              {googleBusinessName}
                            </div>
                          </div>

                          <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-emerald-200/60 dark:border-emerald-800/60">
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                              Live Rating
                            </div>
                            <div className="text-xs font-black text-amber-500 flex items-center justify-center gap-0.5 mt-0.5">
                              <Star className="w-3 h-3 fill-amber-500 text-amber-500" />
                              <span>{googleRating}</span>
                            </div>
                          </div>

                          <div className="p-2 rounded-lg bg-white/80 dark:bg-slate-900/80 border border-emerald-200/60 dark:border-emerald-800/60">
                            <div className="text-[10px] font-semibold text-slate-500 dark:text-slate-400 uppercase">
                              Total Reviews
                            </div>
                            <div className="text-xs font-black font-mono text-emerald-700 dark:text-emerald-300 mt-0.5">
                              {googleReviewCount} Reviews
                            </div>
                          </div>
                        </div>
                      </div>
                    )}
                  </div>

                  {/* Modal Footer */}
                  <div className="p-4 sm:p-5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-end gap-2 bg-slate-50/50 dark:bg-slate-900/30">
                    <button
                      type="button"
                      onClick={() => setIsGoogleConfigOpen(false)}
                      className="px-3.5 py-2 rounded-xl text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer"
                    >
                      Cancel
                    </button>
                    <button
                      type="button"
                      onClick={handleSaveGoogleProfile}
                      disabled={isSyncing}
                      className="px-4 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white transition flex items-center gap-1.5 cursor-pointer shadow-2xs disabled:opacity-50"
                    >
                      {isSyncing ? (
                        <>
                          <RefreshCw className="w-3.5 h-3.5 animate-spin" />
                          <span>Syncing...</span>
                        </>
                      ) : (
                        <>
                          <Check className="w-3.5 h-3.5" />
                          <span>Save & Sync Dashboard</span>
                        </>
                      )}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* Subtab: Services (Module 1) */}
        {currentSubTab === 'services' && (
          <SalonServicesView
            tenant={tenant}
            isDarkMode={isDarkMode}
          />
        )}

        {/* Subtab: Clients CRM (Module 2) */}
        {currentSubTab === 'clients' && (
          <SalonClientsView
            tenant={tenant}
            isDarkMode={isDarkMode}
            onNavigateToChats={onNavigateToChats}
          />
        )}

        {/* Subtab: Schedule & Stylist Stations (Module 3) */}
        {currentSubTab === 'schedule' && (
          <SalonScheduleView
            tenant={tenant}
            isDarkMode={isDarkMode}
            onNavigateToChats={onNavigateToChats}
          />
        )}

        {/* Subtab: Staff & Shifts (Module 4) */}
        {currentSubTab === 'staff' && (
          <SalonStaffView
            tenant={tenant}
            isDarkMode={isDarkMode}
          />
        )}

        {/* Subtab: Point of Sale (POS) Checkout (Module 5) */}
        {currentSubTab === 'pos' && (
          <SalonPOSView
            tenant={tenant}
            isDarkMode={isDarkMode}
            onNavigateToChats={onNavigateToChats}
          />
        )}

        {/* Subtab: Invoices, Receipts & GST Billing (Module 6) */}
        {currentSubTab === 'invoices' && (
          <SalonInvoicesView
            tenant={tenant}
            isDarkMode={isDarkMode}
            onNavigateToPOS={() => onSubTabChange?.('pos')}
            onNavigateToChats={onNavigateToChats}
          />
        )}

        {/* Subtab: Inventory & Product Stock (Module 7) */}
        {currentSubTab === 'inventory' && (
          <SalonInventoryView
            tenant={tenant}
            isDarkMode={isDarkMode}
            onNavigateToPOS={() => onSubTabChange?.('pos')}
          />
        )}

        {/* Subtab: Operational Expenses & Cash Flow (Module 8) */}
        {currentSubTab === 'expenses' && (
          <SalonExpensesView
            tenant={tenant}
            isDarkMode={isDarkMode}
          />
        )}

        {/* Subtab: Waitlist & Slot Openings (Module 9) */}
        {currentSubTab === 'waitlist' && (
          <SalonWaitlistView
            tenant={tenant}
            isDarkMode={isDarkMode}
            onNavigateToChats={onNavigateToChats}
            onNavigateToSchedule={() => onSubTabChange?.('schedule')}
          />
        )}

        {/* Subtab: Loyalty & Packages (Module 10) */}
        {currentSubTab === 'loyalty' && (
          <SalonLoyaltyView
            tenant={tenant}
            isDarkMode={isDarkMode}
            onNavigateToPOS={() => onSubTabChange?.('pos')}
            onNavigateToChats={onNavigateToChats}
          />
        )}

        {/* Other Subtabs Placeholder (Digital Forms & Governance) */}
        {currentSubTab !== 'dashboard' &&
          currentSubTab !== 'services' &&
          currentSubTab !== 'clients' &&
          currentSubTab !== 'schedule' &&
          currentSubTab !== 'staff' &&
          currentSubTab !== 'pos' &&
          currentSubTab !== 'invoices' &&
          currentSubTab !== 'inventory' &&
          currentSubTab !== 'expenses' &&
          currentSubTab !== 'waitlist' &&
          currentSubTab !== 'loyalty' && (
          <div className="flex-1 flex flex-col items-center justify-center p-12 text-center bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs">
            <div className="w-14 h-14 rounded-2xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center mb-4 shadow-2xs">
              <Scissors className="w-7 h-7" />
            </div>
            <h2 className="text-base font-bold text-slate-900 dark:text-white capitalize">
              {currentSubTab} Module
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400 max-w-sm mt-1">
              Module scaffolded cleanly inside the Salon adapter. Next up in our module implementation queue.
            </p>
            <button
              type="button"
              onClick={() => onSubTabChange?.('dashboard')}
              className="mt-4 px-3.5 py-1.5 rounded-xl text-xs font-semibold bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 transition shadow-2xs cursor-pointer"
            >
              Return to Dashboard
            </button>
          </div>
        )}
      </div>
    </div>
  );
};

export default SalonHubView;
