'use client';

import React from 'react';
import { GuestHomeView } from './GuestHomeView';

interface GuestMyStayViewProps {
  slug: string;
  host: string;
  weddingId: string;
  coupleLabel: string;
}

/**
 * Legacy wrapper preserved for compatibility — opens Guest Home with the
 * clutter-free `My Info & Pass` bottom sheet focused on Stay & Travel.
 */
export function GuestMyStayView({ slug, host, weddingId, coupleLabel }: GuestMyStayViewProps) {
  return (
    <GuestHomeView
      slug={slug}
      host={host}
      weddingId={weddingId}
      coupleLabel={coupleLabel}
      initialOpenInfoSection="stay"
    />
  );
}
