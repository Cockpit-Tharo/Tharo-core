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
  MessageSquare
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

  const handleCopyReviewLink = () => {
    navigator.clipboard?.writeText('https://tharo.me/review/aura-luxury-salon');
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
            {/* Top 4 KPI Pulse Cards (Numbers-first, identical box heights) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs min-h-[108px] flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                  <span>Today's Bookings</span>
                  <CalendarDays className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">12 Nos</div>
                <div className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold flex items-center gap-1.5 mt-0.5">
                  <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
                  <span>3 In Service Chair Now</span>
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs min-h-[108px] flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                  <span>Gross Service Sales</span>
                  <CreditCard className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">₹18,450</div>
                <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                  +14% vs yesterday
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs min-h-[108px] flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                  <span>Active Stylists</span>
                  <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">5 On Duty</div>
                <div className="text-[11px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                  2 Stations Available
                </div>
              </div>

              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs min-h-[108px] flex flex-col justify-between">
                <div className="flex items-center justify-between text-slate-500 text-xs font-bold uppercase tracking-wider">
                  <span>Standby Waitlist</span>
                  <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
                </div>
                <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">4 Clients</div>
                <div className="text-[11px] text-amber-600 dark:text-amber-400 font-semibold mt-0.5">
                  1 Open Cancellation Slot
                </div>
              </div>
            </div>

            {/* Treatment Menu & Catalog Bento Banner */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-teal-500/20 shadow-2xs flex flex-col sm:flex-row items-start sm:items-center justify-between gap-4">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 shadow-2xs">
                  <Scissors className="w-5 h-5" />
                </div>
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                    Salon Adapter Active: Treatment Menu & Pricing
                  </h3>
                  <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                    Manage treatments, packages, durations, stylist commission splits, and WhatsApp catalog discovery.
                  </p>
                </div>
              </div>

              <button
                type="button"
                onClick={() => onSubTabChange?.('services')}
                className="px-3.5 py-2 rounded-xl text-xs font-bold bg-teal-600 hover:bg-teal-700 text-white shadow-2xs transition flex items-center gap-1.5 cursor-pointer shrink-0"
              >
                <span>Open Service Menu</span>
                <ArrowRight className="w-3.5 h-3.5" />
              </button>
            </div>

            {/* Stylist Stations & Live Service Queue */}
            <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
              <div className="lg:col-span-2 p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3.5 flex flex-col justify-between">
                <div className="flex items-center justify-between">
                  <div>
                    <h3 className="text-sm font-bold text-slate-900 dark:text-white">Live Salon Station Queue</h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      Current clients in chair and upcoming appointments
                    </p>
                  </div>
                  <span className="text-xs font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 border border-teal-200/80 dark:border-teal-800/80">
                    Real-time
                  </span>
                </div>

                <div className="space-y-2.5">
                  {[
                    { name: 'Kavita Sundaram', service: 'Balayage & Hair Spa', stylist: 'Simran (Station 2)', time: '11:30 AM', status: 'In Chair', statusColor: 'bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/80' },
                    { name: 'Rohan Deshmukh', service: 'Beard Sculpt & Fade', stylist: 'Rahul (Station 1)', time: '12:00 PM', status: 'Checked In', statusColor: 'bg-blue-50 dark:bg-blue-950/60 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/80' },
                    { name: 'Ananya Sharma', service: 'Hydra Facial & Glow', stylist: 'Priya (Spa Room 1)', time: '12:30 PM', status: 'Confirmed', statusColor: 'bg-slate-100 dark:bg-slate-800 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700' }
                  ].map((q, idx) => (
                    <div
                      key={idx}
                      className="p-3 rounded-xl bg-slate-50/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex items-center justify-between"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{q.name}</div>
                        <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                          {q.service} • {q.stylist}
                        </div>
                      </div>
                      <div className="flex items-center gap-3 shrink-0 ml-3">
                        <span className="text-xs font-mono font-medium text-slate-500 dark:text-slate-400">{q.time}</span>
                        <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${q.statusColor}`}>
                          {q.status}
                        </span>
                      </div>
                    </div>
                  ))}
                </div>
              </div>

              {/* Stylist Roster Card */}
              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3.5 flex flex-col justify-between">
                <div>
                  <h3 className="text-sm font-bold text-slate-900 dark:text-white">Active Stylist Roster</h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">Today's station assignments</p>
                </div>

                <div className="space-y-2.5">
                  {[
                    { name: 'Rahul M.', role: 'Senior Stylist', station: 'Station 1', status: 'In Chair' },
                    { name: 'Simran K.', role: 'Color Specialist', station: 'Station 2', status: 'In Chair' },
                    { name: 'Priya N.', role: 'Skin Aesthetician', station: 'Spa Room 1', status: 'Available' },
                    { name: 'Arjun P.', role: 'Stylist & Grooming', station: 'Station 3', status: 'Available' }
                  ].map((s, idx) => (
                    <div
                      key={idx}
                      className="flex items-center justify-between p-2.5 rounded-xl bg-slate-50/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800"
                    >
                      <div className="min-w-0">
                        <div className="text-xs font-bold text-slate-900 dark:text-white truncate">{s.name}</div>
                        <div className="text-[10px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">{s.role} • {s.station}</div>
                      </div>
                      <span className={`text-[9.5px] font-semibold px-2 py-0.5 rounded-full shrink-0 ml-2 ${
                        s.status === 'In Chair'
                          ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80'
                          : 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80'
                      }`}>
                        {s.status}
                      </span>
                    </div>
                  ))}
                </div>
              </div>
            </div>

            {/* ── GOOGLE REPUTATION & REVIEW INTERCEPTOR (Executive Cockpit Section) ── */}
            <div className="p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-5">
              {/* Header with Google Brand Badge and Quick Share Controls */}
              <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 pb-4 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-start gap-3">
                  <div className="w-10 h-10 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/80 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0 shadow-2xs">
                    <Star className="w-5 h-5 fill-amber-500 text-amber-500" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Google Reputation & Review Interceptor
                      </h3>
                      <span className="inline-flex items-center gap-1 text-[11px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80">
                        <ShieldCheck className="w-3 h-3" />
                        4.9 ★ Top Rated
                      </span>
                    </div>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Smart star filtering: 4–5★ reviews are redirected to Google Maps, while 1–3★ complaints are captured privately for salon manager recovery.
                    </p>
                  </div>
                </div>

                <div className="flex items-center gap-2 shrink-0">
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
                    href="https://google.com/maps"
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
                  <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">142 Reviews</div>
                  <div className="text-[10px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
                    +18 verified this week
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Private Interceptions
                  </div>
                  <div className="text-xl font-black font-mono text-amber-600 dark:text-amber-400 mt-1">8 Handled</div>
                  <div className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold mt-0.5">
                    100% saved before public
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    Average Rating
                  </div>
                  <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">4.9 / 5.0</div>
                  <div className="text-[10px] text-slate-500 dark:text-slate-400 font-medium mt-0.5">
                    186 total client ratings
                  </div>
                </div>

                <div className="p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col justify-between">
                  <div className="text-[11px] font-bold uppercase tracking-wider text-slate-500">
                    WhatsApp Review Invites
                  </div>
                  <div className="text-xl font-black font-mono text-slate-900 dark:text-white mt-1">248 Sent</div>
                  <div className="text-[10px] text-teal-600 dark:text-teal-400 font-semibold mt-0.5">
                    68% client conversion rate
                  </div>
                </div>
              </div>

              {/* Intercepted Negative Feedback Inbox (Client Recovery) */}
              <div className="space-y-2.5">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                      Private Feedback Inbox (Intercepted Complaints)
                    </h4>
                    <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80">
                      Prevented from Google
                    </span>
                  </div>
                  <span className="text-[11px] text-slate-500 dark:text-slate-400">
                    Direct client resolution channel
                  </span>
                </div>

                <div className="space-y-2">
                  {[
                    {
                      name: 'Sneha Kapur',
                      phone: '+91 98451 22910',
                      rating: 3,
                      date: 'Today, 11:45 AM',
                      service: 'Balayage & Hair Spa',
                      stylist: 'Simran K.',
                      feedback: 'Stylist was 20 minutes late to start. Treatment was great but wait time threw off my schedule.',
                      resolutionStatus: 'Resolved',
                      actionTaken: 'Complimentary ₹250 Blow-dry voucher dispatched'
                    },
                    {
                      name: 'Amit Patel',
                      phone: '+91 98210 77412',
                      rating: 2,
                      date: 'Yesterday, 04:15 PM',
                      service: 'Beard Sculpt & Charcoal Steam',
                      stylist: 'Rahul M.',
                      feedback: 'The AC vent near Chair 1 was dripping water on my shoe. Please fix the unit.',
                      resolutionStatus: 'Under Review',
                      actionTaken: 'Manager called client & maintenance repaired HVAC unit'
                    }
                  ].map((item, idx) => (
                    <div
                      key={idx}
                      className="p-3.5 rounded-xl bg-slate-50/60 dark:bg-slate-900/60 border border-slate-200/60 dark:border-slate-800 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3"
                    >
                      <div className="min-w-0 space-y-1">
                        <div className="flex items-center gap-2 flex-wrap">
                          <span className="text-xs font-bold text-slate-900 dark:text-white">{item.name}</span>
                          <span className="text-[11px] font-mono text-slate-500 dark:text-slate-400">{item.phone}</span>
                          <div className="flex items-center text-amber-500 text-xs">
                            {Array.from({ length: 5 }).map((_, sIdx) => (
                              <Star
                                key={sIdx}
                                className={`w-3 h-3 ${sIdx < item.rating ? 'fill-amber-400 text-amber-400' : 'text-slate-300 dark:text-slate-700'}`}
                              />
                            ))}
                          </div>
                          <span className="text-[10px] text-slate-400 dark:text-slate-500">• {item.date}</span>
                        </div>

                        <p className="text-xs text-slate-700 dark:text-slate-300 italic">
                          &ldquo;{item.feedback}&rdquo;
                        </p>

                        <div className="text-[11px] text-slate-500 dark:text-slate-400 flex items-center gap-1.5 flex-wrap">
                          <span>{item.service} ({item.stylist})</span>
                          <span>•</span>
                          <span className="text-teal-600 dark:text-teal-400 font-semibold">{item.actionTaken}</span>
                        </div>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <span
                          className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                            item.resolutionStatus === 'Resolved'
                              ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80'
                              : 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80'
                          }`}
                        >
                          {item.resolutionStatus}
                        </span>

                        <button
                          type="button"
                          onClick={() => onNavigateToChats?.()}
                          className="px-2.5 py-1 rounded-lg text-xs font-semibold bg-emerald-600 hover:bg-emerald-700 text-white transition flex items-center gap-1 cursor-pointer"
                        >
                          <MessageSquare className="w-3 h-3" />
                          <span>WhatsApp</span>
                        </button>
                      </div>
                    </div>
                  ))}
                </div>
              </div>
            </div>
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
