'use client';

import React, { useState, useEffect, useMemo } from 'react';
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
  TrendingDown,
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
  DollarSign,
  BarChart3,
  Lightbulb,
  Percent,
  Layers,
  Repeat,
  UserPlus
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
import { SalonFormsView } from './forms/SalonFormsView';

interface SalonHubViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  controlledSubTab?: string;
  onSubTabChange?: (subTab: string) => void;
  onSelectCustomer?: (customer: any) => void;
  onNavigateToChats?: () => void;
}

export type SalonTimeScope = 'day' | 'week' | 'month' | 'quarter' | 'year';
export type SalonChartMetricView = 'revenue_expense' | 'bookings_wait';

export interface SalonChartPoint {
  label: string;
  subLabel: string;
  revenue: number;
  expenses: number;
  bookings: number;
  waitMins: number;
  isPeak?: boolean;
  note?: string;
}

export interface SalonScopeData {
  scopeTitle: string;
  rangeLabel: string;
  scopeSubtitle: string;
  revenue: string;
  revenueRaw: number;
  servicesRev: string;
  retailRev: string;
  revGrowth: string;
  expenses: string;
  expensesRaw: number;
  expenseDetails: string;
  expenseRatio: string;
  netProfit: string;
  netProfitRaw: number;
  marginPct: string;
  marginBadge: string;
  bookings: string;
  bookingsRaw: number;
  bookingsDetail: string;
  bookingsFulfillment: string;
  avgWaitMins: string;
  avgWaitDetail: string;
  avgWaitStatus: string;
  recommendationTitle: string;
  recommendationIdea: string;
  points: SalonChartPoint[];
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

  // Time Horizon and Comparative Analytics State (Salon Dashboard)
  const [timeScope, setTimeScope] = useState<SalonTimeScope>('day');
  const [chartMetricView, setChartMetricView] = useState<SalonChartMetricView>('revenue_expense');
  const [selectedChartIdx, setSelectedChartIdx] = useState<number | null>(null);

