'use client';

import React, { useEffect, useState } from 'react';
import {
  AlertTriangle,
  BedDouble,
  Bell,
  Car,
  Clock,
  MapPin,
  RefreshCw,
  Sparkles,
} from 'lucide-react';
import { GuestBottomSheet } from './GuestBottomSheet';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { formatShortVenueTime } from '../shared/consumerHelpers';

interface GuestUpdateItem {
  id?: string;
  type?: string;
  severity?: 'urgent' | 'info' | 'success';
  title: string;
  body: string;
  createdAt?: string | Date;
}

interface GuestUpdatesSheetProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  venueTimezone?: string;
  initialUpdates?: GuestUpdateItem[];
}

function getUpdateIcon(type?: string, severity?: string) {
  const t = String(type || '').toLowerCase();
  if (t.includes('venue') || t.includes('rain')) return MapPin;
  if (t.includes('delay') || severity === 'urgent') return AlertTriangle;
  if (t.includes('room')) return BedDouble;
  if (t.includes('pickup') || t.includes('driver')) return Car;
  if (t.includes('schedule') || t.includes('ceremony')) return Clock;
  return Sparkles;
}

export function GuestUpdatesSheet({
  open,
  onClose,
  slug,
  venueTimezone = 'Asia/Kolkata',
  initialUpdates = [],
}: GuestUpdatesSheetProps) {
  const [updates, setUpdates] = useState<GuestUpdateItem[]>(initialUpdates);
  const [loading, setLoading] = useState(false);

  useEffect(() => {
    setUpdates(initialUpdates);
  }, [initialUpdates]);

  const refreshUpdates = async () => {
    setLoading(true);
    try {
      const res = await weddingApiFetch<{ updates?: GuestUpdateItem[] }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/updates`
      );
      if (Array.isArray(res?.updates)) {
        setUpdates(res.updates);
      }
    } catch {
      // Keep cached/initial updates cleanly when offline
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (!open) return;
    void refreshUpdates();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, slug]);

  return (
    <GuestBottomSheet
      open={open}
      onClose={onClose}
      title="Celebration Updates"
      subtitle="Live schedule notices, venue changes, room & pickup alerts"
    >
      <div className="space-y-3">
        <div className="flex items-center justify-between gap-2">
          <span className="text-xs font-medium text-[color:var(--wed-muted-ink)]">
            {updates.length} update{updates.length === 1 ? '' : 's'} for your family
          </span>
          <button
            type="button"
            disabled={loading}
            onClick={() => void refreshUpdates()}
            className="min-h-[36px] px-3 rounded-full border border-[color:var(--wed-accent)]/30 bg-[color:var(--wed-surface)] text-xs font-semibold text-[color:var(--wed-ink)] inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>{loading ? 'Refreshing...' : 'Refresh'}</span>
          </button>
        </div>

        {updates.length === 0 ? (
          <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-6 text-center space-y-2">
            <div className="w-10 h-10 rounded-full bg-[color:var(--wed-primary)]/10 text-[color:var(--wed-primary)] inline-flex items-center justify-center mx-auto">
              <Bell className="w-5 h-5" />
            </div>
            <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
              All celebrations are right on schedule
            </p>
            <p className="text-xs text-[color:var(--wed-muted-ink)] leading-relaxed">
              Any timing updates, venue notes, room assignments, or chauffeur details will appear here automatically.
            </p>
          </div>
        ) : (
          <div className="space-y-2.5">
            {updates.map((u, idx) => {
              const Icon = getUpdateIcon(u.type, u.severity);
              const isUrgent = u.severity === 'urgent' || String(u.type || '').includes('delay');
              return (
                <article
                  key={u.id || `${u.title}-${idx}`}
                  className={`rounded-2xl p-3.5 border space-y-1.5 ${
                    isUrgent
                      ? 'bg-[color:var(--wed-badge-warn-bg)] border-[color:var(--wed-accent)]/45'
                      : 'bg-[color:var(--wed-surface)] border-[color:var(--wed-accent)]/25'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <span className="w-7 h-7 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0">
                        <Icon className="w-3.5 h-3.5" />
                      </span>
                      <h4 className="text-sm font-semibold text-[color:var(--wed-ink)] leading-snug whitespace-normal break-words">
                        {u.title}
                      </h4>
                    </div>
                    {u.createdAt && (
                      <span className="text-[11px] text-[color:var(--wed-muted-ink)] weds-tabular shrink-0">
                        {formatShortVenueTime(u.createdAt, venueTimezone)}
                      </span>
                    )}
                  </div>
                  <p className="text-xs text-[color:var(--wed-ink)]/85 leading-relaxed pl-9 whitespace-normal break-words">
                    {u.body}
                  </p>
                </article>
              );
            })}
          </div>
        )}
      </div>
    </GuestBottomSheet>
  );
}
