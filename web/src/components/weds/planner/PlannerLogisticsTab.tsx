'use client';

import React from 'react';
import { WeddingRoomsView } from './WeddingRoomsView';
import { WeddingPickupsView } from './WeddingPickupsView';

export interface PlannerLogisticsTabProps {
  mode: 'rooms' | 'pickups';
  wedding: any;
  host: string;
  rooms: any[];
  households: any[];
  batches: any[];
  crewPasses: any[];
  showKpiWidgets?: boolean;
  isReadOnly?: boolean;
  onRefresh: () => Promise<void> | void;
}

export function PlannerLogisticsTab({
  mode,
  wedding,
  host,
  rooms,
  households,
  batches,
  crewPasses,
  showKpiWidgets = true,
  isReadOnly = false,
  onRefresh,
}: PlannerLogisticsTabProps) {
  if (mode === 'rooms') {
    return (
      <WeddingRoomsView
        wedding={wedding}
        rooms={rooms}
        households={households}
        showKpiWidgets={showKpiWidgets}
        isReadOnly={isReadOnly}
        onRefresh={onRefresh}
      />
    );
  }

  return (
    <WeddingPickupsView
      wedding={wedding}
      host={host}
      rooms={rooms}
      households={households}
      batches={batches}
      crewPasses={crewPasses}
      showKpiWidgets={showKpiWidgets}
      isReadOnly={isReadOnly}
      onRefresh={onRefresh}
    />
  );
}
