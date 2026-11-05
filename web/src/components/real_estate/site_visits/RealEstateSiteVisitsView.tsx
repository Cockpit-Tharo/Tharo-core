'use client';

import React, { useState, useEffect } from 'react';
import {
  CalendarDays,
  Plus,
  Search,
  MapPin,
  Clock,
  Car,
  User,
  Star,
  CheckCircle2,
  XCircle,
  AlertCircle
} from 'lucide-react';
import { apiClient } from '@/lib/api';
import { RealEstateSiteVisit } from '@/types/realEstate';

export const RealEstateSiteVisitsView: React.FC = () => {
  const [visits, setVisits] = useState<RealEstateSiteVisit[]>([]);
  const [loading, setLoading] = useState(true);
  const [isModalOpen, setIsModalOpen] = useState(false);

  // Form State
  const [formClient, setFormClient] = useState('');
  const [formPhone, setFormPhone] = useState('');
  const [formProperty, setFormProperty] = useState('Skyline Elysium Towers BKC');
  const [formAgent, setFormAgent] = useState('Vikram Singhania');
  const [formDriver, setFormDriver] = useState('Ramesh Patel (Innova Crysta MH-02-CB-1234)');
  const [formPickup, setFormPickup] = useState('Oberoi Sky Heights, Worli');

  const fetchVisits = async () => {
    try {
      setLoading(true);
      const res = await apiClient('/api/real-estate/site-visits');
      if (res?.visits) setVisits(res.visits);
    } catch {
      // Fallback
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchVisits();
  }, []);

  const handleCreateVisit = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const payload = {
        clientName: formClient,
        clientPhone: formPhone,
        agentName: formAgent,
        projectNameOrProperty: formProperty,
        scheduledAt: new Date(Date.now() + 24 * 3600000),
        status: 'Scheduled',
        driverAssigned: formDriver,
        cabPickupLocation: formPickup,
        nextStep: 'Send Cost Sheet'
      };

      await apiClient('/api/real-estate/site-visits', {
        method: 'POST',
        body: JSON.stringify(payload)
      });

      setIsModalOpen(false);
      fetchVisits();
    } catch (err: any) {
      alert(`Error scheduling visit: ${err.message}`);
    }
  };

  const handleUpdateStatus = async (id: string, newStatus: RealEstateSiteVisit['status'], rating?: number) => {
    try {
      await apiClient(`/api/real-estate/site-visits/${id}`, {
        method: 'PUT',
        body: JSON.stringify({
          status: newStatus,
          feedbackRating: rating || (newStatus === 'Completed' ? 5 : undefined),
          feedbackNotes: newStatus === 'Completed' ? 'Walkthrough completed. Positive interest.' : undefined
        })
      });
      fetchVisits();
    } catch (err: any) {
      alert(`Error updating visit: ${err.message}`);
    }
  };

  return (
    <div className="flex-1 overflow-y-auto p-4 sm:p-6 space-y-4">
      <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-bold tracking-tight text-slate-900 dark:text-white">
            Site Visits & Logistics Operations
          </h2>
          <p className="text-xs text-slate-500">
            Property walkthrough itineraries, chauffeur dispatch, GPS check-ins, and buyer feedback logging.
          </p>
        </div>

        <button
          type="button"
          onClick={() => {
            setFormClient('');
            setFormPhone('');
            setIsModalOpen(true);
          }}
          className="px-3.5 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold text-xs transition flex items-center gap-1.5 shadow-xs cursor-pointer self-start sm:self-auto"
        >
          <Plus className="w-4 h-4" />
          <span>Schedule Site Visit</span>
        </button>
      </div>

      {/* ── VISITS LIST ── */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
        {visits.map((v) => (
          <div
            key={v._id}
            className="p-4 rounded-2xl border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-[#0f172a] shadow-xs flex flex-col justify-between space-y-3"
          >
            <div>
              <div className="flex items-start justify-between">
                <div>
                  <h3 className="font-bold text-sm text-slate-900 dark:text-white">
                    {v.clientName}
                  </h3>
                  <div className="text-xs text-slate-500">{v.clientPhone}</div>
                </div>

                <span className={`text-[10px] font-bold px-2 py-0.5 rounded-full ${
                  v.status === 'Completed' ? 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950 dark:text-emerald-300' :
                  v.status === 'Scheduled' ? 'bg-blue-100 text-blue-800 dark:bg-blue-950 dark:text-blue-300' :
                  'bg-rose-100 text-rose-800 dark:bg-rose-950 dark:text-rose-300'
                }`}>
                  {v.status}
                </span>
              </div>

              <div className="mt-2.5 p-2.5 rounded-xl bg-slate-50 dark:bg-slate-900/60 border border-slate-100 dark:border-slate-800/80 text-xs space-y-1.5">
                <div className="flex items-center gap-1.5 text-slate-700 dark:text-slate-300 font-medium">
                  <MapPin className="w-3.5 h-3.5 text-blue-600 shrink-0" />
                  <span className="truncate">{v.projectNameOrProperty}</span>
                </div>
                <div className="flex items-center gap-1.5 text-slate-500">
                  <Clock className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                  <span>{new Date(v.scheduledAt).toLocaleString()}</span>
                </div>
                {v.driverAssigned && (
                  <div className="flex items-center gap-1.5 text-slate-500">
                    <Car className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                    <span className="truncate">{v.driverAssigned}</span>
                  </div>
                )}
              </div>

              {v.feedbackRating && (
                <div className="mt-2 flex items-center gap-1 text-xs text-amber-500 font-semibold">
                  <Star className="w-3.5 h-3.5 fill-amber-400" />
                  <span>Rating: {v.feedbackRating} / 5</span>
                  {v.feedbackNotes && (
                    <span className="text-slate-500 font-normal truncate">({v.feedbackNotes})</span>
                  )}
                </div>
              )}
            </div>

            <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80 flex items-center justify-between text-xs">
              <span className="text-slate-400 text-[11px]">
                Host: <strong className="text-slate-700 dark:text-slate-300">{v.agentName}</strong>
              </span>

              {v.status === 'Scheduled' && (
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(v._id, 'Completed')}
                    className="px-2.5 py-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white font-semibold text-[11px] cursor-pointer shadow-2xs"
                  >
                    Check In
                  </button>
                  <button
                    type="button"
                    onClick={() => handleUpdateStatus(v._id, 'Cancelled')}
                    className="px-2 py-1 rounded-lg bg-slate-100 dark:bg-slate-800 text-slate-600 dark:text-slate-400 text-[11px] cursor-pointer"
                  >
                    Cancel
                  </button>
                </div>
              )}
            </div>
          </div>
        ))}
      </div>

      {/* ── SCHEDULE VISIT MODAL ── */}
      {isModalOpen && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 backdrop-blur-xs p-4 animate-in fade-in duration-150">
          <div className="w-full max-w-md rounded-2xl bg-white dark:bg-[#0f172a] border border-slate-200 dark:border-slate-800 shadow-2xl p-6 space-y-4">
            <h3 className="font-bold text-base text-slate-900 dark:text-white">
              Schedule Property Site Tour
            </h3>

            <form onSubmit={handleCreateVisit} className="space-y-3.5 text-xs">
              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Buyer Name *
                </label>
                <input
                  type="text"
                  required
                  value={formClient}
                  onChange={(e) => setFormClient(e.target.value)}
                  placeholder="e.g. Ramesh Chandra"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Contact Phone *
                </label>
                <input
                  type="text"
                  required
                  value={formPhone}
                  onChange={(e) => setFormPhone(e.target.value)}
                  placeholder="+91 98110 99881"
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Project or Experience Centre *
                </label>
                <input
                  type="text"
                  required
                  value={formProperty}
                  onChange={(e) => setFormProperty(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Chauffeur Vehicle Allocation
                </label>
                <input
                  type="text"
                  value={formDriver}
                  onChange={(e) => setFormDriver(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="block font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Pickup Location
                </label>
                <input
                  type="text"
                  value={formPickup}
                  onChange={(e) => setFormPickup(e.target.value)}
                  className="w-full px-3 py-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900 text-slate-900 dark:text-white"
                />
              </div>

              <div className="flex justify-end gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={() => setIsModalOpen(false)}
                  className="px-4 py-2 rounded-xl border border-slate-200 dark:border-slate-800 text-slate-600 dark:text-slate-300 font-semibold cursor-pointer"
                >
                  Cancel
                </button>
                <button
                  type="submit"
                  className="px-4 py-2 rounded-xl bg-blue-600 hover:bg-blue-700 text-white font-semibold shadow-xs cursor-pointer"
                >
                  Book Itinerary
                </button>
              </div>
            </form>
          </div>
        </div>
      )}
    </div>
  );
};
