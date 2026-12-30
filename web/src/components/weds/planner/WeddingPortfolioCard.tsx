'use client';

import React from 'react';
import {
  CalendarDays,
  Check,
  ExternalLink,
  Hash,
  MapPin,
  Pencil,
  Trash2,
  UserCheck,
  Users,
} from 'lucide-react';
import { SalonDrawerActionsMenu } from '@/components/salon/shared/SalonInspectorPrimitives';
import {
  openWeddingPreviewTab,
  resolvePortfolioStageBucket,
  WEDDING_PORTFOLIO_STAGE_META,
} from '@/weds/lib/weddingLifecycle';
import { VENUE_SETTING_OPTIONS } from '@/weds/lib/themeEngine';
import { getWeddingParentSides } from '../shared/consumerHelpers';

const DIETARY_LABELS: Record<string, string> = {
  pure_veg: 'Pure Veg',
  jain: 'Jain',
  non_veg_bar: 'Non-Veg + Bar',
  custom: 'Custom Menu',
};

const COMMUNITY_LABELS: Record<string, string> = {
  hindu: 'Hindu',
  jain: 'Jain',
  sikh: 'Sikh',
  muslim: 'Muslim',
  christian: 'Christian',
  interfaith: 'Interfaith',
  other: 'Custom',
};

function formatShortTimezone(tz?: string): string {
  const clean = String(tz || 'Asia/Kolkata').trim();
  if (clean === 'Asia/Kolkata') return 'IST';
  if (clean === 'Asia/Dubai' || clean === 'Asia/Muscat') return 'GST';
  if (clean === 'Europe/London') return 'GMT';
  if (clean === 'America/New_York' || clean === 'America/Toronto') return 'ET';
  if (clean === 'Asia/Bangkok') return 'ICT';
  if (clean === 'Asia/Singapore') return 'SGT';
  return clean.split('/').pop()?.replace(/_/g, ' ') || 'Local';
}

export function computeWeddingInclusiveDays(w: any): number {
  if (typeof w?.daysCount === 'number' && w.daysCount > 0) return w.daysCount;
  const s = w?.startDate ? new Date(w.startDate).getTime() : NaN;
  const e = w?.endDate ? new Date(w.endDate).getTime() : s;
  if (!Number.isFinite(s) || !Number.isFinite(e)) return 1;
  return Math.max(1, Math.round((e - s) / 86400000) + 1);
}

export function formatWeddingDateSpan(startDate?: string, endDate?: string): string {
  if (!startDate) return 'Dates TBD';
  const s = new Date(startDate);
  const e = endDate ? new Date(endDate) : s;
  if (Number.isNaN(s.getTime())) return 'Dates TBD';
  const sLabel = s.toLocaleDateString('en-IN', { day: 'numeric', month: 'short' });
  const eLabel =
    !Number.isNaN(e.getTime()) && e.toDateString() !== s.toDateString()
      ? e.toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
      : s.toLocaleDateString('en-IN', { year: 'numeric' });
  return e.toDateString() !== s.toDateString() ? `${sLabel} – ${eLabel}` : `${sLabel} ${eLabel}`;
}

export interface WeddingPortfolioCardProps {
  wedding: any;
  host: string;
  isSelected: boolean;
  isHighlighted: boolean;
  isAgencySuperAdmin: boolean;
  canEdit: boolean;
  onSelectWedding: (weddingId: string) => void;
  onEditWedding: (wedding: any) => void;
  onRequestDeleteWedding: (wedding: any, anchorRect: DOMRect | null) => void;
  compactMobileSwipe?: boolean;
}

/**
 * Full-dossier inline wedding card embedding all Viewing Drawer sections (`Dates & Venue`,
 * `Live Ops`, `Bride & Groom Parents`, `Tradition & Scale`, `Lead Partner`, `Direct Previews`).
 * Clicking the card body opens/switches the wedding cockpit directly.
 */
