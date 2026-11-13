'use client';

import React, { useState, useEffect, useRef, useMemo } from 'react';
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
  Check,
  HardHat,
  Building2,
  Stethoscope,
  Scissors,
  Sparkles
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
  onSwitchVertical?: (verticalId: string) => void;
}

interface SearchItem {
  id: string;
  category: 'Operating Systems' | 'Navigation' | 'Quick Commands' | 'Chats & Contacts';
  title: string;
  badge?: string;
  badgeColor?: string;
  subtitle?: string;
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
  onSwitchVertical
}) => {
  const [query, setQuery] = useState('');
  const [customers, setCustomers] = useState<Customer[]>([]);
  const [isLoadingCustomers, setIsLoadingCustomers] = useState(false);
  const [selectedIndex, setSelectedIndex] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const debounceRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  // Focus input and reset state on open
  useEffect(() => {
    if (isOpen) {
      setQuery('');
      setSelectedIndex(0);
      setTimeout(() => inputRef.current?.focus(), 60);
      loadCustomers('');
    }
  }, [isOpen]);

  // Load / Search customers from API
  const loadCustomers = async (searchStr: string) => {
    if (!tenant) return;
    setIsLoadingCustomers(true);
    try {
      let url = `/api/customers?tenantId=${tenant.id}&limit=8`;
      if (searchStr.trim()) {
        url += `&search=${encodeURIComponent(searchStr.trim())}`;
      }
      const res = await apiClient(url);
      setCustomers(res.customers || []);
    } catch (err) {
      console.warn('Failed to fetch customers in search dropdown:', err);
    } finally {
      setIsLoadingCustomers(false);
    }
  };

  // Handle typing with debounce
  const handleQueryChange = (val: string) => {
    setQuery(val);
    setSelectedIndex(0);
    if (debounceRef.current) clearTimeout(debounceRef.current);
    debounceRef.current = setTimeout(() => {
      loadCustomers(val);
    }, 250);
  };

  // 1. Operating Systems Switcher shortcuts (styled like 2nd image)
  const osItems: SearchItem[] = useMemo(() => {
    return [
      {
        id: 'os-developer',
        category: 'Operating Systems',
        title: 'Developer OS',
        badge: 'Builder',
        badgeColor: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300 border-blue-200 dark:border-blue-800',
        subtitle: 'Real Estate Developers, GDV & Escrow',
        icon: <HardHat className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
        iconContainerClass: 'bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800',
        tags: ['developer', 'builder', 'real estate', 'construction'],
        action: () => {
          onSwitchVertical?.('developer_os');
          onTabChange('developer_os');
          onClose();
        }
      },
      {
        id: 'os-broker',
        category: 'Operating Systems',
        title: 'Broker OS',
        badge: 'Agency',
        badgeColor: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300 border-amber-200 dark:border-amber-800',
        subtitle: 'Real Estate Brokerage, Mandates & Deals',
        icon: <Building2 className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
        iconContainerClass: 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800',
        tags: ['broker', 'agency', 'brokerage', 'channel partner'],
        action: () => {
          onSwitchVertical?.('broker_os');
          onTabChange('broker_os');
          onClose();
        }
      },
      {
        id: 'os-clinic',
        category: 'Operating Systems',
        title: 'Clinic OS',
        badge: 'Healthcare',
        badgeColor: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300 border-emerald-200 dark:border-emerald-800',
        subtitle: 'Dental Clinics, Practices & Patients',
        icon: <Stethoscope className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
        iconContainerClass: 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800',
        tags: ['clinic', 'dental', 'doctor', 'healthcare'],
        action: () => {
          onSwitchVertical?.('dental');
          onTabChange('chats');
          onClose();
        }
      },
      {
        id: 'os-salon',
        category: 'Operating Systems',
        title: 'Salon OS',
        badge: 'Wellness',
        badgeColor: 'bg-rose-100 text-rose-700 dark:bg-rose-950 dark:text-rose-300 border-rose-200 dark:border-rose-800',
        subtitle: 'Salons, Spas & Aesthetic Clinics',
        icon: <Scissors className="w-4 h-4 text-rose-600 dark:text-rose-400" />,
        iconContainerClass: 'bg-rose-50 dark:bg-rose-950/60 border border-rose-200 dark:border-rose-800',
        tags: ['salon', 'spa', 'beauty', 'wellness'],
        action: () => {
          onSwitchVertical?.('salon');
          onTabChange('salon');
          onClose();
        }
      }
    ];
  }, [onSwitchVertical, onTabChange, onClose]);

  // 2. Navigation short commands
  const navItems: SearchItem[] = useMemo(() => [
    {
      id: 'nav-chats',
      category: 'Navigation',
      title: 'Chats',
      badge: 'Inbox',
      badgeColor: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
      subtitle: 'Customer conversations, live queue & quick notes',
      icon: <MessageSquare className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800',
      tags: ['messages', 'whatsapp', 'inbox'],
      action: () => {
        onTabChange('chats');
        onClose();
      }
    },
    {
      id: 'nav-automation',
      category: 'Navigation',
      title: 'Automate',
      badge: 'Studio',
      badgeColor: 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300',
      subtitle: 'Visual studio flow builder & interactive triggers',
      icon: <Workflow className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
      iconContainerClass: 'bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800',
      tags: ['workflow', 'triggers', 'bot'],
      action: () => {
        onTabChange('automation');
        onClose();
      }
    },
    {
      id: 'nav-templates',
      category: 'Navigation',
      title: 'Templates',
      badge: 'Meta',
      badgeColor: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
      subtitle: 'Meta-approved WhatsApp message templates',
      icon: <FileText className="w-4 h-4 text-amber-600 dark:text-amber-400" />,
      iconContainerClass: 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800',
      tags: ['whatsapp', 'campaigns', 'broadcast'],
      action: () => {
        onTabChange('templates');
        onClose();
      }
    },
    {
      id: 'nav-calendar',
      category: 'Navigation',
      title: 'Calendar',
      badge: 'Slots',
      badgeColor: 'bg-teal-100 text-teal-700 dark:bg-teal-950 dark:text-teal-300',
      subtitle: 'Scheduled appointments & reminder dispatches',
      icon: <Calendar className="w-4 h-4 text-teal-600 dark:text-teal-400" />,
      iconContainerClass: 'bg-teal-50 dark:bg-teal-950/60 border border-teal-200 dark:border-teal-800',
      tags: ['appointments', 'schedule', 'booking'],
      action: () => {
        onTabChange('calendar');
        onClose();
      }
    },
    {
      id: 'nav-segments',
      category: 'Navigation',
      title: 'Segments',
      badge: 'Cohorts',
      badgeColor: 'bg-blue-100 text-blue-700 dark:bg-blue-950 dark:text-blue-300',
      subtitle: 'Audience cohorts, smart filters & targeting',
      icon: <Users className="w-4 h-4 text-blue-600 dark:text-blue-400" />,
      iconContainerClass: 'bg-blue-50 dark:bg-blue-950/60 border border-blue-200 dark:border-blue-800',
      tags: ['audience', 'targeting', 'filter'],
      action: () => {
        onTabChange('segments');
        onClose();
      }
    },
    {
      id: 'nav-connectors',
      category: 'Navigation',
      title: 'Connectors',
      badge: 'API',
      badgeColor: 'bg-indigo-100 text-indigo-700 dark:bg-indigo-950 dark:text-indigo-300',
      subtitle: 'WhatsApp Cloud API phone numbers & webhooks',
      icon: <Plug className="w-4 h-4 text-indigo-600 dark:text-indigo-400" />,
      iconContainerClass: 'bg-indigo-50 dark:bg-indigo-950/60 border border-indigo-200 dark:border-indigo-800',
      tags: ['integrations', 'meta', 'phone'],
      action: () => {
        onTabChange('connectors');
        onClose();
      }
    },
    {
      id: 'nav-suggestions',
      category: 'Navigation',
      title: 'Suggestions & Playbooks',
      badge: 'AI Copilot',
      badgeColor: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300',
      subtitle: 'Next-step navigator, interactive workflows & cheat sheet',
      icon: <Sparkles className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
      iconContainerClass: 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700',
      tags: ['ai', 'playbooks', 'navigator'],
      action: () => {
        onTabChange('suggestions');
        onClose();
      }
    },
    {
      id: 'nav-simulator',
      category: 'Navigation',
      title: 'Simulator',
      badge: 'Test Lab',
      badgeColor: 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950 dark:text-emerald-300',
      subtitle: 'Interactive WhatsApp phone simulation & testing',
      icon: <Play className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />,
      iconContainerClass: 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800',
      tags: ['sandbox', 'testing', 'phone'],
      action: () => {
        onTabChange('simulator');
        onClose();
      }
    }
  ], [onTabChange, onClose]);

  // 3. Quick Action commands
  const actionItems: SearchItem[] = useMemo(() => {
    const list: SearchItem[] = [
      {
        id: 'action-seed-demo',
        category: 'Quick Commands',
        title: 'Load / Reset Demo Data',
        badge: 'Developer',
        badgeColor: 'bg-purple-100 text-purple-700 dark:bg-purple-950 dark:text-purple-300',
        subtitle: 'Bootstrap sample conversations, leads & templates',
        icon: <RotateCw className="w-4 h-4 text-purple-600 dark:text-purple-400" />,
        iconContainerClass: 'bg-purple-50 dark:bg-purple-950/60 border border-purple-200 dark:border-purple-800',
        tags: ['seed', 'demo', 'test', 'reset'],
        action: async () => {
          onClose();
          await onSeedDemo();
        }
      },
      {
        id: 'action-workspace-hub',
        category: 'Quick Commands',
        title: 'Open Workspace Hub',
        badge: 'Settings',
        badgeColor: 'bg-slate-200 text-slate-800 dark:bg-slate-800 dark:text-slate-300',
        subtitle: 'View channel status, team settings & wallet balance',
        icon: <Settings className="w-4 h-4 text-slate-600 dark:text-slate-300" />,
        iconContainerClass: 'bg-slate-100 dark:bg-slate-800 border border-slate-200 dark:border-slate-700',
        tags: ['hub', 'workspace', 'balance'],
        action: () => {
          onClose();
          onToggleWorkspace?.();
        }
      }
    ];

    if (onToggleDarkMode) {
      list.push({
        id: 'action-toggle-dark-mode',
        category: 'Quick Commands',
        title: isDarkMode ? 'Switch to Light Daylight' : 'Switch to Dark Night',
        badge: 'Theme',
        badgeColor: 'bg-amber-100 text-amber-700 dark:bg-amber-950 dark:text-amber-300',
        subtitle: 'Toggle tactile studio daylight and dark appearance',
        icon: isDarkMode ? <Sun className="w-4 h-4 text-amber-500" /> : <Moon className="w-4 h-4 text-indigo-500" />,
        iconContainerClass: 'bg-amber-50 dark:bg-amber-950/60 border border-amber-200 dark:border-amber-800',
        tags: ['theme', 'dark mode', 'light mode'],
        action: () => {
          onToggleDarkMode();
          onClose();
        }
      });
    }

    return list;
  }, [onClose, onSeedDemo, onToggleWorkspace, onToggleDarkMode, isDarkMode]);

  // 4. Customer Contacts
  const customerItems: SearchItem[] = useMemo(() => {
    return customers.map((c) => ({
      id: `customer-${c._id}`,
      category: 'Chats & Contacts',
      title: c.name || c.whatsappName || c.phone,
      badge: 'Contact',
      badgeColor: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300',
      subtitle: c.lastMessagePreview?.content || c.phone || 'WhatsApp contact',
      tags: c.tags || [],
      iconContainerClass: 'bg-emerald-50 dark:bg-emerald-950/60 border border-emerald-200 dark:border-emerald-800',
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

  // Filter items based on user query
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // Default: show OS options first, followed by quick actions, navigation, and contacts
      return [...osItems, ...actionItems, ...navItems, ...customerItems];
    }

    const matchFilter = (item: SearchItem) => {
      return (
        item.title.toLowerCase().includes(q) ||
        item.subtitle?.toLowerCase().includes(q) ||
        item.badge?.toLowerCase().includes(q) ||
        item.tags?.some((t) => t.toLowerCase().includes(q))
      );
    };

    return [
      ...osItems.filter(matchFilter),
      ...actionItems.filter(matchFilter),
      ...navItems.filter(matchFilter),
      ...customerItems.filter(matchFilter)
    ];
  }, [query, osItems, actionItems, navItems, customerItems]);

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
    <div
      onClick={(e) => e.stopPropagation()}
      className="absolute right-0 top-full mt-2 w-[calc(100vw-1.5rem)] sm:w-96 max-w-sm bg-white dark:bg-[#111b21] rounded-3xl border border-slate-200/90 dark:border-slate-800 shadow-2xl p-2.5 sm:p-3 z-50 flex flex-col max-h-[82vh] sm:max-h-[520px] overflow-hidden animate-in fade-in zoom-in-95 duration-150"
    >
      {/* ── TOP HEADER (like 2nd image) ── */}
      <div className="flex items-center justify-between px-1.5 pb-2 shrink-0">
        <span className="text-[10px] sm:text-[10.5px] font-extrabold uppercase tracking-wider text-slate-400 dark:text-slate-500">
          Command Search
        </span>
        <div className="flex items-center gap-1.5">
          <span className="text-[9.5px] font-mono font-bold px-1.5 py-0.5 rounded-md bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400 border border-slate-200/60 dark:border-slate-700/60">
            ⌘K
          </span>
          <button
            type="button"
            onClick={onClose}
            className="w-5 h-5 rounded-full flex items-center justify-center text-slate-400 hover:text-slate-700 dark:hover:text-white transition cursor-pointer"
            aria-label="Close search"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>
      </div>

      {/* ── SEARCH INPUT BOX (Green Border, Rounded-2xl like 2nd image) ── */}
      <div className="relative flex items-center gap-2 px-3 py-2 rounded-2xl border-2 border-[#008069] dark:border-emerald-500 bg-white dark:bg-slate-900/90 shadow-2xs mb-2.5 shrink-0 focus-within:ring-2 focus-within:ring-emerald-500/20 transition-all">
        <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
        <input
          ref={inputRef}
          type="text"
          value={query}
          onChange={(e) => handleQueryChange(e.target.value)}
          placeholder="Search commands, OS, actions..."
          className="flex-1 bg-transparent text-xs sm:text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
        />

        {isLoadingCustomers && (
          <Loader2 className="w-3.5 h-3.5 text-emerald-500 animate-spin shrink-0" />
        )}

        {query && (
          <button
            type="button"
            onClick={() => handleQueryChange('')}
            className="p-0.5 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition cursor-pointer shrink-0"
            title="Clear search query"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        )}
      </div>

      {/* ── RESULTS & SHORT COMMANDS LIST (Styled like 2nd image cards) ── */}
      <div ref={listRef} className="overflow-y-auto space-y-3 flex-1 pr-0.5">
        {filteredItems.length === 0 ? (
          <div className="py-8 text-center text-slate-400 dark:text-slate-500">
            <Search className="w-7 h-7 mx-auto mb-2 text-slate-300 dark:text-slate-600 opacity-60" />
            <p className="text-xs font-semibold text-slate-600 dark:text-slate-400">
              No matching commands or contacts
            </p>
            <p className="text-[10.5px] text-slate-400 dark:text-slate-500 mt-0.5">
              Try searching by OS, page name, or action keyword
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
                  const isCurrentActiveOS =
                    item.id === 'os-developer' && activeVertical === 'developer_os' ||
                    item.id === 'os-broker' && activeVertical === 'broker_os' ||
                    item.id === 'os-clinic' && (activeVertical === 'dental' || activeVertical === 'real_estate') ||
                    item.id === 'os-salon' && activeVertical === 'salon';

                  return (
                    <button
                      key={item.id}
                      type="button"
                      data-selected={isSelected ? 'true' : 'false'}
                      onMouseEnter={() => setSelectedIndex(globalIdx)}
                      onClick={item.action}
                      className={`w-full text-left p-2 sm:p-2.5 rounded-2xl flex items-center justify-between gap-2.5 transition cursor-pointer border ${
                        isSelected
                          ? 'bg-slate-100/90 dark:bg-slate-800/90 border-slate-300 dark:border-slate-700 shadow-2xs'
                          : 'bg-transparent border-transparent hover:bg-slate-50 dark:hover:bg-slate-800/50'
                      }`}
                    >
                      <div className="flex items-center gap-2.5 min-w-0 flex-1">
                        {/* Squircle Icon Box */}
                        <div className={`w-9.5 h-9.5 rounded-2xl flex items-center justify-center shrink-0 shadow-2xs ${item.iconContainerClass}`}>
                          {item.icon}
                        </div>

                        {/* Title + Badge + Subtitle */}
                        <div className="min-w-0 flex-1">
                          <div className="flex items-center gap-1.5">
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {item.title}
                            </span>
                            {item.badge && (
                              <span className={`text-[9.5px] font-extrabold uppercase px-1.5 py-0.2 rounded-md ${item.badgeColor || 'bg-slate-100 text-slate-600'}`}>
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

                      {/* Right Indicator: Active Check or Open icon */}
                      {isCurrentActiveOS ? (
                        <div className="w-5 h-5 rounded-full bg-[#008069] text-white flex items-center justify-center shrink-0 shadow-2xs">
                          <Check className="w-3 h-3" />
                        </div>
                      ) : isSelected ? (
                        <div className="w-5 h-5 rounded-md bg-white dark:bg-slate-700 border border-slate-200 dark:border-slate-600 text-slate-400 flex items-center justify-center shrink-0 shadow-2xs">
                          <CornerDownLeft className="w-2.5 h-2.5" />
                        </div>
                      ) : null}
                    </button>
                  );
                })}
              </div>
            </div>
          ))
        )}
      </div>

      {/* ── FOOTER HINTS (Compact) ── */}
      <div className="pt-2 mt-1.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-[10px] text-slate-400 dark:text-slate-500 px-1 select-none shrink-0 font-medium">
        <div className="flex items-center gap-2">
          <span>↑↓ to navigate</span>
          <span>•</span>
          <span>↵ to select</span>
        </div>
        <span>esc to dismiss</span>
      </div>
    </div>
  );
};
