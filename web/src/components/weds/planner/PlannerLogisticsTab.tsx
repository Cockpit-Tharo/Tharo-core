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
  showKpiWidgets?: boolean;
  headerWidgetSlot?: HTMLDivElement | null;
  isReadOnly?: boolean;
  isRefreshing?: boolean;
  onRefresh: () => Promise<void> | void;
  onOpenIssues?: (opts?: { roomId?: string; pickupBatchId?: string; householdId?: string }) => void;
  openIssuesCount?: number;
}

export function PlannerLogisticsTab({
  mode,
  wedding,
  host,
  rooms,
  households,
  batches,
  showKpiWidgets = true,
  headerWidgetSlot,
  isReadOnly = false,
  isRefreshing = false,
  onRefresh,
  onOpenIssues,
  openIssuesCount = 0,
}: PlannerLogisticsTabProps) {
  if (mode === 'rooms') {
    return (
      <WeddingRoomsView
        wedding={wedding}
        rooms={rooms}
        households={households}
        showKpiWidgets={showKpiWidgets}
        headerWidgetSlot={headerWidgetSlot}
        isReadOnly={isReadOnly}
        isRefreshing={isRefreshing}
        onRefresh={onRefresh}
        onOpenIssues={onOpenIssues ? (roomId?: string) => onOpenIssues({ roomId }) : undefined}
        openIssuesCount={openIssuesCount}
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
      showKpiWidgets={showKpiWidgets}
      headerWidgetSlot={headerWidgetSlot}
      isReadOnly={isReadOnly}
      isRefreshing={isRefreshing}
      onRefresh={onRefresh}
      onOpenIssues={
        onOpenIssues ? (pickupBatchId?: string) => onOpenIssues({ pickupBatchId }) : undefined
      }
      openIssuesCount={openIssuesCount}
    />
  );
}
