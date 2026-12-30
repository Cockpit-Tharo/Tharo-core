'use client';

import React, { useMemo, useState } from 'react';
import {
  AlertTriangle,
  BedDouble,
  Building2,
  CalendarDays,
  Car,
  CheckCircle2,
  ChevronDown,
  ChevronRight,
  Clock,
  ExternalLink,
  FileCheck2,
  Gift,
  Headphones,
  HeartHandshake,
  HeartPulse,
  MapPin,
  MessageCircle,
  MessageSquarePlus,
  Phone,
  PlaneLanding,
  Sparkles,
  Users,
} from 'lucide-react';
import { cleanDigits } from '../shared/consumerHelpers';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import {
  HostAccordionCard,
  HostFilterDropdown,
  HostFilterOption,
  HostSearchInput,
  HostSegmentedControl,
  HostStatusPill,
} from './HostUiPrimitives';
import {
  buildHospitalityEntries,
  buildHostLogisticsSnapshot,
  buildHostSpecialCareLines,
  formatCeremonyTimeRange,
  formatHostFeedActor,
  formatHostHamperLabel,
  formatIssueCategoryLabel,
  formatIssueStatusPill,
  formatOriginLabel,
  formatShortVenueTime,
  formatSideLabel,
  formatTravelModeLabel,
  formatUnitLabel,
  getCeremonyEffectiveBounds,
  getCeremonyGuestStats,
  getCeremonyStatusPill,
  getHouseholdRsvpBucket,
  getHouseholdStatusPill,
  getLiveDisruptions,
  getMemberCeremonyStatus,
  groupCeremoniesByDay,
  HostArrivalFilter,
  HostGuestStatusFilter,
  HostMetrics,
  HostPermissionsView,
  HostPillTone,
  HostStayFilter,
  HouseholdArrivalRecord,
  HouseholdStayRecord,
  isHouseholdInvitedToAllEvents,
  isHouseholdInvitedToCeremony,
  isRoomCheckedIn,
  resolvePriorityCeremony,
} from './hostViewModel';

/* ============================================================================
 * TAB 1: DASHBOARD (Wedding-Day-First Live Priority Stack)
 * ========================================================================== */
interface HostDashboardTabProps {
  wedding: any;
  ceremonies: any[];
  households: any[];
  liveFeed: any[];
  issuesSummary?: {
    openCount: number;
    inProgressCount: number;
    urgentOpenCount: number;
    resolvedCount: number;
    items?: any[];
  } | null;
  metrics: HostMetrics;
  permissions: HostPermissionsView;
  canShowStory?: boolean;
  venueTz: string;
  nowMs: number;
  onOpenGuests: (status?: HostGuestStatusFilter, eventId?: string) => void;
  onOpenStayTravel: (subTab: 'arrivals' | 'rooms') => void;
  onOpenEvents: (ceremonyId?: string) => void;
  onOpenSupport: () => void;
  onOpenStory?: () => void;
}

