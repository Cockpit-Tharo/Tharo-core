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
  Phone,
  Tag,
  Sparkles
} from 'lucide-react';

interface CommandSearchModalProps {
  isOpen: boolean;
  onClose: () => void;
  tenant: Tenant | null;
  onTabChange: (tab: TabType) => void;
  onSelectCustomer?: (customer: Customer | null) => void;
  onSeedDemo: () => Promise<void>;
  onToggleWorkspace?: () => void;
  onToggleDarkMode?: () => void;
  isDarkMode?: boolean;
}

interface SearchItem {
  id: string;
  category: 'Chats & Customers' | 'Navigation' | 'Quick Actions';
  title: string;
  subtitle?: string;
  icon: React.ReactNode;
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
      setTimeout(() => inputRef.current?.focus(), 50);
      loadCustomers('');
    }
  }, [isOpen]);

  // Load / Search customers from API
  const loadCustomers = async (searchStr: string) => {
    if (!tenant) return;
    setIsLoadingCustomers(true);
    try {
      let url = `/api/customers?tenantId=${tenant.id}&limit=12`;
      if (searchStr.trim()) {
        url += `&search=${encodeURIComponent(searchStr.trim())}`;
      }
      const res = await apiClient(url);
      setCustomers(res.customers || []);
    } catch (err) {
      console.warn('Failed to fetch customers in search palette:', err);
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

  // Available navigation pages
  const navItems: SearchItem[] = useMemo(() => [
    {
      id: 'nav-chats',
      category: 'Navigation',
      title: 'Chats',
      subtitle: 'Customer conversations, live queue & quick notes',
      icon: <MessageSquare className="w-4 h-4 text-emerald-500" />,
      action: () => {
        onTabChange('chats');
        onClose();
      },
    },
    {
      id: 'nav-automation',
      category: 'Navigation',
      title: 'Automate',
      subtitle: 'Visual studio flow builder & interactive triggers',
      icon: <Workflow className="w-4 h-4 text-purple-500" />,
      action: () => {
        onTabChange('automation');
        onClose();
      },
    },
    {
      id: 'nav-segments',
      category: 'Navigation',
      title: 'Segments',
      subtitle: 'Audience cohorts, smart filters & targeting',
      icon: <Users className="w-4 h-4 text-blue-500" />,
      action: () => {
        onTabChange('segments');
        onClose();
      },
    },
    {
      id: 'nav-templates',
      category: 'Navigation',
      title: 'Templates',
      subtitle: 'Meta-approved WhatsApp message templates',
      icon: <FileText className="w-4 h-4 text-amber-500" />,
      action: () => {
        onTabChange('templates');
        onClose();
      },
    },
    {
      id: 'nav-calendar',
      category: 'Navigation',
      title: 'Calendar',
      subtitle: 'Scheduled appointments, slots & reminder dispatches',
      icon: <Calendar className="w-4 h-4 text-teal-500" />,
      action: () => {
        onTabChange('calendar');
        onClose();
      },
    },
    {
      id: 'nav-broadcast',
      category: 'Navigation',
      title: 'Broadcast',
      subtitle: 'Bulk campaign dispatches & marketing analytics',
      icon: <Megaphone className="w-4 h-4 text-rose-500" />,
      action: () => {
        onTabChange('broadcast');
        onClose();
      },
    },
    {
      id: 'nav-connectors',
      category: 'Navigation',
      title: 'Connectors',
      subtitle: 'WhatsApp Cloud API phone numbers & CRM webhooks',
      icon: <Plug className="w-4 h-4 text-indigo-500" />,
      action: () => {
        onTabChange('connectors');
        onClose();
      },
    },
    {
      id: 'nav-suggestions',
      category: 'Navigation',
      title: 'Suggestions & Playbooks',
      subtitle: 'Next-step navigator, interactive workflows & WhatsApp cheat sheet',
      icon: <Sparkles className="w-4 h-4 text-slate-500 dark:text-slate-400" />,
      action: () => {
        onTabChange('suggestions');
        onClose();
      },
    },
    {
      id: 'nav-simulator',
      category: 'Navigation',
      title: 'Simulator',
      subtitle: 'Interactive WhatsApp phone simulation & testing',
      icon: <Play className="w-4 h-4 text-emerald-600" />,
      action: () => {
        onTabChange('simulator');
        onClose();
      },
    },
  ], [onTabChange, onClose]);

  // Quick Action items
  const actionItems: SearchItem[] = useMemo(() => {
    const list: SearchItem[] = [
      {
        id: 'action-seed-demo',
        category: 'Quick Actions',
        title: 'Load / Reset Demo Data',
        subtitle: 'Bootstrap sample conversations, leads & WhatsApp templates',
        icon: <RotateCw className="w-4 h-4 text-blue-500" />,
        action: async () => {
          onClose();
          await onSeedDemo();
        },
      },
      {
        id: 'action-workspace-hub',
        category: 'Quick Actions',
        title: 'Open Workspace Hub',
        subtitle: 'View channel status, team settings & wallet balance',
        icon: <Settings className="w-4 h-4 text-slate-500" />,
        action: () => {
          onClose();
          onToggleWorkspace?.();
        },
      },
    ];

    if (onToggleDarkMode) {
      list.push({
        id: 'action-toggle-dark-mode',
        category: 'Quick Actions',
        title: isDarkMode ? 'Switch to Light Mode' : 'Switch to Dark Mode',
        subtitle: 'Toggle tactile studio theme styling',
        icon: isDarkMode ? <Sun className="w-4 h-4 text-amber-400" /> : <Moon className="w-4 h-4 text-indigo-400" />,
        action: () => {
          onToggleDarkMode();
          onClose();
        },
      });
    }

    return list;
  }, [onClose, onSeedDemo, onToggleWorkspace, onToggleDarkMode, isDarkMode]);

  // Convert fetched customers to SearchItems
  const customerItems: SearchItem[] = useMemo(() => {
    return customers.map((c) => ({
      id: `customer-${c._id}`,
      category: 'Chats & Customers',
      title: c.name || c.whatsappName || c.phone,
      subtitle: c.lastMessagePreview?.content || c.phone || 'WhatsApp contact',
      tags: c.tags || [],
      icon: (
        <div className="w-7 h-7 rounded-full bg-emerald-500/15 dark:bg-emerald-500/20 text-emerald-700 dark:text-emerald-300 flex items-center justify-center font-bold text-xs shrink-0">
          {c.name ? c.name.charAt(0).toUpperCase() : <User className="w-3.5 h-3.5" />}
        </div>
      ),
      action: () => {
        if (onSelectCustomer) {
          onSelectCustomer(c);
        }
        onTabChange('chats');
        onClose();
      },
    }));
  }, [customers, onSelectCustomer, onTabChange, onClose]);

  // Filter items by query
  const filteredItems = useMemo(() => {
    const q = query.trim().toLowerCase();
    if (!q) {
      // If no query, present all categories
      return [...customerItems, ...navItems, ...actionItems];
    }

    const matchedCustomers = customerItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle?.toLowerCase().includes(q) ||
        item.tags?.some((t) => t.toLowerCase().includes(q))
    );

    const matchedNav = navItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle?.toLowerCase().includes(q)
    );

    const matchedActions = actionItems.filter(
      (item) =>
        item.title.toLowerCase().includes(q) ||
        item.subtitle?.toLowerCase().includes(q)
    );

    return [...matchedCustomers, ...matchedNav, ...matchedActions];
  }, [query, customerItems, navItems, actionItems]);

  // Handle keyboard navigation inside the palette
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

  // Ensure selected item is scrolled into view
  useEffect(() => {
    if (listRef.current) {
      const activeEl = listRef.current.querySelector('[data-selected="true"]');
      if (activeEl) {
        activeEl.scrollIntoView({ block: 'nearest' });
      }
    }
  }, [selectedIndex]);

  if (!isOpen) return null;

  // Group filtered items by category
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
    <div className="fixed inset-0 z-50 flex items-start justify-center pt-[10vh] px-3 sm:px-4 bg-slate-900/40 dark:bg-black/60 backdrop-blur-sm animate-in fade-in duration-150">
      {/* Click outside backdrop */}
      <div className="fixed inset-0 -z-10" onClick={onClose} />

      {/* Palette Container */}
      <div className="w-full max-w-xl bg-white dark:bg-slate-900 rounded-2xl shadow-2xl border border-slate-200/90 dark:border-slate-800 overflow-hidden flex flex-col max-h-[75vh] animate-in zoom-in-95 duration-150">
        {/* Search Input Bar */}
        <div className="flex items-center gap-3 px-4 py-3.5 border-b border-slate-100 dark:border-slate-800 shrink-0">
          <Search className="w-4 h-4 text-slate-400 dark:text-slate-500 shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => handleQueryChange(e.target.value)}
            placeholder="Search chats, contacts, pages or actions..."
            className="flex-1 bg-transparent text-sm font-medium text-slate-900 dark:text-white placeholder:text-slate-400 dark:placeholder:text-slate-500 focus:outline-none"
          />

          {isLoadingCustomers && (
            <Loader2 className="w-4 h-4 text-emerald-500 animate-spin shrink-0" />
          )}

          {query && (
            <button
              onClick={() => handleQueryChange('')}
              className="p-1 rounded-md text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition"
              title="Clear search query"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          )}

          <kbd
            onClick={onClose}
            className="hidden sm:inline-block text-[10px] font-mono bg-slate-100 dark:bg-slate-800 hover:bg-slate-200 dark:hover:bg-slate-700 text-slate-500 dark:text-slate-400 border border-slate-200 dark:border-slate-700 px-1.5 py-0.5 rounded cursor-pointer transition select-none"
          >
            ESC
          </kbd>
        </div>

        {/* Results List */}
        <div ref={listRef} className="overflow-y-auto p-2 space-y-4 flex-1">
          {filteredItems.length === 0 ? (
            <div className="py-12 text-center text-slate-400 dark:text-slate-500">
              <Search className="w-8 h-8 mx-auto mb-2 text-slate-300 dark:text-slate-600 opacity-60" />
              <p className="text-sm font-medium text-slate-600 dark:text-slate-400">
                No matching results found
              </p>
              <p className="text-xs text-slate-400 dark:text-slate-500 mt-1">
                Try searching by contact name, phone number, page view, or action
              </p>
            </div>
          ) : (
            categories.map((group) => (
              <div key={group.name} className="space-y-1">
                <div className="px-3 py-1 text-[10px] font-bold tracking-wider uppercase text-slate-400 dark:text-slate-500">
                  {group.name}
                </div>

                <div className="space-y-0.5">
                  {group.items.map(({ item, globalIdx }) => {
                    const isSelected = globalIdx === selectedIndex;
                    return (
                      <div
                        key={item.id}
                        data-selected={isSelected ? 'true' : 'false'}
                        onMouseEnter={() => setSelectedIndex(globalIdx)}
                        onClick={item.action}
                        className={`flex items-center justify-between px-3 py-2.5 rounded-xl cursor-pointer transition-colors duration-100 ${
                          isSelected
                            ? 'bg-slate-100 dark:bg-slate-800 text-slate-900 dark:text-white font-medium shadow-xs'
                            : 'text-slate-700 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800/60'
                        }`}
                      >
                        <div className="flex items-center gap-3 min-w-0 flex-1 pr-2">
                          <div className="shrink-0 flex items-center justify-center">
                            {item.icon}
                          </div>
                          <div className="min-w-0 flex-1">
                            <div className="flex items-center gap-2">
                              <span className="text-xs font-semibold truncate text-[#111b21] dark:text-white">
                                {item.title}
                              </span>
                              {item.tags && item.tags.length > 0 && (
                                <span className="inline-flex items-center gap-0.5 text-[9px] px-1.5 py-0.2 rounded-full bg-slate-200/80 dark:bg-slate-700 text-slate-600 dark:text-slate-300 font-medium">
                                  {item.tags[0]}
                                </span>
                              )}
                            </div>
                            {item.subtitle && (
                              <p className="text-[11px] text-slate-400 dark:text-slate-500 truncate mt-0.5">
                                {item.subtitle}
                              </p>
                            )}
                          </div>
                        </div>

                        {isSelected && (
                          <div className="shrink-0 flex items-center gap-1 text-[10px] text-slate-400 dark:text-slate-400 font-mono bg-white dark:bg-slate-700 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-600 shadow-2xs">
                            <span>Open</span>
                            <CornerDownLeft className="w-2.5 h-2.5" />
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            ))
          )}
        </div>

        {/* Footer Shortcut Hints */}
        <div className="px-4 py-2.5 border-t border-slate-100 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/50 flex items-center justify-between text-[11px] text-slate-400 dark:text-slate-500 select-none shrink-0">
          <div className="flex items-center gap-3">
            <span className="flex items-center gap-1">
              <kbd className="font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1 py-0.2 rounded text-[10px]">
                ↑
              </kbd>
              <kbd className="font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1 py-0.2 rounded text-[10px]">
                ↓
              </kbd>
              <span>navigate</span>
            </span>
            <span className="flex items-center gap-1">
              <kbd className="font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.2 rounded text-[10px]">
                ↵
              </kbd>
              <span>select</span>
            </span>
          </div>

          <span className="flex items-center gap-1">
            <kbd className="font-mono bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 px-1.5 py-0.2 rounded text-[10px]">
              esc
            </kbd>
            <span>close</span>
          </span>
        </div>
      </div>
    </div>
  );
};