  // Dynamic Metrics and Comparative Chart Telemetry by Time Horizon
  const currentScopeData: SalonScopeData = useMemo(() => {
    switch (timeScope) {
      case 'day':
        return {
          scopeTitle: "Today's Salon Pulse & Operations",
          rangeLabel: "Today • Live Telemetry",
          scopeSubtitle: "Real-time earnings, station expenses, appointments flow & queue wait times",
          revenue: '₹18,450',
          revenueRaw: 18450,
          servicesRev: '₹14,850',
          retailRev: '₹3,600',
          revGrowth: '+14.2% vs yesterday',
          expenses: '₹4,200',
          expensesRaw: 4200,
          expenseDetails: 'Supplies: ₹2,100 • Utilities: ₹1,400 • Laundry: ₹700',
          expenseRatio: '22.8% of Gross',
          netProfit: '₹14,250',
          netProfitRaw: 14250,
          marginPct: '77.2%',
          marginBadge: 'High Net Margin',
          bookings: '12 Bookings',
          bookingsRaw: 12,
          bookingsDetail: '8 Completed • 3 In Chair • 1 Next',
          bookingsFulfillment: '92% On-time Rate',
          avgWaitMins: '14 Mins',
          avgWaitDetail: 'Check-in to chair seating',
          avgWaitStatus: '4 clients waiting now',
          recommendationTitle: 'Afternoon Peak Chair Turnaround',
          recommendationIdea: 'Peak salon chair turnover occurs between 5:00 PM – 7:00 PM (generating ₹5,100, 27.6% of day). Recommended: Pre-sanitize Station 2 and prep color bowls by 4:45 PM to compress client waiting times below 10 mins.',
          points: [
            { label: '9 - 11 AM', subLabel: 'Morning Open', revenue: 2400, expenses: 600, bookings: 2, waitMins: 10, note: 'Blowouts & cuts' },
            { label: '11 - 1 PM', subLabel: 'Midday Wave', revenue: 4800, expenses: 1100, bookings: 3, waitMins: 16, note: 'Hair spa & colors' },
            { label: '1 - 3 PM', subLabel: 'Post Lunch', revenue: 2150, expenses: 500, bookings: 2, waitMins: 12, note: 'Beard trim & quick styling' },
            { label: '3 - 5 PM', subLabel: 'Afternoon Intake', revenue: 3200, expenses: 700, bookings: 2, waitMins: 14, note: 'Facials & root touchups' },
            { label: '5 - 7 PM', subLabel: 'Peak Rush', revenue: 5100, expenses: 900, bookings: 3, waitMins: 18, isPeak: true, note: 'Balayage & full treatments' },
            { label: '7 - 9 PM', subLabel: 'Evening Winddown', revenue: 800, expenses: 400, bookings: 0, waitMins: 8, note: 'Walk-in consultations' }
          ]
        };

      case 'week':
        return {
          scopeTitle: 'Weekly Revenue Velocity & Expense Ratio',
          rangeLabel: 'This Week (Mon - Sun)',
          scopeSubtitle: 'Mon-to-Sun revenue velocity, supplies consumption, and station throughput',
          revenue: '₹1,28,400',
          revenueRaw: 128400,
          servicesRev: '₹1,02,200',
          retailRev: '₹26,200',
          revGrowth: '+12.4% vs last week',
          expenses: '₹29,800',
          expensesRaw: 29800,
          expenseDetails: 'Supplies: ₹17,200 • Power & Overheads: ₹8,600 • Laundry: ₹4,000',
          expenseRatio: '23.2% of Gross',
          netProfit: '₹98,600',
          netProfitRaw: 98600,
          marginPct: '76.8%',
          marginBadge: 'Strong Profitability',
          bookings: '84 Bookings',
          bookingsRaw: 84,
          bookingsDetail: '76 Served • 8 Walk-Ins Queued',
          bookingsFulfillment: '91% Show Rate',
          avgWaitMins: '15 Mins',
          avgWaitDetail: 'Weekly average across 8 chairs',
          avgWaitStatus: 'Weekend surge peaked at 21m',
          recommendationTitle: 'Weekend Surge & Off-Peak Midweek Glow',
          recommendationIdea: 'Friday through Sunday delivers 54.7% of weekly earnings (₹70,200) with an 81% net margin. Recommended: Introduce a Tue-Wed "Midweek Glow" bundle at 15% off to lift Tuesday chair utilization by 22%.',
          points: [
            { label: 'Mon', subLabel: '2 Nov', revenue: 12400, expenses: 3200, bookings: 8, waitMins: 11, note: 'Steady walk-ins' },
            { label: 'Tue', subLabel: '3 Nov', revenue: 14100, expenses: 3400, bookings: 9, waitMins: 12, note: 'Midweek touch-ups' },
            { label: 'Wed', subLabel: '4 Nov', revenue: 16500, expenses: 3800, bookings: 11, waitMins: 14, note: 'Spa & facial packages' },
            { label: 'Thu', subLabel: '5 Nov', revenue: 15200, expenses: 3500, bookings: 10, waitMins: 13, note: 'Pre-weekend prep' },
            { label: 'Fri', subLabel: '6 Nov', revenue: 22800, expenses: 5100, bookings: 15, waitMins: 18, note: 'Evening styling surge' },
            { label: 'Sat', subLabel: '7 Nov', revenue: 26500, expenses: 5900, bookings: 18, waitMins: 21, isPeak: true, note: 'Bridal & full coloring rush' },
            { label: 'Sun', subLabel: '8 Nov', revenue: 20900, expenses: 4900, bookings: 13, waitMins: 16, note: 'Family grooming & packages' }
          ]
        };

      case 'month':
        return {
          scopeTitle: 'Monthly Cash Flow, Inventory Burn & Margin',
          rangeLabel: 'This Month (November 2026)',
          scopeSubtitle: '30-day performance trends, retail take-home margin, and client retention',
          revenue: '₹5,48,000',
          revenueRaw: 548000,
          servicesRev: '₹4,36,000',
          retailRev: '₹1,12,000',
          revGrowth: '+15.8% vs last month',
          expenses: '₹1,22,500',
          expensesRaw: 122500,
          expenseDetails: 'Color & Chemicals: ₹64,000 • Rent & Power: ₹46,500 • Misc: ₹12,000',
          expenseRatio: '22.3% of Gross',
          netProfit: '₹4,25,500',
          netProfitRaw: 425500,
          marginPct: '77.6%',
          marginBadge: 'Healthy Operating Margin',
          bookings: '364 Bookings',
          bookingsRaw: 364,
          bookingsDetail: '342 Completed • 22 Rescheduled',
          bookingsFulfillment: '94% Client Turnout',
          avgWaitMins: '15 Mins',
          avgWaitDetail: 'Consistent across 4 working weeks',
          avgWaitStatus: 'Well managed queue buffer',
          recommendationTitle: 'Retail Product Margin Leverage',
          recommendationIdea: 'Retail haircare (MoroccanOil, Shampoos) contributed ₹1,12,000 (20.4% of total earnings) with zero added labor cost. Recommended: Offer stylists a 5% retail commission kicker to push retail share past 25% next month.',
          points: [
            { label: 'Week 1', subLabel: 'Days 1-7', revenue: 124000, expenses: 28500, bookings: 82, waitMins: 14, note: 'Solid month start' },
            { label: 'Week 2', subLabel: 'Days 8-14', revenue: 132500, expenses: 30000, bookings: 88, waitMins: 15, note: 'Color re-touches' },
            { label: 'Week 3', subLabel: 'Days 15-21', revenue: 138000, expenses: 31200, bookings: 92, waitMins: 16, note: 'Pre-festive bookings' },
            { label: 'Week 4', subLabel: 'Days 22-30', revenue: 153500, expenses: 32800, bookings: 102, waitMins: 16, isPeak: true, note: 'Festive bridal peak' }
          ]
        };

      case 'quarter':
        return {
          scopeTitle: 'Quarterly Performance, Seasonal Trends & Growth',
          rangeLabel: 'Current Quarter (Q4: Oct - Dec)',
          scopeSubtitle: '90-day macro velocity, inventory procurement cycles, and seasonal bridal trends',
          revenue: '₹16,95,000',
          revenueRaw: 1695000,
          servicesRev: '₹13,50,000',
          retailRev: '₹3,45,000',
          revGrowth: '+18.2% vs Q3',
          expenses: '₹3,78,000',
          expensesRaw: 378000,
          expenseDetails: 'Bulk Stock Reorders: ₹2,02,000 • Overheads: ₹1,44,000 • Equipment: ₹32,000',
          expenseRatio: '22.3% of Gross',
          netProfit: '₹13,17,000',
          netProfitRaw: 1317000,
          marginPct: '77.7%',
          marginBadge: 'Exceptional Cash Yield',
          bookings: '1,126 Bookings',
          bookingsRaw: 1126,
          bookingsDetail: '1,065 Fulfilled • 61 No-shows',
          bookingsFulfillment: '94.6% Fulfillment',
          avgWaitMins: '15 Mins',
          avgWaitDetail: 'Fast chair turnaround maintained',
          avgWaitStatus: 'Queue buffer stable',
          recommendationTitle: 'Bridal Season Advance Slot Reservation',
          recommendationIdea: 'Q4 wedding and festive demand expanded average invoice size by 18.2% (₹2,850 avg ticket). Recommended: Secure early December wedding bookings with a 20% advance token to prevent weekend slot hogging.',
          points: [
            { label: 'Oct (M1)', subLabel: 'Festival Intake', revenue: 515000, expenses: 116000, bookings: 344, waitMins: 15, note: 'Diwali rush surge' },
            { label: 'Nov (M2)', subLabel: 'Current Month', revenue: 548000, expenses: 122500, bookings: 364, waitMins: 15, note: 'Post-festive maintenance' },
            { label: 'Dec (M3)', subLabel: 'Bridal Peak (Est)', revenue: 632000, expenses: 139500, bookings: 418, waitMins: 16, isPeak: true, note: 'Wedding season apex' }
          ]
        };

      case 'year':
        return {
          scopeTitle: 'Annual Salon Growth, Profitability & Expansion',
          rangeLabel: 'Fiscal Year (2026 - 2027)',
          scopeSubtitle: '12-month consolidated revenue, annual product consumption, and chair utilization',
          revenue: '₹68,40,000',
          revenueRaw: 6840000,
          servicesRev: '₹54,20,000',
          retailRev: '₹14,20,000',
          revGrowth: '+22.4% YoY Growth',
          expenses: '₹14,90,000',
          expensesRaw: 1490000,
          expenseDetails: 'Chemicals & Supplies: ₹7,95,000 • Facility & Rent: ₹5,55,000 • Maintenance: ₹1,40,000',
          expenseRatio: '21.8% of Gross',
          netProfit: '₹53,50,000',
          netProfitRaw: 5350000,
          marginPct: '78.2%',
          marginBadge: 'Elite Net Margin',
          bookings: '4,490 Bookings',
          bookingsRaw: 4490,
          bookingsDetail: '4,280 Served • 210 Rescheduled',
          bookingsFulfillment: '95.3% Client Retention',
          avgWaitMins: '15.5 Mins',
          avgWaitDetail: 'Target benchmark < 18 mins achieved',
          avgWaitStatus: 'Zero client walk-outs',
          recommendationTitle: 'Annual Capacity & Weekend Expansion Horizon',
          recommendationIdea: 'Annual revenue crossed ₹68.4L with 80% average chair utilization. Weekend demand is saturated at 92%. Recommended: Add 2 auxiliary styling stations or extend Friday-Saturday hours to 10:00 PM to capture ₹9.5L in latent demand.',
          points: [
            { label: 'Apr', subLabel: 'M1', revenue: 480000, expenses: 112000, bookings: 320, waitMins: 14, note: 'Spring salon intake' },
            { label: 'May', subLabel: 'M2', revenue: 510000, expenses: 118000, bookings: 335, waitMins: 15, note: 'Summer hair care rush' },
            { label: 'Jun', subLabel: 'M3', revenue: 460000, expenses: 108000, bookings: 310, waitMins: 14, note: 'Monsoon scalp treatments' },
            { label: 'Jul', subLabel: 'M4', revenue: 490000, expenses: 114000, bookings: 325, waitMins: 14, note: 'Spa treatments & therapies' },
            { label: 'Aug', subLabel: 'M5', revenue: 540000, expenses: 120000, bookings: 355, waitMins: 15, note: 'Festive season kickoff' },
            { label: 'Sep', subLabel: 'M6', revenue: 560000, expenses: 122000, bookings: 370, waitMins: 15, note: 'Pre-wedding bookings' },
            { label: 'Oct', subLabel: 'M7', revenue: 580000, expenses: 125000, bookings: 385, waitMins: 16, note: 'Diwali festive surge' },
            { label: 'Nov', subLabel: 'M8', revenue: 610000, expenses: 129000, bookings: 405, waitMins: 16, note: 'Peak wedding schedules' },
            { label: 'Dec', subLabel: 'M9', revenue: 690000, expenses: 142000, bookings: 460, waitMins: 18, isPeak: true, note: 'Annual bridal peak' },
            { label: 'Jan', subLabel: 'M10', revenue: 550000, expenses: 120000, bookings: 365, waitMins: 15, note: 'New year glowups' },
            { label: 'Feb', subLabel: 'M11', revenue: 570000, expenses: 124000, bookings: 375, waitMins: 15, note: 'Valentine styling packages' },
            { label: 'Mar', subLabel: 'M12', revenue: 600000, expenses: 128000, bookings: 395, waitMins: 16, note: 'Fiscal year close' }
          ]
        };
    }
  }, [timeScope]);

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

