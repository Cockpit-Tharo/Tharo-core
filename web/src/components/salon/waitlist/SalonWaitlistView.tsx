'use client';

import React, { useState, useEffect, useCallback } from 'react';
import { SalonSelect } from '../shared/SalonSelect';
import {
  Clock,
  UserPlus,
  Send,
  CheckCircle2,
  XCircle,
  Search,
  Filter,
  RefreshCw,
  Phone,
  MessageSquare,
  Calendar,
  Sparkles,
  Scissors,
  User,
  AlertCircle,
  X
} from 'lucide-react';
import { Tenant } from '@/types';
import { SalonWaitlistEntry, SalonWaitlistStats } from '@/types/salon';
import { apiClient } from '@/lib/api';
import { SalonSplitInspector } from '../shared/SalonSplitInspector';

interface SalonWaitlistViewProps {
  tenant: Tenant | null;
  isDarkMode: boolean;
  onNavigateToChats?: () => void;
  onNavigateToSchedule?: () => void;
}

export const SalonWaitlistView: React.FC<SalonWaitlistViewProps> = ({
  tenant,
  isDarkMode,
  onNavigateToChats,
  onNavigateToSchedule
}) => {
  const [waitlist, setWaitlist] = useState<SalonWaitlistEntry[]>([]);
  const [stats, setStats] = useState<SalonWaitlistStats>({
    total: 0,
    waiting: 0,
    notified: 0,
    booked: 0,
    cancelled: 0,
    fillRate: 0
  });
  const [loading, setLoading] = useState(true);
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedStatus, setSelectedStatus] = useState<'all' | 'Waiting' | 'Notified' | 'Booked' | 'Cancelled'>('all');
  const [selectedDate, setSelectedDate] = useState('');

  // Modals
  const [isAddModalOpen, setIsAddModalOpen] = useState(false);
  const [isNotifyModalOpen, setIsNotifyModalOpen] = useState(false);
  const [selectedEntry, setSelectedEntry] = useState<SalonWaitlistEntry | null>(null);
  const [customNotifyMsg, setCustomNotifyMsg] = useState('');
  const [submitting, setSubmitting] = useState(false);

  // Form State
  const [formData, setFormData] = useState({
    clientName: '',
    clientPhone: '',
    serviceName: 'Precision Layer Cut & Blow Dry',
    stylistName: 'Any Available Senior Stylist',
    requestedDate: new Date().toISOString().split('T')[0],
    preferredTime: 'Morning (10:00 AM - 1:00 PM)',
    notes: ''
  });

  const fetchWaitlist = useCallback(async () => {
    try {
      setLoading(true);
      const queryParams = new URLSearchParams();
      if (selectedStatus !== 'all') queryParams.append('status', selectedStatus);
      if (selectedDate) queryParams.append('date', selectedDate);
      if (searchQuery.trim()) queryParams.append('search', searchQuery.trim());

      const res = await apiClient<{ success: boolean; waitlist: SalonWaitlistEntry[]; stats: SalonWaitlistStats }>(
        `/api/salon/waitlist?${queryParams.toString()}`
      );
      if (res && res.waitlist) {
        setWaitlist(res.waitlist);
        if (res.stats) setStats(res.stats);
      }
    } catch (err) {
      console.warn('Could not load waitlist data:', err);
    } finally {
      setLoading(false);
    }
  }, [selectedStatus, selectedDate, searchQuery]);

  useEffect(() => {
    fetchWaitlist();
  }, [fetchWaitlist]);

  const handleCreateEntry = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!formData.clientName.trim() || !formData.clientPhone.trim() || !formData.requestedDate) return;

    try {
      setSubmitting(true);
      await apiClient('/api/salon/waitlist', {
        method: 'POST',
        body: JSON.stringify(formData)
      });
      setIsAddModalOpen(false);
      setFormData({
        clientName: '',
        clientPhone: '',
        serviceName: 'Precision Layer Cut & Blow Dry',
        stylistName: 'Any Available Senior Stylist',
        requestedDate: new Date().toISOString().split('T')[0],
        preferredTime: 'Morning (10:00 AM - 1:00 PM)',
        notes: ''
      });
      fetchWaitlist();
    } catch (err: any) {
      alert(`Could not add to waitlist: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleUpdateStatus = async (id: string, status: 'Waiting' | 'Notified' | 'Booked' | 'Cancelled') => {
    try {
      await apiClient(`/api/salon/waitlist/${id}/status`, {
        method: 'PUT',
        body: JSON.stringify({ status })
      });
      fetchWaitlist();
    } catch (err: any) {
      alert(`Failed to update status: ${err.message}`);
    }
  };

  const handleOpenNotifyModal = (entry: SalonWaitlistEntry) => {
    if (isNotifyModalOpen && selectedEntry?._id === entry._id) {
      setIsNotifyModalOpen(false);
      return;
    }
    setIsAddModalOpen(false);
    setSelectedEntry(entry);
    setCustomNotifyMsg(
      `Hi ${entry.clientName}, a styling slot for ${entry.serviceName} with ${entry.stylistName} on ${entry.requestedDate} (${entry.preferredTime}) has just opened up at Aura Luxury Salon & Spa! Reply YES to confirm booking.`
    );
    setIsNotifyModalOpen(true);
  };

  const handleSendWhatsAppNotification = async () => {
    if (!selectedEntry) return;
    try {
      setSubmitting(true);
      await apiClient(`/api/salon/waitlist/${selectedEntry._id}/notify`, {
        method: 'POST',
        body: JSON.stringify({ message: customNotifyMsg })
      });
      setIsNotifyModalOpen(false);
      setSelectedEntry(null);
      fetchWaitlist();
    } catch (err: any) {
      alert(`Notification dispatch failed: ${err.message}`);
    } finally {
      setSubmitting(false);
    }
  };

  const handleDeleteEntry = async (id: string) => {
    if (!confirm('Are you sure you want to remove this client from the waitlist?')) return;
    try {
      await apiClient(`/api/salon/waitlist/${id}`, { method: 'DELETE' });
      fetchWaitlist();
    } catch (err: any) {
      alert(`Removal failed: ${err.message}`);
    }
  };

  return (
    <div className="flex items-start min-w-0 animate-in fade-in duration-200">
      <div className="flex-1 min-w-0 space-y-4 sm:space-y-5">
      {/* ── Top Header & Headline ── */}
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
            <span>Smart Waitlist & Queue Engine</span>
            <span className="text-[11px] font-semibold px-2 py-0.5 rounded-full bg-teal-50 dark:bg-teal-950/60 text-teal-700 dark:text-teal-300 border border-teal-200/80 dark:border-teal-800/80">
              Live Standby
            </span>
          </h2>
          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
            Automated chair-fill engine. Auto-detect appointment cancellations and notify standby clients via WhatsApp.
          </p>
        </div>

        <div className="flex items-center gap-2 self-start sm:self-auto">
          <button
            type="button"
            onClick={fetchWaitlist}
            title="Refresh waitlist queue"
            className="p-2 rounded-xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 text-slate-600 dark:text-slate-300 hover:bg-slate-50 dark:hover:bg-slate-800 transition cursor-pointer shadow-2xs"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin text-teal-600' : ''}`} />
          </button>

          <button
            type="button"
            onClick={() => { setIsNotifyModalOpen(false); setIsAddModalOpen(prev => !prev); }}
            className="px-3 py-1.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white font-bold text-xs flex items-center gap-1.5 shadow-2xs transition cursor-pointer"
          >
            <UserPlus className="w-3.5 h-3.5" />
            <span>Add to Waitlist</span>
          </button>
        </div>
      </div>

      {/* ── Metric Bento Grid (4 Cards) ── */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        {/* Total In Queue */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            <span>Total In Queue</span>
            <Clock className="w-4 h-4 text-teal-600 dark:text-teal-400" />
          </div>
          <div className="text-2xl font-black font-mono text-slate-900 dark:text-white mt-1">
            {stats.total}
          </div>
          <div className="text-[11px] text-teal-600 dark:text-teal-400 font-semibold flex items-center gap-1 mt-0.5">
            <span>Active requests</span>
          </div>
        </div>

        {/* Awaiting Slot */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            <span>Standby Waiting</span>
            <div className="w-2 h-2 rounded-full bg-amber-500 animate-pulse" />
          </div>
          <div className="text-2xl font-black font-mono text-amber-600 dark:text-amber-400 mt-1">
            {stats.waiting}
          </div>
          <div className="text-[11px] text-slate-500 font-medium mt-0.5">
            Ready for slot opening
          </div>
        </div>

        {/* Notified via WhatsApp */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            <span>Notified WhatsApp</span>
            <Send className="w-4 h-4 text-sky-500" />
          </div>
          <div className="text-2xl font-black font-mono text-sky-600 dark:text-sky-400 mt-1">
            {stats.notified}
          </div>
          <div className="text-[11px] text-sky-600 dark:text-sky-400 font-semibold mt-0.5">
            Awaiting client confirmation
          </div>
        </div>

        {/* Successfully Booked */}
        <div className="p-3.5 sm:p-4 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col justify-between">
          <div className="flex items-center justify-between text-slate-500 text-[11px] font-bold uppercase tracking-wider">
            <span>Converted & Booked</span>
            <CheckCircle2 className="w-4 h-4 text-emerald-600 dark:text-emerald-400" />
          </div>
          <div className="text-2xl font-black font-mono text-emerald-600 dark:text-emerald-400 mt-1">
            {stats.booked}
          </div>
          <div className="text-[11px] text-emerald-600 dark:text-emerald-400 font-semibold mt-0.5">
            {stats.fillRate}% Slot fill rate
          </div>
        </div>
      </div>

      {/* ── Filter & Search Toolbar ── */}
      <div className="p-3 rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200/80 dark:border-slate-800 shadow-2xs flex flex-col md:flex-row md:items-center justify-between gap-3">
        {/* Search Input */}
        <div className="relative flex-1 min-w-[200px]">
          <Search className="w-4 h-4 absolute left-3 top-1/2 -translate-y-1/2 text-slate-400" />
          <input
            type="text"
            placeholder="Search by client name, phone, service, or stylist..."
            value={searchQuery}
            onChange={e => setSearchQuery(e.target.value)}
            className="w-full pl-9 pr-3 py-1.5 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
          >
          </input>
        </div>

        {/* Status Filter Pills */}
        <div className="flex items-center gap-1 overflow-x-auto pb-1 md:pb-0 scrollbar-none">
          {(['all', 'Waiting', 'Notified', 'Booked', 'Cancelled'] as const).map(st => (
            <button
              key={st}
              type="button"
              onClick={() => setSelectedStatus(st)}
              className={`px-2.5 py-1 rounded-xl text-xs font-semibold whitespace-nowrap transition cursor-pointer ${
                selectedStatus === st
                  ? 'bg-teal-600 text-white shadow-2xs'
                  : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 hover:bg-slate-200/80 dark:hover:bg-slate-700'
              }`}
            >
              {st === 'all' ? 'All Queue' : st}
            </button>
          ))}
        </div>

        {/* Date Filter */}
        <div className="flex items-center gap-1.5 self-end md:self-auto">
          <input
            type="date"
            value={selectedDate}
            onChange={e => setSelectedDate(e.target.value)}
            className="px-2.5 py-1 bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 rounded-xl text-xs text-slate-800 dark:text-slate-200 font-mono cursor-pointer"
          />
          {selectedDate && (
            <button
              type="button"
              onClick={() => setSelectedDate('')}
              className="text-[10px] text-slate-400 hover:text-rose-500 underline"
            >
              Clear
            </button>
          )}
        </div>
      </div>

      {/* ── Waitlist Queue Table (Desktop) & Cards (Mobile) ── */}
      <div className="bg-white dark:bg-[#0f172a] rounded-2xl border border-slate-200/80 dark:border-slate-800 shadow-2xs overflow-hidden">
        {/* Desktop Table View */}
        <div className="hidden md:block overflow-x-auto">
          <table className="w-full text-left border-collapse text-xs">
            <thead>
              <tr className="border-b border-slate-100 dark:border-slate-800/80 bg-slate-50/50 dark:bg-slate-900/50 text-slate-400 font-bold uppercase tracking-wider text-[10px]">
                <th className="py-3 px-4">Client</th>
                <th className="py-3 px-4">Requested Service & Stylist</th>
                <th className="py-3 px-4">Date & Time Slot</th>
                <th className="py-3 px-4">Notes</th>
                <th className="py-3 px-4">Status</th>
                <th className="py-3 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
              {waitlist.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-12 text-center text-slate-400">
                    <Clock className="w-8 h-8 mx-auto mb-2 opacity-30" />
                    <p className="font-semibold text-xs">No clients currently on standby in this view.</p>
                    <p className="text-[11px] mt-0.5">Click "Add to Waitlist" to queue a client for slot openings.</p>
                  </td>
                </tr>
              ) : (
                waitlist.map(entry => (
                  <tr key={entry._id} className="hover:bg-slate-50/70 dark:hover:bg-slate-800/50 transition">
                    {/* Client */}
                    <td className="py-3 px-4">
                      <div className="font-bold text-slate-900 dark:text-white">{entry.clientName}</div>
                      <div className="text-[11px] font-mono text-slate-400 flex items-center gap-1 mt-0.5">
                        <Phone className="w-3 h-3 text-slate-400" />
                        <span>{entry.clientPhone}</span>
                      </div>
                    </td>

                    {/* Service & Stylist */}
                    <td className="py-3 px-4">
                      <div className="font-semibold text-slate-800 dark:text-slate-200 flex items-center gap-1.5">
                        <Scissors className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                        <span>{entry.serviceName}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        Stylist: <span className="font-semibold">{entry.stylistName}</span>
                      </div>
                    </td>

                    {/* Date & Time Slot */}
                    <td className="py-3 px-4">
                      <div className="font-mono text-slate-800 dark:text-slate-200 font-semibold flex items-center gap-1.5">
                        <Calendar className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
                        <span>{entry.requestedDate}</span>
                      </div>
                      <div className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        {entry.preferredTime}
                      </div>
                    </td>

                    {/* Notes */}
                    <td className="py-3 px-4 max-w-[200px]">
                      <div className="text-[11px] text-slate-600 dark:text-slate-300 truncate" title={entry.notes}>
                        {entry.notes || <span className="text-slate-400 italic">No notes</span>}
                      </div>
                      {entry.notifiedAt && (
                        <div className="text-[10px] text-sky-600 dark:text-sky-400 mt-0.5 font-medium">
                          Notified {new Date(entry.notifiedAt).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                        </div>
                      )}
                    </td>

                    {/* Status Badge */}
                    <td className="py-3 px-4">
                      <span
                        className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10.5px] font-bold ${
                          entry.status === 'Waiting'
                            ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80 dark:border-amber-800/80'
                            : entry.status === 'Notified'
                            ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200/80 dark:border-sky-800/80'
                            : entry.status === 'Booked'
                            ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80 dark:border-emerald-800/80'
                            : 'bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400'
                        }`}
                      >
                        {entry.status === 'Waiting' && <span className="w-1.5 h-1.5 rounded-full bg-amber-500" />}
                        {entry.status === 'Notified' && <Send className="w-2.5 h-2.5 text-sky-500" />}
                        {entry.status === 'Booked' && <CheckCircle2 className="w-2.5 h-2.5 text-emerald-500" />}
                        <span>{entry.status}</span>
                      </span>
                    </td>

                    {/* Actions */}
                    <td className="py-3 px-4 text-right">
                      <div className="flex items-center justify-end gap-1.5">
                        {entry.status !== 'Booked' && (
                          <button
                            type="button"
                            onClick={() => handleOpenNotifyModal(entry)}
                            title="Dispatch slot availability WhatsApp"
                            className="px-2 py-1 rounded-lg bg-sky-50 hover:bg-sky-100 dark:bg-sky-950/60 dark:hover:bg-sky-900 border border-sky-200/80 dark:border-sky-800 text-sky-700 dark:text-sky-300 font-semibold text-[11px] flex items-center gap-1 transition cursor-pointer"
                          >
                            <Send className="w-3 h-3" />
                            <span>Notify</span>
                          </button>
                        )}

                        {entry.status !== 'Booked' && (
                          <button
                            type="button"
                            onClick={() => handleUpdateStatus(entry._id, 'Booked')}
                            title="Mark slot confirmed and booked"
                            className="px-2 py-1 rounded-lg bg-emerald-50 hover:bg-emerald-100 dark:bg-emerald-950/60 dark:hover:bg-emerald-900 border border-emerald-200/80 dark:border-emerald-800 text-emerald-700 dark:text-emerald-300 font-semibold text-[11px] flex items-center gap-1 transition cursor-pointer"
                          >
                            <CheckCircle2 className="w-3 h-3" />
                            <span>Book</span>
                          </button>
                        )}

                        <button
                          type="button"
                          onClick={() => handleDeleteEntry(entry._id)}
                          title="Remove from queue"
                          className="p-1 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/50 text-slate-400 hover:text-rose-600 transition cursor-pointer"
                        >
                          <X className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>

        {/* Mobile Responsive Cards View */}
        <div className="md:hidden divide-y divide-slate-100 dark:divide-slate-800/80">
          {waitlist.length === 0 ? (
            <div className="py-10 text-center text-slate-400 p-4">
              <Clock className="w-8 h-8 mx-auto mb-2 opacity-30" />
              <p className="font-semibold text-xs">No clients on standby queue.</p>
            </div>
          ) : (
            waitlist.map(entry => (
              <div key={entry._id} className="p-3.5 space-y-2.5">
                <div className="flex items-start justify-between gap-2">
                  <div>
                    <div className="font-bold text-sm text-slate-900 dark:text-white">{entry.clientName}</div>
                    <div className="text-xs text-slate-500 font-mono flex items-center gap-1 mt-0.5">
                      <Phone className="w-3 h-3" />
                      <span>{entry.clientPhone}</span>
                    </div>
                  </div>

                  <span
                    className={`inline-flex items-center gap-1 px-2.5 py-0.5 rounded-full text-[10px] font-bold ${
                      entry.status === 'Waiting'
                        ? 'bg-amber-50 dark:bg-amber-950/60 text-amber-700 dark:text-amber-300 border border-amber-200/80'
                        : entry.status === 'Notified'
                        ? 'bg-sky-50 dark:bg-sky-950/60 text-sky-700 dark:text-sky-300 border border-sky-200/80'
                        : entry.status === 'Booked'
                        ? 'bg-emerald-50 dark:bg-emerald-950/60 text-emerald-700 dark:text-emerald-300 border border-emerald-200/80'
                        : 'bg-slate-100 dark:bg-slate-800 text-slate-600'
                    }`}
                  >
                    {entry.status}
                  </span>
                </div>

                <div className="bg-slate-50 dark:bg-slate-900/60 p-2.5 rounded-xl border border-slate-100 dark:border-slate-800 text-xs space-y-1">
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Service:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{entry.serviceName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Stylist:</span>
                    <span className="font-semibold text-slate-800 dark:text-slate-200">{entry.stylistName}</span>
                  </div>
                  <div className="flex items-center justify-between">
                    <span className="text-slate-500">Slot Desired:</span>
                    <span className="font-mono text-teal-600 dark:text-teal-400 font-bold">{entry.requestedDate} ({entry.preferredTime})</span>
                  </div>
                  {entry.notes && (
                    <div className="text-[11px] text-slate-500 pt-1 border-t border-slate-200/60 dark:border-slate-800">
                      Note: {entry.notes}
                    </div>
                  )}
                </div>

                {/* Mobile Action Buttons */}
                <div className="flex items-center justify-end gap-2 pt-1">
                  {entry.status !== 'Booked' && (
                    <button
                      type="button"
                      onClick={() => handleOpenNotifyModal(entry)}
                      className="flex-1 py-1.5 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200 dark:border-sky-800 text-sky-700 dark:text-sky-300 font-bold text-xs flex items-center justify-center gap-1.5"
                    >
                      <Send className="w-3.5 h-3.5" />
                      <span>Notify Slot Open</span>
                    </button>
                  )}

                  {entry.status !== 'Booked' && (
                    <button
                      type="button"
                      onClick={() => handleUpdateStatus(entry._id, 'Booked')}
                      className="px-3 py-1.5 rounded-xl bg-emerald-600 text-white font-bold text-xs flex items-center gap-1"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>Book</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() => handleDeleteEntry(entry._id)}
                    className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-400 hover:text-rose-600"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            ))
          )}
        </div>
      </div>
      </div>

      <SalonSplitInspector
        isOpen={isAddModalOpen || (isNotifyModalOpen && Boolean(selectedEntry))}
        panelKey={
          isAddModalOpen
            ? 'waitlist-add'
            : isNotifyModalOpen && selectedEntry
            ? `waitlist-notify-${selectedEntry._id}`
            : null
        }
        onClose={() => {
          setIsAddModalOpen(false);
          setIsNotifyModalOpen(false);
        }}
        ariaLabel="Waitlist Inspector"
      >
      {/* ── Modal: Add Client to Waitlist ── */}
      {isAddModalOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-teal-50 dark:bg-teal-950/60 border border-teal-200/80 dark:border-teal-800/80 text-teal-600 dark:text-teal-400 flex items-center justify-center shrink-0">
                <UserPlus className="w-4 h-4" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">Add Client to Standby Waitlist</h3>
            </div>
            <button
              type="button"
              onClick={() => setIsAddModalOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <form onSubmit={handleCreateEntry} className="p-4 space-y-3.5 text-xs overflow-y-auto overscroll-contain scrollbar-none flex-1">
              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Client Full Name *
                </label>
                <input
                  type="text"
                  required
                  placeholder="e.g. Meera Kapoor"
                  value={formData.clientName}
                  onChange={e => setFormData({ ...formData, clientName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  WhatsApp Phone Number *
                </label>
                <input
                  type="tel"
                  required
                  placeholder="+91 98765 43210"
                  value={formData.clientPhone}
                  onChange={e => setFormData({ ...formData, clientPhone: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div className="grid grid-cols-2 gap-3">
                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Requested Date *
                  </label>
                  <input
                    type="date"
                    required
                    value={formData.requestedDate}
                    onChange={e => setFormData({ ...formData, requestedDate: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-mono focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
                  />
                </div>

                <div>
                  <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                    Preferred Time Slot
                  </label>
                  <SalonSelect
                    value={formData.preferredTime}
                    onChange={e => setFormData({ ...formData, preferredTime: e.target.value })}
                    className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500 cursor-pointer"
                  >
                    <option value="Morning (10:00 AM - 1:00 PM)">Morning (10 AM - 1 PM)</option>
                    <option value="Afternoon (1:00 PM - 5:00 PM)">Afternoon (1 PM - 5 PM)</option>
                    <option value="Evening (5:00 PM - 8:30 PM)">Evening (5 PM - 8:30 PM)</option>
                    <option value="Any Available Time">Any Available Time</option>
                  </SalonSelect>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Desired Treatment / Service
                </label>
                <input
                  type="text"
                  placeholder="e.g. French Balayage, Hydra-Gloss Spa"
                  value={formData.serviceName}
                  onChange={e => setFormData({ ...formData, serviceName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Requested Stylist
                </label>
                <input
                  type="text"
                  placeholder="e.g. Zoya Khan or Any Senior Stylist"
                  value={formData.stylistName}
                  onChange={e => setFormData({ ...formData, stylistName: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  Notes & Special Instructions
                </label>
                <textarea
                  rows={2}
                  placeholder="e.g. Needs consultation patch test first, will arrive with friend..."
                  value={formData.notes}
                  onChange={e => setFormData({ ...formData, notes: e.target.value })}
                  className="w-full px-3 py-2 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-1 focus:ring-teal-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsAddModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-semibold"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-xl bg-teal-600 hover:bg-teal-700 text-white font-bold shadow-2xs transition cursor-pointer"
                >
                  {submitting ? 'Adding...' : 'Add to Standby Queue'}
                </button>
              </div>
            </form>
        </div>
      )}

      {/* ── Modal: Notify via WhatsApp ── */}
      {isNotifyModalOpen && selectedEntry && !isAddModalOpen && (
        <div className="flex flex-col flex-1 min-h-0 overflow-hidden">
          <div className="px-4 py-3.5 border-b border-slate-200/70 dark:border-white/10 flex items-center justify-between shrink-0">
            <div className="flex items-center gap-2 min-w-0">
              <div className="w-8 h-8 rounded-xl bg-sky-50 dark:bg-sky-950/60 border border-sky-200/80 dark:border-sky-800 text-sky-600 dark:text-sky-400 flex items-center justify-center shrink-0">
                <Send className="w-4 h-4" />
              </div>
              <h3 className="font-bold text-sm text-slate-900 dark:text-white truncate">Dispatch Slot Opening Alert</h3>
            </div>
            <button
              type="button"
              onClick={() => setIsNotifyModalOpen(false)}
              className="p-1 text-slate-400 hover:text-slate-600 cursor-pointer shrink-0"
            >
              <X className="w-4 h-4" />
            </button>
          </div>

          <div className="p-4 space-y-3 text-xs overflow-y-auto overscroll-contain scrollbar-none flex-1">
              <div className="p-3 rounded-2xl bg-slate-50 dark:bg-slate-900 border border-slate-100 dark:border-slate-800 space-y-1">
                <div className="flex justify-between">
                  <span className="text-slate-500">Recipient:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{selectedEntry.clientName}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Phone:</span>
                  <span className="font-mono text-teal-600 dark:text-teal-400 font-bold">{selectedEntry.clientPhone}</span>
                </div>
                <div className="flex justify-between">
                  <span className="text-slate-500">Opening:</span>
                  <span className="text-slate-700 dark:text-slate-300 font-semibold">{selectedEntry.serviceName} with {selectedEntry.stylistName}</span>
                </div>
              </div>

              <div>
                <label className="block text-[11px] font-bold text-slate-700 dark:text-slate-300 mb-1">
                  WhatsApp Message Preview
                </label>
                <textarea
                  rows={4}
                  value={customNotifyMsg}
                  onChange={e => setCustomNotifyMsg(e.target.value)}
                  className="w-full p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 text-slate-900 dark:text-white font-sans text-xs focus:outline-none focus:ring-1 focus:ring-sky-500"
                />
              </div>

              <div className="flex items-center justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsNotifyModalOpen(false)}
                  className="px-3.5 py-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-400 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="button"
                  onClick={handleSendWhatsAppNotification}
                  disabled={submitting}
                  className="px-4 py-1.5 rounded-xl bg-sky-600 hover:bg-sky-700 text-white font-bold shadow-2xs flex items-center gap-1.5 transition cursor-pointer"
                >
                  <Send className="w-3.5 h-3.5" />
                  <span>{submitting ? 'Dispatching...' : 'Dispatch WhatsApp Alert'}</span>
                </button>
              </div>
            </div>
        </div>
      )}
      </SalonSplitInspector>
    </div>
  );
};

