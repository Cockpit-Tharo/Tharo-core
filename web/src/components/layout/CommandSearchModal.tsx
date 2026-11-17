'use client';

import React, { useState, useEffect, useRef, useMemo, useCallback } from 'react';
import { TabType, Tenant, Customer } from '@/types';
import { apiClient } from '@/lib/api';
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
  Wallet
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
  onOpenSettings?: (section?: 'roles' | 'clinic' | 'integrations' | 'billing' | 'security' | null) => void;
  onOpenBilling?: () => void;
  externalQuery?: string;
  onExternalQueryChange?: (q: string) => void;
  hideInternalInput?: boolean;
}

interface SearchItem {
  id: string;
  category: 'Recommended Features' | 'Navigation & Tools' | 'Leads & Customers' | 'Projects & Inventory' | 'System & Settings';
  title: string;
  badge: string;
  badgeColor?: string;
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
  hideInternalInput = false
}) => {
  const [internalQuery, setInternalQuery] = useState('');
  const query = externalQuery !== undefined ? externalQuery : internalQuery;
  const setQuery = (val: string) => {
    setInternalQuery(val);
    onExternalQueryChange?.(val);
  };
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Load / Search customers from API
  const loadCustomers = useCallback(async (searchStr: string, showSpinner = true) => {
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
  }, [tenant]);

  // Focus input and reset state on open
  useEffect(() => {
    if (isOpen) {
      const focusTimer = !hideInternalInput ? setTimeout(() => inputRef.current?.focus(), 50) : null;
      void Promise.resolve().then(() => {
        if (externalQuery === undefined) {
          setInternalQuery('');
        }
        setSelectedIndex(0);
        loadCustomers(externalQuery || '', false);
      });
      return () => {
        if (focusTimer) clearTimeout(focusTimer);
      };
    }
  }, [isOpen, hideInternalInput, externalQuery, loadCustomers]);

  // Trigger customer search when externalQuery changes while open
  useEffect(() => {
    if (!isOpen || externalQuery === undefined) return;
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      loadCustomers(externalQuery);
    }, 200);
    return () => {
      if (debounceRef.current) clearTimeout(debounceRef.current);
    };
  }, [externalQuery, isOpen, loadCustomers]);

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
        : 'dental';
      onNavigateSubTab(vert, subTab);
    }
    onClose();
  };

  // 1. ALL SYSTEM FEATURES & NAVIGATION MODULES
  const systemFeatures: SearchItem[] = useMemo(() => [
    // ── Developer OS Features ──
    {
      id: 'feat-dev-cockpit',
      category: 'Navigation & Tools',
      title: 'Developer Cockpit',
      badge: 'Developer OS',
      badgeColor: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60',
      subtitle: 'Gross Development Value, sales velocity & escrow analytics',
      icon: <HardHat className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      iconContainerClass: 'bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60',
      tags: ['cockpit', 'developer', 'gdv', 'escrow', 'analytics', 'dashboard', 'sales'],
      action: () => navigateToView('developer_os', 'dashboard')
    },
    {
      id: 'feat-dev-projects',
      category: 'Navigation & Tools',
      title: 'Master Projects',
      badge: 'Developer OS',
      badgeColor: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60',
      subtitle: 'Towers, master phases, floor topologies & project feasibility',
      icon: <Building2 className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      iconContainerClass: 'bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60',
      tags: ['projects', 'master', 'towers', 'phases', 'feasibility', 'skyline', 'marina'],
      action: () => navigateToView('developer_os', 'projects')
    },
    {
      id: 'feat-dev-inventory',
      category: 'Navigation & Tools',
      title: 'Unit Stacking Grid',
      badge: 'Live Inventory',
      badgeColor: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60',
      subtitle: 'Interactive stacking plan, unit cost sheets & micro-listings',
      icon: <Layers className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      tags: ['unit', 'stacking', 'grid', 'cost sheets', 'inventory', 'apartments', 'bhk', 'price'],
      action: () => navigateToView('developer_os', 'inventory')
    },
    {
      id: 'feat-dev-leads',
      category: 'Navigation & Tools',
      title: 'Inquiries & EOI Pipeline',
      badge: 'Pipeline',
      badgeColor: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60',
      subtitle: 'Launch campaign tokens, prospective buyers & expression of interest',
      icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-50/80 dark:bg-teal-950/50 border border-teal-200/60 dark:border-teal-800/60',
      tags: ['inquiries', 'eoi', 'pipeline', 'tokens', 'buyers', 'leads', 'campaigns'],
      action: () => navigateToView('developer_os', 'leads')
    },
    {
      id: 'feat-dev-deals',
      category: 'Navigation & Tools',
      title: 'Bookings & Allotments',
      badge: 'Deals',
      badgeColor: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60',
      subtitle: 'Builder Buyer Agreements (BBA), milestone payments & allotments',
      icon: <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconContainerClass: 'bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200/60 dark:border-indigo-800/60',
      tags: ['bookings', 'allotments', 'bba', 'payments', 'milestones', 'agreements'],
      action: () => navigateToView('developer_os', 'deals')
    },
    {
      id: 'feat-dev-visits',
      category: 'Navigation & Tools',
      title: 'Site Visits & Walkthroughs',
      badge: 'Logistics',
      badgeColor: 'bg-cyan-50 text-cyan-700 dark:bg-cyan-950/60 dark:text-cyan-300 border border-cyan-200/60 dark:border-cyan-800/60',
      subtitle: 'Model flat tours, chauffeur dispatch & visit feedback ratings',
      icon: <Calendar className="w-4 h-4 text-cyan-600 dark:text-cyan-400" />,
      iconContainerClass: 'bg-cyan-50/80 dark:bg-cyan-950/50 border border-cyan-200/60 dark:border-cyan-800/60',
      tags: ['site visits', 'tours', 'chauffeur', 'pickup', 'walkthrough'],
      action: () => navigateToView('developer_os', 'site_visits')
    },
    {
      id: 'feat-dev-milestones',
      category: 'Navigation & Tools',
      title: 'Civil Milestones & Snagging',
      badge: 'Construction',
      badgeColor: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60',
      subtitle: 'Civil construction progress, snagging audit & key handover delivery',
      icon: <Briefcase className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      iconContainerClass: 'bg-amber-50/80 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800/60',
      tags: ['civil', 'milestones', 'construction', 'snagging', 'handover', 'delivery', 'inspection'],
      action: () => navigateToView('developer_os', 'construction')
    },
    {
      id: 'feat-dev-brokers',
      category: 'Navigation & Tools',
      title: 'Channel Partner (CP) Network',
      badge: 'Partners',
      badgeColor: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60',
      subtitle: 'Broker network sourcing, mandate tracking & commission payouts',
      icon: <Users className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      iconContainerClass: 'bg-purple-50/80 dark:bg-purple-950/50 border border-purple-200/60 dark:border-purple-800/60',
      tags: ['cp', 'channel partner', 'brokers', 'payouts', 'commission', 'mandates'],
      action: () => navigateToView('developer_os', 'channel_partners')
    },
    {
      id: 'feat-dev-redevelopment',
      category: 'Navigation & Tools',
      title: 'Land & FSI Calculations',
      badge: 'Land Feasibility',
      badgeColor: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60',
      subtitle: 'Sec 79A redevelopment parcels, society NOCs & FSI consumption',
      icon: <Layers className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      iconContainerClass: 'bg-rose-50/80 dark:bg-rose-950/50 border border-rose-200/60 dark:border-rose-800/60',
      tags: ['land', 'fsi', 'redevelopment', 'sra', 'parcels', 'society', 'sec 79a'],
      action: () => navigateToView('developer_os', 'society_land')
    },
    {
      id: 'feat-dev-marketing',
      category: 'Navigation & Tools',
      title: 'Launch Ads & Lead Gen',
      badge: 'Acquisition',
      badgeColor: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200/60 dark:border-sky-800/60',
      subtitle: 'Meta Ads, Google Search campaigns & direct CPL tracking',
      icon: <Megaphone className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      iconContainerClass: 'bg-sky-50/80 dark:bg-sky-950/50 border border-sky-200/60 dark:border-sky-800/60',
      tags: ['ads', 'marketing', 'meta', 'google', 'campaigns', 'leads', 'cpl'],
      action: () => navigateToView('developer_os', 'marketing')
    },
    {
      id: 'feat-dev-deal-room',
      category: 'Navigation & Tools',
      title: 'RERA Deal Room & Escrow',
      badge: 'Compliance',
      badgeColor: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60',
      subtitle: 'RERA quarterly filings, legal document vault & designated escrow balances',
      icon: <ShieldCheck className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      tags: ['rera', 'deal room', 'escrow', 'compliance', 'legal', 'quarterly', 'filing'],
      action: () => navigateToView('developer_os', 'deal_room')
    },
    {
      id: 'feat-dev-pipo',
      category: 'Navigation & Tools',
      title: 'Pipo AI Engine & Pricing',
      badge: 'AI Copilot',
      badgeColor: 'bg-violet-50 text-violet-700 dark:bg-violet-950/60 dark:text-violet-300 border border-violet-200/60 dark:border-violet-800/60',
      subtitle: 'Unit absorption forecasting, dynamic pricing & voice intelligence',
      icon: <Sparkles className="w-4 h-4 text-violet-600 dark:text-violet-400" />,
      iconContainerClass: 'bg-violet-50/80 dark:bg-violet-950/50 border border-violet-200/60 dark:border-violet-800/60',
      tags: ['pipo', 'ai', 'pricing', 'absorption', 'copilot', 'voice', 'prediction'],
      action: () => navigateToView('developer_os', 'intelligence')
    },

    // ── Omni-Channel Hub Operations ──
    {
      id: 'feat-omni-chats',
      category: 'Navigation & Tools',
      title: 'Chats & Unified Inbox',
      badge: 'Omni-channel',
      badgeColor: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60',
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
      badgeColor: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60',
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
      badgeColor: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60',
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
      badgeColor: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60',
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
      badgeColor: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60',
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
      badgeColor: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60',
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
      badgeColor: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60',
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
      badgeColor: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60',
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
      badgeColor: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60',
      subtitle: 'Interactive handset simulator for testing flows and templates live',
      icon: <Play className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      tags: ['simulator', 'phone', 'testing', 'sandbox', 'handset', 'test lab'],
      action: () => navigateToView('simulator')
    },

    // ── System & Administrative Tools ──
    {
      id: 'tool-personal-profile',
      category: 'System & Settings',
      title: 'Personal Profile Editor',
      badge: 'Identity',
      badgeColor: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60',
      subtitle: 'Edit administrator identity, dynamic initials, avatar appearance & credentials',
      icon: <User className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      tags: ['profile', 'identity', 'avatar', 'credentials', 'email', 'phone', 'initials'],
      action: () => {
        onClose();
        onOpenProfile?.();
      }
    },
    {
      id: 'tool-settings-roles',
      category: 'System & Settings',
      title: 'Roles & Staff Permissions',
      badge: 'Security',
      badgeColor: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60',
      subtitle: 'Project Directors & Engineers directory, role editor & module access',
      icon: <ShieldCheck className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconContainerClass: 'bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200/60 dark:border-indigo-800/60',
      tags: ['roles', 'permissions', 'staff', 'users', 'access', 'security', 'invite'],
      action: () => {
        onClose();
        onOpenSettings?.('roles');
      }
    },
    {
      id: 'tool-settings-clinic',
      category: 'System & Settings',
      title: 'Firm Infrastructure & Branches',
      badge: 'Organization',
      badgeColor: 'bg-sky-50 text-sky-700 dark:bg-sky-950/60 dark:text-sky-300 border border-sky-200/60 dark:border-sky-800/60',
      subtitle: 'Developer firm identity, multi-branch topology & branch manager creation',
      icon: <Building2 className="w-4 h-4 text-sky-600 dark:text-sky-400" />,
      iconContainerClass: 'bg-sky-50/80 dark:bg-sky-950/50 border border-sky-200/60 dark:border-sky-800/60',
      tags: ['branches', 'organization', 'infrastructure', 'firm', 'topology', 'office'],
      action: () => {
        onClose();
        onOpenSettings?.('clinic');
      }
    },
    {
      id: 'tool-settings-billing',
      category: 'System & Settings',
      title: 'Billing & Wallet Credits',
      badge: 'Billing',
      badgeColor: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60',
      subtitle: 'Prepaid wallet balance, plan tiers (Basic, Pro, Ultra), invoices & usage',
      icon: <Wallet className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      iconContainerClass: 'bg-amber-50/80 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800/60',
      tags: ['billing', 'subscription', 'wallet', 'credits', 'plans', 'invoices', 'payment'],
      action: () => {
        onClose();
        if (onOpenBilling) onOpenBilling();
        else onOpenSettings?.('billing');
      }
    },
    {
      id: 'tool-settings-security',
      category: 'System & Settings',
      title: 'Security & Active Sessions',
      badge: 'Privacy',
      badgeColor: 'bg-rose-50 text-rose-700 dark:bg-rose-950/60 dark:text-rose-300 border border-rose-200/60 dark:border-rose-800/60',
      subtitle: 'Two-factor authentication, active login sessions & audit logs',
      icon: <Lock className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
      iconContainerClass: 'bg-rose-50/80 dark:bg-rose-950/50 border border-rose-200/60 dark:border-rose-800/60',
      tags: ['security', 'privacy', '2fa', 'sessions', 'audit', 'passwords', 'encryption'],
      action: () => {
        onClose();
        onOpenSettings?.('security');
      }
    },
    {
      id: 'tool-action-seed-demo',
      category: 'System & Settings',
      title: 'Load / Reset Demo Data',
      badge: 'Developer',
      badgeColor: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60',
      subtitle: 'Seed realistic sample projects, leads, bookings & conversations',
      icon: <RotateCw className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      iconContainerClass: 'bg-purple-50/80 dark:bg-purple-950/50 border border-purple-200/60 dark:border-purple-800/60',
      tags: ['seed', 'demo', 'test data', 'reset', 'sample'],
      action: async () => {
        onClose();
        await onSeedDemo();
      }
    },
    {
      id: 'tool-action-workspace-hub',
      category: 'System & Settings',
      title: 'Open Workspace Hub Drawer',
      badge: 'Workspace',
      badgeColor: 'bg-slate-100 text-slate-700 dark:bg-slate-800 dark:text-slate-300 border border-slate-200/60 dark:border-slate-700/60',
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
      badgeColor: 'bg-amber-50 text-amber-700 dark:bg-amber-950/60 dark:text-amber-300 border border-amber-200/60 dark:border-amber-800/60',
      subtitle: 'Toggle tactile daylight studio and night contrast theme',
      icon: isDarkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />,
      iconContainerClass: 'bg-amber-50/80 dark:bg-amber-950/50 border border-amber-200/60 dark:border-amber-800/60',
      tags: ['theme', 'dark mode', 'light mode', 'appearance', 'daylight', 'night'],
      action: () => {
        onToggleDarkMode?.();
        onClose();
      }
    }
  ], [onClose, onTabChange, onNavigateSubTab, onOpenProfile, onOpenSettings, onOpenBilling, onSeedDemo, onToggleWorkspace, onToggleDarkMode, isDarkMode]);

  // 2. REAL ESTATE DATA RECORDS
  const realEstateDataRecords: SearchItem[] = useMemo(() => [
    {
      id: 'data-proj-skyline',
      category: 'Projects & Inventory',
      title: 'Skyline Crest Phase 1',
      badge: 'Master Project',
      badgeColor: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60',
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
      badgeColor: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60',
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
      badgeColor: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60',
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
      badgeColor: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60',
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
      badgeColor: 'bg-indigo-50 text-indigo-700 dark:bg-indigo-950/60 dark:text-indigo-300 border border-indigo-200/60 dark:border-indigo-800/60',
      subtitle: 'Unit 1204 Skyline • ₹3.2 Cr Allotment • Slab 4 Milestone Due',
      icon: <FileText className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconContainerClass: 'bg-indigo-50/80 dark:bg-indigo-950/50 border border-indigo-200/60 dark:border-indigo-800/60',
      tags: ['booking', 'bk-9021', 'bba', 'allotment', 'vikram', 'slab 4'],
      action: () => navigateToView('developer_os', 'deals')
    }
  ], [onClose, onTabChange, onNavigateSubTab]);

  // 3. CUSTOMER CONTACTS & WHATSAPP LEADS
  const customerItems: SearchItem[] = useMemo(() => {
    return customers.map((c) => ({
      id: `customer-${c._id}`,
      category: 'Leads & Customers',
      title: c.name || c.whatsappName || c.phone,
      badge: c.tags?.[0] || 'Lead',
      badgeColor: 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60',
      subtitle: c.lastMessagePreview?.content || c.phone || 'WhatsApp contact lead',
      tags: c.tags || [],
      iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
      icon: (
        <span className="font-bold text-xs text-[#008069] dark:text-emerald-300">
          {c.name ? c.name.charAt(0).toUpperCase() : <User className="w-3.5 h-3.5 text-emerald-600" />}
        </span>
      ),
      action: () => {
        if (onSelectCustomer) {
          onSelectCustomer(c);
        }
        onTabChange('chats');
        onClose();
      }
    }));
  }, [customers, onSelectCustomer, onTabChange, onClose]);

  // 4. RECOMMENDED FREQUENT NAVIGATION & INITIAL SUGGESTIONS
  const recommendedItems: SearchItem[] = useMemo(() => {
    return [
      {
        id: 'rec-cockpit',
        category: 'Recommended Features',
        title: 'Developer Cockpit',
        badge: 'Recommended',
        badgeColor: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60',
        subtitle: 'Live GDV, sales velocity & active escrow telemetry',
        icon: <HardHat className="w-4 h-4 text-[#008069] dark:text-emerald-400" />,
        iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
        action: () => navigateToView('developer_os', 'dashboard')
      },
      {
        id: 'rec-stacking',
        category: 'Recommended Features',
        title: 'Unit Stacking Grid',
        badge: 'Live Inventory',
        badgeColor: 'bg-blue-50 text-blue-700 dark:bg-blue-950/60 dark:text-blue-300 border border-blue-200/60 dark:border-blue-800/60',
        subtitle: 'Explore floor-by-floor micro listings & cost sheets',
        icon: <Layers className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
        iconContainerClass: 'bg-blue-50/80 dark:bg-blue-950/50 border border-blue-200/60 dark:border-blue-800/60',
        action: () => navigateToView('developer_os', 'inventory')
      },
      {
        id: 'rec-leads',
        category: 'Recommended Features',
        title: 'Inquiries & Launch Campaigns',
        badge: 'Lead Sourcing',
        badgeColor: 'bg-teal-50 text-teal-700 dark:bg-teal-950/60 dark:text-teal-300 border border-teal-200/60 dark:border-teal-800/60',
        subtitle: 'Triage prospective buyers & priority pass tokens',
        icon: <Users className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
        iconContainerClass: 'bg-teal-50/80 dark:bg-teal-950/50 border border-teal-200/60 dark:border-teal-800/60',
        action: () => navigateToView('developer_os', 'leads')
      },
      {
        id: 'rec-chats',
        category: 'Recommended Features',
        title: 'Chats & Unified Inbox',
        badge: 'Active Queue',
        badgeColor: 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-300 border border-emerald-200/60 dark:border-emerald-800/60',
        subtitle: 'Real-time WhatsApp conversations and customer responses',
        icon: <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        iconContainerClass: 'bg-emerald-50/80 dark:bg-emerald-950/50 border border-emerald-200/60 dark:border-emerald-800/60',
        action: () => navigateToView('chats')
      },
      {
        id: 'rec-pipo',
        category: 'Recommended Features',
        title: 'Pipo AI Engine & Absorption',
        badge: 'AI Copilot',
        badgeColor: 'bg-purple-50 text-purple-700 dark:bg-purple-950/60 dark:text-purple-300 border border-purple-200/60 dark:border-purple-800/60',
        subtitle: 'Dynamic inventory pricing & buyer demand prediction',
        icon: <Sparkles className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
        iconContainerClass: 'bg-purple-50/80 dark:bg-purple-950/50 border border-purple-200/60 dark:border-purple-800/60',
        action: () => navigateToView('developer_os', 'intelligence')
      }
    ];
  }, [onClose, onTabChange, onNavigateSubTab]);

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
        item.badge.toLowerCase().includes(q) ||
        item.tags?.some((t) => t.toLowerCase().includes(q))
      );
    };

    const matchedFeatures = systemFeatures.filter(matchesQuery);
    const matchedData = realEstateDataRecords.filter(matchesQuery);
    const matchedCustomers = customerItems.filter(matchesQuery);

    return [...matchedFeatures, ...matchedData, ...matchedCustomers];
  }, [query, recommendedItems, systemFeatures, realEstateDataRecords, customerItems]);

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

  const frequentTags = [
    { label: 'Unit Stacking', q: 'Unit Stacking Grid' },
    { label: 'Cost Sheets', q: 'Cost Sheet' },
    { label: 'Inquiries', q: 'Inquiries' },
    { label: 'RERA Room', q: 'RERA' },
    { label: 'Billing', q: 'Billing' },
    { label: 'Pipo AI', q: 'Pipo AI' }
  ];

  return (
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute right-0 top-full mt-2 w-[calc(100vw-1.5rem)] sm:w-[420px] max-w-sm bg-white/95 dark:bg-[#18181d]/95 rounded-[22px] border border-slate-200/80 dark:border-white/10 shadow-[0_20px_50px_rgba(0,0,0,0.34)] p-3 z-50 flex flex-col max-h-[82vh] sm:max-h-[520px] overflow-hidden backdrop-blur-2xl animate-in fade-in zoom-in-95 duration-150"
    >
      {/* ── TOP HEADER ── */}
      <div className="flex items-center justify-between px-1.5 pb-2 shrink-0">
        <div className="flex items-center gap-1.5">
          <Compass className="w-3.5 h-3.5 text-slate-500 dark:text-zinc-400" />
          <span className="text-[11.5px] font-semibold text-slate-600 dark:text-zinc-300">
            Search & Navigator
          </span>
        </div>
        <div className="flex items-center gap-1.5">
          <span className="text-[10px] font-medium px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-white/10 text-slate-500 dark:text-zinc-400">
            ⌘K
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/10 transition cursor-pointer"
            aria-label="Close search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── TACTILE SEARCH INPUT CONTAINER (hidden when Top Bar search input is expanded inline) ── */}
      {!hideInternalInput && (
        <div className="relative flex items-center gap-2.5 px-3.5 py-2 rounded-2xl bg-slate-100/90 dark:bg-white/6 border border-slate-200/70 dark:border-white/10 mb-2 shrink-0 focus-within:bg-white dark:focus-within:bg-white/10 focus-within:border-slate-300 dark:focus-within:border-white/20 transition-colors duration-150">
          <Search className="w-4 h-4 text-slate-400 dark:text-zinc-400 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Search features, leads, projects, settings..."
            className="flex-1 bg-transparent text-xs sm:text-[13px] font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-zinc-500 focus:outline-none"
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

      {/* ── FREQUENT SEARCH QUICK TAGS (Apple Pill Style) ── */}
      {!query && (
        <div className="flex items-center gap-1.5 overflow-x-auto pb-2 px-0.5 shrink-0 scrollbar-none">
          <span className="text-[10px] text-slate-400 dark:text-slate-500 font-semibold shrink-0">Quick:</span>
          {frequentTags.map((t) => (
            <button
              key={t.label}
              type="button"
              onClick={() => handleQueryChange(t.q)}
              className="text-[10px] font-semibold px-2.5 py-1 rounded-xl bg-slate-100/80 dark:bg-white/5 hover:bg-slate-200/80 dark:hover:bg-white/10 text-slate-600 dark:text-slate-300 transition cursor-pointer shrink-0 border border-slate-200/60 dark:border-white/5 active:scale-95"
            >
              {t.label}
            </button>
          ))}
        </div>
      )}

      {/* ── RESULTS & DIRECTORY ITEMS ── */}
      <div ref={listRef} className="overflow-y-auto space-y-3 flex-1 pr-0.5">
        {filteredItems.length === 0 ? (
          <div className="py-8 text-center text-slate-400 dark:text-slate-500">
            <Search className="w-7 h-7 mx-auto mb-2 text-slate-300 dark:text-slate-600 opacity-60" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              No matching features or records
            </p>
            <p className="text-[10.5px] text-slate-400 dark:text-slate-500 mt-0.5">
              Try searching by project name, unit number, lead, or system tool
            </p>
          </div>
        ) : (
          categories.map((group) => (
            <div key={group.name} className="space-y-1">
              <div className="px-2 text-[9.5px] font-extrabold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                {group.name}
              </div>

              <div className="space-y-1">
                {group.items.map(({ item, globalIdx }) => {
                  const isSelected = globalIdx === selectedIndex;

                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-selected={isSelected ? 'true' : 'false'}
                      onMouseEnter={() => setSelectedIndex(globalIdx)}
                      onClick={item.action}
                      className={`w-full text-left p-2.5 rounded-2xl flex items-center justify-between gap-2.5 transition-all cursor-pointer border ${
                        isSelected
                          ? 'bg-slate-100/90 dark:bg-white/10 border-slate-200 dark:border-white/10 shadow-xs'
                          : 'bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-white/5'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {/* Squircle Icon Box */}
                        <div className={`w-9 h-9 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs ${item.iconContainerClass}`}>
                          {item.icon}
                        </div>

                        {/* Title + Badge + Subtitle */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {item.title}
                            </span>
                            {item.badge && (
                              <span className={`text-[9px] font-extrabold uppercase px-1.5 py-0.2 rounded-md ${item.badgeColor || 'bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300'}`}>
                                {item.badge}
                              </span>
                            )}
                          </div>
                          {item.subtitle && (
                            <p className="text-[10.5px] text-slate-500 dark:text-slate-400 truncate mt-0.5">
                              {item.subtitle}
                            </p>
                          )}
                        </div>
                      </div>

                      {/* Right Indicator: Action enter or arrow */}
                      {isSelected ? (
                        <div className="w-5 h-5 rounded-md bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300 flex items-center justify-center shrink-0 shadow-2xs">
                          <CornerDownLeft className="w-2.5 h-2.5" />
                        </div>
                      ) : (
                        <ArrowRight className="w-3.5 h-3.5 text-slate-300 dark:text-slate-600 shrink-0 opacity-40 group-hover:opacity-100 transition-opacity" />
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── FOOTER HINTS ── */}
      <div className="pt-2.5 mt-1.5 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 px-1 select-none shrink-0 font-medium">
        <div className="flex items-center gap-2">
          <span>↑↓ to navigate</span>
          <span>•</span>
          <span>↵ on click to jump</span>
        </div>
        <span>esc to dismiss</span>
      </div>
    </div>
  );
};