export const HostDashboardTab = React.memo(function HostDashboardTab({
  wedding,
  ceremonies,
  households,
  liveFeed,
  issuesSummary,
  metrics,
  permissions,
  canShowStory = false,
  venueTz,
  nowMs,
  onOpenGuests,
  onOpenStayTravel,
  onOpenEvents,
  onOpenSupport,
  onOpenStory,
}: HostDashboardTabProps) {
  const { t } = useWeddingLocale();
  const [showAllUpdates, setShowAllUpdates] = useState(false);

  const disruptions = useMemo(() => getLiveDisruptions(ceremonies), [ceremonies]);
  const priorityCeremony = useMemo(
    () => resolvePriorityCeremony(ceremonies, nowMs),
    [ceremonies, nowMs]
  );

  const priorityCeremonyStats = useMemo(
    () => (priorityCeremony ? getCeremonyGuestStats(priorityCeremony, households) : null),
    [priorityCeremony, households]
  );

  const visibleFeed = showAllUpdates ? liveFeed : liveFeed.slice(0, 5);

  const rsvpReadPct =
    metrics.totalFamiliesCount > 0
      ? Math.round((metrics.confirmedFamiliesCount / metrics.totalFamiliesCount) * 100)
      : 0;

  const anyKpiVisible =
    permissions.showDashboardRsvpKpis ||
    permissions.showDashboardRoomsKpi ||
    permissions.showDashboardArrivalsKpi;
  const anyReadinessVisible =
    permissions.showDashboardArrivalsKpi ||
    permissions.showDashboardRsvpKpis ||
    permissions.showDashboardRoomsKpi;

  return (
    <div className="space-y-4">
      {/* Conditional Live Disruption Alert (Hidden when 0 disruptions or LiveCeremony hidden) */}
      {permissions.showDashboardLiveCeremony && disruptions.length > 0 && (
        <section className="rounded-2xl border border-[#BE123C]/25 bg-[#FFF5F6] px-4 py-3.5 space-y-2">
          <div className="flex items-center gap-2 text-[#BE123C]">
            <AlertTriangle className="w-4 h-4 shrink-0" />
            <h2 className="host-fs-title font-semibold">Live Schedule Update</h2>
          </div>
          <div className="space-y-2">
            {disruptions.map((c) => {
              const originalRange = formatCeremonyTimeRange(c.startTime, c.endTime, 0, venueTz);
              const updatedRange = formatCeremonyTimeRange(
                c.startTime,
                c.endTime,
                Number(c.delayMinutes) || 0,
                venueTz
              );
              const activeVenue =
                c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName;
              const isDelayed = (Number(c.delayMinutes) || 0) > 0 || c.state === 'delayed';
              return (
                <button
                  key={String(c._id)}
                  type="button"
                  disabled={!permissions.showEventsTab}
                  onClick={() => {
                    if (permissions.showEventsTab) onOpenEvents(String(c._id));
                  }}
                  className={`w-full text-left rounded-xl bg-white border border-[#BE123C]/20 px-3 py-2.5 flex items-center justify-between gap-2 transition-colors ${
                    permissions.showEventsTab ? 'hover:bg-[#FFF9FA] cursor-pointer' : 'cursor-default'
                  }`}
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="host-fs-meta font-semibold text-[#1C1917] truncate">
                      {c.title}
                    </p>
                    <p className="host-fs-meta text-[#57534E] flex flex-wrap items-center gap-x-2 gap-y-0.5">
                      {isDelayed && (
                        <span>
                          <span className="line-through text-[#78716C] mr-1.5">
                            {originalRange.startLabel}
                          </span>
                          <span className="font-semibold text-[#BE123C]">
                            {updatedRange.rangeLabel}
                          </span>
                        </span>
                      )}
                      {c.usingBackupVenue && activeVenue && (
                        <span className="font-semibold text-[#BE123C]">
                          Venue: {activeVenue}
                        </span>
                      )}
                    </p>
                  </div>
                  <ChevronRight className="w-4 h-4 text-[#BE123C] shrink-0" />
                </button>
              );
            })}
          </div>
        </section>
      )}

      {/* Priority 1: Dynamic Current / Next Event Card (Single Event Only) */}
      {permissions.showDashboardLiveCeremony && (
        priorityCeremony ? (
          (() => {
            const pill = getCeremonyStatusPill(priorityCeremony, nowMs, venueTz);
            const { delayMinutes } = getCeremonyEffectiveBounds(priorityCeremony);
            const origTime = formatCeremonyTimeRange(
              priorityCeremony.startTime,
              priorityCeremony.endTime,
              0,
              venueTz
            );
            const activeTime = formatCeremonyTimeRange(
              priorityCeremony.startTime,
              priorityCeremony.endTime,
              delayMinutes,
              venueTz
            );
            const activeVenue =
              priorityCeremony.usingBackupVenue && priorityCeremony.backupVenueName
                ? priorityCeremony.backupVenueName
                : priorityCeremony.venueName;
            const dressCode = String(priorityCeremony.dressCode || '').trim();

            return (
              <button
                type="button"
                disabled={!permissions.showEventsTab}
                onClick={() => {
                  if (permissions.showEventsTab) onOpenEvents(String(priorityCeremony._id));
                }}
                className={`w-full text-left weds-host-card rounded-2xl p-4 space-y-2.5 transition-colors ${
                  permissions.showEventsTab ? 'hover:border-[#DECBB3] cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0 space-y-0.5">
                    <div className="flex items-center gap-2 flex-wrap">
                      <HostStatusPill label={pill.label} tone={pill.tone} />
                      {priorityCeremony.usingBackupVenue && (
                        <HostStatusPill label="Venue Updated" tone="alert" />
                      )}
                    </div>
                    <h2 className="host-fs-page font-semibold text-[#1C1917] pt-1 break-words">
                      {priorityCeremony.title}
                    </h2>
                  </div>
                  {permissions.showEventsTab && (
                    <ChevronRight className="w-5 h-5 text-[#78716C] shrink-0 mt-1" />
                  )}
                </div>

                <div className="space-y-1.5 host-fs-meta text-[#57534E]">
                  <p className="flex items-center gap-2 min-w-0">
                    <Clock className="w-4 h-4 text-[#8C5A2B] shrink-0" />
                    <span className="min-w-0 break-words host-tabular">
                      {activeTime.dayLabel} ·{' '}
                      {delayMinutes > 0 && (
                        <span className="line-through text-[#78716C] mr-1.5">
                          {origTime.rangeLabel}
                        </span>
                      )}
                      <span className="font-medium text-[#1C1917]">{activeTime.rangeLabel}</span>
                    </span>
                  </p>

                  {activeVenue && (
                    <p className="flex items-center gap-2 min-w-0">
                      <MapPin className="w-4 h-4 text-[#8C5A2B] shrink-0" />
                      <span className="min-w-0 truncate text-[#1C1917]">{activeVenue}</span>
                    </p>
                  )}

                  {permissions.showEventsDressCodeWayfinding && dressCode && (
                    <p className="flex items-center gap-2 min-w-0">
                      <Sparkles className="w-4 h-4 text-[#8C5A2B] shrink-0" />
                      <span className="min-w-0 truncate">Attire: {dressCode}</span>
                    </p>
                  )}
                </div>

                {permissions.showEventsHeadcount && priorityCeremonyStats && (
                  <div className="pt-2 border-t border-[#EFECE5] flex items-center justify-between gap-2">
                    <span className="host-fs-meta font-semibold text-[#1C1917] host-tabular">
                      {priorityCeremonyStats.confirmedGuests} Confirmed ·{' '}
                      <span className="text-[#78716C] font-medium">
                        {priorityCeremonyStats.pendingGuests} Pending
                      </span>
                    </span>
                    {permissions.showEventsTab && (
                      <span className="host-fs-meta font-semibold text-[#8C5A2B] shrink-0">
                        View Schedule
                      </span>
                    )}
                  </div>
                )}
              </button>
            );
          })()
        ) : (
          <section className="weds-host-card rounded-2xl p-4 text-center">
            <p className="host-fs-body text-[#57534E]">
              Ceremony schedule will appear once added by your Wedding Planner.
            </p>
          </section>
        )
      )}

      {/* Priority 2: Clickable Live Bento KPI Cards (Permission-Gated) */}
      {anyKpiVisible && (
        <section className="grid grid-cols-2 md:grid-cols-4 gap-3">
          {permissions.showDashboardRsvpKpis && (
            <>
              <button
                type="button"
                disabled={!permissions.showGuestsTab}
                onClick={() => {
                  if (permissions.showGuestsTab) onOpenGuests('confirmed');
                }}
                className={`weds-host-card rounded-2xl p-3.5 text-left flex flex-col justify-between gap-2 transition-colors min-w-0 ${
                  permissions.showGuestsTab ? 'hover:border-[#DECBB3] cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="host-fs-meta font-semibold text-[#57534E] truncate">
                    {t('host_kpi_rsvps')}
                  </span>
                  <CheckCircle2 className="w-4 h-4 text-[#047857] shrink-0" />
                </div>
                <div>
                  <p className="host-fs-kpi font-semibold text-[#1C1917]">
                    {metrics.attendingGuestsCount}
                  </p>
                  <p className="host-fs-meta text-[#57534E] host-tabular mt-0.5 truncate">
                    {metrics.confirmedFamiliesCount} / {metrics.totalFamiliesCount} families ({rsvpReadPct}%)
                  </p>
                </div>
              </button>

              <button
                type="button"
                disabled={!permissions.showGuestsTab}
                onClick={() => {
                  if (permissions.showGuestsTab) onOpenGuests('pending');
                }}
                className={`weds-host-card rounded-2xl p-3.5 text-left flex flex-col justify-between gap-2 transition-colors min-w-0 ${
                  permissions.showGuestsTab ? 'hover:border-[#DECBB3] cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5">
                  <span className="host-fs-meta font-semibold text-[#57534E] truncate">
                    {t('host_kpi_pending_replies')}
                  </span>
                  <Users className="w-4 h-4 text-[#B45309] shrink-0" />
                </div>
                <div>
                  <p className="host-fs-kpi font-semibold text-[#1C1917]">
                    {metrics.pendingFamiliesCount}
                  </p>
                  <p className="host-fs-meta text-[#57534E] host-tabular mt-0.5 truncate">
                    {metrics.maybeFamiliesCount > 0 || metrics.declinedFamiliesCount > 0
                      ? [
                          metrics.maybeFamiliesCount > 0 ? `${metrics.maybeFamiliesCount} maybe` : '',
                          metrics.declinedFamiliesCount > 0
                            ? `${metrics.declinedFamiliesCount} declined`
                            : '',
                        ]
                          .filter(Boolean)
                          .join(' · ')
                      : metrics.pendingFamiliesCount > 0
                      ? 'Families to respond'
                      : 'All replies received'}
                  </p>
                </div>
              </button>
            </>
          )}

          {permissions.showDashboardRoomsKpi && (
            <button
              type="button"
              disabled={!permissions.showSojournRooms}
              onClick={() => {
                if (permissions.showSojournRooms) onOpenStayTravel('rooms');
              }}
              className={`weds-host-card rounded-2xl p-3.5 text-left flex flex-col justify-between gap-2 transition-colors min-w-0 ${
                permissions.showSojournRooms ? 'hover:border-[#DECBB3] cursor-pointer' : 'cursor-default'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="host-fs-meta font-semibold text-[#57534E] truncate">
                  {t('host_kpi_rooms_allotted')}
                </span>
                <BedDouble className="w-4 h-4 text-[#8C5A2B] shrink-0" />
              </div>
              <div>
                <p className="host-fs-kpi font-semibold text-[#1C1917]">
                  {metrics.allottedFamiliesCount}{' '}
                  <span className="host-fs-body font-medium text-[#78716C]">
                    / {metrics.stayNeededFamiliesCount}
                  </span>
                </p>
                <p className="host-fs-meta text-[#57534E] mt-0.5 truncate">
                  {metrics.stayNeededFamiliesCount > 0
                    ? 'Outstation stay families'
                    : 'No stay needed yet'}
                </p>
              </div>
            </button>
          )}

          {permissions.showDashboardArrivalsKpi && (
            <button
              type="button"
              disabled={!permissions.showSojournArrivals}
              onClick={() => {
                if (permissions.showSojournArrivals) onOpenStayTravel('arrivals');
              }}
              className={`weds-host-card rounded-2xl p-3.5 text-left flex flex-col justify-between gap-2 transition-colors min-w-0 ${
                permissions.showSojournArrivals ? 'hover:border-[#DECBB3] cursor-pointer' : 'cursor-default'
              }`}
            >
              <div className="flex items-center justify-between gap-1.5">
                <span className="host-fs-meta font-semibold text-[#57534E] truncate">
                  {t('host_kpi_guest_arrivals')}
                </span>
                <PlaneLanding className="w-4 h-4 text-[#047857] shrink-0" />
              </div>
              <div>
                <p className="host-fs-kpi font-semibold text-[#1C1917]">
                  {metrics.arrivedFamiliesCount}{' '}
                  <span className="host-fs-body font-medium text-[#78716C]">
                    / {metrics.arrivalTrackedFamiliesCount}
                  </span>
                </p>
                <p className="host-fs-meta text-[#57534E] host-tabular mt-0.5 truncate">
                  {metrics.arrivalTrackedFamiliesCount === 0
                    ? 'No outstation arrivals'
                    : metrics.pendingArrivalFamiliesCount > 0
                    ? `${metrics.pendingArrivalFamiliesCount} pending arrival`
                    : 'All tracked arrived'}
                </p>
              </div>
            </button>
          )}
        </section>
      )}

      {/* Support Guest Issues Summary Strip (when permitted & present) */}
      {permissions.showSupportTab && permissions.showSupportGuestIssues && issuesSummary && (
        <button
          type="button"
          onClick={onOpenSupport}
          className="w-full text-left weds-host-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3 hover:border-[#DECBB3] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <Headphones className="w-4 h-4 text-[#8C5A2B] shrink-0" />
            <div className="min-w-0">
              <p className="host-fs-body font-semibold text-[#1C1917] truncate">
                {t('host_section_guest_issues')}
              </p>
              <p className="host-fs-meta text-[#57534E] host-tabular truncate">
                {issuesSummary.openCount + issuesSummary.inProgressCount} active ·{' '}
                {issuesSummary.resolvedCount} resolved
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            {issuesSummary.urgentOpenCount > 0 && (
              <HostStatusPill label={`${issuesSummary.urgentOpenCount} Urgent`} tone="alert" />
            )}
            <ChevronRight className="w-4 h-4 text-[#78716C]" />
          </div>
        </button>
      )}

      {/* Priority 3: Recent Updates (Live Event Feed) */}
      {permissions.showDashboardRecentUpdates && (
        <section className="weds-host-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="host-fs-title font-semibold text-[#1C1917]">
              {t('host_section_recent_updates')}
            </h2>
            {liveFeed.length > 5 && (
              <button
                type="button"
                onClick={() => setShowAllUpdates((prev) => !prev)}
                className="min-h-[44px] px-3 rounded-lg host-fs-meta font-semibold text-[#8C5A2B] hover:bg-[#F5EFE6] cursor-pointer"
              >
                {showAllUpdates ? 'Show Less' : `View All (${liveFeed.length})`}
              </button>
            )}
          </div>

          {visibleFeed.length === 0 ? (
            <p className="host-fs-body text-[#78716C] py-2">
              No recent updates yet. Planner announcements and schedule changes will appear here live.
            </p>
          ) : (
            <div className="divide-y divide-[#EFECE5]">
              {visibleFeed.map((item, idx) => (
                <div
                  key={String(item?._id || `${item?.createdAt || idx}-${idx}`)}
                  className="py-2.5 first:pt-0 last:pb-0 flex items-start justify-between gap-3"
                >
                  <div className="min-w-0 space-y-0.5">
                    <p className="host-fs-body text-[#1C1917] break-words">
                      {item?.summary || 'Wedding update'}
                    </p>
                    <p className="host-fs-meta text-[#78716C]">
                      {formatHostFeedActor(item?.actorName, item?.actorRole)}
                    </p>
                  </div>
                  <span className="host-fs-meta text-[#78716C] host-tabular shrink-0">
                    {formatShortVenueTime(item?.createdAt, venueTz)}
                  </span>
                </div>
              ))}
            </div>
          )}
        </section>
      )}

      {/* Priority 4 (Bottom): Pre-Wedding Readiness Summary (Permission-Gated) */}
      {anyReadinessVisible && (
        <section className="weds-host-card rounded-2xl overflow-hidden">
          <div className="px-4 py-3 border-b border-[#EFECE5]">
            <h2 className="host-fs-title font-semibold text-[#1C1917]">
              {t('host_section_readiness')}
            </h2>
          </div>

          <div className="divide-y divide-[#EFECE5]">
            {permissions.showDashboardArrivalsKpi && (
              <button
                type="button"
                disabled={!permissions.showSojournArrivals}
                onClick={() => {
                  if (permissions.showSojournArrivals) onOpenStayTravel('arrivals');
                }}
                className={`w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                  permissions.showSojournArrivals ? 'hover:bg-[#FAF8F4] cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <PlaneLanding className="w-4 h-4 text-[#8C5A2B] shrink-0" />
                  <span className="host-fs-body font-medium text-[#1C1917] truncate">
                    Travel Details Received
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="host-fs-meta font-semibold text-[#1C1917] host-tabular">
                    {metrics.travelDetailsReceivedCount} / {metrics.arrivalTrackedFamiliesCount}
                  </span>
                  {permissions.showSojournArrivals && (
                    <ChevronRight className="w-4 h-4 text-[#78716C]" />
                  )}
                </div>
              </button>
            )}

            {permissions.showDashboardRsvpKpis && (
              <button
                type="button"
                disabled={!permissions.showGuestsTab}
                onClick={() => {
                  if (permissions.showGuestsTab) onOpenGuests('all');
                }}
                className={`w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                  permissions.showGuestsTab ? 'hover:bg-[#FAF8F4] cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <FileCheck2 className="w-4 h-4 text-[#8C5A2B] shrink-0" />
                  <span className="host-fs-body font-medium text-[#1C1917] truncate">
                    Guest IDs Collected
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="host-fs-meta font-semibold text-[#1C1917] host-tabular">
                    {metrics.guestIdsCollectedCount} / {metrics.nonDeclinedMembersCount}
                  </span>
                  {permissions.showGuestsTab && (
                    <ChevronRight className="w-4 h-4 text-[#78716C]" />
                  )}
                </div>
              </button>
            )}

            {permissions.showDashboardRoomsKpi && (
              <button
                type="button"
                disabled={!permissions.showSojournRooms}
                onClick={() => {
                  if (permissions.showSojournRooms) onOpenStayTravel('rooms');
                }}
                className={`w-full min-h-[52px] px-4 py-3 flex items-center justify-between gap-3 text-left transition-colors ${
                  permissions.showSojournRooms ? 'hover:bg-[#FAF8F4] cursor-pointer' : 'cursor-default'
                }`}
              >
                <div className="flex items-center gap-2.5 min-w-0">
                  <BedDouble className="w-4 h-4 text-[#8C5A2B] shrink-0" />
                  <span className="host-fs-body font-medium text-[#1C1917] truncate">
                    Hotel Check-Ins Done
                  </span>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <span className="host-fs-meta font-semibold text-[#1C1917] host-tabular">
                    {metrics.checkedInRoomsCount} / {metrics.totalAssignedRoomsCount}
                  </span>
                  {permissions.showSojournRooms && (
                    <ChevronRight className="w-4 h-4 text-[#78716C]" />
                  )}
                </div>
              </button>
            )}
          </div>
        </section>
      )}

      {/* Our Story & Family Tree Entry (when enabled or editable) */}
      {canShowStory && onOpenStory && (
        <button
          type="button"
          onClick={onOpenStory}
          className="w-full min-h-[52px] text-left weds-host-card rounded-2xl px-4 py-3 flex items-center justify-between gap-3 hover:border-[#DECBB3] transition-colors cursor-pointer"
        >
          <div className="flex items-center gap-2.5 min-w-0">
            <HeartHandshake className="w-4 h-4 text-[#8C5A2B] shrink-0" />
            <div className="min-w-0">
              <p className="host-fs-body font-semibold text-[#1C1917] truncate">
                {t('label_our_story_family')}
              </p>
              <p className="host-fs-meta text-[#57534E] truncate">
                {wedding?.coupleStory?.headline || t('msg_story_teaser_fallback')}
              </p>
            </div>
          </div>
          <ChevronRight className="w-4 h-4 text-[#8C5A2B] shrink-0" />
        </button>
      )}
    </div>
  );
});

/* ============================================================================
 * TAB 2: GUESTS (Clean Searchable Directory — Zero Catering Card)
 * ========================================================================== */
interface HostGuestsTabProps {
  households: any[];
  ceremonies: any[];
  roomsByHouseholdId: Map<string, any[]>;
  arrivalByHouseholdId: Map<string, HouseholdArrivalRecord>;
  metrics: HostMetrics;
  permissions: HostPermissionsView;
  hidePendingGuestNames?: boolean;
  venueTz: string;
  search: string;
  onSearchChange: (next: string) => void;
  statusFilter: HostGuestStatusFilter;
  onStatusFilterChange: (next: HostGuestStatusFilter) => void;
  eventFilter: string;
  onEventFilterChange: (next: string) => void;
}

export const HostGuestsTab = React.memo(function HostGuestsTab({
  households,
  ceremonies,
  roomsByHouseholdId,
  arrivalByHouseholdId,
  metrics,
  permissions,
  hidePendingGuestNames = false,
  venueTz,
  search,
  onSearchChange,
  statusFilter,
  onStatusFilterChange,
  eventFilter,
  onEventFilterChange,
}: HostGuestsTabProps) {
  const { t } = useWeddingLocale();
  const [expandedId, setExpandedId] = useState<string | null>(null);

  const selectedCeremony = useMemo(
    () =>
      eventFilter !== 'all' && eventFilter !== 'all_invited'
        ? ceremonies.find((c) => String(c._id) === eventFilter) || null
        : null,
    [ceremonies, eventFilter]
  );

  const statusOptions = useMemo<HostFilterOption[]>(
    () => [
      { value: 'all', label: 'All Families', meta: `${metrics.totalFamiliesCount} total` },
      { value: 'confirmed', label: 'Confirmed', meta: `${metrics.confirmedFamiliesCount} families` },
      {
        value: 'pending',
        label: 'Pending',
        meta:
          metrics.maybeFamiliesCount > 0
            ? `${metrics.pendingFamiliesCount} (incl. ${metrics.maybeFamiliesCount} maybe)`
            : `${metrics.pendingFamiliesCount} families`,
      },
      { value: 'declined', label: 'Declined', meta: `${metrics.declinedFamiliesCount} families` },
    ],
    [metrics]
  );

  const eventOptions = useMemo<HostFilterOption[]>(() => {
    const opts: HostFilterOption[] = [
      { value: 'all', label: 'All Ceremonies' },
      { value: 'all_invited', label: 'Invited to All Events' },
    ];
    ceremonies.forEach((c, idx) => {
      const stats = permissions.showEventsHeadcount ? getCeremonyGuestStats(c, households) : null;
      opts.push({
        value: String(c._id),
        label: c.title,
        ...(stats
          ? { meta: `${stats.confirmedGuests} confirmed · ${stats.pendingGuests} pending` }
          : {}),
        dividerAbove: idx === 0,
      });
    });
    return opts;
  }, [ceremonies, households, permissions.showEventsHeadcount]);

  const filteredHouseholds = useMemo(() => {
    const q = search.trim().toLowerCase();
    return households.filter((hh) => {
      if (statusFilter !== 'all' && getHouseholdRsvpBucket(hh) !== statusFilter) {
        return false;
      }
      if (eventFilter === 'all_invited') {
        if (!isHouseholdInvitedToAllEvents(hh, ceremonies)) return false;
      } else if (selectedCeremony) {
        if (!isHouseholdInvitedToCeremony(hh, selectedCeremony)) return false;
      }
      if (!q) return true;
      const isMaskedPending = Boolean(
        hidePendingGuestNames && String(hh?.rsvpStatus || 'pending').toLowerCase() === 'pending'
      );
      if (String(hh.householdName || '').toLowerCase().includes(q)) return true;
      if (!isMaskedPending && String(hh.primaryPhoneE164 || '').toLowerCase().includes(q)) {
        return true;
      }
      if (String(hh.city || '').toLowerCase().includes(q)) return true;
      if (
        permissions.showGuestTierAndTags &&
        Array.isArray(hh.customTags) &&
        hh.customTags.some((tag: string) => String(tag).toLowerCase().includes(q))
      ) {
        return true;
      }
      for (const m of hh.members || []) {
        if (!isMaskedPending && String(m?.fullName || '').toLowerCase().includes(q)) return true;
        for (const leg of m?.travelLegs || []) {
          if (String(leg?.originCity || '').toLowerCase().includes(q)) return true;
        }
      }
      return false;
    });
  }, [
    households,
    statusFilter,
    eventFilter,
    selectedCeremony,
    ceremonies,
    search,
    hidePendingGuestNames,
    permissions.showGuestTierAndTags,
  ]);

  const statusSelectedLabel =
    statusFilter === 'all'
      ? `All (${metrics.totalFamiliesCount})`
      : statusFilter === 'confirmed'
      ? `Confirmed (${metrics.confirmedFamiliesCount})`
      : statusFilter === 'pending'
      ? `Pending (${metrics.pendingFamiliesCount})`
      : `Declined (${metrics.declinedFamiliesCount})`;

  const eventSelectedLabel =
    eventFilter === 'all'
      ? 'All Ceremonies'
      : eventFilter === 'all_invited'
      ? 'All Events'
      : selectedCeremony?.title || 'All Ceremonies';

  const hasActiveFilter =
    search.trim().length > 0 || statusFilter !== 'all' || eventFilter !== 'all';

  return (
    <div className="space-y-4">
      <div>
        <h1 className="host-fs-page font-semibold text-[#1C1917]">{t('host_nav_guests')}</h1>
        <p className="host-fs-meta text-[#57534E] mt-0.5 host-tabular">
          {metrics.totalFamiliesCount} families · {metrics.attendingGuestsCount} attending guests
        </p>
      </div>

      {/* Unified Option A Toolbar */}
      <div className="weds-host-card rounded-2xl p-2.5 space-y-2 md:space-y-0 md:flex md:items-center md:gap-2">
        <div className="flex-1 min-w-0">
          <HostSearchInput
            value={search}
            onChange={onSearchChange}
            placeholder="Search family name, guest, phone, or city"
          />
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <HostFilterDropdown
            prefixLabel="Status"
            selectedValue={statusFilter}
            selectedLabel={statusSelectedLabel}
            options={statusOptions}
            onSelect={(v) => onStatusFilterChange(v as HostGuestStatusFilter)}
            align="left"
          />
          <HostFilterDropdown
            prefixLabel="Event"
            selectedValue={eventFilter}
            selectedLabel={eventSelectedLabel}
            options={eventOptions}
            onSelect={onEventFilterChange}
            align="right"
          />
        </div>
      </div>

      {hasActiveFilter && (
        <div className="flex items-center justify-between gap-2 px-1">
          <p className="host-fs-meta text-[#57534E] host-tabular">
            Showing {filteredHouseholds.length} of {households.length} families
          </p>
          <button
            type="button"
            onClick={() => {
              onSearchChange('');
              onStatusFilterChange('all');
              onEventFilterChange('all');
            }}
            className="min-h-[44px] px-3 rounded-lg host-fs-meta font-semibold text-[#8C5A2B] hover:bg-[#F5EFE6] cursor-pointer"
          >
            Reset
          </button>
        </div>
      )}

      {/* Accordion List */}
      {filteredHouseholds.length === 0 ? (
        <div className="weds-host-card rounded-2xl p-6 text-center space-y-2">
          <p className="host-fs-body font-medium text-[#1C1917]">No matching families found</p>
          <p className="host-fs-meta text-[#78716C]">
            Try clearing your search or choosing another status or ceremony filter.
          </p>
        </div>
      ) : (
        <div className="space-y-2.5">
          {filteredHouseholds.map((hh) => {
            const hhId = String(hh._id);
            const expanded = expandedId === hhId;
            const members: any[] = Array.isArray(hh.members) ? hh.members : [];
            const guestCount = members.length || 1;
            const statusPill = getHouseholdStatusPill(hh);
            const isMaskedPending = Boolean(
              hidePendingGuestNames && String(hh?.rsvpStatus || 'pending').toLowerCase() === 'pending'
            );
            const isVip =
              permissions.showGuestTierAndTags && (hh.vipTier === 'vip' || hh.vipTier === 'vvip');
            const customTags: string[] =
              permissions.showGuestTierAndTags && Array.isArray(hh.customTags)
                ? hh.customTags.map((x: any) => String(x || '').trim()).filter(Boolean)
                : [];
            const assignedRooms = roomsByHouseholdId.get(hhId) || [];
            const arrivalRec = arrivalByHouseholdId.get(hhId);
            const invitedCeremonies = ceremonies.filter((c) => isHouseholdInvitedToCeremony(hh, c));
            const logisticsLine = permissions.showGuestArrivalRoomBadges
              ? buildHostLogisticsSnapshot(hh, assignedRooms, arrivalRec, venueTz)
              : '';
            const specialCareLines = permissions.showGuestArrivalRoomBadges
              ? buildHostSpecialCareLines(hh, assignedRooms)
              : [];
            const hasPhone =
              permissions.allowHostCallPrimaryContact &&
              !isMaskedPending &&
              cleanDigits(hh.primaryPhoneE164).length > 0;

            return (
              <HostAccordionCard
                key={hhId}
                expanded={expanded}
                onToggle={() => setExpandedId((prev) => (prev === hhId ? null : hhId))}
                header={
                  <div className="space-y-1">
                    <div className="flex items-center justify-between gap-2">
                      <p className="host-fs-title font-semibold text-[#1C1917] truncate min-w-0">
                        {isMaskedPending ? 'Invited Family' : hh.householdName}
                      </p>
                      <HostStatusPill label={statusPill.label} tone={statusPill.tone} />
                    </div>
                    <div className="flex items-center flex-wrap gap-x-2 gap-y-1 host-fs-meta text-[#57534E]">
                      <span className="host-tabular">
                        {guestCount} {guestCount === 1 ? 'Guest' : 'Guests'}
                      </span>
                      <span className="text-[#D6CFC2]" aria-hidden="true">
                        |
                      </span>
                      <span>{formatSideLabel(hh.side)}</span>
                      <span className="text-[#D6CFC2]" aria-hidden="true">
                        |
                      </span>
                      <span>{formatOriginLabel(hh.guestOrigin)}</span>
                      {isVip && (
                        <HostStatusPill
                          label={hh.vipTier === 'vvip' ? 'VVIP' : 'VIP'}
                          tone="bronze"
                        />
                      )}
                      {customTags.slice(0, 2).map((tag) => (
                        <HostStatusPill key={`${hhId}-tag-${tag}`} label={tag} tone="neutral" />
                      ))}
                    </div>
                  </div>
                }
              >
                {/* Members List */}
                <div className="space-y-2">
                  <p className="host-fs-meta font-semibold text-[#57534E]">Members</p>
                  <div className="space-y-1.5">
                    {members.map((m, idx) => {
                      const memberCeremonies = selectedCeremony
                        ? [selectedCeremony]
                        : invitedCeremonies;
                      let mStatus: 'attending' | 'maybe' | 'declined' | 'pending' = 'pending';
                      if (memberCeremonies.length > 0) {
                        const statuses = memberCeremonies.map((c) =>
                          getMemberCeremonyStatus(m, hh, String(c._id))
                        );
                        if (statuses.includes('attending')) mStatus = 'attending';
                        else if (statuses.includes('maybe')) mStatus = 'maybe';
                        else if (statuses.every((s) => s === 'declined')) mStatus = 'declined';
                      } else {
                        mStatus =
                          hh.rsvpStatus === 'confirmed'
                            ? 'attending'
                            : hh.rsvpStatus === 'declined'
                            ? 'declined'
                            : hh.rsvpStatus === 'maybe'
                            ? 'maybe'
                            : 'pending';
                      }

                      const mPill: { label: string; tone: HostPillTone } =
                        mStatus === 'attending'
                          ? { label: 'Attending', tone: 'positive' }
                          : mStatus === 'maybe'
                          ? { label: 'Maybe', tone: 'waiting' }
                          : mStatus === 'declined'
                          ? { label: 'Declined', tone: 'alert' }
                          : { label: 'Pending', tone: 'neutral' };

                      const dietaryTags =
                        permissions.showGuestDietary && Array.isArray(m?.dietaryTags)
                          ? m.dietaryTags.filter((tagVal: any) => String(tagVal || '').trim())
                          : [];

                      return (
                        <div
                          key={String(m?._id || `${hhId}-m-${idx}`)}
                          className="rounded-xl bg-white border border-[#EFECE5] px-3 py-2 flex items-center justify-between gap-2 flex-wrap"
                        >
                          <div className="min-w-0 flex-1 space-y-0.5">
                            <p className="host-fs-body font-medium text-[#1C1917] break-words">
                              {isMaskedPending ? `Invited Guest ${idx + 1}` : m?.fullName || 'Guest'}
                            </p>
                            {dietaryTags.length > 0 && (
                              <p className="host-fs-meta text-[#78716C] break-words">
                                {dietaryTags.join(' · ')}
                              </p>
                            )}
                          </div>
                          <HostStatusPill label={mPill.label} tone={mPill.tone} />
                        </div>
                      );
                    })}
                  </div>
                </div>

                {/* Ceremony Attendance */}
                {invitedCeremonies.length > 0 && (
                  <div className="space-y-1.5">
                    <p className="host-fs-meta font-semibold text-[#57534E]">
                      Ceremony Attendance
                    </p>
                    <div className="flex flex-wrap gap-1.5">
                      {invitedCeremonies.map((c) => {
                        const cid = String(c._id);
                        const invitedMembers = members.filter((m) =>
                          Array.isArray(m?.invitedCeremonyIds) && m.invitedCeremonyIds.length > 0
                            ? m.invitedCeremonyIds.map(String).includes(cid) ||
                              (m.ceremonyRsvps || []).some((r: any) => String(r.ceremonyId) === cid)
                            : true
                        );
                        const statuses = invitedMembers.map((m) =>
                          getMemberCeremonyStatus(m, hh, cid)
                        );
                        const goingCount = statuses.filter((s) => s === 'attending').length;
                        const allDeclined =
                          statuses.length > 0 && statuses.every((s) => s === 'declined');
                        const hasMaybe = statuses.includes('maybe');
                        const tone: HostPillTone =
                          goingCount > 0
                            ? 'positive'
                            : allDeclined
                            ? 'alert'
                            : hasMaybe
                            ? 'waiting'
                            : 'neutral';
                        const suffix =
                          goingCount > 0
                            ? `${goingCount}/${invitedMembers.length}`
                            : allDeclined
                            ? 'Declined'
                            : hasMaybe
                            ? 'Maybe'
                            : 'Pending';

                        return (
                          <HostStatusPill
                            key={cid}
                            label={`${c.title}: ${suffix}`}
                            tone={tone}
                          />
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* 1-Line Read-Only Logistics Snapshot */}
                {logisticsLine && (
                  <p className="host-fs-meta text-[#57534E] rounded-xl bg-[#F4F1EA] border border-[#ECE7DD] px-3 py-2 break-words">
                    {logisticsLine}
                  </p>
                )}

                {/* Special Notes / Care (Only if populated in DB) */}
                {specialCareLines.length > 0 && (
                  <p className="host-fs-meta text-[#8C5A2B] font-medium break-words">
                    Care Notes: {specialCareLines.join(' · ')}
                  </p>
                )}

                {/* Calm Primary Contact Action inside Expanded Panel Only */}
                {hasPhone && (
                  <div className="pt-0.5">
                    <a
                      href={`tel:${hh.primaryPhoneE164}`}
                      className="inline-flex min-h-[44px] px-4 rounded-xl bg-[#F5EFE6] border border-[#DECBB3] text-[#8C5A2B] host-fs-meta font-semibold items-center gap-2 hover:bg-[#EFE4D3] transition-colors"
                    >
                      <Phone className="w-4 h-4 shrink-0" />
                      <span>Call Primary Contact</span>
                    </a>
                  </div>
                )}
              </HostAccordionCard>
            );
          })}
        </div>
      )}
    </div>
  );
});

/* ============================================================================
 * TAB 3: SUPPORT (Full Page — Configured Desk Heads Only)
 * ========================================================================== */
function getSupportDeskIcon(category: string) {
  if (category === 'hotel') return Building2;
  if (category === 'transport') return Car;
  if (category === 'medical') return HeartPulse;
  return Headphones;
}

function getSupportRoleTag(category: string): string {
  if (category === 'planner') return 'Planning Desk';
  if (category === 'hotel') return 'Hotel Front Desk';
  if (category === 'transport') return 'Transport Desk';
  if (category === 'medical') return 'Medical & Mobility';
  return 'Hospitality Desk';
}

export const HostSupportTab = React.memo(function HostSupportTab({
  wedding,
  permissions,
  issuesSummary,
  onOpenLogIssue,
}: {
  wedding: any;
  permissions: HostPermissionsView;
  issuesSummary?: {
    openCount: number;
    inProgressCount: number;
    urgentOpenCount: number;
    resolvedCount: number;
    items?: any[];
  } | null;
  onOpenLogIssue?: () => void;
}) {
  const { t } = useWeddingLocale();
  const entries = useMemo(() => {
    const coupleTitle = [wedding?.coupleNames?.partner1, wedding?.coupleNames?.partner2]
      .filter(Boolean)
      .join(' & ');
    return buildHospitalityEntries(wedding, coupleTitle ? `${coupleTitle} (Host)` : 'Host');
  }, [wedding]);

  const issueItems = Array.isArray(issuesSummary?.items) ? issuesSummary!.items : [];

  return (
    <div className="space-y-4">
      <div className="flex items-start justify-between gap-3 flex-wrap">
        <div>
          <h1 className="host-fs-page font-semibold text-[#1C1917]">{t('host_nav_support')}</h1>
          <p className="host-fs-meta text-[#57534E] mt-0.5">
            Direct contacts for your planning & hospitality desks
          </p>
        </div>

        {permissions.allowHostLogIssue && onOpenLogIssue && (
          <button
            type="button"
            onClick={onOpenLogIssue}
            className="min-h-[44px] px-4 rounded-full bg-[#8C5A2B] text-white host-fs-meta font-semibold inline-flex items-center gap-2 hover:bg-[#7A4D23] transition-colors cursor-pointer shrink-0"
          >
            <MessageSquarePlus className="w-4 h-4 shrink-0" />
            <span>{t('host_cta_log_concern')}</span>
          </button>
        )}
      </div>

      {entries.length === 0 ? (
        <div className="weds-host-card rounded-2xl p-6 text-center space-y-1.5">
          <p className="host-fs-body font-medium text-[#1C1917]">No support desks configured yet</p>
          <p className="host-fs-meta text-[#78716C]">
            Desk head contacts will appear here once added by your Wedding Planner.
          </p>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
          {entries.map((entry) => {
            const Icon = getSupportDeskIcon(entry.category);
            return (
              <section
                key={entry.id}
                className="weds-host-card rounded-2xl p-4 flex flex-col justify-between gap-3.5"
              >
                <div className="flex items-start gap-3">
                  <span className="w-10 h-10 rounded-xl bg-[#F5EFE6] border border-[#DECBB3] text-[#8C5A2B] inline-flex items-center justify-center shrink-0">
                    <Icon className="w-5 h-5" />
                  </span>
                  <div className="min-w-0 flex-1 space-y-1">
                    <div className="flex items-center justify-between gap-2 flex-wrap">
                      <h2 className="host-fs-title font-semibold text-[#1C1917] break-words">
                        {entry.label}
                      </h2>
                      <HostStatusPill label={getSupportRoleTag(entry.category)} tone="bronze" />
                    </div>
                    <p className="host-fs-meta text-[#57534E] break-words">{entry.subtitle}</p>
                    <p className="host-fs-meta text-[#78716C] host-tabular">{entry.phoneE164}</p>
                  </div>
                </div>

                <div className="grid grid-cols-2 gap-2">
                  <a
                    href={entry.telHref}
                    className="min-h-[44px] px-3 rounded-xl bg-[#F5EFE6] border border-[#DECBB3] text-[#8C5A2B] host-fs-meta font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#EFE4D3] transition-colors"
                  >
                    <Phone className="w-4 h-4 shrink-0" />
                    <span>Call</span>
                  </a>
                  <a
                    href={entry.whatsappHref}
                    target="_blank"
                    rel="noopener noreferrer"
                    className="min-h-[44px] px-3 rounded-xl bg-white border border-[#E7E2D8] text-[#1C1917] host-fs-meta font-semibold inline-flex items-center justify-center gap-1.5 hover:bg-[#F7F5F0] transition-colors"
                  >
                    <MessageCircle className="w-4 h-4 shrink-0 text-[#047857]" />
                    <span>WhatsApp</span>
                  </a>
                </div>
              </section>
            );
          })}
        </div>
      )}

      {/* Live Support Guest Issues Feed (Permission-Gated) */}
      {permissions.showSupportGuestIssues && (
        <section className="weds-host-card rounded-2xl p-4 space-y-3">
          <div className="flex items-center justify-between gap-2 flex-wrap">
            <h2 className="host-fs-title font-semibold text-[#1C1917]">
              {t('host_section_guest_issues')}
            </h2>
            {issuesSummary && (
              <div className="flex items-center gap-1.5 flex-wrap">
                {issuesSummary.urgentOpenCount > 0 && (
                  <HostStatusPill
                    label={`${issuesSummary.urgentOpenCount} Urgent`}
                    tone="alert"
                  />
                )}
                <HostStatusPill
                  label={`${issuesSummary.openCount + issuesSummary.inProgressCount} Open`}
                  tone={issuesSummary.openCount + issuesSummary.inProgressCount > 0 ? 'waiting' : 'neutral'}
                />
                <HostStatusPill
                  label={`${issuesSummary.resolvedCount} Resolved`}
                  tone="positive"
                />
              </div>
            )}
          </div>

          {issueItems.length === 0 ? (
            <p className="host-fs-body text-[#78716C] py-1">
              No active guest or hospitality issues logged yet.
            </p>
          ) : (
            <div className="divide-y divide-[#EFECE5]">
              {issueItems.slice(0, 25).map((issue: any) => {
                const statusPill = formatIssueStatusPill(issue.status, issue.priority);
                return (
                  <div
                    key={String(issue._id)}
                    className="py-2.5 first:pt-0 last:pb-0 space-y-1"
                  >
                    <div className="flex items-start justify-between gap-2 flex-wrap">
                      <p className="host-fs-body font-medium text-[#1C1917] break-words min-w-0 flex-1">
                        {issue.title}
                      </p>
                      <HostStatusPill label={statusPill.label} tone={statusPill.tone} />
                    </div>
                    <p className="host-fs-meta text-[#78716C] flex items-center flex-wrap gap-x-2">
                      <span>{formatIssueCategoryLabel(issue.category)}</span>
                      {issue.loggedByName && (
                        <span>· {issue.loggedByName}</span>
                      )}
                      {issue.createdAt && (
                        <span className="host-tabular">· {formatShortVenueTime(issue.createdAt, wedding?.venueTimezone || 'Asia/Kolkata')}</span>
                      )}
                    </p>
                    {issue.notes && (
                      <p className="host-fs-meta text-[#57534E] break-words">{issue.notes}</p>
                    )}
                    {issue.resolvedNote && (
                      <p className="host-fs-meta text-[#047857] font-medium break-words">
                        Resolution: {issue.resolvedNote}
                      </p>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </section>
      )}
    </div>
  );
});

/* ============================================================================
 * TAB 4: STAY & TRAVEL (Arrivals & Pickups | Rooms & Stays)
 * ========================================================================== */
interface HostStayTravelTabProps {
  subTab: 'arrivals' | 'rooms';
  onSubTabChange: (next: 'arrivals' | 'rooms') => void;
  arrivalRecords: HouseholdArrivalRecord[];
  hasAnyDepartureLegs: boolean;
  stayRecords: HouseholdStayRecord[];
  uniqueHotels: string[];
  permissions: HostPermissionsView;
  hidePendingGuestNames?: boolean;
  venueTz: string;
}

export const HostStayTravelTab = React.memo(function HostStayTravelTab({
  subTab,
  onSubTabChange,
  arrivalRecords,
  hasAnyDepartureLegs,
  stayRecords,
  uniqueHotels,
  permissions,
  hidePendingGuestNames = false,
  venueTz,
}: HostStayTravelTabProps) {
  const { t } = useWeddingLocale();
  const effectiveSubTab: 'arrivals' | 'rooms' =
    permissions.showSojournArrivals && permissions.showSojournRooms
      ? subTab
      : permissions.showSojournArrivals
      ? 'arrivals'
      : 'rooms';
  const showSubTabToggle = permissions.showSojournArrivals && permissions.showSojournRooms;
  const [expandedArrivalId, setExpandedArrivalId] = useState<string | null>(null);
  const [arrivalSearch, setArrivalSearch] = useState('');
  const [arrivalDirection, setArrivalDirection] = useState<'arrival' | 'departure'>('arrival');
  const [arrivalFilter, setArrivalFilter] = useState<HostArrivalFilter>('all');

  const [expandedRoomId, setExpandedRoomId] = useState<string | null>(null);
  const [roomSearch, setRoomSearch] = useState('');
  const [roomFilter, setRoomFilter] = useState<HostStayFilter>('all');
  const [hotelFilter, setHotelFilter] = useState<string>('all');

  const effectiveDirection = hasAnyDepartureLegs ? arrivalDirection : 'arrival';
  const effectiveHotelFilter = uniqueHotels.length > 1 ? hotelFilter : 'all';

  const arrivalStatusOptions = useMemo<HostFilterOption[]>(() => {
    const arrivedCount = arrivalRecords.filter(
      (r) => r.state === 'arrived' || r.state === 'picked_up'
    ).length;
    const driverCount = arrivalRecords.filter((r) => r.state === 'driver_assigned').length;
    const awaitingCount = arrivalRecords.filter((r) => r.state === 'awaiting_driver').length;
    const pendingCount = arrivalRecords.filter((r) => r.state === 'details_pending').length;
    return [
      { value: 'all', label: 'All', meta: `${arrivalRecords.length} families` },
      { value: 'arrived_or_picked_up', label: 'Arrived / Picked Up', meta: `${arrivedCount} families` },
      { value: 'driver_assigned', label: 'Driver Assigned', meta: `${driverCount} families` },
      { value: 'awaiting_driver', label: 'Awaiting Driver', meta: `${awaitingCount} families` },
      { value: 'details_pending', label: 'Details Pending', meta: `${pendingCount} families` },
    ];
  }, [arrivalRecords]);

  const filteredArrivals = useMemo(() => {
    const q = arrivalSearch.trim().toLowerCase();
    return arrivalRecords.filter((r) => {
      if (effectiveDirection === 'departure' && r.departureLegs.length === 0) {
        return false;
      }
      if (arrivalFilter === 'arrived_or_picked_up') {
        if (r.state !== 'arrived' && r.state !== 'picked_up') return false;
      } else if (arrivalFilter !== 'all' && r.state !== arrivalFilter) {
        return false;
      }
      if (!q) return true;
      if (String(r.household?.householdName || '').toLowerCase().includes(q)) return true;
      const allLegs =
        effectiveDirection === 'departure' ? r.departureLegs : r.arrivalLegs;
      for (const leg of allLegs) {
        if (String(leg.memberName || '').toLowerCase().includes(q)) return true;
        if (String(leg.carrierCode || '').toLowerCase().includes(q)) return true;
        if (String(leg.originCity || '').toLowerCase().includes(q)) return true;
        if (String(leg.terminalOrStation || '').toLowerCase().includes(q)) return true;
      }
      for (const m of r.household?.members || []) {
        if (String(m?.fullName || '').toLowerCase().includes(q)) return true;
      }
      for (const b of r.matchedBatches) {
        if (String(b?.driverName || '').toLowerCase().includes(q)) return true;
        if (String(b?.vehicleLabel || '').toLowerCase().includes(q)) return true;
      }
      return false;
    });
  }, [arrivalRecords, effectiveDirection, arrivalFilter, arrivalSearch]);

  const roomStatusOptions = useMemo<HostFilterOption[]>(() => {
    const allotted = stayRecords.filter((r) => r.assignedRooms.length > 0).length;
    const pending = stayRecords.filter(
      (r) => r.assignedRooms.length === 0 && r.isStayNeeded
    ).length;
    const checkedIn = stayRecords.filter((r) => r.anyCheckedIn).length;
    const ownStay = stayRecords.filter((r) => r.isOwnStay).length;
    return [
      { value: 'all', label: 'All', meta: `${stayRecords.length} families` },
      { value: 'room_allotted', label: 'Room Allotted', meta: `${allotted} families` },
      { value: 'pending_allotment', label: 'Pending Allotment', meta: `${pending} families` },
      { value: 'checked_in', label: 'Checked In', meta: `${checkedIn} families` },
      { value: 'own_stay', label: 'Own Stay', meta: `${ownStay} families` },
    ];
  }, [stayRecords]);

  const hotelOptions = useMemo<HostFilterOption[]>(() => {
    return [
      { value: 'all', label: 'All Hotels' },
      ...uniqueHotels.map((h) => ({ value: h, label: h })),
    ];
  }, [uniqueHotels]);

  const filteredStays = useMemo(() => {
    const q = roomSearch.trim().toLowerCase();
    return stayRecords.filter((r) => {
      if (roomFilter === 'room_allotted' && r.assignedRooms.length === 0) return false;
      if (
        roomFilter === 'pending_allotment' &&
        (r.assignedRooms.length > 0 || !r.isStayNeeded)
      ) {
        return false;
      }
      if (roomFilter === 'checked_in' && !r.anyCheckedIn) return false;
      if (roomFilter === 'own_stay' && !r.isOwnStay) return false;

      if (effectiveHotelFilter !== 'all' && !r.hotels.includes(effectiveHotelFilter)) {
        return false;
      }

      if (!q) return true;
      if (String(r.household?.householdName || '').toLowerCase().includes(q)) return true;
      for (const room of r.assignedRooms) {
        if (String(room?.roomNumber || '').toLowerCase().includes(q)) return true;
        if (String(room?.hotelName || '').toLowerCase().includes(q)) return true;
        if (String(room?.wing || '').toLowerCase().includes(q)) return true;
      }
      return false;
    });
  }, [stayRecords, roomFilter, effectiveHotelFilter, roomSearch]);

  const arrivalStatusLabel =
    arrivalStatusOptions.find((o) => o.value === arrivalFilter)?.label || 'All';
  const roomStatusLabel =
    roomStatusOptions.find((o) => o.value === roomFilter)?.label || 'All';

  return (
    <div className="space-y-4">
      <div>
        <h1 className="host-fs-page font-semibold text-[#1C1917]">{t('host_nav_stay_travel')}</h1>
        <p className="host-fs-meta text-[#57534E] mt-0.5">
          Outstation arrivals, driver pickups, and hotel room allotments
        </p>
      </div>

      {showSubTabToggle && (
        <HostSegmentedControl
          value={effectiveSubTab}
          onChange={onSubTabChange}
          options={[
            { value: 'arrivals', label: `Arrivals & Pickups (${arrivalRecords.length})` },
            { value: 'rooms', label: `Rooms & Stays (${stayRecords.length})` },
          ]}
        />
      )}

      {effectiveSubTab === 'arrivals' ? (
        <div className="space-y-3">
          {/* Option A Toolbar */}
          <div className="weds-host-card rounded-2xl p-2.5 space-y-2 md:space-y-0 md:flex md:items-center md:gap-2">
            <div className="flex-1 min-w-0">
              <HostSearchInput
                value={arrivalSearch}
                onChange={setArrivalSearch}
                placeholder="Search family, guest, flight/train #, driver"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              {hasAnyDepartureLegs && (
                <HostFilterDropdown
                  prefixLabel="Trip"
                  selectedValue={effectiveDirection}
                  selectedLabel={effectiveDirection === 'departure' ? 'Departures' : 'Arrivals'}
                  options={[
                    { value: 'arrival', label: 'Arrivals' },
                    { value: 'departure', label: 'Departures' },
                  ]}
                  onSelect={(v) =>
                    setArrivalDirection(v === 'departure' ? 'departure' : 'arrival')
                  }
                  align="left"
                />
              )}
              <HostFilterDropdown
                prefixLabel="Status"
                selectedValue={arrivalFilter}
                selectedLabel={arrivalStatusLabel}
                options={arrivalStatusOptions}
                onSelect={(v) => setArrivalFilter(v as HostArrivalFilter)}
                align={hasAnyDepartureLegs ? 'right' : 'left'}
              />
            </div>
          </div>

          {(arrivalSearch.trim() ||
            arrivalFilter !== 'all' ||
            effectiveDirection === 'departure') && (
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="host-fs-meta text-[#57534E] host-tabular">
                Showing {filteredArrivals.length} of {arrivalRecords.length} families
              </p>
              <button
                type="button"
                onClick={() => {
                  setArrivalSearch('');
                  setArrivalDirection('arrival');
                  setArrivalFilter('all');
                }}
                className="min-h-[44px] px-3 rounded-lg host-fs-meta font-semibold text-[#8C5A2B] hover:bg-[#F5EFE6] cursor-pointer"
              >
                Reset
              </button>
            </div>
          )}

          {filteredArrivals.length === 0 ? (
            <div className="weds-host-card rounded-2xl p-6 text-center space-y-1.5">
              <p className="host-fs-body font-medium text-[#1C1917]">No matching arrivals found</p>
              <p className="host-fs-meta text-[#78716C]">
                Outstation arrivals and driver assignments will update here automatically.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredArrivals.map((rec) => {
                const expanded = expandedArrivalId === rec.householdId;
                const legsToShow =
                  effectiveDirection === 'departure' ? rec.departureLegs : rec.arrivalLegs;
                const leadLeg =
                  effectiveDirection === 'departure'
                    ? rec.primaryDepartureLeg
                    : rec.primaryArrivalLeg;

                let legSummaryLine = `${rec.memberCount} ${
                  rec.memberCount === 1 ? 'Guest' : 'Guests'
                } | ${rec.originLabel} | ${
                  effectiveDirection === 'departure'
                    ? 'Departure details not shared yet'
                    : 'Arrival details not shared yet'
                }`;

                if (leadLeg && (leadLeg.carrierCode || leadLeg.arrivalTime || leadLeg.departureTime)) {
                  const timeVal =
                    effectiveDirection === 'departure'
                      ? leadLeg.departureTime || leadLeg.arrivalTime
                      : leadLeg.arrivalTime || leadLeg.departureTime;
                  const legText = [
                    `${formatTravelModeLabel(leadLeg.mode)}${
                      leadLeg.carrierCode ? ` ${leadLeg.carrierCode}` : ''
                    }`,
                    timeVal ? formatShortVenueTime(timeVal, venueTz) : '',
                  ]
                    .filter(Boolean)
                    .join(' · ');
                  legSummaryLine = `${rec.memberCount} ${
                    rec.memberCount === 1 ? 'Guest' : 'Guests'
                  } | ${legText}`;
                }

                return (
                  <HostAccordionCard
                    key={rec.householdId}
                    expanded={expanded}
                    onToggle={() =>
                      setExpandedArrivalId((prev) =>
                        prev === rec.householdId ? null : rec.householdId
                      )
                    }
                    header={
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="host-fs-title font-semibold text-[#1C1917] truncate min-w-0">
                            {rec.household.householdName}
                          </p>
                          <HostStatusPill label={rec.pillLabel} tone={rec.pillTone} />
                        </div>
                        <p className="host-fs-meta text-[#57534E] truncate">{legSummaryLine}</p>
                      </div>
                    }
                  >
                    {legsToShow.length === 0 ? (
                      <p className="host-fs-meta text-[#78716C]">
                        Waiting for this family to share their ticket or arrival timing.
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {legsToShow.map((leg) => {
                          const legTime =
                            leg.direction === 'departure'
                              ? leg.departureTime || leg.arrivalTime
                              : leg.arrivalTime || leg.departureTime;
                          const batch = leg.matchedBatch;
                          const hasDriver =
                            batch &&
                            ((batch.driverName && batch.driverName !== 'Unassigned Driver') ||
                              batch.vehicleLabel);
                          const hasDriverPhone =
                            hasDriver && cleanDigits(batch.driverPhoneE164).length > 0;

                          const isMaskedPending = Boolean(
                            hidePendingGuestNames &&
                              String(rec.household?.rsvpStatus || 'pending').toLowerCase() === 'pending'
                          );
                          return (
                            <div
                              key={leg.id}
                              className="rounded-xl bg-white border border-[#EFECE5] p-3 space-y-1.5"
                            >
                              <div className="flex items-center justify-between gap-2 flex-wrap">
                                <p className="host-fs-body font-semibold text-[#1C1917]">
                                  {isMaskedPending ? 'Invited Guest' : leg.memberName}
                                </p>
                                <span className="host-fs-meta font-medium text-[#8C5A2B]">
                                  {formatTravelModeLabel(leg.mode)}
                                  {leg.carrierCode ? ` · ${leg.carrierCode}` : ''}
                                </span>
                              </div>

                              <p className="host-fs-meta text-[#57534E] host-tabular">
                                {legTime ? formatShortVenueTime(legTime, venueTz) : 'Time pending'}
                                {leg.originCity ? ` · From ${leg.originCity}` : ''}
                                {leg.terminalOrStation ? ` · ${leg.terminalOrStation}` : ''}
                              </p>

                              {hasDriver && (
                                <div className="pt-1 border-t border-[#EFECE5] flex items-center justify-between gap-2 flex-wrap">
                                  <span className="host-fs-meta text-[#1C1917]">
                                    <span className="font-semibold">Pickup: </span>
                                    {[batch.driverName, batch.vehicleLabel, batch.vehiclePlate]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </span>
                                  {permissions.showSojournDriverCall && hasDriverPhone && (
                                    <a
                                      href={`tel:${batch.driverPhoneE164}`}
                                      className="inline-flex min-h-[44px] px-3 rounded-lg bg-[#F5EFE6] border border-[#DECBB3] text-[#8C5A2B] host-fs-meta font-semibold items-center gap-1.5"
                                    >
                                      <Phone className="w-3.5 h-3.5 shrink-0" />
                                      <span>Call Driver</span>
                                    </a>
                                  )}
                                </div>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Departure Summary if viewing Arrivals and departures exist */}
                    {effectiveDirection === 'arrival' && rec.departureLegs.length > 0 && (
                      <div className="rounded-xl bg-[#F4F1EA] border border-[#ECE7DD] px-3 py-2 host-fs-meta text-[#57534E]">
                        <span className="font-semibold text-[#1C1917]">Departure Logged: </span>
                        {rec.departureLegs
                          .map((d) => {
                            const dt = d.departureTime || d.arrivalTime;
                            return [
                              formatTravelModeLabel(d.mode),
                              d.carrierCode,
                              dt ? formatShortVenueTime(dt, venueTz) : '',
                            ]
                              .filter(Boolean)
                              .join(' · ');
                          })
                          .join(' | ')}
                      </div>
                    )}

                    {rec.hasAnyTicket && (
                      <div>
                        <HostStatusPill label="Ticket Uploaded" tone="positive" />
                      </div>
                    )}
                  </HostAccordionCard>
                );
              })}
            </div>
          )}
        </div>
      ) : (
        <div className="space-y-3">
          {/* Rooms & Stays Option A Toolbar */}
          <div className="weds-host-card rounded-2xl p-2.5 space-y-2 md:space-y-0 md:flex md:items-center md:gap-2">
            <div className="flex-1 min-w-0">
              <HostSearchInput
                value={roomSearch}
                onChange={setRoomSearch}
                placeholder="Search family, room #, hotel, wing"
              />
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <HostFilterDropdown
                prefixLabel="Status"
                selectedValue={roomFilter}
                selectedLabel={roomStatusLabel}
                options={roomStatusOptions}
                onSelect={(v) => setRoomFilter(v as HostStayFilter)}
                align="left"
              />
              {uniqueHotels.length > 1 && (
                <HostFilterDropdown
                  prefixLabel="Hotel"
                  selectedValue={effectiveHotelFilter}
                  selectedLabel={
                    effectiveHotelFilter === 'all' ? 'All Hotels' : effectiveHotelFilter
                  }
                  options={hotelOptions}
                  onSelect={setHotelFilter}
                  align="right"
                />
              )}
            </div>
          </div>

          {(roomSearch.trim() || roomFilter !== 'all' || effectiveHotelFilter !== 'all') && (
            <div className="flex items-center justify-between gap-2 px-1">
              <p className="host-fs-meta text-[#57534E] host-tabular">
                Showing {filteredStays.length} of {stayRecords.length} families
              </p>
              <button
                type="button"
                onClick={() => {
                  setRoomSearch('');
                  setRoomFilter('all');
                  setHotelFilter('all');
                }}
                className="min-h-[44px] px-3 rounded-lg host-fs-meta font-semibold text-[#8C5A2B] hover:bg-[#F5EFE6] cursor-pointer"
              >
                Reset
              </button>
            </div>
          )}

          {filteredStays.length === 0 ? (
            <div className="weds-host-card rounded-2xl p-6 text-center space-y-1.5">
              <p className="host-fs-body font-medium text-[#1C1917]">No matching stays found</p>
              <p className="host-fs-meta text-[#78716C]">
                Hotel room allotments and guest check-in statuses will appear here once assigned.
              </p>
            </div>
          ) : (
            <div className="space-y-2.5">
              {filteredStays.map((rec) => {
                const expanded = expandedRoomId === rec.householdId;
                return (
                  <HostAccordionCard
                    key={rec.householdId}
                    expanded={expanded}
                    onToggle={() =>
                      setExpandedRoomId((prev) =>
                        prev === rec.householdId ? null : rec.householdId
                      )
                    }
                    header={
                      <div className="space-y-1">
                        <div className="flex items-center justify-between gap-2">
                          <p className="host-fs-title font-semibold text-[#1C1917] truncate min-w-0">
                            {rec.household.householdName}
                          </p>
                          <HostStatusPill label={rec.pillLabel} tone={rec.pillTone} />
                        </div>
                        <p className="host-fs-meta text-[#57534E] truncate">
                          {rec.memberCount} {rec.memberCount === 1 ? 'Guest' : 'Guests'} |{' '}
                          {rec.summaryLine}
                        </p>
                      </div>
                    }
                  >
                    {rec.assignedRooms.length === 0 ? (
                      <p className="host-fs-meta text-[#78716C]">
                        {rec.isOwnStay
                          ? 'This family has arranged their own accommodation.'
                          : 'Room not allotted yet by the hospitality team.'}
                      </p>
                    ) : (
                      <div className="space-y-2">
                        {rec.assignedRooms.map((room) => {
                          const checkedIn = isRoomCheckedIn(room);
                          const isShared =
                            room.visibility === 'published' || room.visibility === 'checked_in';
                          const flags: string[] = [];
                          if (room.earlyArrivalReserved) flags.push('Early Check-In');
                          if (room.lateCheckoutReserved) flags.push('Late Checkout');
                          if (room.elderFriendly || room.isAccessible) {
                            flags.push('Elder / Lift Friendly');
                          }

                          return (
                            <div
                              key={String(room._id)}
                              className="rounded-xl bg-white border border-[#EFECE5] p-3 space-y-2"
                            >
                              <div className="flex items-start justify-between gap-2 flex-wrap">
                                <div className="min-w-0 space-y-0.5">
                                  <p className="host-fs-body font-semibold text-[#1C1917]">
                                    {formatUnitLabel(room)}
                                  </p>
                                  <p className="host-fs-meta text-[#57534E]">
                                    {[
                                      room.hotelName,
                                      room.wing,
                                      room.floor ? `Floor ${room.floor}` : '',
                                    ]
                                      .filter(Boolean)
                                      .join(' · ')}
                                  </p>
                                </div>
                                <div className="flex items-center gap-1.5 flex-wrap">
                                  {permissions.showSojournCheckInKey && checkedIn && (
                                    <HostStatusPill label="Checked In" tone="positive-rich" />
                                  )}
                                  {permissions.showSojournCheckInKey && (
                                    <HostStatusPill
                                      label={
                                        isShared
                                          ? 'Shared with Guest'
                                          : 'Allotted · Hidden Until Reveal'
                                      }
                                      tone={isShared ? 'positive' : 'neutral'}
                                    />
                                  )}
                                  {permissions.showSojournHamper &&
                                    (() => {
                                      const hPill = formatHostHamperLabel(
                                        room.hamperStatus || rec.household?.hamperStatus,
                                        room.hamperPlaced
                                      );
                                      if (!hPill) return null;
                                      return (
                                        <span className="inline-flex items-center gap-1">
                                          <HostStatusPill
                                            label={`${t(hPill.key as any)}${room.hamperTier ? ` · ${room.hamperTier}` : ''}`}
                                            tone={hPill.tone}
                                          />
                                        </span>
                                      );
                                    })()}
                                </div>
                              </div>

                              {permissions.showSojournHamper && room.hamperNotes && (
                                <p className="host-fs-meta text-[#57534E] flex items-center gap-1.5">
                                  <Gift className="w-3.5 h-3.5 text-[#8C5A2B] shrink-0" />
                                  <span>{room.hamperNotes}</span>
                                </p>
                              )}

                              {flags.length > 0 && (
                                <p className="host-fs-meta text-[#8C5A2B] font-medium">
                                  {flags.join(' · ')}
                                </p>
                              )}
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </HostAccordionCard>
                );
              })}
            </div>
          )}
        </div>
      )}
    </div>
  );
});

/* ============================================================================
 * TAB 5: EVENTS (Full Chronological Schedule — Zero Moments / Gallery)
 * ========================================================================== */
interface HostEventsTabProps {
  ceremonies: any[];
  households: any[];
  permissions: HostPermissionsView;
  venueMapFallback?: string;
  venueTz: string;
  nowMs: number;
  highlightedCeremonyId: string | null;
  onOpenCeremonyGuests: (ceremonyId: string) => void;
}

export const HostEventsTab = React.memo(function HostEventsTab({
  ceremonies,
  households,
  permissions,
  venueMapFallback,
  venueTz,
  nowMs,
  highlightedCeremonyId,
  onOpenCeremonyGuests,
}: HostEventsTabProps) {
  const { t } = useWeddingLocale();
  const [expandedDetailsIds, setExpandedDetailsIds] = useState<Record<string, boolean>>({});
  const dayGroups = useMemo(() => groupCeremoniesByDay(ceremonies, venueTz), [ceremonies, venueTz]);

  const toggleDetails = (cid: string) => {
    setExpandedDetailsIds((prev) => ({ ...prev, [cid]: !prev[cid] }));
  };

  return (
    <div className="space-y-4">
      <div>
        <h1 className="host-fs-page font-semibold text-[#1C1917]">{t('host_nav_events')}</h1>
        <p className="host-fs-meta text-[#57534E] mt-0.5">
          Full ceremony schedule, venues, and themes
        </p>
      </div>

      {dayGroups.length === 0 ? (
        <div className="weds-host-card rounded-2xl p-6 text-center space-y-1.5">
          <p className="host-fs-body font-medium text-[#1C1917]">No ceremonies added yet</p>
          <p className="host-fs-meta text-[#78716C]">
            The full celebration schedule will appear here once configured by your Wedding Planner.
          </p>
        </div>
      ) : (
        <div className="space-y-5">
          {dayGroups.map((group) => (
            <section key={group.dateKey} className="space-y-2.5">
              <div className="flex items-center justify-between gap-2 px-0.5">
                <h2 className="host-fs-title font-semibold text-[#1C1917]">{group.pillLabel}</h2>
                <span className="host-fs-meta text-[#78716C]">{group.fullDateLabel}</span>
              </div>

              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                {group.ceremonies.map((c) => {
                  const cid = String(c._id);
                  const pill = getCeremonyStatusPill(c, nowMs, venueTz);
                  const { delayMinutes } = getCeremonyEffectiveBounds(c);
                  const origTime = formatCeremonyTimeRange(c.startTime, c.endTime, 0, venueTz);
                  const activeTime = formatCeremonyTimeRange(
                    c.startTime,
                    c.endTime,
                    delayMinutes,
                    venueTz
                  );
                  const activeVenue =
                    c.usingBackupVenue && c.backupVenueName ? c.backupVenueName : c.venueName;
                  const rawMapUrl = String(
                    (c.usingBackupVenue ? c.backupVenueMapUrl : '') ||
                      c.venueMapUrl ||
                      venueMapFallback ||
                      ''
                  ).trim();
                  const safeMapUrl = /^https?:\/\//i.test(rawMapUrl) ? rawMapUrl : '';
                  const dressCode = String(c.dressCode || '').trim();
                  const swatches = Array.isArray(c.dressColorSwatches)
                    ? c.dressColorSwatches.filter((s: any) => s && s.hex)
                    : [];
                  const stats = getCeremonyGuestStats(c, households);

                  const hasPlannedDetails = Boolean(
                    String(c.poeticSubtitle || '').trim() ||
                      String(c.programNotes || '').trim() ||
                      String(c.mealTimings || '').trim() ||
                      (permissions.showEventsDressCodeWayfinding &&
                        (String(c.wayfindingNote || '').trim() ||
                          String(c.fullAddress || '').trim() ||
                          safeMapUrl)) ||
                      (Array.isArray(c.subRituals) && c.subRituals.length > 0)
                  );
                  const detailsOpen = Boolean(expandedDetailsIds[cid]);
                  const isHighlighted = highlightedCeremonyId === cid;

                  return (
                    <article
                      key={cid}
                      id={`host-ceremony-${cid}`}
                      className={`weds-host-card rounded-2xl p-4 flex flex-col justify-between gap-3 transition-shadow ${
                        isHighlighted ? 'ring-2 ring-[#8C5A2B] ring-offset-2 ring-offset-[#F7F5F0]' : ''
                      }`}
                    >
                      <div className="space-y-2.5">
                        <div className="flex items-start justify-between gap-2">
                          <h3 className="host-fs-title font-semibold text-[#1C1917] break-words min-w-0">
                            {c.title}
                          </h3>
                          <HostStatusPill label={pill.label} tone={pill.tone} />
                        </div>

                        <div className="space-y-1.5 host-fs-meta text-[#57534E]">
                          <p className="flex items-center gap-2 min-w-0">
                            <CalendarDays className="w-4 h-4 text-[#8C5A2B] shrink-0" />
                            <span className="min-w-0 break-words host-tabular">
                              {activeTime.dayLabel} ·{' '}
                              {delayMinutes > 0 && (
                                <span className="line-through text-[#78716C] mr-1.5">
                                  {origTime.rangeLabel}
                                </span>
                              )}
                              <span className="text-[#1C1917] font-medium">
                                {activeTime.rangeLabel}
                              </span>
                            </span>
                          </p>

                          {activeVenue && (
                            <div className="flex items-center gap-2 flex-wrap min-w-0">
                              <MapPin className="w-4 h-4 text-[#8C5A2B] shrink-0" />
                              <span className="text-[#1C1917] break-words min-w-0">
                                {activeVenue}
                              </span>
                              {c.usingBackupVenue && (
                                <HostStatusPill label="Venue Updated" tone="alert" />
                              )}
                            </div>
                          )}

                          {permissions.showEventsDressCodeWayfinding &&
                            (dressCode || swatches.length > 0) && (
                              <div className="flex items-center gap-2 flex-wrap min-w-0">
                                <Sparkles className="w-4 h-4 text-[#8C5A2B] shrink-0" />
                                {dressCode && <span className="break-words">{dressCode}</span>}
                                {swatches.length > 0 && (
                                  <span className="inline-flex items-center gap-1 shrink-0">
                                    {swatches.slice(0, 5).map((sw: any, i: number) => (
                                      <span
                                        key={`${cid}-sw-${i}`}
                                        title={sw.label || sw.hex}
                                        className="w-3.5 h-3.5 rounded-full border border-black/15"
                                        style={{ backgroundColor: String(sw.hex) }}
                                      />
                                    ))}
                                  </span>
                                )}
                              </div>
                            )}
                        </div>
                      </div>

                      <div className="space-y-2.5 pt-1">
                        {/* Clickable Attendance Summary + Thin 3px Readiness Bar */}
                        {permissions.showEventsHeadcount && (
                          <button
                            type="button"
                            disabled={!permissions.showGuestsTab}
                            onClick={() => {
                              if (permissions.showGuestsTab) onOpenCeremonyGuests(cid);
                            }}
                            className={`w-full text-left rounded-xl bg-[#F4F1EA] border border-[#ECE7DD] p-2.5 space-y-1.5 transition-colors ${
                              permissions.showGuestsTab
                                ? 'hover:border-[#DECBB3] cursor-pointer'
                                : 'cursor-default'
                            }`}
                          >
                            <div className="flex items-center justify-between gap-2 host-fs-meta host-tabular">
                              <span className="font-semibold text-[#1C1917]">
                                {stats.confirmedGuests} Going ·{' '}
                                <span className="font-medium text-[#57534E]">
                                  {stats.pendingGuests} Pending
                                </span>
                              </span>
                              <span className="text-[#8C5A2B] font-semibold">
                                {stats.readinessPct}%
                              </span>
                            </div>
                            <div className="w-full h-[3px] rounded-full bg-[#E7E2D8] overflow-hidden">
                              <div
                                className="h-full rounded-full bg-[#047857]"
                                style={{ width: `${Math.min(100, Math.max(0, stats.readinessPct))}%` }}
                              />
                            </div>
                          </button>
                        )}

                        {/* Collapsible Planned Details (ONLY when populated in DB) */}
                        {hasPlannedDetails && (
                          <div className="border-t border-[#EFECE5] pt-2">
                            <button
                              type="button"
                              onClick={() => toggleDetails(cid)}
                              aria-expanded={detailsOpen}
                              className="w-full min-h-[44px] flex items-center justify-between gap-2 host-fs-meta font-semibold text-[#8C5A2B] cursor-pointer"
                            >
                              <span>Planned Details</span>
                              <ChevronDown
                                className={`w-4 h-4 transition-transform duration-150 ${
                                  detailsOpen ? 'rotate-180' : ''
                                }`}
                              />
                            </button>
                            {detailsOpen && (
                              <div className="pt-2 space-y-1.5 host-fs-meta text-[#57534E]">
                                {c.poeticSubtitle && (
                                  <p className="italic text-[#1C1917]">{c.poeticSubtitle}</p>
                                )}
                                {c.programNotes && <p className="break-words">{c.programNotes}</p>}
                                {c.mealTimings && (
                                  <p>
                                    <span className="font-semibold text-[#1C1917]">Meals: </span>
                                    {c.mealTimings}
                                  </p>
                                )}
                                {permissions.showEventsDressCodeWayfinding && c.wayfindingNote && (
                                  <p>
                                    <span className="font-semibold text-[#1C1917]">Directions: </span>
                                    {c.wayfindingNote}
                                  </p>
                                )}
                                {permissions.showEventsDressCodeWayfinding && c.fullAddress && (
                                  <p>
                                    <span className="font-semibold text-[#1C1917]">Address: </span>
                                    {c.fullAddress}
                                  </p>
                                )}
                                {permissions.showEventsDressCodeWayfinding && safeMapUrl && (
                                  <div className="pt-1">
                                    <a
                                      href={safeMapUrl}
                                      target="_blank"
                                      rel="noopener noreferrer"
                                      className="inline-flex min-h-[44px] px-3.5 rounded-xl bg-[#F5EFE6] border border-[#DECBB3] text-[#8C5A2B] host-fs-meta font-semibold items-center gap-1.5 hover:bg-[#EFE4D3] transition-colors"
                                    >
                                      <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                      <span>{t('host_open_maps')}</span>
                                    </a>
                                  </div>
                                )}
                                {Array.isArray(c.subRituals) && c.subRituals.length > 0 && (
                                  <div className="pt-1 space-y-1">
                                    {c.subRituals.map((sr: any, sIdx: number) => (
                                      <p
                                        key={`${cid}-sr-${sIdx}`}
                                        className="flex items-center justify-between gap-2 host-tabular"
                                      >
                                        <span className="text-[#1C1917]">{sr.label}</span>
                                        <span className="text-[#78716C] shrink-0">{sr.time}</span>
                                      </p>
                                    ))}
                                  </div>
                                )}
                              </div>
                            )}
                          </div>
                        )}
                      </div>
                    </article>
                  );
                })}
              </div>
            </section>
          ))}
        </div>
      )}
    </div>
  );
});