export const WeddingPortfolioCard: React.FC<WeddingPortfolioCardProps> = ({
  wedding: w,
  host,
  isSelected,
  isHighlighted,
  isAgencySuperAdmin,
  canEdit,
  onSelectWedding,
  onEditWedding,
  onRequestDeleteWedding,
  compactMobileSwipe = false,
}) => {
  const stageBucket = resolvePortfolioStageBucket(w);
  const stageMeta = WEDDING_PORTFOLIO_STAGE_META[stageBucket];
  const daysCount = computeWeddingInclusiveDays(w);
  const tzShort = formatShortTimezone(w.venueTimezone);
  const dateSpan = formatWeddingDateSpan(w.startDate, w.endDate);
  const venueSettingLabel =
    VENUE_SETTING_OPTIONS.find((v) => v.key === w.venueSetting)?.label || 'Venue';
  const communityLabel =
    w.community === 'other' && w.customCommunityLabel
      ? w.customCommunityLabel
      : COMMUNITY_LABELS[w.community] || 'Hindu';
  const dietaryLabel = DIETARY_LABELS[w.dietaryPreset] || 'Custom Menu';
  const parents = getWeddingParentSides(w);
  const stats = w.stats || {};
  const ceremoniesCount = Number(stats.ceremoniesCount ?? 0);
  const confirmedGuests = Number(stats.confirmedGuests ?? 0);
  const guestDenom =
    Number(stats.totalGuests || 0) > 0
      ? Number(stats.totalGuests)
      : Number(w.estimatedGuests || 0);
  const roomsAssigned = Number(stats.roomsAssigned ?? 0);
  const roomsDenom =
    Number(stats.roomsTotal || 0) > 0
      ? Number(stats.roomsTotal)
      : Number(w.estimatedRoomBlocks || 0);

  const themeBadge = w.themeConfirmedByHost
    ? { label: 'Approved', cls: 'text-emerald-700 dark:text-emerald-300' }
    : w.customInviteMedia?.status === 'host_draft' || w.hostDesignRequest?.status === 'pending'
    ? { label: 'Host Draft', cls: 'text-amber-700 dark:text-amber-300' }
    : { label: 'Setup', cls: 'text-slate-600 dark:text-zinc-300' };

  const coupleTitle =
    `${w.coupleNames?.partner1 || ''} & ${w.coupleNames?.partner2 || ''}`.trim() || w.title;

  return (
    <article
      role="button"
      tabIndex={0}
      data-salon-selected={isSelected ? 'true' : undefined}
      onClick={() => onSelectWedding(String(w._id))}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          onSelectWedding(String(w._id));
        }
      }}
      className={`h-full rounded-2xl salon-tahoe-grid-card ${
        compactMobileSwipe ? 'p-4' : 'p-3.5'
      } flex flex-col justify-between gap-2.5 cursor-pointer text-left min-w-0 focus:outline-none focus-visible:ring-2 focus-visible:ring-teal-600/40 ${
        isSelected ? 'salon-card-selected' : ''
      } ${isHighlighted ? 'salon-atlas-target-ring' : ''}`}
    >
      <div className="space-y-2.5 min-w-0">
        {/* Band 1: Lifecycle Stage, Active/Access Status, Overflow Menu & Couple Identity */}
        <div className="space-y-1.5 min-w-0">
          <div className="flex items-center justify-between gap-1.5 min-w-0">
            <div className="flex items-center gap-1.5 flex-wrap min-w-0">
              <span
                className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md text-[10.5px] font-semibold ${stageMeta.badgeClass}`}
              >
                {stageBucket === 'live' && (
                  <span className="w-1.5 h-1.5 rounded-full bg-emerald-500 animate-pulse" />
                )}
                <span>{stageMeta.label}</span>
              </span>
              {isSelected && (
                <span className="px-1.5 py-0.5 rounded-md bg-teal-500/15 text-teal-800 dark:text-teal-200 text-[10px] font-semibold">
                  Active
                </span>
              )}
              <span className="px-1.5 py-0.5 rounded-md bg-slate-900/[0.05] dark:bg-white/[0.07] text-slate-600 dark:text-zinc-300 text-[10px] font-medium">
                {w.myAccess === 'view' ? 'View Only' : 'Full Edit'}
              </span>
            </div>

            <div className="shrink-0" onClick={(e) => e.stopPropagation()}>
              <SalonDrawerActionsMenu
                ariaLabel={`Actions for ${coupleTitle}`}
                actions={[
                  {
                    id: 'open-cockpit',
                    label: 'Open Wedding Cockpit',
                    icon: <Check className="w-3.5 h-3.5" />,
                    onSelect: () => onSelectWedding(String(w._id)),
                  },
                  ...(canEdit
                    ? [
                        {
                          id: 'edit-wedding',
                          label: 'Edit Wedding Details',
                          icon: <Pencil className="w-3.5 h-3.5" />,
                          onSelect: () => onEditWedding(w),
                        },
                      ]
                    : []),
                  ...(w.subdomainSlug
                    ? [
                        {
                          id: 'preview-guest',
                          label: 'Preview as Guest',
                          icon: <ExternalLink className="w-3.5 h-3.5" />,
                          onSelect: () => void openWeddingPreviewTab(w, host, 'guest'),
                        },
                        {
                          id: 'preview-host',
                          label: 'Preview as Host',
                          icon: <ExternalLink className="w-3.5 h-3.5" />,
                          onSelect: () => void openWeddingPreviewTab(w, host, 'host'),
                        },
                      ]
                    : []),
                  ...(isAgencySuperAdmin && !w.isDemo
                    ? [
                        {
                          id: 'delete-wedding',
                          label: 'Delete Wedding',
                          icon: <Trash2 className="w-3.5 h-3.5" />,
                          tone: 'danger' as const,
                          onSelect: (anchorRect: DOMRect | null) =>
                            onRequestDeleteWedding(w, anchorRect),
                        },
                      ]
                    : []),
                ]}
              />
            </div>
          </div>

          <div className="min-w-0">
            <h3 className="text-[15px] font-bold text-slate-950 dark:text-white leading-snug whitespace-normal break-words">
              {coupleTitle}
            </h3>
            <div className="flex flex-wrap items-center gap-x-2 gap-y-0.5 mt-0.5 min-w-0">
              {w.hashtag && (
                <span className="inline-flex items-center gap-0.5 text-[11px] font-semibold text-teal-700 dark:text-teal-300">
                  <Hash className="w-2.5 h-2.5 shrink-0" />
                  <span>{String(w.hashtag).replace(/^#+/, '')}</span>
                </span>
              )}
              <span className="text-[11px] font-mono text-slate-500 dark:text-zinc-400 truncate">
                /{w.subdomainSlug}
              </span>
            </div>
          </div>
        </div>

        {/* Band 2: Venue, Geography & Schedule Well */}
        <div className="salon-tahoe-inset-well rounded-xl p-2.5 space-y-1.5 text-[11.5px] min-w-0">
          <div className="flex items-center justify-between gap-2 text-slate-800 dark:text-zinc-200 tabular-nums">
            <span className="inline-flex items-center gap-1.5 font-semibold min-w-0">
              <CalendarDays className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span className="truncate">{dateSpan}</span>
            </span>
            <span className="shrink-0 text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
              {daysCount} {daysCount === 1 ? 'Day' : 'Days'} · {tzShort}
            </span>
          </div>

          <div className="flex items-start justify-between gap-2 text-slate-600 dark:text-zinc-300 min-w-0">
            <span className="inline-flex items-start gap-1.5 min-w-0">
              <MapPin className="w-3.5 h-3.5 text-slate-400 dark:text-zinc-400 shrink-0 mt-0.5" />
              <span className="leading-snug whitespace-normal break-words">
                <span className="font-medium text-slate-800 dark:text-zinc-100">
                  {w.venueName ? `${w.venueName} · ` : ''}
                  {w.venueCity}
                  {w.venueCountry && w.venueCountry !== 'CUSTOM' ? `, ${w.venueCountry}` : ''}
                </span>
                <span className="block text-[10.5px] text-slate-500 dark:text-zinc-400">
                  {w.weddingMode === 'local' ? 'Local / City' : 'Destination'} · {venueSettingLabel}
                </span>
              </span>
            </span>
            {w.venueMapUrl && (
              <a
                href={w.venueMapUrl}
                target="_blank"
                rel="noreferrer"
                onClick={(e) => e.stopPropagation()}
                data-tahoe-tooltip="Open Venue in Maps"
                className="shrink-0 h-6 px-1.5 rounded-md border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#17181b] text-[10px] font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center gap-0.5 hover:border-teal-400"
              >
                <span>Map</span>
                <ExternalLink className="w-2.5 h-2.5" />
              </a>
            )}
          </div>
        </div>

        {/* Band 3: Live Operational Telemetry (2x2 Micro Tiles) */}
        <div className="grid grid-cols-2 gap-1.5 tabular-nums text-[11px]">
          <div className="rounded-lg bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08] px-2 py-1.5">
            <span className="block text-[10px] text-slate-500 dark:text-zinc-400">Ceremonies</span>
            <span className="font-bold text-slate-900 dark:text-white">{ceremoniesCount} Events</span>
          </div>
          <div className="rounded-lg bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08] px-2 py-1.5">
            <span className="block text-[10px] text-slate-500 dark:text-zinc-400">Guest RSVPs</span>
            <span className="font-bold text-slate-900 dark:text-white">
              {confirmedGuests}
              {guestDenom > 0 ? ` / ${guestDenom}` : ' Confirmed'}
            </span>
          </div>
          <div className="rounded-lg bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08] px-2 py-1.5">
            <span className="block text-[10px] text-slate-500 dark:text-zinc-400">Rooms Allotted</span>
            <span className="font-bold text-slate-900 dark:text-white">
              {roomsAssigned}
              {roomsDenom > 0 ? ` / ${roomsDenom}` : ' Rooms'}
            </span>
          </div>
          <div className="rounded-lg bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/70 dark:border-white/[0.08] px-2 py-1.5">
            <span className="block text-[10px] text-slate-500 dark:text-zinc-400">Invite Theme</span>
            <span className={`font-bold ${themeBadge.cls}`}>{themeBadge.label}</span>
          </div>
        </div>

        {/* Band 4: Both Families (4 Split Parents — Father & Mother per side) */}
        <div className="rounded-xl bg-slate-50/80 dark:bg-[#17181b] border border-slate-200/75 dark:border-white/[0.08] p-2.5 space-y-1.5 text-[11px]">
          <div className="flex items-center justify-between gap-2 text-[10px] font-semibold uppercase tracking-wide text-slate-500 dark:text-zinc-400">
            <span className="inline-flex items-center gap-1">
              <Users className="w-3 h-3" />
              <span>Families &amp; Parents</span>
            </span>
          </div>
          <div className="grid grid-cols-1 gap-1.5 leading-snug">
            <div className="min-w-0">
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-zinc-400">
                Bride&apos;s Family
              </span>
              {parents.brideFather || parents.brideMother ? (
                <div className="text-slate-800 dark:text-zinc-200 space-y-0.5">
                  <div className="truncate">
                    <span className="text-slate-500 dark:text-zinc-400">Father: </span>
                    <span className="font-medium">{parents.brideFather || '—'}</span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-500 dark:text-zinc-400">Mother: </span>
                    <span className="font-medium">{parents.brideMother || '—'}</span>
                  </div>
                </div>
              ) : (
                <div className="text-slate-800 dark:text-zinc-200 truncate font-medium">
                  {parents.brideDisplay || 'Parents not added yet'}
                </div>
              )}
            </div>

            <div className="pt-1 border-t border-slate-200/70 dark:border-white/[0.06] min-w-0">
              <span className="block text-[10px] font-semibold text-slate-500 dark:text-zinc-400">
                Groom&apos;s Family
              </span>
              {parents.groomFather || parents.groomMother ? (
                <div className="text-slate-800 dark:text-zinc-200 space-y-0.5">
                  <div className="truncate">
                    <span className="text-slate-500 dark:text-zinc-400">Father: </span>
                    <span className="font-medium">{parents.groomFather || '—'}</span>
                  </div>
                  <div className="truncate">
                    <span className="text-slate-500 dark:text-zinc-400">Mother: </span>
                    <span className="font-medium">{parents.groomMother || '—'}</span>
                  </div>
                </div>
              ) : (
                <div className="text-slate-800 dark:text-zinc-200 truncate font-medium">
                  {parents.groomDisplay || 'Parents not added yet'}
                </div>
              )}
            </div>
          </div>
        </div>

        {/* Band 5: Tradition, Estimated Scale & Lead Partner */}
        <div className="space-y-1 text-[11px] leading-snug text-slate-600 dark:text-zinc-300 px-0.5">
          <div className="flex items-center justify-between gap-2 tabular-nums">
            <span className="truncate">
              <span className="text-slate-500 dark:text-zinc-400">Style: </span>
              <span className="font-medium text-slate-800 dark:text-zinc-100">
                {communityLabel} · {dietaryLabel}
              </span>
            </span>
            {(w.estimatedGuests || w.estimatedRoomBlocks) && (
              <span className="shrink-0 font-medium text-slate-700 dark:text-zinc-200">
                {w.estimatedGuests ? `${w.estimatedGuests}G` : ''}
                {w.estimatedGuests && w.estimatedRoomBlocks ? ' · ' : ''}
                {w.estimatedRoomBlocks ? `${w.estimatedRoomBlocks}R` : ''}
              </span>
            )}
          </div>
          <div className="flex items-center gap-1.5 min-w-0 tabular-nums">
            <UserCheck className="w-3 h-3 text-slate-400 shrink-0" />
            <span className="truncate">
              <span className="text-slate-500 dark:text-zinc-400">Lead: </span>
              <span className="font-medium text-slate-800 dark:text-zinc-100">
                {w.leadPartnerName || 'Unassigned'}
              </span>
              {w.leadPartnerPhoneE164 && (
                <span className="text-slate-500 dark:text-zinc-400"> · {w.leadPartnerPhoneE164}</span>
              )}
            </span>
          </div>
        </div>
      </div>

      {/* Band 6: Pinned Action & Direct Previews Footer */}
      <div
        className="mt-auto pt-2.5 border-t border-slate-200/75 dark:border-white/[0.08] space-y-1.5"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center gap-1.5">
          <button
            type="button"
            onClick={() => onSelectWedding(String(w._id))}
            className={`tahoe-touch-target relative flex-1 min-h-[44px] lg:min-h-[34px] h-8 rounded-xl text-xs font-semibold inline-flex items-center justify-center gap-1.5 transition cursor-pointer ${
              isSelected
                ? 'bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white'
                : 'salon-tahoe-control-pill text-slate-800 dark:text-zinc-100'
            }`}
          >
            {isSelected && <Check className="w-3.5 h-3.5" />}
            <span>{isSelected ? 'Active Workspace' : 'Open Workspace'}</span>
          </button>
          {canEdit && (
            <button
              type="button"
              onClick={() => onEditWedding(w)}
              aria-label={`Edit ${coupleTitle}`}
              data-tahoe-tooltip="Edit Wedding"
              className="tahoe-touch-target relative min-h-[44px] lg:min-h-[34px] h-8 w-8 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#202227] text-slate-600 dark:text-zinc-300 inline-flex items-center justify-center cursor-pointer shrink-0"
            >
              <Pencil className="w-3.5 h-3.5" />
            </button>
          )}
        </div>
        {w.subdomainSlug && (
          <div className="grid grid-cols-2 gap-1.5">
            <button
              type="button"
              onClick={() => void openWeddingPreviewTab(w, host, 'guest')}
              className="tahoe-touch-target relative min-h-[40px] lg:min-h-[30px] h-7.5 rounded-lg border border-slate-200/80 dark:border-white/12 bg-slate-50/90 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#202227] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>Preview Guest</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-60" />
            </button>
            <button
              type="button"
              onClick={() => void openWeddingPreviewTab(w, host, 'host')}
              className="tahoe-touch-target relative min-h-[40px] lg:min-h-[30px] h-7.5 rounded-lg border border-slate-200/80 dark:border-white/12 bg-slate-50/90 dark:bg-[#17181b] hover:bg-slate-100 dark:hover:bg-[#202227] text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center justify-center gap-1 cursor-pointer"
            >
              <span>Preview Host</span>
              <ExternalLink className="w-2.5 h-2.5 opacity-60" />
            </button>
          </div>
        )}
      </div>
    </article>
  );
};
