'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { TabType, Tenant, Customer } from '@/types';
import { apiClient } from '@/lib/api';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { useBranch } from '@/context/BranchContext';
import {
  SettingsSectionId,
  buildSettingsCatalog,
  buildSettingsSearchItems
} from '@/config/settingsCatalog';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';
import {
  Search,
  X,
  MessageSquare,
  Workflow,
  Users,
  FileText,
  Calendar,
  Megaphone,
  Plug,
  Play,
  RotateCw,
  Settings,
  Moon,
  Sun,
  User,
  CornerDownLeft,
  Loader2,
  HardHat,
  Building2,
  ShieldCheck,
  TrendingUp,
  Layers,
  Sparkles,
  Phone,
  Tag,
  Clock,
  CheckCircle2,
  AlertTriangle,
  Compass,
  ArrowRight,
  Database,
  Briefcase,
  KeyRound,
  Lock,
  Wallet,
  Stethoscope,
  CreditCard,
  Truck,
  Package,
  UserCheck,
  Receipt,
  Scissors,
  ClipboardList
} from 'lucide-react';

export interface CommandSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  onTabChange: (tab: TabType) => void;
  onSelectCustomer?: (customer: Customer | null) => void;
  onSeedDemo: () => Promise<void>;
  onToggleWorkspace?: () => void;
  onToggleDarkMode?: () => void;
  isDarkMode?: boolean;
  activeVertical?: string;
  onNavigateSubTab?: (verticalId: string, subTab: string) => void;
  onOpenProfile?: () => void;
  onOpenSettings?: (
    section?: SettingsSectionId | null,
    options?: { anchorId?: string | null; focusSearch?: boolean }
  ) => void;
  onOpenBilling?: () => void;
  externalQuery?: string;
  onExternalQueryChange?: (q: string) => void;
  hideInternalInput?: boolean;
  anchorEl?: HTMLElement | null;
}

interface SearchItem {
  id: string;
  category:
    | 'Recommended Features'
    | 'Navigation & Tools'
    | 'Patients & Contacts'
    | 'Projects & Inventory'
    | 'System & Settings';
  title: string;
  badge?: string;
  subtitle: string;
  icon: React.ReactNode;
  iconContainerClass: string;
  tags?: string[];
  action: () => void;
}