  // Active Lobby Walk-ins for real-time seat assignment
  const [activeWaitlist, setActiveWaitlist] = useState([
    {
      id: 'wl_1',
      clientName: 'Meenakshi Sundaram',
      clientPhone: '+91 98201 11223',
      service: 'Keratin Express Blowout',
      stylist: 'Meera T.',
      waitTime: '8m wait'
    },
    {
      id: 'wl_2',
      clientName: 'Rajesh Kulkarni',
      clientPhone: '+91 98450 66778',
      service: 'Classic Scissor Cut & Beard Trim',
      stylist: 'Station 3 (First Avail)',
      waitTime: '14m wait'
    },
    {
      id: 'wl_3',
      clientName: 'Sneha Patel',
      clientPhone: '+91 99120 33445',
      service: 'Hydra-Oxygen Facial Glow',
      stylist: 'Priya N. (Spa Room 1)',
      waitTime: '22m wait'
    }
  ]);

  const handleSeatWaitlistClient = (item: typeof activeWaitlist[0]) => {
    const newAppt = {
      id: `appt_wl_${Date.now()}`,
      clientName: item.clientName,
      clientPhone: item.clientPhone,
      service: item.service,
      stylist: item.stylist.includes('(') ? item.stylist.split('(')[0].trim() : item.stylist,
      station: item.stylist.includes('Station') ? (item.stylist.match(/Station \d/)?.[0] || 'Station 3') : 'Station 2',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' }),
      price: 1250,
      status: 'in_chair',
      isVip: false
    };
    setStationQueue(prev => [newAppt, ...prev]);
    setActiveWaitlist(prev => prev.filter(w => w.id !== item.id));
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

  const [lowStockProducts, setLowStockProducts] = useState<Array<{
    _id: string;
    name: string;
    category: string;
    stockLevel: number;
    lowStockThreshold: number;
    volume?: string;
  }>>([]);

  useEffect(() => {
    const loadDashboardInventoryAlerts = () => {
      apiClient<{ success: boolean; products: any[] }>('/api/salon/products')
        .then(res => {
          if (res?.products) {
            const low = res.products
              .filter(p => Number(p.stockLevel ?? 0) <= Number(p.lowStockThreshold ?? 5))
              .sort((a, b) => Number(a.stockLevel ?? 0) - Number(b.stockLevel ?? 0));
            setLowStockProducts(low);
          }
        })
        .catch(() => {});
    };
    loadDashboardInventoryAlerts();
    window.addEventListener('salon-inventory-updated', loadDashboardInventoryAlerts);
    return () => window.removeEventListener('salon-inventory-updated', loadDashboardInventoryAlerts);
  }, [tenant?.id]);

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
              {currentSubTab === 'schedule' && 'Stylist Schedule & Appointments'}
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

          {/* Contextual Action (Dashboard Return shortcut when on sub-modules) */}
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
            {/* ── TIME HORIZON SWITCHER & REAL-TIME REVENUE COCKPIT ── */}
            <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs">
              <div className="flex items-center gap-3">
                <div className="w-10 h-10 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 shadow-2xs">
                  <TrendingUp className="w-5 h-5" />
                </div>
                <div>
                  <div className="flex items-center gap-2 flex-wrap">
                    <h2 className="text-sm sm:text-base font-bold text-slate-900 dark:text-white">
                      {currentScopeData.scopeTitle}
                    </h2>
                    <span className="text-[10px] font-mono font-bold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/80">
                      {currentScopeData.rangeLabel}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                    {currentScopeData.scopeSubtitle}
                  </p>
                </div>
              </div>

              {/* Time Horizon Pills Switcher (Day, Week, Month, Quarter, Year) */}
              <div className="flex items-center bg-slate-100 dark:bg-slate-900/90 p-1 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs font-semibold shrink-0 self-start md:self-center">
                {(['day', 'week', 'month', 'quarter', 'year'] as const).map((scope) => (
                  <button
                    key={scope}
                    type="button"
                    onClick={() => {
                      setTimeScope(scope);
                      setSelectedChartIdx(null);
                    }}
                    className={`px-3 py-1.5 rounded-lg transition capitalize cursor-pointer font-bold ${
                      timeScope === scope
                        ? 'bg-white dark:bg-slate-800 text-teal-700 dark:text-teal-300 shadow-2xs'
                        : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                    }`}
                  >
                    {scope}
                  </button>
                ))}
              </div>
            </div>

            {/* ── 5 CORE MINIMALIST SALON KPI CARDS ── */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3.5">
              {/* 1. Gross Earnings / Revenue */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <span>Gross Earnings</span>
                  <DollarSign className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                </div>
                <div className="my-2">
                  <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white leading-tight">
                    {currentScopeData.revenue}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {currentScopeData.servicesRev} Svc • {currentScopeData.retailRev} Retail
                  </div>
                </div>
                <div className="text-[10.5px] text-slate-600 dark:text-slate-400 font-medium flex items-center gap-1">
                  <TrendingUp className="w-3 h-3 text-teal-600 dark:text-teal-400" />
                  <span>{currentScopeData.revGrowth}</span>
                </div>
              </div>

              {/* 2. Operating Expenses */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <span>Operating Expenses</span>
                  <Receipt className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                </div>
                <div className="my-2">
                  <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white leading-tight">
                    {currentScopeData.expenses}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate" title={currentScopeData.expenseDetails}>
                    {currentScopeData.expenseDetails}
                  </div>
                </div>
                <div className="text-[10.5px] text-slate-600 dark:text-slate-400 font-medium">
                  <span>{currentScopeData.expenseRatio}</span>
                </div>
              </div>

              {/* 3. Net Profit & Margin */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <span>Net Profit</span>
                  <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />
                </div>
                <div className="my-2">
                  <div className="text-2xl font-bold font-mono text-teal-600 dark:text-teal-400 leading-tight">
                    {currentScopeData.netProfit}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1">
                    Margin: <strong className="text-slate-900 dark:text-white font-mono">{currentScopeData.marginPct}</strong>
                  </div>
                </div>
                <div className="text-[10.5px] text-teal-700 dark:text-teal-400 font-medium">
                  <span>{currentScopeData.marginBadge}</span>
                </div>
              </div>

              {/* 4. Bookings & Appointments */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <span>Total Bookings</span>
                  <CalendarDays className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                </div>
                <div className="my-2">
                  <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white leading-tight">
                    {currentScopeData.bookings}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {currentScopeData.bookingsDetail}
                  </div>
                </div>
                <div className="text-[10.5px] text-slate-600 dark:text-slate-400 font-medium">
                  <span>{currentScopeData.bookingsFulfillment}</span>
                </div>
              </div>

              {/* 5. Average Waiting Time */}
              <div className="p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between hover:border-slate-300 dark:hover:border-slate-700 transition">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400 text-xs font-semibold uppercase tracking-wider">
                  <span>Avg Waiting Time</span>
                  <Clock className="w-4 h-4 text-slate-400 dark:text-slate-500" />
                </div>
                <div className="my-2">
                  <div className="text-2xl font-bold font-mono text-slate-900 dark:text-white leading-tight">
                    {currentScopeData.avgWaitMins}
                  </div>
                  <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-1 truncate">
                    {currentScopeData.avgWaitDetail}
                  </div>
                </div>
                <div className="text-[10.5px] text-slate-600 dark:text-slate-400 font-medium">
                  <span>{currentScopeData.avgWaitStatus}</span>
                </div>
              </div>
            </div>

            {/* ── 1. REAL-TIME FLOOR & RECEPTION OPERATIONS ── */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-teal-500 animate-pulse" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Floor Operations & Live Stations
                  </h3>
                </div>
                <span className="text-[10.5px] font-semibold text-slate-400">
                  Real-time floor telemetry & reception queue
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* Left Column (2/3 width): Live Queue & Active Walk-in Waitlist */}
                <div className="lg:col-span-2 space-y-5">
                  {/* 1. Live Station & Chair Floor Queue */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
                  <div className="flex flex-col md:flex-row md:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="min-w-0">
                      <div className="flex items-center gap-2 flex-wrap">
                        <h3 className="text-sm font-bold text-slate-900 dark:text-white">Live Station & Chair Queue</h3>
                        <span className="text-[10px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 border border-teal-200/80 dark:border-teal-800/80 flex items-center gap-1 shrink-0">
                          <span className="w-1.5 h-1.5 rounded-full bg-teal-500 animate-pulse" />
                          Live Floor
                        </span>
                      </div>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                        6 of 8 Chairs Active (75% Occupancy) • Stylist assignments & quick checkouts
                      </p>
                    </div>

                    {/* Segmented Filter Control — Clean single-line layout without awkward line breaks */}
                    <div className="inline-flex items-center p-1 rounded-xl bg-slate-100 dark:bg-slate-800/90 border border-slate-200/80 dark:border-slate-700/80 shrink-0 self-start md:self-auto overflow-x-auto max-w-full">
                      {([
                        { id: 'all', label: 'All' },
                        { id: 'in_chair', label: 'In Chair' },
                        { id: 'checked_in', label: 'Checked In' },
                        { id: 'confirmed', label: 'Confirmed' },
                        { id: 'completed', label: 'Completed' }
                      ] as const).map(tab => (
                        <button
                          key={tab.id}
                          type="button"
                          onClick={() => setQueueFilter(tab.id)}
                          className={`text-[11px] px-2.5 py-1 rounded-lg transition-all duration-150 cursor-pointer whitespace-nowrap ${
                            queueFilter === tab.id
                              ? 'bg-white dark:bg-[#0f172a] text-slate-950 dark:text-white font-bold shadow-2xs'
                              : 'text-slate-500 dark:text-slate-400 hover:text-slate-800 dark:hover:text-slate-200 font-medium'
                          }`}
                        >
                          {tab.label}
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

                          <div className="flex items-center gap-3 shrink-0 self-end sm:self-center">
                            {/* Price & Time — Aligned vertical column */}
                            <div className="w-18 text-right shrink-0">
                              <div className="text-xs font-mono font-bold text-slate-900 dark:text-white">
                                ₹{q.price}
                              </div>
                              <div className="text-[10px] text-slate-400 dark:text-slate-500 font-mono mt-0.5">
                                {q.time}
                              </div>
                            </div>

                            {/* Contextual Status Action — Uniform width and height across all statuses */}
                            <div className="w-28 sm:w-30 flex justify-end shrink-0">
                              {q.status === 'in_chair' && (
                                <button
                                  type="button"
                                  onClick={() => onSubTabChange?.('pos')}
                                  className="w-full h-8 px-2 text-[11px] font-bold rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-95 text-white shadow-2xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                                  title="Open POS register to settle bill"
                                >
                                  <CreditCard className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">Bill in POS</span>
                                </button>
                              )}

                              {q.status === 'checked_in' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateApptStatus(q.id, 'in_chair')}
                                  className="w-full h-8 px-2 text-[11px] font-bold rounded-xl bg-blue-50 dark:bg-blue-950/60 hover:bg-blue-100 dark:hover:bg-blue-900/60 active:scale-95 text-blue-700 dark:text-blue-300 border border-blue-200/80 dark:border-blue-800/80 flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs"
                                  title="Mark as seated in chair"
                                >
                                  <Scissors className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">Seat in Chair</span>
                                </button>
                              )}

                              {q.status === 'confirmed' && (
                                <button
                                  type="button"
                                  onClick={() => handleUpdateApptStatus(q.id, 'checked_in')}
                                  className="w-full h-8 px-2 text-[11px] font-bold rounded-xl bg-slate-100 hover:bg-slate-200 dark:bg-slate-800 dark:hover:bg-slate-700 active:scale-95 text-slate-700 dark:text-slate-300 border border-slate-200 dark:border-slate-700 flex items-center justify-center gap-1.5 transition cursor-pointer shadow-2xs"
                                  title="Mark client as arrived"
                                >
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                  <span className="truncate">Check In</span>
                                </button>
                              )}

                              {q.status === 'completed' && (
                                <span className="w-full h-8 px-2 text-[11px] font-bold rounded-xl bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80 flex items-center justify-center gap-1.5 shadow-2xs cursor-default">
                                  <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 dark:text-emerald-400 shrink-0" />
                                  <span className="truncate">Settled</span>
                                </span>
                              )}
                            </div>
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

                  {/* 2. Active Lobby Walk-In Waitlist & Fast Seat Assignment */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
                  <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <div className="w-8 h-8 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/80 dark:border-amber-800/80 text-amber-600 dark:text-amber-400 flex items-center justify-center shrink-0">
                        <Clock className="w-4 h-4" />
                      </div>
                      <div>
                        <div className="flex items-center gap-2">
                          <h3 className="text-sm font-bold text-slate-900 dark:text-white">Active Walk-in Waitlist</h3>
                          <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80">
                            {activeWaitlist.length} Waiting in Lobby
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">
                          Walk-in queue • Fast seat assignment & WhatsApp slot notifications
                        </p>
                      </div>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSubTabChange?.('waitlist')}
                      className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:text-teal-700 flex items-center gap-1 transition cursor-pointer shrink-0"
                    >
                      <span>Open Full Waitlist</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="space-y-2.5">
                    {activeWaitlist.length === 0 ? (
                      <div className="p-6 text-center text-slate-400 text-xs">
                        No clients currently waiting in the lobby.
                      </div>
                    ) : (
                      activeWaitlist.map((w) => (
                        <div
                          key={w.id}
                          className="p-3 sm:p-3.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800/80 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 transition hover:border-slate-300 dark:hover:border-slate-700"
                        >
                          <div className="min-w-0 flex items-center gap-3">
                            <div className="w-8.5 h-8.5 rounded-xl bg-amber-50 dark:bg-amber-950/60 border border-amber-200/60 dark:border-amber-800/60 text-amber-700 dark:text-amber-300 flex items-center justify-center font-bold text-xs shrink-0">
                              {w.clientName.charAt(0)}
                            </div>
                            <div className="min-w-0">
                              <div className="flex items-center gap-2">
                                <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                                  {w.clientName}
                                </span>
                                <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.2 rounded-md bg-amber-100 dark:bg-amber-900/60 text-amber-800 dark:text-amber-300">
                                  {w.waitTime}
                                </span>
                              </div>
                              <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5 truncate">
                                {w.service} • <span className="font-semibold text-slate-700 dark:text-slate-300">{w.stylist}</span>
                              </div>
                            </div>
                          </div>

                          <div className="flex items-center gap-2 shrink-0 self-end sm:self-center">
                            <button
                              type="button"
                              onClick={() => handleSeatWaitlistClient(w)}
                              className="h-8 px-3 text-[11px] font-bold rounded-xl bg-teal-600 hover:bg-teal-700 active:scale-95 text-white shadow-2xs flex items-center justify-center gap-1.5 transition cursor-pointer"
                              title="Seat this walk-in client in chair immediately"
                            >
                              <Scissors className="w-3.5 h-3.5" />
                              <span>Seat in Chair</span>
                            </button>
                          </div>
                        </div>
                      ))
                    )}
                  </div>
                </div>
                </div>

                {/* Right Column (1/3 width): Stylist Station Roster & Stock Supplies */}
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

                  {/* 4. Critical Supplies & Low Stock Watchlist */}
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
                    <span className={`text-[10px] font-bold px-1.5 py-0.5 rounded-md ${
                      lowStockProducts.length > 0
                        ? 'bg-amber-500/10 text-amber-700 dark:text-amber-400'
                        : 'bg-emerald-500/10 text-emerald-700 dark:text-emerald-400'
                    }`}>
                      {lowStockProducts.length > 0 ? `${lowStockProducts.length} Items Low` : 'All Healthy'}
                    </span>
                  </div>

                  <div className="space-y-2 text-xs">
                    {lowStockProducts.length === 0 ? (
                      <div className="p-3 rounded-lg bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 text-center text-[11px] text-slate-500 dark:text-slate-400">
                        All retail &amp; backbar SKUs are above reorder thresholds.
                      </div>
                    ) : (
                      lowStockProducts.slice(0, 3).map(item => (
                        <div
                          key={item._id}
                          onClick={() => onSubTabChange?.('inventory')}
                          className="p-2 rounded-lg bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between cursor-pointer hover:border-amber-400/50 transition"
                        >
                          <div className="min-w-0">
                            <div className="font-bold text-slate-900 dark:text-white text-[11px] truncate">
                              {item.name}
                            </div>
                            <div className="text-[9.5px] text-slate-400">
                              {item.category === 'Professional_Supply' ? 'Backbar Supply' : 'Retail Product'}
                              {item.volume ? ` • ${item.volume}` : ''}
                            </div>
                          </div>
                          <span className={`text-[10px] font-black shrink-0 ml-2 ${
                            item.stockLevel === 0
                              ? 'text-rose-600 dark:text-rose-400'
                              : 'text-amber-600 dark:text-amber-400'
                          }`}>
                            {item.stockLevel === 0 ? 'Out of Stock' : `${item.stockLevel} Left`}
                          </span>
                        </div>
                      ))
                    )}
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
            </div>

            {/* ── 2. COMMERCIAL PERFORMANCE & CLIENT RETENTION ── */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-indigo-500" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Commercial Pulse & Client Retention
                  </h3>
                </div>
                <span className="text-[10.5px] font-semibold text-slate-400">
                  Tender settlement, top treatments & loyalty health
                </span>
              </div>

              <div className="grid grid-cols-1 lg:grid-cols-3 gap-5">
                {/* 1. Today's Revenue & Payment Tender Breakdown */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                        <CreditCard className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white">Sales & Payment Tender</h3>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">UPI, card & cash split</p>
                      </div>
                    </div>
                    <span className="text-xs font-mono font-black text-slate-900 dark:text-white">
                      ₹18,450
                    </span>
                  </div>

                  <div className="space-y-2.5">
                    <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="flex items-center gap-1.5 text-[11px]">
                          <span className="w-2 h-2 rounded-full bg-teal-500" />
                          UPI / QR
                        </span>
                        <span className="font-mono text-slate-900 dark:text-white text-xs">₹11,200 <span className="text-[10px] text-slate-400 font-normal">(61%)</span></span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-teal-500 h-full rounded-full" style={{ width: '61%' }} />
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="flex items-center gap-1.5 text-[11px]">
                          <span className="w-2 h-2 rounded-full bg-indigo-500" />
                          Cards / POS
                        </span>
                        <span className="font-mono text-slate-900 dark:text-white text-xs">₹4,850 <span className="text-[10px] text-slate-400 font-normal">(26%)</span></span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-indigo-500 h-full rounded-full" style={{ width: '26%' }} />
                      </div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 space-y-1.5">
                      <div className="flex items-center justify-between text-xs font-bold text-slate-700 dark:text-slate-300">
                        <span className="flex items-center gap-1.5 text-[11px]">
                          <span className="w-2 h-2 rounded-full bg-amber-500" />
                          Cash Register
                        </span>
                        <span className="font-mono text-slate-900 dark:text-white text-xs">₹2,400 <span className="text-[10px] text-slate-400 font-normal">(13%)</span></span>
                      </div>
                      <div className="w-full bg-slate-200 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                        <div className="bg-amber-500 h-full rounded-full" style={{ width: '13%' }} />
                      </div>
                    </div>
                  </div>

                  <div className="pt-1 flex items-center justify-between text-xs">
                    <div className="text-[10.5px] text-slate-500 dark:text-slate-400">
                      <span>Svc: <strong className="text-slate-900 dark:text-white font-mono">₹14.8k</strong></span>
                      <span className="mx-1">•</span>
                      <span>Retail: <strong className="text-slate-900 dark:text-white font-mono">₹3.6k</strong></span>
                    </div>

                    <button
                      type="button"
                      onClick={() => onSubTabChange?.('invoices')}
                      className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:text-teal-700 flex items-center gap-1 transition cursor-pointer shrink-0"
                    >
                      <span>Invoices</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 2. Today's Top Treatments & Revenue Mix */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center">
                        <Sparkles className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white">Top Treatments Today</h3>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">High-volume & revenue services</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300">
                      5 Services Active
                    </span>
                  </div>

                  <div className="space-y-2.5 text-xs">
                    {[
                      { name: 'French Balayage & Gloss Toner', category: 'Color', count: 4, revenue: '₹18,000', pct: 42 },
                      { name: 'Hydra-Oxygen Glow Facial', category: 'Facial', count: 3, revenue: '₹8,400', pct: 24 },
                      { name: 'Precision Layer Cut & Blow Dry', category: 'Cut', count: 6, revenue: '₹5,700', pct: 18 },
                      { name: 'Classic Scissor Cut & Beard Trim', category: 'Grooming', count: 5, revenue: '₹3,750', pct: 11 }
                    ].map((srv, idx) => (
                      <div key={idx} className="space-y-1">
                        <div className="flex items-center justify-between text-[11px]">
                          <span className="font-bold text-slate-800 dark:text-slate-200 truncate pr-2">
                            {srv.name}
                          </span>
                          <span className="font-mono font-bold text-slate-900 dark:text-white shrink-0">
                            {srv.revenue} <span className="text-[10px] text-slate-400 font-normal">({srv.count})</span>
                          </span>
                        </div>
                        <div className="w-full bg-slate-100 dark:bg-slate-800 h-1.5 rounded-full overflow-hidden">
                          <div
                            className="bg-teal-500 h-full rounded-full transition-all duration-300"
                            style={{ width: `${srv.pct}%` }}
                          />
                        </div>
                      </div>
                    ))}
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onSubTabChange?.('services')}
                      className="text-xs font-bold text-teal-600 dark:text-teal-400 hover:text-teal-700 flex items-center gap-1 transition cursor-pointer"
                    >
                      <span>Explore Treatment Catalog</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                {/* 3. Client Retention & Rebooking Health */}
                <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-3.5">
                  <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                    <div className="flex items-center gap-2">
                      <div className="w-7 h-7 rounded-lg bg-indigo-50 dark:bg-indigo-950/60 text-indigo-600 dark:text-indigo-400 flex items-center justify-center">
                        <Repeat className="w-4 h-4" />
                      </div>
                      <div>
                        <h3 className="text-xs font-bold text-slate-900 dark:text-white">Retention & Loyalty Pulse</h3>
                        <p className="text-[10px] text-slate-500 dark:text-slate-400">Rebooking & repeat client health</p>
                      </div>
                    </div>
                    <span className="text-[10px] font-bold px-1.5 py-0.5 rounded-md bg-indigo-50 dark:bg-indigo-950/60 text-indigo-700 dark:text-indigo-300">
                      75% Rebooked
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-2 text-xs">
                    <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Same-Day Rebooking</div>
                      <div className="text-sm font-black font-mono text-slate-900 dark:text-white mt-0.5">75% (9/12)</div>
                      <div className="text-[9.5px] text-emerald-600 font-semibold mt-0.5">+5% vs target</div>
                    </div>

                    <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800">
                      <div className="text-[10px] font-bold text-slate-400 uppercase tracking-wider">Repeat Regulars</div>
                      <div className="text-sm font-black font-mono text-slate-900 dark:text-white mt-0.5">67% Loyal</div>
                      <div className="text-[9.5px] text-slate-400 mt-0.5">33% First-timers</div>
                    </div>
                  </div>

                  <div className="p-2.5 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/70 dark:border-slate-800 flex items-center justify-between text-xs">
                    <div>
                      <div className="text-[10px] font-semibold text-slate-400">Loyalty Points & Packages</div>
                      <div className="text-xs font-bold text-slate-900 dark:text-white">₹1,850 Redeemed Today</div>
                    </div>
                    <span className="text-[10px] font-bold px-2 py-0.5 rounded-full bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80">
                      14 Active
                    </span>
                  </div>

                  <div className="pt-1">
                    <button
                      type="button"
                      onClick={() => onSubTabChange?.('loyalty')}
                      className="text-xs font-bold text-indigo-600 dark:text-indigo-400 hover:text-indigo-700 flex items-center gap-1 transition cursor-pointer"
                    >
                      <span>Manage Loyalty & Packages</span>
                      <ArrowRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              </div>
            </div>

            {/* ── 3. GOOGLE REPUTATION & WHATSAPP REVIEW INTERCEPTOR ── */}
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

            {/* ── 4. COMPARATIVE PERFORMANCE TRENDS & ANALYTICS (AT LAST) ── */}
            <div className="space-y-3">
              <div className="flex items-center justify-between px-1">
                <div className="flex items-center gap-2">
                  <span className="w-2 h-2 rounded-full bg-slate-400 dark:bg-slate-500" />
                  <h3 className="text-xs font-bold uppercase tracking-wider text-slate-700 dark:text-slate-300">
                    Historical Trends & Comparative Analytics
                  </h3>
                </div>
                <span className="text-[10.5px] font-semibold text-slate-400">
                  {timeScope.toUpperCase()} horizon comparative analytics & operational ideas
                </span>
              </div>

              <div className="p-4 sm:p-5 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs space-y-4">
              {/* Header & Metric View Switcher */}
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 pb-3 border-b border-slate-100 dark:border-slate-800">
                <div className="flex items-start sm:items-center gap-2.5">
                  <div className="w-8 h-8 rounded-xl bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0">
                    <BarChart3 className="w-4 h-4" />
                  </div>
                  <div>
                    <div className="flex items-center gap-2 flex-wrap">
                      <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                        Comparative Revenue & Expense Trends
                      </h3>
                      <span className="text-[10.5px] font-mono font-bold px-2 py-0.5 rounded-full bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 capitalize">
                        {timeScope} Horizon
                      </span>
                    </div>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                      {chartMetricView === 'revenue_expense'
                        ? 'Side-by-side comparison of Gross Earnings vs Operating Expenses across intervals'
                        : 'Appointments volume throughput versus client waiting time trajectory'}
                    </p>
                  </div>
                </div>

                {/* View Mode Toggle */}
                <div className="flex items-center gap-2 flex-wrap self-start sm:self-center">
                  <div className="flex bg-slate-100 dark:bg-slate-900 p-0.5 rounded-xl border border-slate-200/80 dark:border-slate-800 text-xs font-semibold">
                    <button
                      type="button"
                      onClick={() => setChartMetricView('revenue_expense')}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer text-xs font-semibold ${
                        chartMetricView === 'revenue_expense'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs font-bold'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      Revenue vs Expenses (₹)
                    </button>
                    <button
                      type="button"
                      onClick={() => setChartMetricView('bookings_wait')}
                      className={`px-2.5 py-1 rounded-lg transition cursor-pointer text-xs font-semibold ${
                        chartMetricView === 'bookings_wait'
                          ? 'bg-white dark:bg-slate-800 text-slate-900 dark:text-white shadow-2xs font-bold'
                          : 'text-slate-500 hover:text-slate-900 dark:hover:text-slate-200'
                      }`}
                    >
                      Bookings Volume
                    </button>
                  </div>
                </div>
              </div>

              {/* Legend Strip */}
              <div className="flex items-center justify-between text-xs flex-wrap gap-2 pt-1">
                <div className="flex items-center gap-4 text-xs font-medium">
                  {chartMetricView === 'revenue_expense' ? (
                    <>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-teal-600 dark:bg-teal-500" />
                        <span className="text-slate-600 dark:text-slate-300">Gross Earnings (₹)</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-slate-300 dark:bg-slate-600" />
                        <span className="text-slate-600 dark:text-slate-300">Operating Expenses (₹)</span>
                      </div>
                      <div className="hidden sm:flex items-center gap-1.5 text-slate-400">
                        <span className="w-1.5 h-1.5 rounded-full bg-slate-400 dark:bg-slate-500" />
                        <span className="text-[11px]">Peak Interval</span>
                      </div>
                    </>
                  ) : (
                    <>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-slate-800 dark:bg-slate-200" />
                        <span className="text-slate-600 dark:text-slate-300">Total Bookings</span>
                      </div>
                      <div className="flex items-center gap-1.5">
                        <span className="w-2.5 h-2.5 rounded-xs bg-slate-400 dark:bg-slate-600" />
                        <span className="text-slate-600 dark:text-slate-300">Avg Wait Time (Mins)</span>
                      </div>
                    </>
                  )}
                </div>

                <div className="text-[11px] text-slate-400">
                  Click any column to inspect interval numbers
                </div>
              </div>

              {/* Interactive Multi-Series Bar Chart */}
              <div className="pt-2">
                {(() => {
                  const points = currentScopeData.points;
                  const maxRevenue = Math.max(...points.map(p => Math.max(p.revenue, p.expenses)), 100);
                  const maxBookings = Math.max(...points.map(p => p.bookings), 1);
                  const maxWait = Math.max(...points.map(p => p.waitMins), 1);

                  return (
                    <div className="grid grid-flow-col auto-cols-fr gap-2 sm:gap-3 items-end h-52 sm:h-56 pb-2 pt-6">
                      {points.map((pt, idx) => {
                        const isSelected = selectedChartIdx === idx;
                        const revHeight = Math.max(12, Math.round((pt.revenue / maxRevenue) * 100));
                        const expHeight = Math.max(8, Math.round((pt.expenses / maxRevenue) * 100));
                        const bookHeight = Math.max(12, Math.round((pt.bookings / maxBookings) * 100));
                        const waitHeight = Math.max(10, Math.round((pt.waitMins / maxWait) * 100));

                        return (
                          <div
                            key={idx}
                            onClick={() => setSelectedChartIdx(selectedChartIdx === idx ? null : idx)}
                            className={`flex flex-col items-center justify-end h-full p-1 sm:p-2 rounded-xl transition cursor-pointer relative group ${
                              isSelected
                                ? 'bg-slate-100 dark:bg-slate-800/80 border border-slate-300 dark:border-slate-700 shadow-xs'
                                : 'hover:bg-slate-50 dark:hover:bg-slate-900/60 border border-transparent'
                            }`}
                          >
                            {/* Peak Indicator Badge */}
                            {pt.isPeak && (
                              <span className="absolute -top-3.5 px-1.5 py-0.2 rounded-full bg-slate-800 text-white dark:bg-slate-200 dark:text-slate-900 font-bold text-[8.5px] uppercase tracking-wider shadow-2xs">
                                Peak
                              </span>
                            )}

                            {/* Column Top Values Badge */}
                            <div className="text-[10px] font-mono font-medium text-slate-600 dark:text-slate-400 mb-2 truncate max-w-full text-center">
                              {chartMetricView === 'revenue_expense' ? (
                                <span>₹{Math.round(pt.revenue / 1000)}k</span>
                              ) : (
                                <span>{pt.bookings} bks</span>
                              )}
                            </div>

                            {/* Dual Bars Container */}
                            <div className="w-full flex items-end justify-center gap-1 sm:gap-1.5 h-32 sm:h-36">
                              {chartMetricView === 'revenue_expense' ? (
                                <>
                                  {/* Gross Revenue Bar (Teal) */}
                                  <div
                                    style={{ height: `${revHeight}%` }}
                                    className={`w-1/2 max-w-[20px] rounded-t-sm transition-all duration-300 ${
                                      isSelected
                                        ? 'bg-teal-700 dark:bg-teal-400 ring-2 ring-teal-400/30'
                                        : 'bg-teal-600 hover:bg-teal-700 dark:bg-teal-500 dark:hover:bg-teal-400'
                                    }`}
                                    title={`Revenue: ₹${pt.revenue.toLocaleString('en-IN')}`}
                                  />
                                  {/* Operating Expense Bar (Clean Slate) */}
                                  <div
                                    style={{ height: `${expHeight}%` }}
                                    className={`w-1/2 max-w-[20px] rounded-t-sm transition-all duration-300 ${
                                      isSelected
                                        ? 'bg-slate-400 dark:bg-slate-500 ring-2 ring-slate-400/30'
                                        : 'bg-slate-300 hover:bg-slate-400 dark:bg-slate-700 dark:hover:bg-slate-600'
                                    }`}
                                    title={`Expenses: ₹${pt.expenses.toLocaleString('en-IN')}`}
                                  />
                                </>
                              ) : (
                                <>
                                  {/* Bookings Count Bar (Slate Dark) */}
                                  <div
                                    style={{ height: `${bookHeight}%` }}
                                    className={`w-1/2 max-w-[20px] rounded-t-sm transition-all duration-300 ${
                                      isSelected
                                        ? 'bg-slate-900 dark:bg-white'
                                        : 'bg-slate-800 hover:bg-slate-900 dark:bg-slate-200 dark:hover:bg-white'
                                    }`}
                                    title={`Bookings: ${pt.bookings}`}
                                  />
                                  {/* Wait Time Bar (Slate Light) */}
                                  <div
                                    style={{ height: `${waitHeight}%` }}
                                    className={`w-1/2 max-w-[20px] rounded-t-sm transition-all duration-300 ${
                                      isSelected
                                        ? 'bg-slate-500 dark:bg-slate-500'
                                        : 'bg-slate-400 hover:bg-slate-500 dark:bg-slate-600 dark:hover:bg-slate-500'
                                    }`}
                                    title={`Average Wait: ${pt.waitMins} mins`}
                                  />
                                </>
                              )}
                            </div>

                            {/* X-Axis Label */}
                            <div className="mt-2 text-center w-full">
                              <div className="text-[10.5px] font-semibold text-slate-800 dark:text-slate-200 truncate">
                                {pt.label}
                              </div>
                              <div className="text-[9px] text-slate-400 truncate">
                                {pt.subLabel}
                              </div>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  );
                })()}
              </div>

              {/* Selected Interval Telemetry Drilldown */}
              {selectedChartIdx !== null && currentScopeData.points[selectedChartIdx] && (
                <div className="p-3.5 rounded-xl bg-slate-50 dark:bg-slate-900/80 border border-slate-200 dark:border-slate-800 flex flex-col sm:flex-row sm:items-center justify-between gap-3 animate-in fade-in duration-150">
                  <div className="flex items-center gap-3">
                    <div className="w-8 h-8 rounded-lg bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300 flex items-center justify-center font-bold text-xs">
                      {selectedChartIdx + 1}
                    </div>
                    <div>
                      <div className="flex items-center gap-2">
                        <span className="text-xs font-bold text-slate-900 dark:text-white">
                          Selected: {currentScopeData.points[selectedChartIdx].label} ({currentScopeData.points[selectedChartIdx].subLabel})
                        </span>
                        {currentScopeData.points[selectedChartIdx].isPeak && (
                          <span className="text-[9px] font-semibold px-1.5 py-0.2 rounded-md bg-slate-200 dark:bg-slate-800 text-slate-700 dark:text-slate-300">
                            Peak Slot
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {currentScopeData.points[selectedChartIdx].note || 'Interval breakdown'}
                      </div>
                    </div>
                  </div>

                  <div className="flex items-center gap-3 text-xs flex-wrap self-end sm:self-center font-mono">
                    <div className="bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                      <span className="text-slate-400 text-[10px] block">Revenue:</span>
                      <strong className="text-slate-900 dark:text-white font-bold">
                        ₹{currentScopeData.points[selectedChartIdx].revenue.toLocaleString('en-IN')}
                      </strong>
                    </div>
                    <div className="bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                      <span className="text-slate-400 text-[10px] block">Expenses:</span>
                      <strong className="text-slate-700 dark:text-slate-300 font-bold">
                        ₹{currentScopeData.points[selectedChartIdx].expenses.toLocaleString('en-IN')}
                      </strong>
                    </div>
                    <div className="bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                      <span className="text-slate-400 text-[10px] block">Net Profit:</span>
                      <strong className="text-teal-600 dark:text-teal-400 font-bold">
                        ₹{(currentScopeData.points[selectedChartIdx].revenue - currentScopeData.points[selectedChartIdx].expenses).toLocaleString('en-IN')}
                      </strong>
                    </div>
                    <div className="bg-white dark:bg-slate-800 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700">
                      <span className="text-slate-400 text-[10px] block">Avg Wait:</span>
                      <strong className="text-slate-900 dark:text-white font-bold">
                        {currentScopeData.points[selectedChartIdx].waitMins}m
                      </strong>
                    </div>
                    <button
                      type="button"
                      onClick={() => setSelectedChartIdx(null)}
                      className="text-[11px] text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer p-1"
                    >
                      ✕ Close
                    </button>
                  </div>
                </div>
              )}

              {/* Actionable Salon Manager Growth Idea ("Take Idea" Banner) */}
              <div className="p-3.5 sm:p-4 rounded-xl bg-slate-50/70 dark:bg-slate-900/60 border border-slate-200/80 dark:border-slate-800 flex items-start gap-3 text-xs">
                <div className="w-7 h-7 rounded-lg bg-teal-50 dark:bg-teal-950/60 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0 mt-0.5">
                  <Lightbulb className="w-4 h-4" />
                </div>
                <div>
                  <div className="font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
                    <span>Operational Insight:</span>
                    <span className="text-slate-700 dark:text-slate-300 font-semibold">{currentScopeData.recommendationTitle}</span>
                  </div>
                  <p className="text-slate-600 dark:text-slate-400 mt-1 leading-relaxed text-[11.5px]">
                    {currentScopeData.recommendationIdea}
                  </p>
                </div>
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
            onNavigateToSchedule={() => onSubTabChange?.('schedule')}
            onNavigateToChats={onNavigateToChats}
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
            selectedDate={selectedDate}
            onDateChange={setSelectedDate}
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
            onNavigateToPOS={(product) => {
              if (product?._id) {
                try {
                  sessionStorage.setItem('tharo_salon_pos_preselect_product', product._id);
                } catch {}
              }
              onSubTabChange?.('pos');
            }}
            onNavigateToExpenses={() => onSubTabChange?.('expenses')}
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

        {/* Subtab: Digital Forms & Consultations (Module 11) */}
        {currentSubTab === 'forms' && (
          <SalonFormsView
            tenant={tenant}
            isDarkMode={isDarkMode}
            onNavigateToChats={onNavigateToChats}
            onNavigateToSchedule={() => onSubTabChange?.('schedule')}
          />
        )}

        {/* Other Subtabs Placeholder (Governance & System Logs) */}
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
          currentSubTab !== 'loyalty' &&
          currentSubTab !== 'forms' && (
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
