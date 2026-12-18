'use client';

import React, { useState } from 'react';
import { Customer, Message } from '@/types';
import {
  Search,
  X,
  Forward,
  User,
  Phone,
  Check
} from 'lucide-react';

interface ForwardMessageModalProps {
  isOpen: boolean;
  messages: Message[];
  customers: Customer[];
  onClose: () => void;
  onForward: (targetCustomer: Customer) => Promise<void>;
  isLoading: boolean;
}

export const ForwardMessageModal: React.FC<ForwardMessageModalProps> = ({
  isOpen,
  messages,
  customers,
  onClose,
  onForward,
  isLoading
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);

  if (!isOpen) return null;

  const filteredCustomers = customers.filter(c => {
    const q = searchQuery.toLowerCase().trim();
    if (!q) return true;
    return (
      (c.name && c.name.toLowerCase().includes(q)) ||
      (c.phone && c.phone.includes(q))
    );
  });

  const handleConfirmForward = async () => {
    if (!selectedCustomer || isLoading) return;
    await onForward(selectedCustomer);
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-black/[0.08] dark:bg-black/[0.2] flex items-center justify-center p-3 sm:p-4"
      onClick={(e) => {
        if (e.target === e.currentTarget && !isLoading) onClose();
      }}
    >
      <div className="bg-white/95 dark:bg-[#1a1a1e]/95 backdrop-blur-2xl rounded-[24px] border border-slate-200/80 dark:border-white/15 max-w-md w-full max-h-[85vh] flex flex-col shadow-2xl overflow-hidden">
        {/* Header */}
        <div className="px-5 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0 bg-white/60 dark:bg-white/[0.04]">
          <div className="flex items-center gap-2.5">
            <div className="w-7 h-7 rounded-xl bg-[#008069] text-white flex items-center justify-center">
              <Forward className="w-3.5 h-3.5" />
            </div>
            <h3 className="font-semibold text-sm text-slate-900 dark:text-white">
              Forward Message {messages.length > 1 ? `(${messages.length})` : ''}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close"
            className="text-slate-500 hover:text-slate-900 dark:text-slate-400 dark:hover:text-white p-1.5 rounded-full hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Search */}
        <div className="p-3 border-b border-slate-200/70 dark:border-white/10 bg-black/[0.02] dark:bg-white/[0.02]">
          <div className="relative">
            <Search className="w-4 h-4 text-slate-400 absolute left-3 top-2" />
            <input
              type="text"
              placeholder="Search contact by name or phone..."
              value={searchQuery}
              onChange={e => setSearchQuery(e.target.value)}
              className="w-full pl-9 pr-3 py-1.5 text-xs rounded-xl bg-white dark:bg-white/5 border border-slate-200 dark:border-white/10 text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-[#008069]"
              autoFocus
            />
          </div>
        </div>

        {/* Message snippet preview */}
        {messages.length > 0 && (
          <div className="px-4 py-2 bg-black/[0.03] dark:bg-white/[0.03] border-b border-slate-200/60 dark:border-white/10 text-[11px] text-slate-600 dark:text-slate-300 truncate">
            <span className="font-semibold text-slate-800 dark:text-slate-200">Snippet: </span>
            <span>{messages[0].content}</span>
          </div>
        )}

        {/* Contact list */}
        <div className="flex-1 overflow-y-auto p-1.5 space-y-0.5">
          {filteredCustomers.length === 0 ? (
            <div className="py-8 text-center text-xs text-slate-400">
              No contacts found matching search.
            </div>
          ) : (
            filteredCustomers.map(customer => {
              const isSelected = selectedCustomer?._id === customer._id;
              return (
                <div
                  key={customer._id}
                  onClick={() => setSelectedCustomer(customer)}
                  className={`p-2.5 rounded-2xl flex items-center justify-between transition cursor-pointer select-none ${
                    isSelected
                      ? 'bg-[#008069]/10 dark:bg-emerald-500/15 border border-[#008069]/30 text-slate-950 dark:text-white'
                      : 'hover:bg-black/[0.04] dark:hover:bg-white/[0.06] text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <div className="flex items-center gap-2.5 min-w-0 pr-2">
                    <div className="w-8 h-8 rounded-full bg-slate-200/80 dark:bg-white/10 flex items-center justify-center font-semibold text-xs text-slate-700 dark:text-slate-200 shrink-0">
                      {(customer.name || customer.phone || customer.whatsappUsername || customer.bsuid || 'C').charAt(0).toUpperCase()}
                    </div>
                    <div className="min-w-0">
                      <div className="font-semibold text-xs truncate">
                        {customer.name || 'Unnamed Contact'}
                      </div>
                      <div className="text-[10.5px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                        {customer.phone || (customer.whatsappUsername ? `@${customer.whatsappUsername}` : customer.bsuid || '—')}
                      </div>
                    </div>
                  </div>

                  <div
                    className={`w-4 h-4 rounded-full border flex items-center justify-center shrink-0 ${
                      isSelected
                        ? 'border-[#008069] bg-[#008069] text-white'
                        : 'border-slate-300 dark:border-slate-600'
                    }`}
                  >
                    {isSelected && <Check className="w-2.5 h-2.5" />}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Footer */}
        <div className="px-4 py-3 border-t border-slate-200/70 dark:border-white/10 flex items-center justify-between gap-2 shrink-0 bg-black/[0.02] dark:bg-white/[0.02]">
          <div className="text-[11px] text-slate-500 dark:text-slate-400 truncate">
            {selectedCustomer ? `To: ${selectedCustomer.name || selectedCustomer.phone}` : 'Select a contact'}
          </div>
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={onClose}
              disabled={isLoading}
              className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-white/10 text-xs font-semibold text-slate-600 dark:text-slate-300 hover:bg-black/5 dark:hover:bg-white/10 transition cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleConfirmForward}
              disabled={!selectedCustomer || isLoading}
              className="px-4 py-1.5 rounded-xl bg-[#008069] hover:bg-[#00725c] text-white text-xs font-semibold transition flex items-center gap-1.5 shadow-xs disabled:opacity-50 cursor-pointer"
            >
              <Forward className="w-3.5 h-3.5" />
              <span>{isLoading ? 'Forwarding...' : 'Forward'}</span>
            </button>
          </div>
        </div>
      </div>
    </div>
  );
};