export const CommandSearchModal: React.FC<CommandSearchModalProps> = ({
  isOpen,
  onClose,
  tenant,
  onTabChange,
  onSelectCustomer,
  onSeedDemo,
  onToggleWorkspace,
  onToggleDarkMode,
  isDarkMode,
  activeVertical = 'developer_os',
  onNavigateSubTab,
  onOpenProfile,
  onOpenSettings,
  onOpenBilling,
  externalQuery,
  onExternalQueryChange,
  hideInternalInput = false,
  anchorEl = null
}) => {
  const { terminology, verticalConfig } = useBranch();
  const [internalQuery, setInternalQuery] = useState('');
  const query = externalQuery !== undefined ? externalQuery : internalQuery;
  const setQuery = (val: string) => {
    setInternalQuery(val);
    onExternalQueryChange?.(val);
  };
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [weddingRecords, setWeddingRecords] = useState<SearchItem[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);
  const weddingDatasetCacheRef = useRef<{
    weddingId: string;
    households: any[];
    ceremonies: any[];
    rooms: any[];
  } | null>(null);

  const selectWeddingRecord = useCallback(
    (payload: { type: 'household' | 'ceremony' | 'room'; id: string; query?: string }, targetTab: TabType, subTab?: string) => {
      try {
        window.sessionStorage.setItem('tharo_wedding_search_target', JSON.stringify(payload));
        window.dispatchEvent(new CustomEvent('tharo:wedding-search-select', { detail: payload }));
      } catch {}
      onTabChange(targetTab);
      if (subTab && onNavigateSubTab) {
        onNavigateSubTab('wedding_os', subTab);
      }
      onClose();
    },
    [onTabChange, onNavigateSubTab, onClose]
  );

  // Load / Search customers (or strictly Wedding Households + Ceremonies + Rooms in wedding_os)
  const loadCustomers = useCallback(async (searchStr: string, showSpinner = true) => {
    if (activeVertical === 'wedding_os') {
      const applyWeddingDatasetFilter = (dataset: { households: any[]; ceremonies: any[]; rooms: any[] }) => {
        const q = searchStr.trim().toLowerCase();
        const mapped: Customer[] = dataset.households
          .filter((h: any) => {
            if (!q) return true;
            const inMember = (h.members || []).some((m: any) =>
              String(m.fullName || '').toLowerCase().includes(q)
            );
            return (
              inMember ||
              String(h.householdName || '').toLowerCase().includes(q) ||
              String(h.primaryPhoneE164 || '').toLowerCase().includes(q) ||
              String(h.familyInviteCode || '').toLowerCase().includes(q) ||
              String(h.side || '').toLowerCase().includes(q)
            );
          })
          .slice(0, 8)
          .map((h: any) => ({
            _id: String(h._id),
            tenantId: 'wedding_os',
            name: `${h.salutation ? `${h.salutation} ` : ''}${h.householdName}`,
            householdName: String(h.householdName || ''),
            phone: h.primaryPhoneE164 || '',
            tags: [h.side || 'bride', h.rsvpStatus || 'pending'],
            chatStatus: 'open',
            leadStage: h.rsvpStatus || 'pending',
            lastMessagePreview: {
              content: `${h.side || 'bride'} side · ${h.rsvpStatus || 'pending'} · Code ${h.familyInviteCode || ''}`,
              direction: 'inbound' as const,
              createdAt: String(h.updatedAt || h.createdAt || ''),
            },
          }));
        setCustomers(mapped);

        const matchedCeremonies: SearchItem[] = dataset.ceremonies
          .filter((c: any) => {
            if (!q) return false;
            return (
              String(c.title || '').toLowerCase().includes(q) ||
              String(c.venueName || '').toLowerCase().includes(q) ||
              String(c.backupVenueName || '').toLowerCase().includes(q) ||
              String(c.dressCode || '').toLowerCase().includes(q) ||
              String(c.phaseKey || '').toLowerCase().includes(q)
            );
          })
          .slice(0, 4)
          .map((c: any) => ({
            id: `wed-ceremony-${c._id}`,
            category: 'Projects & Inventory' as const,
            title: c.title,
            badge: c.isPrivate ? 'Private' : 'Ceremony',
            subtitle: `${c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName || 'Venue'} · ${c.dressCode || 'Festive'}`,
            icon: <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
            iconContainerClass: 'bg-amber-500/10',
            tags: [c.title, c.venueName || '', c.phaseKey || ''],
            action: () =>
              selectWeddingRecord(
                { type: 'ceremony', id: String(c._id), query: c.title },
                'wedding_os',
                'ceremonies'
              ),
          }));

        const matchedRooms: SearchItem[] = dataset.rooms
          .filter((r: any) => {
            if (!q) return false;
            return (
              String(r.hotelName || '').toLowerCase().includes(q) ||
              String(r.roomNumber || '').toLowerCase().includes(q) ||
              String(r.wing || '').toLowerCase().includes(q)
            );
          })
          .slice(0, 4)
          .map((r: any) => ({
            id: `wed-room-${r._id}`,
            category: 'Projects & Inventory' as const,
            title: `${r.hotelName} · Room #${r.roomNumber}`,
            badge: r.visibility || 'Room',
            subtitle: `${r.wing || 'Standard'} wing · ${r.roomType || 'Suite'}`,
            icon: <KeyRound className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
            iconContainerClass: 'bg-purple-500/10',
            tags: [r.hotelName || '', r.roomNumber || '', r.wing || ''],
            action: () =>
              selectWeddingRecord(
                { type: 'room', id: String(r._id), query: r.roomNumber || r.hotelName },
                'wedding_os',
                'rooms'
              ),
          }));

        setWeddingRecords([...matchedCeremonies, ...matchedRooms]);
      };

      const storedActiveId =
        (typeof window !== 'undefined' && window.localStorage.getItem('tharo_wedding_active_id')) || '';
      if (
        weddingDatasetCacheRef.current &&
        (!storedActiveId || weddingDatasetCacheRef.current.weddingId === storedActiveId)
      ) {
        applyWeddingDatasetFilter(weddingDatasetCacheRef.current);
        return;
      }

      if (showSpinner) setIsLoadingCustomers(true);
      try {
        let weddingsRes: any;
        try {
          weddingsRes = await weddingApiFetch('/planner/weddings');
        } catch {
          await weddingApiFetch('/auth/dev-bootstrap', { method: 'POST' }).catch(() => null);
          weddingsRes = await weddingApiFetch('/planner/weddings').catch(() => ({ weddings: [] }));
        }
        const wList: any[] = weddingsRes?.weddings || [];
        const demoWed = weddingsRes?.demoWedding || null;
        const allWeds = demoWed ? [...wList, demoWed] : wList;
        const resolvedId =
          storedActiveId && allWeds.some((w) => String(w._id) === storedActiveId)
            ? storedActiveId
            : String((wList.find((w) => !w.isDemo) || wList[0] || demoWed)?._id || '');
        if (!resolvedId) {
          setCustomers([]);
          setWeddingRecords([]);
          return;
        }
        const encodedWid = encodeURIComponent(resolvedId);
        const [hhJson, ovJson, rmJson] = await Promise.all([
          weddingApiFetch<{ households?: any[] }>(`/planner/weddings/${encodedWid}/households`).catch(() => ({ households: [] })),
          weddingApiFetch<{ ceremonies?: any[] }>(`/planner/weddings/${encodedWid}/overview`).catch(() => ({ ceremonies: [] })),
          weddingApiFetch<{ rooms?: any[] }>(`/planner/weddings/${encodedWid}/rooms`).catch(() => ({ rooms: [] })),
        ]);

        const cachedDataset = {
          weddingId: resolvedId,
          households: hhJson.households || [],
          ceremonies: ovJson.ceremonies || [],
          rooms: rmJson.rooms || [],
        };
        weddingDatasetCacheRef.current = cachedDataset;
        applyWeddingDatasetFilter(cachedDataset);
      } catch {
        setCustomers([]);
        setWeddingRecords([]);
      } finally {
        setIsLoadingCustomers(false);
      }
      return;
    }

    if (!tenant) return;
    if (showSpinner) setIsLoadingCustomers(true);
    try {
      let url = `/api/customers?tenantId=${tenant.id}&limit=8`;
      if (searchStr.trim()) {
        url += `&search=${encodeURIComponent(searchStr.trim())}`;
      }
      const res = await apiClient(url);
      setCustomers(res.customers || []);
    } catch (err) {
      console.warn('Failed to fetch customers in search:', err);
    } finally {
      setIsLoadingCustomers(false);
    }
  }, [tenant, activeVertical]);

  const lastFetchKeyRef = useRef<string | null>(null);

  // Focus input and reset state on open
  useEffect(() => {
    if (isOpen) {
      const initialQuery = externalQuery ?? '';
      lastFetchKeyRef.current = `${tenant?.id || ''}:${activeVertical}:${initialQuery}`;
      const focusTimer = !hideInternalInput ? setTimeout(() => inputRef.current?.focus(), 50) : null;
      void Promise.resolve().then(() => {
        if (externalQuery === undefined) {
          setInternalQuery('');
        }
        setSelectedIndex(0);
        loadCustomers(initialQuery, false);
      });
      return () => {
        if (focusTimer) clearTimeout(focusTimer);
      };
    } else {
      lastFetchKeyRef.current = null;
      weddingDatasetCacheRef.current = null;
    }
  }, [isOpen, hideInternalInput, externalQuery, tenant?.id, activeVertical, loadCustomers]);

  // Trigger customer search when externalQuery changes while open
  useEffect(() => {
    if (!isOpen || externalQuery === undefined) return;
    const fetchKey = `${tenant?.id || ''}:${activeVertical}:${externalQuery}`;
    if (lastFetchKeyRef.current === fetchKey) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      lastFetchKeyRef.current = fetchKey;
      loadCustomers(externalQuery);
    }, 200);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [externalQuery, isOpen, tenant?.id, activeVertical, loadCustomers]);

  // Handle typing with debounce
  const handleQueryChange = (val: string) => {
    setQuery(val);
    setSelectedIndex(0);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      loadCustomers(val);
    }, 200);
  };

  // Helper for navigating sub-tabs across verticals
  const navigateToView = (tab: TabType, subTab?: string) => {
    onTabChange(tab);
    if (subTab && onNavigateSubTab) {
      const vert = tab === 'developer_os' ? 'developer_os'
        : tab === 'broker_os' ? 'broker_os'
        : tab === 'salon' ? 'salon'
        : tab === 'wedding_os' ? 'wedding_os'
        : 'dental';
      onNavigateSubTab(vert, subTab);
    }
    onClose();
  };

  const isDental = activeVertical === 'dental';
  const isSalon = activeVertical === 'salon';
  const isBroker = activeVertical === 'broker_os';
  const isWedding = activeVertical === 'wedding_os';

  const salonFeatures: SearchItem[] = useMemo(() => [
    {
      id: 'salon-dashboard',
      category: 'Navigation & Tools',
      title: 'Dashboard',
      badge: 'Salon OS',
      subtitle: 'Cockpit, chair pulse, daily collections & retention KPIs',
      icon: <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['dashboard', 'cockpit', 'overview', 'kpi', 'pulse', 'salon'],
      action: () => navigateToView('salon', 'dashboard')
    },
    {
      id: 'salon-schedule',
      category: 'Navigation & Tools',
      title: 'Schedule & Chairs',
      badge: 'Salon OS',
      subtitle: 'Stylist bookings, walk-ins, check-ins & station calendar',
      icon: <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['schedule', 'appointments', 'calendar', 'booking', 'chair', 'stylist', 'slot'],
      action: () => navigateToView('salon', 'schedule')
    },
    {
      id: 'salon-waitlist',
      category: 'Navigation & Tools',
      title: 'Waitlist & Queue',
      badge: 'Salon OS',
      subtitle: 'Live walk-in waitlist & instant chair seating',
      icon: <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['waitlist', 'queue', 'walkin', 'priority', 'seat'],
      action: () => navigateToView('salon', 'waitlist')
    },
    {
      id: 'salon-clients',
      category: 'Navigation & Tools',
      title: 'Clients & CRM',
      badge: 'Salon OS',
      subtitle: 'Client profiles, color formulas, allergies & visit history',
      icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['clients', 'customers', 'crm', 'formula', 'history', 'profile'],
      action: () => navigateToView('salon', 'clients')
    },
    {
      id: 'salon-loyalty',
      category: 'Navigation & Tools',
      title: 'Loyalty & Packages',
      badge: 'Salon OS',
      subtitle: 'Memberships, prepaid session packs, coupons & reward points',
      icon: <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['loyalty', 'packages', 'membership', 'points', 'coupons', 'vouchers'],
      action: () => navigateToView('salon', 'loyalty')
    },
    {
      id: 'salon-forms',
      category: 'Navigation & Tools',
      title: 'Digital Forms & Consent',
      badge: 'Salon OS',
      subtitle: 'Client consultations, patch tests & digital consent signatures',
      icon: <ClipboardList className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['forms', 'consent', 'consultation', 'patch test', 'allergy', 'intake'],
      action: () => navigateToView('salon', 'forms')
    },
    {
      id: 'salon-services',
      category: 'Navigation & Tools',
      title: 'Service Menu',
      badge: 'Salon OS',
      subtitle: 'Treatments, duration pricing, GST slabs & add-on services',
      icon: <Scissors className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['services', 'menu', 'treatments', 'pricing', 'hair', 'spa', 'facial'],
      action: () => navigateToView('salon', 'services')
    },
    {
      id: 'salon-pos',
      category: 'Navigation & Tools',
      title: 'Point of Sale (POS)',
      badge: 'Salon OS',
      subtitle: 'Fast billing, split tenders, packages, retail items & WhatsApp receipts',
      icon: <CreditCard className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['pos', 'checkout', 'billing', 'payment', 'cart', 'upi', 'cash'],
      action: () => navigateToView('salon', 'pos')
    },
    {
      id: 'salon-invoices',
      category: 'Navigation & Tools',
      title: 'Invoices & Ledgers',
      badge: 'Salon OS',
      subtitle: 'Tax invoices, refunds, pending collections & GST ledger',
      icon: <FileText className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['invoices', 'bills', 'gst', 'tax', 'receipts', 'refund', 'ledger'],
      action: () => navigateToView('salon', 'invoices')
    },
    {
      id: 'salon-expenses',
      category: 'Navigation & Tools',
      title: 'Expenses',
      badge: 'Salon OS',
      subtitle: 'Track rent, backbar supplies, utilities & vendor payouts',
      icon: <Receipt className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['expenses', 'vendors', 'bills', 'expenditure', 'costs'],
      action: () => navigateToView('salon', 'expenses')
    },
    {
      id: 'salon-staff',
      category: 'Navigation & Tools',
      title: 'Staff & Shifts',
      badge: 'Salon OS',
      subtitle: 'Stylist rosters, attendance clock-in & commission rules',
      icon: <UserCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['staff', 'stylists', 'shifts', 'attendance', 'roster', 'commission'],
      action: () => navigateToView('salon', 'staff')
    },
    {
      id: 'salon-payroll',
      category: 'Navigation & Tools',
      title: 'Payroll & Payslips',
      badge: 'Salon OS',
      subtitle: 'Monthly salary runs, commissions, PF/ESI & printable payslips',
      icon: <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['payroll', 'salary', 'payslip', 'commissions', 'payouts'],
      action: () => navigateToView('salon', 'payroll')
    },
    {
      id: 'salon-inventory',
      category: 'Navigation & Tools',
      title: 'Inventory & Stock',
      badge: 'Salon OS',
      subtitle: 'Retail SKUs, backbar consumption, purchase orders & stock audits',
      icon: <Package className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['inventory', 'stock', 'products', 'retail', 'suppliers', 'audit', 'po'],
      action: () => navigateToView('salon', 'inventory')
    }
  ], [onClose, onTabChange, onNavigateSubTab]);

  const weddingFeatures: SearchItem[] = useMemo(() => [
    {
      id: 'wed-dashboard',
      category: 'Navigation & Tools',
      title: 'Event Planner Cockpit',
      badge: 'Wedding OS',
      subtitle: 'Live readiness radar, confirmed pax, room lock & ceremony pulse',
      icon: <Sparkles className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-500/10',
      tags: ['dashboard', 'cockpit', 'wedding', 'readiness', 'overview'],
      action: () => navigateToView('wedding_os', 'dashboard')
    },
    {
      id: 'wed-households',
      category: 'Navigation & Tools',
      title: 'Households & CSV Staging',
      badge: '40 Families',
      subtitle: 'Baraati guest tree, family invite codes & caterer/hotel exports',
      icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['households', 'guests', 'csv', 'rsvp', 'invite code'],
      action: () => navigateToView('wedding_os', 'households')
    },
    {
      id: 'wed-triage',
      category: 'Navigation & Tools',
      title: 'WhatsApp Guest Replies & Inbox',
      badge: 'WhatsApp Inbox',
      subtitle: 'Voice notes, text replies, unlinked spouse numbers & 1-click RSVP',
      icon: <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-500/10',
      tags: ['triage', 'audio', 'reply', 'whatsapp', 'chats', 'inbox'],
      action: () => {
        onTabChange('chats');
        onClose();
      }
    },
    {
      id: 'wed-ceremonies',
      category: 'Navigation & Tools',
      title: 'Ceremonies & Live Control',
      badge: 'Timetable',
      subtitle: 'Haldi Gate 1, Mehendi, Sangeet, Baraat & Pheras + Rain Swaps',
      icon: <Calendar className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      iconContainerClass: 'bg-amber-500/10',
      tags: ['ceremonies', 'haldi', 'mehendi', 'sangeet', 'pheras', 'delay', 'rain'],
      action: () => navigateToView('wedding_os', 'ceremonies')
    },
    {
      id: 'wed-rooms',
      category: 'Navigation & Tools',
      title: 'Rooms & Keys',
      badge: 'Hospitality',
      subtitle: 'Hotel room allotment, swap engine & guest visibility control',
      icon: <KeyRound className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      iconContainerClass: 'bg-purple-500/10',
      tags: ['rooms', 'hotel', 'visibility', 'suites', 'keys'],
      action: () => navigateToView('wedding_os', 'rooms')
    },
    {
      id: 'wed-details',
      category: 'Navigation & Tools',
      title: 'Details & Privacy',
      badge: 'Setup',
      subtitle: 'Couple details, timezone, RSVP preferences & Guest ID Proof privacy',
      icon: <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['details', 'privacy', 'rsvp config', 'dietary', 'timezone'],
      action: () => navigateToView('wedding_os', 'setup_details')
    },
    {
      id: 'wed-team-hosts',
      category: 'Navigation & Tools',
      title: 'Team & Hosts',
      badge: 'Access',
      subtitle: 'Assign planners, delegate lead control & invite family hosts',
      icon: <Users className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconContainerClass: 'bg-indigo-500/10',
      tags: ['team', 'hosts', 'permissions', 'lead', 'delegation'],
      action: () => navigateToView('wedding_os', 'team_hosts')
    },
    {
      id: 'wed-contacts',
      category: 'Navigation & Tools',
      title: 'Master Contacts',
      badge: 'Phonebook',
      subtitle: 'Agency-wide phonebook (.vcf / CSV / Excel), family tags & promote to wedding',
      icon: <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-500/10',
      tags: ['contacts', 'phonebook', 'vcf', 'csv', 'promote'],
      action: () => navigateToView('contacts')
    },
    {
      id: 'wed-theme',
      category: 'Navigation & Tools',
      title: 'Theme & Design Studio',
      badge: '9 Themes',
      subtitle: 'Cultural stationery presets, sacred crests & designer overrides',
      icon: <Sparkles className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      iconContainerClass: 'bg-rose-500/10',
      tags: ['theme', 'design', 'crest', 'stationery'],
      action: () => navigateToView('wedding_os', 'theme_design')
    },
    {
      id: 'wed-chats',
      category: 'Navigation & Tools',
      title: 'WhatsApp Family Chats',
      badge: 'Cross-Device Inbox',
      subtitle: 'Live guest conversations, automated prep reminders, notes & Cloud replies',
      icon: <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-500/10',
      tags: ['chats', 'whatsapp', 'inbox', 'messages', 'replies'],
      action: () => navigateToView('chats')
    },
    {
      id: 'wed-broadcast',
      category: 'Navigation & Tools',
      title: 'Wedding Broadcast Studio',
      badge: 'Campaigns',
      subtitle: 'Ceremony Gate-filtered broadcasts, invite blasts & dry-run previews',
      icon: <Megaphone className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['broadcast', 'campaign', 'bulk', 'whatsapp', 'invite'],
      action: () => navigateToView('broadcast')
    },
    {
      id: 'wed-templates',
      category: 'Navigation & Tools',
      title: 'WhatsApp Templates',
      badge: 'Utility & Invite',
      subtitle: 'Curated & custom Wedding WhatsApp templates with tokens',
      icon: <FileText className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      iconContainerClass: 'bg-blue-500/10',
      tags: ['templates', 'whatsapp', 'utility', 'marketing'],
      action: () => navigateToView('templates')
    },
    {
      id: 'wed-automations',
      category: 'Navigation & Tools',
      title: 'Wedding Automations',
      badge: 'Rules',
      subtitle: 'T-2h prep reminders, pending RSVP nudges & 3-gate guardrails',
      icon: <Workflow className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      iconContainerClass: 'bg-purple-500/10',
      tags: ['automations', 'workflows', 'reminders', 'gates', 'prep'],
      action: () => navigateToView('automation')
    },
    {
      id: 'wed-live-control',
      category: 'Navigation & Tools',
      title: 'Live Event Control',
      badge: 'Live Day',
      subtitle: 'Cascade ceremony delays, switch contingency venues & dispatch WhatsApp alerts',
      icon: <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      iconContainerClass: 'bg-amber-500/10',
      tags: ['live', 'control', 'delay', 'contingency', 'alerts'],
      action: () => navigateToView('wedding_os', 'live_control')
    },
    {
      id: 'wed-pickups',
      category: 'Navigation & Tools',
      title: 'Pickups & 72h Crew PWA',
      badge: 'Logistics',
      subtitle: 'Airport/rail pickup clusters, drivers & expiring crew runner links',
      icon: <Truck className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
      iconContainerClass: 'bg-cyan-500/10',
      tags: ['pickups', 'crew', 'airport', 'flight', 'train', 'transfer'],
      action: () => navigateToView('wedding_os', 'pickups')
    },
    {
      id: 'wed-weddings',
      category: 'Navigation & Tools',
      title: 'Weddings & Demo Hub',
      badge: 'Portfolio',
      subtitle: 'Switch client weddings, credits & Udaipur Demo sandbox',
      icon: <Sparkles className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconContainerClass: 'bg-indigo-500/10',
      tags: ['weddings', 'demo', 'portfolio', 'credits', 'sandbox'],
      action: () => navigateToView('wedding_os', 'weddings')
    },
    {
      id: 'wed-retention',
      category: 'Navigation & Tools',
      title: 'Retention & Archive',
      badge: 'Vault',
      subtitle: '10-day ID purge policy, post-wedding gallery & ceremony ZIP exports',
      icon: <ShieldCheck className="w-4 h-4 text-slate-600 dark:text-zinc-300" />,
      iconContainerClass: 'bg-slate-500/10',
      tags: ['retention', 'archive', 'zip', 'memories', 'privacy'],
      action: () => navigateToView('wedding_os', 'retention')
    },
    {
      id: 'wed-connectors',
      category: 'Navigation & Tools',
      title: 'WhatsApp Senders (Our vs Own Number)',
      badge: 'Connectors',
      subtitle: 'Switch between shared Wedding Invite or your own branded number',
      icon: <Phone className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-500/10',
      tags: ['connectors', 'sender', 'our number', 'own number', 'whatsapp'],
      action: () => navigateToView('connectors')
    }
  ], [onClose, onTabChange, onNavigateSubTab]);

  const brokerFeatures: SearchItem[] = useMemo(() => [
    {
      id: 'broker-dashboard',
      category: 'Navigation & Tools',
      title: 'Dashboard',
      badge: 'Channel Partner OS',
      subtitle: 'Role-aware cockpit, Pipo AI triage & advisor pulse',
      icon: <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-500/10',
      tags: ['dashboard', 'cockpit', 'triage', 'pipo', 'pulse', 'overview'],
      action: () => navigateToView('broker_os', 'dashboard')
    },
    {
      id: 'broker-clients',
      category: 'Navigation & Tools',
      title: 'Clients',
      badge: 'CRM & Tags',
      subtitle: 'Leads, buyer requirements, calling queue, CP tags & sub-brokers',
      icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['clients', 'leads', 'requirements', 'cp tags', 'conflicts', 'sub-brokers', 'calls'],
      action: () => navigateToView('broker_os', 'leads')
    },
    {
      id: 'broker-properties',
      category: 'Navigation & Tools',
      title: 'Properties',
      badge: 'Inventory & Vastu',
      subtitle: 'Projects, mandates, matchmaker, co-broking pool & import queue',
      icon: <Building2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-500/10',
      tags: ['properties', 'mandates', 'matchmaker', 'cobroking', 'import', 'vastu', 'stock'],
      action: () => navigateToView('broker_os', 'properties')
    },
    {
      id: 'broker-visits',
      category: 'Navigation & Tools',
      title: 'Visits & Tasks',
      badge: 'Field Ops',
      subtitle: 'Unified calendar, site visits, gate OTP, visit proof & callbacks',
      icon: <Calendar className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
      iconContainerClass: 'bg-cyan-500/10',
      tags: ['visits', 'tasks', 'calendar', 'callbacks', 'otp', 'check-in', 'site visits'],
      action: () => navigateToView('broker_os', 'site_visits')
    },
    {
      id: 'broker-deals',
      category: 'Navigation & Tools',
      title: 'Deals',
      badge: 'Deals & Legal 360°',
      subtitle: 'Pipeline, offers, tokens, home loan, BBA & legal KYC vault',
      icon: <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconContainerClass: 'bg-indigo-500/10',
      tags: ['deals', 'pipeline', 'offers', 'token', 'loan', 'bba', 'legal', 'kyc', 'registration'],
      action: () => navigateToView('broker_os', 'deals')
    },
    {
      id: 'broker-finance',
      category: 'Navigation & Tools',
      title: 'Finance',
      badge: 'Brokerage',
      subtitle: 'Brokerage ledger, split calculator, sub-broker payouts & CSV export',
      icon: <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      iconContainerClass: 'bg-amber-500/10',
      tags: ['finance', 'brokerage', 'commissions', 'payouts', 'tds', 'gst', 'ledger'],
      action: () => navigateToView('broker_os', 'commissions')
    },
    {
      id: 'broker-growth',
      category: 'Navigation & Tools',
      title: 'Growth & Portals',
      badge: 'Acquisition',
      subtitle: 'Source attribution, India campaigns, portal onboarding & CSV feed',
      icon: <Sparkles className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      iconContainerClass: 'bg-sky-500/10',
      tags: ['growth', 'portals', '99acres', 'magicbricks', 'housing', 'campaigns', 'attribution'],
      action: () => navigateToView('broker_os', 'marketing')
    },
    {
      id: 'broker-assets',
      category: 'Navigation & Tools',
      title: 'Assets & Leases',
      badge: 'Post-Handover',
      subtitle: 'Managed assets, NRI owners, key custody, snagging & lease renewals',
      icon: <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-500/10',
      tags: ['assets', 'leases', 'rentals', 'nri', 'keys', 'snags', 'handover', 'renewals'],
      action: () => navigateToView('broker_os', 'rental_mgmt')
    }
  ], [onClose, onTabChange, onNavigateSubTab]);

  const dentalFeatures: SearchItem[] = useMemo(() => [
    {
      id: 'dental-dashboard',
      category: 'Navigation & Tools',
      title: 'Clinic Overview',
      subtitle: 'Daily pulse, operatory occupancy & clinical telemetry',
      icon: <TrendingUp className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['overview', 'dashboard', 'kpi', 'pulse', 'metrics'],
      action: () => navigateToView('dental', 'dashboard')
    },
    {
      id: 'dental-appointments',
      category: 'Navigation & Tools',
      title: 'Appointments & Recalls',
      subtitle: 'Operatory chair schedule, live queue & 6-month recalls',
      icon: <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['appointments', 'calendar', 'booking', 'chairs', 'holidays', 'recalls'],
      action: () => navigateToView('dental', 'appointments')
    },
    {
      id: 'dental-patients',
      category: 'Navigation & Tools',
      title: 'Patients Directory',
      subtitle: 'EMR records, medical alerts, X-Ray vault & CSV import',
      icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['patients', 'emr', 'x-ray', 'imaging', 'vault', 'records'],
      action: () => navigateToView('dental', 'patients')
    },
    {
      id: 'dental-odontogram',
      category: 'Navigation & Tools',
      title: 'FDI Odontogram',
      subtitle: 'Interactive tooth charting & multi-phase treatment plans',
      icon: <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['odontogram', 'teeth', 'chart', 'fdi', 'treatment plan', 'surfaces'],
      action: () => navigateToView('dental', 'odontogram')
    },
    {
      id: 'dental-prescriptions',
      category: 'Navigation & Tools',
      title: 'Prescriptions (Rx)',
      subtitle: 'Write e-prescriptions, drug allergy checks & print slips',
      icon: <Stethoscope className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['rx', 'prescriptions', 'medicines', 'antibiotic', 'drugs'],
      action: () => navigateToView('dental', 'prescriptions')
    },
    {
      id: 'dental-forms',
      category: 'Navigation & Tools',
      title: 'Digital Consent Forms',
      subtitle: 'Send patient e-signatures via WhatsApp & collect consent',
      icon: <FileText className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['consent', 'forms', 'e-sign', 'signature', 'agreement'],
      action: () => navigateToView('dental', 'forms')
    },
    {
      id: 'dental-pos',
      category: 'Navigation & Tools',
      title: 'Point of Sale Checkout',
      subtitle: 'Auto-filled procedure billing, split pay, UPI QR & A4 receipts',
      icon: <CreditCard className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['pos', 'checkout', 'bill', 'upi', 'payment', 'receipt', 'split'],
      action: () => navigateToView('dental', 'pos')
    },
    {
      id: 'dental-invoices',
      category: 'Navigation & Tools',
      title: 'Invoices & Treatment Plans',
      subtitle: 'Clinical invoices ledger, payment links & EMI schedules',
      icon: <Receipt className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['invoices', 'ledger', 'emi', 'billing', 'dues', 'plans'],
      action: () => navigateToView('dental', 'invoices')
    },
    {
      id: 'dental-insurance',
      category: 'Navigation & Tools',
      title: 'Insurance & TPA Claims',
      subtitle: 'Track pre-authorizations, approvals & settled payouts',
      icon: <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['insurance', 'tpa', 'claims', 'preauth', 'star health'],
      action: () => navigateToView('dental', 'insurance')
    },
    {
      id: 'dental-expenses',
      category: 'Navigation & Tools',
      title: 'Clinic Expenses',
      subtitle: 'Vendor payouts, utility overheads, lab bills & receipts',
      icon: <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['expenses', 'overheads', 'rent', 'lab bills', 'accounting'],
      action: () => navigateToView('dental', 'expenses')
    },
    {
      id: 'dental-lab',
      category: 'Navigation & Tools',
      title: 'Dental Lab & Partners',
      subtitle: 'Crowns, Vita shade tracking & lab vendor payables',
      icon: <Truck className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['lab', 'crowns', 'zirconia', 'aligners', 'vendors', 'shade'],
      action: () => navigateToView('dental', 'lab_tracker')
    },
    {
      id: 'dental-inventory',
      category: 'Navigation & Tools',
      title: 'Inventory & Transfers',
      subtitle: 'Clinical consumables, batch expiry & inter-branch transfers',
      icon: <Package className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['inventory', 'stock', 'transfers', 'batch', 'expiry', 'consumables'],
      action: () => navigateToView('dental', 'inventory')
    },
    {
      id: 'dental-sterilization',
      category: 'Navigation & Tools',
      title: 'Sterilization & Autoclave',
      subtitle: 'CSSD autoclave cycles, biological spore logs & SOP records',
      icon: <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['sterilization', 'autoclave', 'spore', 'cssd', 'nabh', 'hygiene'],
      action: () => navigateToView('dental', 'sterilization')
    },
    {
      id: 'dental-services',
      category: 'Navigation & Tools',
      title: 'Services & Pricing',
      subtitle: 'Procedure fee catalog, doctor commissions & consumables',
      icon: <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['services', 'procedures', 'pricing', 'catalog', 'commission'],
      action: () => navigateToView('dental', 'services')
    },
    {
      id: 'dental-staff',
      category: 'Navigation & Tools',
      title: 'Staff & Attendance',
      subtitle: 'Shift clock-in logs, clinic roster & team invitations',
      icon: <UserCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['staff', 'attendance', 'roster', 'invite', 'doctors'],
      action: () => navigateToView('dental', 'staff')
    },
    {
      id: 'dental-payroll',
      category: 'Navigation & Tools',
      title: 'Payroll & Commissions',
      subtitle: 'Doctor procedure splits, salary slips & payout disbursement',
      icon: <Wallet className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-500/10',
      tags: ['payroll', 'salary', 'commissions', 'payslip', 'payout'],
      action: () => navigateToView('dental', 'payroll')
    }
  ], [onClose, onTabChange, onNavigateSubTab]);

  // 1. ALL SYSTEM FEATURES & NAVIGATION MODULES
  const systemFeatures: SearchItem[] = useMemo(() => [
    ...(isDental ? dentalFeatures : []),
    ...(isSalon ? salonFeatures : []),
    ...(isBroker ? brokerFeatures : []),
    ...(isWedding ? weddingFeatures : []),
    // ── Developer OS Features (shown only in Developer OS) ──
    ...(!isDental && !isSalon && !isBroker && !isWedding ? [
    {
      id: 'feat-dev-cockpit',
      category: 'Navigation & Tools',
      title: 'Overview',
      badge: 'Developer OS',
      subtitle: 'Sales, revenue and escrow summary',
      icon: <HardHat className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      iconContainerClass: 'bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60',
      tags: ['overview', 'cockpit', 'developer', 'gdv', 'escrow', 'analytics', 'dashboard', 'sales'],
      action: () => navigateToView('developer_os', 'dashboard')
    },
    {
      id: 'feat-dev-projects',
      category: 'Navigation & Tools',
      title: 'Projects',
      badge: 'Developer OS',
      subtitle: 'Towers, phases and feasibility planning',
      icon: <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      iconContainerClass: 'bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60',
      tags: ['projects', 'master', 'towers', 'phases', 'feasibility', 'skyline'],
      action: () => navigateToView('developer_os', 'projects')
    },
    {
      id: 'feat-dev-inventory',
      category: 'Navigation & Tools',
      title: 'Units & Pricing',
      badge: 'Inventory',
      subtitle: 'Floor grid, unit cost sheets and availability',
      icon: <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      tags: ['units', 'pricing', 'stacking', 'grid', 'cost sheets', 'inventory', 'apartments', 'bhk', 'price'],
      action: () => navigateToView('developer_os', 'inventory')
    },
    {
      id: 'feat-dev-leads',
      category: 'Navigation & Tools',
      title: 'Leads',
      badge: 'Pipeline',
      subtitle: 'Inquiries, prospective buyers and token tracking',
      icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-50/80 dark:bg-teal-950/50 border border-teal-200/60 dark:border-teal-800/60',
      tags: ['leads', 'people', 'inquiries', 'eoi', 'pipeline', 'tokens', 'buyers', 'campaigns'],
      action: () => navigateToView('developer_os', 'leads')
    },
    {
      id: 'feat-dev-deals',
      category: 'Navigation & Tools',
      title: 'Bookings',
      badge: 'Deals',
      subtitle: 'Allotments, agreements and milestone payments',
      icon: <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconContainerClass: 'bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200/60 dark:border-indigo-800/60',
      tags: ['bookings', 'allotments', 'bba', 'payments', 'milestones', 'agreements', 'deals'],
      action: () => navigateToView('developer_os', 'deals')
    },
    {
      id: 'feat-dev-visits',
      category: 'Navigation & Tools',
      title: 'Site Visits',
      badge: 'Tours',
      subtitle: 'Sample flat tours, pickup dispatch and visit feedback',
      icon: <Calendar className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
      iconContainerClass: 'bg-cyan-50/80 dark:bg-cyan-950/50 border border-cyan-200/60 dark:border-cyan-800/60',
      tags: ['site visits', 'tours', 'chauffeur', 'pickup', 'walkthrough'],
      action: () => navigateToView('developer_os', 'site_visits')
    },
    {
      id: 'feat-dev-milestones',
      category: 'Navigation & Tools',
      title: 'Construction',
      badge: 'Building',
      subtitle: 'Build progress, snag checks and key handover',
      icon: <Briefcase className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      iconContainerClass: 'bg-amber-50/80 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800/60',
      tags: ['construction', 'civil', 'milestones', 'snagging', 'handover', 'delivery', 'inspection'],
      action: () => navigateToView('developer_os', 'construction')
    },
    {
      id: 'feat-dev-brokers',
      category: 'Navigation & Tools',
      title: 'Brokers',
      badge: 'Partners',
      subtitle: 'Partner agents, sourcing and payouts',
      icon: <Users className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      iconContainerClass: 'bg-purple-50/80 dark:bg-purple-950/50 border border-purple-200/60 dark:border-purple-800/60',
      tags: ['brokers', 'cp', 'channel partner', 'payouts', 'commission', 'mandates'],
      action: () => navigateToView('developer_os', 'channel_partners')
    },
    {
      id: 'feat-dev-redevelopment',
      category: 'Navigation & Tools',
      title: 'Land & Society',
      badge: 'Land Planning',
      subtitle: 'Plots, FSI rules and society redevelopment',
      icon: <Layers className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      iconContainerClass: 'bg-rose-50/80 dark:bg-rose-950/50 border border-rose-200/60 dark:border-rose-800/60',
      tags: ['land', 'society', 'fsi', 'redevelopment', 'sra', 'parcels', 'sec 79a'],
      action: () => navigateToView('developer_os', 'society_land')
    },
    {
      id: 'feat-dev-deal-room',
      category: 'Navigation & Tools',
      title: 'Documents & Escrow',
      badge: 'Documents',
      subtitle: 'RERA approvals, demand notes and escrow accounts',
      icon: <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      tags: ['documents', 'rera', 'deal room', 'escrow', 'compliance', 'legal', 'approvals'],
      action: () => navigateToView('developer_os', 'deal_room')
    }
    ] as SearchItem[] : []),

    // ── Omni-Channel Hub Operations (hidden in isolated Wedding OS which uses its own dedicated Wedding WhatsApp/Templates/Connectors search entries) ──
    ...(!isWedding ? [
    {
      id: 'feat-omni-chats',
      category: 'Navigation & Tools',
      title: 'Chats & Unified Inbox',
      badge: 'Omni-channel',
      subtitle: 'Real-time customer conversations, active triage queue & notes',
      icon: <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      tags: ['chats', 'inbox', 'messages', 'whatsapp', 'triage', 'queue', 'conversations'],
      action: () => navigateToView('chats')
    },
    {
      id: 'feat-omni-automate',
      category: 'Navigation & Tools',
      title: 'Automation Flow Studio',
      badge: 'Studio',
      subtitle: 'Visual node workflow builder, keyword triggers & automated dispatches',
      icon: <Workflow className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      iconContainerClass: 'bg-purple-50/80 dark:bg-purple-950/50 border border-purple-200/60 dark:border-purple-800/60',
      tags: ['automate', 'studio', 'workflow', 'triggers', 'bot', 'flow builder'],
      action: () => navigateToView('automation')
    },
    {
      id: 'feat-omni-contacts',
      category: 'Navigation & Tools',
      title: 'WhatsApp Contacts & Bulk Labels',
      badge: 'Contacts',
      subtitle: 'Search WhatsApp directory, apply bulk labels, import/export CSV & 24h filters',
      icon: <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      iconContainerClass: 'bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60',
      tags: ['contacts', 'labels', 'tags', 'bulk tag', 'csv', 'import', 'export', 'audience'],
      action: () => navigateToView('contacts')
    },
    {
      id: 'feat-omni-templates',
      category: 'Navigation & Tools',
      title: 'WhatsApp Message Templates',
      badge: 'Meta Templates',
      subtitle: 'Meta Cloud API approved broadcast, OTP & transactional templates',
      icon: <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      iconContainerClass: 'bg-amber-50/80 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800/60',
      tags: ['templates', 'meta', 'whatsapp', 'hsm', 'transactional', 'broadcast'],
      action: () => navigateToView('templates')
    },
    {
      id: 'feat-omni-calendar',
      category: 'Navigation & Tools',
      title: 'Site Visit & Booking Calendar',
      badge: 'Calendar',
      subtitle: 'Scheduled client visits, site tours & automated WhatsApp reminders',
      icon: <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-50/80 dark:bg-teal-950/50 border border-teal-200/60 dark:border-teal-800/60',
      tags: ['calendar', 'appointments', 'site visit', 'tours', 'schedule', 'booking'],
      action: () => navigateToView('calendar')
    },
    {
      id: 'feat-omni-broadcast',
      category: 'Navigation & Tools',
      title: 'Bulk Broadcast Campaigns',
      badge: 'Campaigns',
      subtitle: 'High-throughput campaign dispatches, delivery analytics & CTA tracking',
      icon: <Megaphone className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      iconContainerClass: 'bg-rose-50/80 dark:bg-rose-950/50 border border-rose-200/60 dark:border-rose-800/60',
      tags: ['broadcast', 'campaigns', 'marketing', 'blast', 'analytics', 'cta'],
      action: () => navigateToView('broadcast')
    },
    {
      id: 'feat-omni-connectors',
      category: 'Navigation & Tools',
      title: 'Connectors & Webhooks',
      badge: 'Integrations',
      subtitle: 'WhatsApp Cloud API numbers, webhook subscriptions & CRM sync',
      icon: <Plug className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconContainerClass: 'bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200/60 dark:border-indigo-800/60',
      tags: ['connectors', 'webhooks', 'api', 'phone numbers', 'meta', 'integrations'],
      action: () => navigateToView('connectors')
    },
    {
      id: 'feat-omni-suggestions',
      category: 'Navigation & Tools',
      title: 'Suggestions & Playbooks',
      badge: 'AI Assistant',
      subtitle: 'Interactive playbooks, next-step guidance & response cheat sheets',
      icon: <Sparkles className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
      iconContainerClass: 'bg-slate-100/80 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60',
      tags: ['suggestions', 'playbooks', 'tips', 'guidance', 'assistant', 'cheat sheet'],
      action: () => navigateToView('suggestions')
    },
    {
      id: 'feat-omni-simulator',
      category: 'Navigation & Tools',
      title: 'WhatsApp Phone Simulator',
      badge: 'Test Lab',
      subtitle: 'Interactive handset simulator for testing flows and templates live',
      icon: <Play className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      tags: ['simulator', 'phone', 'testing', 'sandbox', 'handset', 'test lab'],
      action: () => navigateToView('simulator')
    }
    ] as SearchItem[] : []),

    // ── System & Administrative Tools ──
    {
      id: 'tool-search-settings',
      category: 'System & Settings',
      title: 'Search All Settings',
      badge: '⌘,',
      subtitle: 'Open Settings and search branches, team, AI keys, WhatsApp, GST & security',
      icon: <Search className="w-4 h-4 text-[#0f766e] dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-50/80 dark:bg-teal-950/50 border border-teal-200/60 dark:border-teal-800/60',
      tags: ['settings', 'preferences', 'config', 'search settings'],
      action: () => {
        onClose();
        onOpenSettings?.(null, { focusSearch: true });
      }
    },
    {
      id: 'tool-personal-profile',
      category: 'System & Settings',
      title: 'Personal Profile Editor',
      badge: 'Identity',
      subtitle: 'Edit administrator identity, dynamic initials, avatar appearance & credentials',
      icon: <User className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      tags: ['profile', 'identity', 'avatar', 'credentials', 'email', 'phone', 'initials'],
      action: () => {
        onClose();
        onOpenProfile?.();
      }
    },
    ...buildSettingsCatalog(terminology, verticalConfig).map((mod) => ({
      id: `tool-settings-${mod.id}`,
      category: 'System & Settings' as const,
      title: mod.title,
      badge: 'Settings',
      subtitle: mod.shortSubtitle,
      icon:
        mod.id === 'roles' ? (
          <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />
        ) : mod.id === 'clinic' ? (
          <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />
        ) : mod.id === 'operating_hours' ? (
          <Clock className="w-4 h-4 text-amber-600 dark:text-amber-400" />
        ) : mod.id === 'payroll_commissions' ? (
          <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
        ) : mod.id === 'ai_receptionist' ? (
          <Sparkles className="w-4 h-4 text-teal-600 dark:text-teal-400" />
        ) : mod.id === 'ai_keys' ? (
          <KeyRound className="w-4 h-4 text-teal-600 dark:text-teal-400" />
        ) : mod.id === 'integrations' ? (
          <Plug className="w-4 h-4 text-teal-600 dark:text-teal-400" />
        ) : mod.id === 'payments_gst' ? (
          <CreditCard className="w-4 h-4 text-sky-600 dark:text-sky-400" />
        ) : mod.id === 'loyalty_inventory' ? (
          <Package className="w-4 h-4 text-teal-600 dark:text-teal-400" />
        ) : mod.id === 'billing' ? (
          <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />
        ) : (
          <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400" />
        ),
      iconContainerClass: 'bg-slate-100/80 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60',
      tags: mod.keywords,
      action: () => {
        onClose();
        if (mod.id === 'billing' && onOpenBilling) {
          onOpenBilling();
        } else {
          onOpenSettings?.(mod.id);
        }
      }
    })),
    ...buildSettingsSearchItems(terminology, verticalConfig).map((entry) => ({
      id: `tool-${entry.id}`,
      category: 'System & Settings' as const,
      title: entry.title,
      badge: entry.sectionTitle,
      subtitle: entry.subtitle,
      icon: <Settings className="w-4 h-4 text-slate-600 dark:text-zinc-300" />,
      iconContainerClass: 'bg-slate-100/80 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60',
      tags: entry.keywords,
      action: () => {
        onClose();
        onOpenSettings?.(entry.sectionId, { anchorId: entry.anchorId });
      }
    })),
    ...(!isSalon && process.env.NEXT_PUBLIC_ENABLE_DEMO_MODE === 'true' ? [{
      id: 'tool-action-seed-demo',
      category: 'System & Settings' as const,
      title: 'Load / Reset Demo Data',
      badge: 'Developer',
      subtitle: 'Seed realistic sample records, bookings & conversations',
      icon: <RotateCw className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      iconContainerClass: 'bg-purple-50/80 dark:bg-purple-950/50 border border-purple-200/60 dark:border-purple-800/60',
      tags: ['seed', 'demo', 'test data', 'reset', 'sample'],
      action: async () => {
        onClose();
        await onSeedDemo();
      }
    }] : []),
    {
      id: 'tool-action-workspace-hub',
      category: 'System & Settings',
      title: 'Open Workspace Hub Drawer',
      badge: 'Workspace',
      subtitle: 'View live channel status, team presence & wallet summary',
      icon: <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
      iconContainerClass: 'bg-slate-100/80 dark:bg-slate-800 border border-slate-200/60 dark:border-slate-700/60',
      tags: ['workspace', 'hub', 'drawer', 'channel', 'status'],
      action: () => {
        onClose();
        onToggleWorkspace?.();
      }
    },
    {
      id: 'tool-action-dark-mode',
      category: 'System & Settings',
      title: isDarkMode ? 'Switch to Daylight Theme' : 'Switch to Dark Night Theme',
      badge: 'Appearance',
      subtitle: 'Toggle tactile daylight studio and night contrast theme',
      icon: isDarkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />,
      iconContainerClass: 'bg-amber-50/80 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800/60',
      tags: ['theme', 'dark mode', 'light mode', 'appearance', 'daylight', 'night'],
      action: () => {
        onToggleDarkMode?.();
        onClose();
      }
    }
  ], [isDental, isSalon, isBroker, isWedding, dentalFeatures, salonFeatures, brokerFeatures, weddingFeatures, terminology, verticalConfig, onClose, onTabChange, onNavigateSubTab, onOpenProfile, onOpenSettings, onOpenBilling, onSeedDemo, onToggleWorkspace, onToggleDarkMode, isDarkMode]);

  // 2. REAL ESTATE DATA RECORDS (omitted in Dental OS, Salon OS, Channel Partner OS & Wedding OS)
  const realEstateDataRecords: SearchItem[] = useMemo(() => (isDental || isSalon || isBroker || isWedding ? [] : [
    {
      id: 'data-proj-skyline',
      category: 'Projects & Inventory',
      title: 'Skyline Crest Phase 1',
      badge: 'Master Project',
      subtitle: '240 Luxury 3 & 4 BHK units • ₹420 Cr GDV • Worli Seaface',
      icon: <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      iconContainerClass: 'bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60',
      tags: ['skyline', 'crest', 'worli', 'luxury', 'project', 'gdv', '3bhk', '4bhk'],
      action: () => navigateToView('developer_os', 'projects')
    },
    {
      id: 'data-proj-marina',
      category: 'Projects & Inventory',
      title: 'Marina Bay Heights Tower B',
      badge: 'Master Project',
      subtitle: '180 Waterfront units • ₹310 Cr GDV • Bandra West',
      icon: <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      iconContainerClass: 'bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60',
      tags: ['marina', 'bay', 'heights', 'bandra', 'tower b', 'waterfront'],
      action: () => navigateToView('developer_os', 'projects')
    },
    {
      id: 'data-unit-402',
      category: 'Projects & Inventory',
      title: 'Unit 402 - 3BHK Skyline Crest',
      badge: 'Available Unit',
      subtitle: '1,840 sq.ft RERA carpet • ₹4.85 Cr • Cost sheet ready',
      icon: <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      tags: ['unit 402', '3bhk', 'skyline', 'carpet', 'cost sheet', 'inventory'],
      action: () => navigateToView('developer_os', 'inventory')
    },
    {
      id: 'data-unit-1801',
      category: 'Projects & Inventory',
      title: 'Penthouse 1801 - Marina Heights',
      badge: 'Duplex Penthouse',
      subtitle: '4,200 sq.ft private terrace • ₹14.5 Cr • Token EOI active',
      icon: <Layers className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      iconContainerClass: 'bg-purple-50/80 dark:bg-purple-950/50 border border-purple-200/60 dark:border-purple-800/60',
      tags: ['penthouse', '1801', 'duplex', 'marina', 'terrace', 'luxury'],
      action: () => navigateToView('developer_os', 'inventory')
    },
    {
      id: 'data-deal-bk9021',
      category: 'Projects & Inventory',
      title: 'Booking BK-9021 - Vikram Singhania',
      badge: 'Active BBA',
      subtitle: 'Unit 1204 Skyline • ₹3.2 Cr Allotment • Slab 4 Milestone Due',
      icon: <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconContainerClass: 'bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200/60 dark:border-indigo-800/60',
      tags: ['booking', 'bk-9021', 'bba', 'allotment', 'vikram', 'slab 4'],
      action: () => navigateToView('developer_os', 'deals')
    }
  ]), [isDental, isBroker, onClose, onTabChange, onNavigateSubTab]);

  // 3. CUSTOMER / PATIENT / WEDDING HOUSEHOLD CONTACTS
  const customerItems: SearchItem[] = useMemo(() => {
    return customers.map((c) => ({
      id: `customer-${c._id}`,
      category: 'Patients & Contacts',
      title: c.name || c.whatsappName || c.phone || (c.whatsappUsername ? `@${c.whatsappUsername}` : c.bsuid || 'WhatsApp Contact'),
      subtitle: c.lastMessagePreview?.content || c.phone || (c.whatsappUsername ? `@${c.whatsappUsername}` : c.bsuid) || (isWedding ? 'Wedding household' : isSalon ? 'Client record' : 'Patient record'),
      tags: c.tags || [],
      iconContainerClass: 'bg-emerald-500/10',
      icon: (
        <span className="font-bold text-xs text-[#008069] dark:text-emerald-300">
          {c.name ? c.name.charAt(0).toUpperCase() : <User className="w-3.5 h-3.5 text-emerald-600" />}
        </span>
      ),
      action: () => {
        if (isWedding) {
          selectWeddingRecord(
            { type: 'household', id: c._id, query: (c as any).householdName || c.name },
            'wedding_os',
            'households'
          );
          return;
        }
        if (onSelectCustomer) {
          onSelectCustomer(c);
        }
        if (isDental) {
          navigateToView('dental', 'patients');
        } else if (isSalon) {
          navigateToView('salon', 'clients');
        } else {
          onTabChange('chats');
          onClose();
        }
      }
    }));
  }, [customers, isDental, isSalon, isWedding, onSelectCustomer, onTabChange, onClose]);

  // 4. RECOMMENDED FREQUENT NAVIGATION & INITIAL SUGGESTIONS
  const recommendedItems: SearchItem[] = useMemo(() => {
    if (isSalon) {
      return [
        salonFeatures[1],
        salonFeatures[3],
        salonFeatures[7],
        salonFeatures[5],
        salonFeatures[12]
      ].map((item) => ({
        ...item,
        id: `rec-${item.id}`,
        category: 'Recommended Features' as const,
      }));
    }
    if (isWedding) {
      return weddingFeatures.slice(0, 5).map((item) => ({
        ...item,
        id: `rec-${item.id}`,
        category: 'Recommended Features' as const,
      }));
    }
    if (isDental) {
      return [
        {
          id: 'rec-dental-appointments',
          category: 'Recommended Features',
          title: 'Appointments & Queue',
          subtitle: 'Schedule operatory chairs, confirm arrivals & manage recalls',
          icon: <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
          iconContainerClass: 'bg-teal-500/10',
          action: () => navigateToView('dental', 'appointments')
        },
        {
          id: 'rec-dental-patients',
          category: 'Recommended Features',
          title: 'Patients & X-Ray Vault',
          subtitle: 'View EMR charts, medical alerts & clinical scans',
          icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
          iconContainerClass: 'bg-teal-500/10',
          action: () => navigateToView('dental', 'patients')
        },
        {
          id: 'rec-dental-pos',
          category: 'Recommended Features',
          title: 'Point of Sale Checkout',
          subtitle: 'Create auto-filled bills, accept split payments & print receipts',
          icon: <CreditCard className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
          iconContainerClass: 'bg-teal-500/10',
          action: () => navigateToView('dental', 'pos')
        },
        {
          id: 'rec-dental-odontogram',
          category: 'Recommended Features',
          title: 'FDI Odontogram Chart',
          subtitle: 'Chart tooth conditions and build multi-phase treatment plans',
          icon: <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
          iconContainerClass: 'bg-teal-500/10',
          action: () => navigateToView('dental', 'odontogram')
        },
        {
          id: 'rec-dental-sterilization',
          category: 'Recommended Features',
          title: 'Sterilization & Autoclave Log',
          subtitle: 'Log sterilization cycles and monitor spore compliance',
          icon: <ShieldCheck className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
          iconContainerClass: 'bg-teal-500/10',
          action: () => navigateToView('dental', 'sterilization')
        }
      ];
    }

    if (isBroker) {
      return [
        {
          id: 'rec-broker-cockpit',
          category: 'Recommended Features',
          title: 'Channel Partner Cockpit',
          subtitle: 'AI triage, daily briefing & advisor pulse',
          icon: <TrendingUp className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
          action: () => navigateToView('broker_os', 'dashboard')
        },
        {
          id: 'rec-broker-clients',
          category: 'Recommended Features',
          title: 'Clients, Briefs & CP Tags',
          subtitle: 'Buyers, requirements, calling queue & CP tag conflicts',
          icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
          iconContainerClass: 'bg-teal-50/80 dark:bg-teal-950/50 border border-teal-200/60 dark:border-teal-800/60',
          action: () => navigateToView('broker_os', 'leads')
        },
        {
          id: 'rec-broker-properties',
          category: 'Recommended Features',
          title: 'Properties, Mandates & Co-Broking',
          subtitle: 'Primary mandates, resale stock, co-broking pool & imports',
          icon: <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
          iconContainerClass: 'bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60',
          action: () => navigateToView('broker_os', 'properties')
        },
        {
          id: 'rec-broker-visits',
          category: 'Recommended Features',
          title: 'Visits & Follow-Up Tasks',
          subtitle: 'Calendar, OTP site visits & advisor callbacks',
          icon: <Calendar className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
          action: () => navigateToView('broker_os', 'site_visits')
        },
        {
          id: 'rec-chats',
          category: 'Recommended Features',
          title: 'Chats & Unified Inbox',
          subtitle: 'Real-time WhatsApp conversations and customer responses',
          icon: <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
          iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
          action: () => navigateToView('chats')
        }
      ];
    }

    return [
      {
        id: 'rec-cockpit',
        category: 'Recommended Features',
        title: 'Overview',
        subtitle: 'Sales, revenue and escrow summary',
        icon: <HardHat className="w-4 h-4 text-[#008069] dark:text-emerald-400" />,
        iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
        action: () => navigateToView('developer_os', 'dashboard')
      },
      {
        id: 'rec-stacking',
        category: 'Recommended Features',
        title: 'Units & Pricing',
        subtitle: 'Floor grid, unit availability and cost sheets',
        icon: <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
        iconContainerClass: 'bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60',
        action: () => navigateToView('developer_os', 'inventory')
      },
      {
        id: 'rec-leads',
        category: 'Recommended Features',
        title: 'Leads',
        subtitle: 'Manage buyer inquiries and token holds',
        icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        iconContainerClass: 'bg-teal-50/80 dark:bg-teal-950/50 border border-teal-200/60 dark:border-teal-800/60',
        action: () => navigateToView('developer_os', 'leads')
      },
      {
        id: 'rec-chats',
        category: 'Recommended Features',
        title: 'Chats & Unified Inbox',
        subtitle: 'Real-time WhatsApp conversations and customer responses',
        icon: <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
        action: () => navigateToView('chats')
      }
    ];
  }, [isDental, isSalon, isBroker, isWedding, salonFeatures, weddingFeatures, onClose, onTabChange, onNavigateSubTab]);

  // Deep Search Query Filtering
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      return [...recommendedItems, ...realEstateDataRecords.slice(0, 2), ...customerItems.slice(0, 2)];
    }

    const matchesQuery = (item: SearchItem) => {
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle.toLowerCase().includes(q) ||
        (item.badge && item.badge.toLowerCase().includes(q)) ||
        item.tags?.some((t) => t.toLowerCase().includes(q))
      );
    };

    const matchedFeatures = systemFeatures.filter(matchesQuery);
    const matchedData = [...realEstateDataRecords.filter(matchesQuery), ...(isWedding ? weddingRecords : [])];
    const matchedCustomers = isWedding ? customerItems : customerItems.filter(matchesQuery);

    return [...matchedFeatures, ...matchedData, ...matchedCustomers];
  }, [query, recommendedItems, systemFeatures, realEstateDataRecords, isWedding, weddingRecords, customerItems]);

  // Keyboard navigation
  useEffect(() => {
    if (!isOpen) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      } else if (e.key === 'ArrowDown') {
        e.preventDefault();
        setSelectedIndex((prev) => (filteredItems.length ? (prev + 1) % filteredItems.length : 0));
      } else if (e.key === 'ArrowUp') {
        e.preventDefault();
        setSelectedIndex((prev) => (filteredItems.length ? (prev - 1 + filteredItems.length) % filteredItems.length : 0));
      } else if (e.key === 'Enter') {
        e.preventDefault();
        if (filteredItems[selectedIndex]) {
          filteredItems[selectedIndex].action();
        }
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, [isOpen, filteredItems, selectedIndex, onClose]);

  // Scroll active item into view
  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.querySelector('[data-selected="true"]');
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  // Group items by category
  const categories: { name: SearchItem['category']; items: { item: SearchItem; globalIdx: number }[] }[] = [];
  filteredItems.forEach((item, idx) => {
    let group = categories.find((c) => c.name === item.category);
    if (!group) {
      group = { name: item.category, items: [] };
      categories.push(group);
    }
    group.items.push({ item, globalIdx: idx });
  });

  return (
    <TahoeAnchoredPopover
      open={isOpen}
      onClose={onClose}
      anchorEl={anchorEl}
      preferredPlacement="bottom-end"
      width={400}
      maxHeight={520}
      mobileMode="popover"
      showArrow={false}
      closeOnEscape={false}
      zIndex={265}
      ariaLabel="Search & Navigator"
      className="p-3 flex flex-col overflow-hidden"
    >
      {/* Top Header */}
      <div className="flex items-center justify-between px-1.5 pb-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
          <span className="text-xs font-semibold text-slate-700 dark:text-zinc-200">
            Search & Navigator
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[11px] font-medium text-slate-400 dark:text-zinc-500">
            ⌘K
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-6 h-6 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
            aria-label="Close search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* Inline Input (hidden when Top Bar search input is expanded inline) */}
      {!hideInternalInput && (
        <div className="relative flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-slate-100/90 dark:bg-white/6 border border-slate-200/70 dark:border-white/10 mb-2 shrink-0 focus-within:bg-white dark:focus-within:bg-white/10 focus-within:border-slate-300 dark:focus-within:border-white/20 transition-colors duration-150">
          <Search className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder={
              isWedding
                ? 'Search wedding tools, families, guests, ceremonies, rooms'
                : isDental
                ? 'Search patients, clinic tools, POS, Rx, settings'
                : 'Search features, leads, projects, settings'
            }
            className="flex-1 bg-transparent text-base md:text-xs font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
          />

          {isLoadingCustomers && (
            <Loader2 className="w-3.5 h-3.5 text-slate-400 animate-spin shrink-0" />
          )}

          {query && (
            <button
              type="button"
              onClick={() => handleQueryChange('')}
              className="p-0.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-zinc-200 hover:bg-slate-200/60 dark:hover:bg-white/10 transition cursor-pointer shrink-0"
              title="Clear search query"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
      )}

      {/* Results & Directory Items */}
      <div ref={listRef} className="overflow-y-auto space-y-3 flex-1 pr-0.5">
        {filteredItems.length === 0 ? (
          <div className="py-8 text-center text-slate-400 dark:text-slate-500">
            <Search className="w-7 h-7 mx-auto mb-2 text-slate-300 dark:text-slate-600 opacity-60" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              No matching features or records
            </p>
            <p className="text-[11px] text-slate-400 dark:text-slate-500 mt-0.5">
              {isWedding
                ? 'Try searching by family name, guest phone, invite code, Haldi/Sangeet, room, or WhatsApp chats'
                : isDental
                ? 'Try searching by patient name, chart, POS, sterilization, or payroll'
                : 'Try searching by project name, unit number, lead, or system tool'}
            </p>
          </div>
        ) : (
          categories.map((group) => {
            const groupLabel =
              isWedding && group.name === 'Patients & Contacts'
                ? 'Households & Families'
                : isWedding && group.name === 'Projects & Inventory'
                ? 'Ceremonies & Rooms'
                : group.name;
            return (
            <div key={group.name} className="space-y-1">
              <div className="px-2 text-[11px] font-semibold text-slate-400 dark:text-slate-500">
                {groupLabel}
              </div>

              <div className="space-y-0.5">
                {group.items.map(({ item, globalIdx }) => {
                  const isSelected = globalIdx === selectedIndex;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-selected={isSelected ? 'true' : 'false'}
                      onMouseEnter={() => setSelectedIndex(globalIdx)}
                      onClick={item.action}
                      className={`w-full text-left px-2.5 py-2 rounded-xl flex items-center justify-between gap-2.5 transition-colors cursor-pointer ${
                        isSelected
                          ? 'bg-slate-900/7 dark:bg-white/10'
                          : 'hover:bg-slate-900/4 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        <div className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${item.iconContainerClass}`}>
                          {item.icon}
                        </div>

                        <div className="min-w-0 flex-1">
                          <div className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                            {item.title}
                          </div>
                          {item.subtitle && (
                            <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                      </div>

                      {isSelected ? (
                        <CornerDownLeft className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-300 shrink-0" />
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
            );
          })
        )}
      </div>

      {/* Footer Hints */}
      <div className="pt-2.5 mt-1.5 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 px-1 select-none shrink-0 font-medium">
        <div className="flex items-center gap-3">
          <span>Arrows to navigate</span>
          <span>Enter to open</span>
        </div>
        <span>Esc to dismiss</span>
      </div>
    </TahoeAnchoredPopover>
  );
};
