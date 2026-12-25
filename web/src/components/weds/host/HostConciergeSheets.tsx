'use client';

import React, { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { ShieldCheck, UserRound, X } from 'lucide-react';
import { formatViewerRoleScope, formatWeddingDateRange } from './hostViewModel';

interface HostInfoSheetProps {
  open: boolean;
  onClose: () => void;
  wedding: any;
  viewer?: { name?: string; role?: string; hostSide?: string } | null;
  isPlannerPreview?: boolean;
  largeText: boolean;
}

/**
 * Minimal, view-only Host Profile Info Sheet.
 * Strictly shows ONLY:
 * 1. Logged-in Host Name
 * 2. Role / Side Scope
 * 3. Wedding Name & Dates
 * 4. Subtle footer: View-Only Access · Managed by [Agency / Lead Planner Name]
 */
export function HostInfoSheet({
  open,
  onClose,
  wedding,
  viewer,
  isPlannerPreview = false,
  largeText,
}: HostInfoSheetProps) {
  const [mounted, setMounted] = useState(false);

  useEffect(() => {
    setMounted(true);
  }, []);

  useEffect(() => {
    if (!open) return;
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open || !mounted) return null;

  const coupleTitle = [wedding?.coupleNames?.partner1, wedding?.coupleNames?.partner2]
    .filter(Boolean)
    .join(' & ');
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const datesLabel = formatWeddingDateRange(wedding?.startDate, wedding?.endDate, venueTz);
  const weddingMeta = [wedding?.venueCity, datesLabel].filter(Boolean).join(' · ');
  const hostName = String(viewer?.name || '').trim() || 'Family Host';
  const roleScope = formatViewerRoleScope(viewer, wedding, isPlannerPreview);
  const managedBy =
    String(wedding?.agencyName || '').trim() ||
    String(wedding?.leadPartnerName || '').trim() ||
    'your Wedding Planner';

  return createPortal(
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Host Information"
      onClick={onClose}
      className={`weds-host-root ${largeText ? 'weds-host-large' : ''} fixed inset-0 z-[120] bg-black/25 flex items-end sm:items-center justify-center p-0 sm:p-4`}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="weds-sheet-panel w-full sm:max-w-md rounded-t-[24px] sm:rounded-[24px] bg-[#F7F5F0] border-t sm:border border-[#E7E2D8] shadow-2xl overflow-hidden text-[#1C1917]"
      >
        <div className="px-5 pt-4 pb-3 bg-white border-b border-[#E7E2D8] flex items-center justify-between gap-3">
          <div className="flex items-center gap-2.5 min-w-0">
            <span className="w-9 h-9 rounded-full bg-[#F5EFE6] border border-[#DECBB3] text-[#8C5A2B] inline-flex items-center justify-center shrink-0">
              <UserRound className="w-4 h-4" />
            </span>
            <div className="min-w-0">
              <h2 className="host-fs-title font-semibold text-[#1C1917] truncate">
                Host Profile
              </h2>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close Host Info"
            className="min-w-[44px] min-h-[44px] rounded-full inline-flex items-center justify-center text-[#57534E] hover:bg-[#F4F1EA] cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 space-y-3.5 pb-[max(1.25rem,env(safe-area-inset-bottom))]">
          <div className="weds-host-card rounded-2xl p-4 space-y-3">
            <div>
              <p className="host-fs-meta text-[#78716C] font-medium">Logged-in Host</p>
              <p className="host-fs-title font-semibold text-[#1C1917] mt-0.5 break-words">
                {hostName}
              </p>
            </div>

            <div className="pt-3 border-t border-[#EFECE5]">
              <p className="host-fs-meta text-[#78716C] font-medium">Access Scope</p>
              <p className="host-fs-body font-medium text-[#8C5A2B] mt-0.5">{roleScope}</p>
            </div>

            <div className="pt-3 border-t border-[#EFECE5]">
              <p className="host-fs-meta text-[#78716C] font-medium">Wedding</p>
              <p className="host-fs-title font-semibold text-[#1C1917] mt-0.5 break-words">
                {coupleTitle || wedding?.title}
              </p>
              {weddingMeta && (
                <p className="host-fs-meta text-[#57534E] mt-0.5">{weddingMeta}</p>
              )}
            </div>
          </div>

          <p className="host-fs-meta text-[#78716C] flex items-center justify-center gap-1.5 text-center pt-1">
            <ShieldCheck className="w-3.5 h-3.5 text-[#8C5A2B] shrink-0" />
            <span>View-Only Access · Managed by {managedBy}</span>
          </p>
        </div>
      </div>
    </div>,
    document.body
  );
}
