'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BedDouble,
  Clock,
  Compass,
  ExternalLink,
  MapPin,
  Sparkles,
} from 'lucide-react';
import { GuestBottomNavShell } from './GuestBottomNavShell';
import { useGuestPortalData } from './useGuestPortalData';
import { useWeddingLocale } from '../WeddingLocaleProvider';
import { buildWeddingHref } from '@/weds/lib/routing';
import {
  formatCeremonyTimeRange,
  formatUnitLabel,
  isLocalGuestOrigin,
} from '../shared/consumerHelpers';

interface GuestVenueViewProps {
  slug: string;
  host: string;
  weddingId: string;
  coupleLabel: string;
}

interface VenueOption {
  id: string;
  pillLabel: string;
  eyebrow: string;
  venueName: string;
  subtitle?: string;
  venueMode: 'in_property' | 'external_map';
  wayfindingNote?: string;
  mapUrl?: string;
  ceremonies: any[];
  isStayHotel?: boolean;
}

export function GuestVenueView({ slug, host, weddingId, coupleLabel }: GuestVenueViewProps) {
  const router = useRouter();
  const { activeLocale } = useWeddingLocale();
  const { data, loading, error, isOffline, reload } = useGuestPortalData(slug, weddingId);
  const [selectedId, setSelectedId] = useState<string>('');

  useEffect(() => {
    if (data?.role === 'MOMENTS_VIEWER' || data?.isMomentsViewer) {
      router.replace(buildWeddingHref(host, slug, 'moments'));
    }
  }, [data?.role, data?.isMomentsViewer, host, slug, router]);

  const wedding = data?.wedding;
  const household = data?.household;
  const venueTz = wedding?.venueTimezone || 'Asia/Kolkata';
  const transitBuffer = Number(wedding?.rsvpConfig?.transitBufferMinutes ?? 45);
  const ceremonyView = data?.ceremonyView;
  const visibleCeremonies: any[] = ceremonyView?.visibleCeremonies || [];
  const activeCeremony = ceremonyView?.ongoingCeremony || ceremonyView?.upNextCeremony || visibleCeremonies[0] || null;
  const publishedRooms: any[] = data?.unlockedDetails?.publishedRooms || [];
  const primaryRoom = publishedRooms[0] || null;
  const isLocal = isLocalGuestOrigin(household);

  const venueOptions = useMemo<VenueOption[]>(() => {
    const options: VenueOption[] = [];
    const seenNames = new Map<string, VenueOption>();

    // 1. Auto-focused active / upcoming ceremony venue goes first
    const orderedCeremonies = activeCeremony
      ? [
          activeCeremony,
          ...visibleCeremonies.filter((c) => String(c._id) !== String(activeCeremony._id)),
        ]
      : visibleCeremonies;

    for (const c of orderedCeremonies) {
      const name = (
        c.usingBackupVenue && c.backupVenueName
          ? c.backupVenueName
          : c.venueName || wedding?.venueName || wedding?.venueCity || 'Celebration Venue'
      ).trim();
      const key = name.toLowerCase();
      const existing = seenNames.get(key);
      if (existing) {
        existing.ceremonies.push(c);
        continue;
      }
      const isActive = activeCeremony && String(c._id) === String(activeCeremony._id);
      const mode: 'in_property' | 'external_map' =
        c.venueMode === 'in_property' ? 'in_property' : 'external_map';
      const opt: VenueOption = {
        id: `cer-${String(c._id)}`,
        pillLabel: isActive ? `Up Next · ${name}` : name,
        eyebrow: isActive
          ? ceremonyView?.ongoingCeremony
            ? 'Happening Now'
            : 'Next Ceremony Venue'
          : mode === 'in_property'
          ? 'Inside the Property'
          : 'Event Venue',
        venueName: name,
        subtitle: wedding?.venueName && mode === 'in_property' ? wedding.venueName : wedding?.venueCity,
        venueMode: mode,
        wayfindingNote: c.wayfindingNote,
        mapUrl:
          c.usingBackupVenue && c.backupVenueMapUrl
            ? c.backupVenueMapUrl
            : c.venueMapUrl || wedding?.venueMapUrl || '',
        ceremonies: [c],
      };
      seenNames.set(key, opt);
      options.push(opt);
    }

    // 2. Outstation Hotel Stay (if distinct from ceremony venues)
    if (!isLocal && primaryRoom?.hotelName) {
      const hotelKey = primaryRoom.hotelName.trim().toLowerCase();
      if (!seenNames.has(hotelKey)) {
        options.push({
          id: 'stay-hotel',
          pillLabel: `Your Hotel · ${primaryRoom.hotelName}`,
          eyebrow: 'Your Stay',
          venueName: primaryRoom.hotelName,
          subtitle: `${formatUnitLabel(primaryRoom)}${primaryRoom.wing ? ` · ${primaryRoom.wing}` : ''}`,
          venueMode: 'external_map',
          mapUrl: wedding?.venueMapUrl || '',
          ceremonies: [],
          isStayHotel: true,
        });
      }
    }

    // 3. Fallback to primary wedding venue if no ceremonies yet
    if (options.length === 0 && (wedding?.venueName || wedding?.venueCity)) {
      options.push({
        id: 'main-venue',
        pillLabel: wedding.venueName || wedding.venueCity,
        eyebrow: 'Celebration Venue',
        venueName: wedding.venueName || wedding.venueCity,
        subtitle: wedding.venueCity,
        venueMode: 'external_map',
        mapUrl: wedding.venueMapUrl || '',
        ceremonies: [],
      });
    }

    return options;
  }, [activeCeremony, ceremonyView?.ongoingCeremony, visibleCeremonies, wedding, isLocal, primaryRoom]);

  useEffect(() => {
    if (venueOptions.length > 0 && !venueOptions.some((o) => o.id === selectedId)) {
      setSelectedId(venueOptions[0].id);
    }
  }, [venueOptions, selectedId]);

  const currentVenue = venueOptions.find((o) => o.id === selectedId) || venueOptions[0] || null;
  const familyTitle = household?.householdName
    ? `${household.salutation ? `${household.salutation} ` : ''}${household.householdName}`.trim()
    : '';

  return (
    <GuestBottomNavShell
      slug={slug}
      host={host}
      activeTab="venue"
      coupleLabel={coupleLabel}
      householdName={familyTitle}
      isOffline={isOffline}
      role={data?.role}
      weddingId={weddingId}
      data={data}
      reload={reload}
    >
      {loading && !data ? (
        <div className="weds-ornamental-card rounded-[28px] p-8 text-center text-sm text-[color:var(--wed-muted-ink)]">
          Loading venue directions...
        </div>
      ) : error && !data ? (
        <div className="weds-ornamental-card rounded-[28px] p-6 text-center text-sm font-semibold">
          {error}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-1">
            <h1 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold">Venue &amp; Directions</h1>
            <p className="text-sm text-[color:var(--wed-muted-ink)]">
              Auto-focused on your active and upcoming celebration locations
            </p>
          </div>

          {/* Simple Pill Switcher (Only if multiple venues / Outstation hotel exist) */}
          {venueOptions.length > 1 && (
            <div className="flex items-center gap-2 overflow-x-auto pb-1 -mx-1 px-1">
              {venueOptions.map((opt) => {
                const active = opt.id === currentVenue?.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedId(opt.id)}
                    className={`min-h-[40px] px-4 rounded-full text-xs sm:text-sm font-semibold whitespace-nowrap shrink-0 border transition-colors cursor-pointer ${
                      active
                        ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                        : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                    }`}
                  >
                    {opt.pillLabel}
                  </button>
                );
              })}
            </div>
          )}

          {currentVenue && (
            <section className="weds-ornamental-card rounded-[28px] p-5 sm:p-7 space-y-5">
              <div className="space-y-2">
                <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)]">
                  {currentVenue.isStayHotel ? (
                    <BedDouble className="w-3.5 h-3.5 shrink-0" />
                  ) : currentVenue.venueMode === 'in_property' ? (
                    <Compass className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <MapPin className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{currentVenue.eyebrow}</span>
                </span>

                <h2 className="weds-editorial-heading text-2xl sm:text-3xl font-semibold leading-snug">
                  {currentVenue.venueName}
                </h2>

                {currentVenue.subtitle && (
                  <p className="text-sm text-[color:var(--wed-muted-ink)]">{currentVenue.subtitle}</p>
                )}
              </div>

              {currentVenue.venueMode === 'in_property' ? (
                <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-4 space-y-2">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-accent)]">
                    Property Wayfinding
                  </p>
                  <p className="text-sm sm:text-base text-[color:var(--wed-ink)] leading-relaxed">
                    {currentVenue.wayfindingNote ||
                      `Located inside ${wedding?.venueName || 'the wedding property'}. Follow celebration signage or ask any hospitality host in the lobby.`}
                  </p>
                </div>
              ) : (
                <div className="space-y-3">
                  <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-4 flex items-center gap-3 text-sm text-[color:var(--wed-muted-ink)]">
                    <Clock className="w-4 h-4 text-[color:var(--wed-primary)] shrink-0" />
                    <span className="weds-tabular">
                      Please allow ~{transitBuffer} minutes transit buffer to arrive comfortably.
                    </span>
                  </div>

                  {currentVenue.mapUrl && (
                    <a
                      href={currentVenue.mapUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="w-full sm:w-auto min-h-[48px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2"
                    >
                      <MapPin className="w-4 h-4 shrink-0" />
                      <span>Open in Google Maps</span>
                      <ExternalLink className="w-4 h-4 shrink-0" />
                    </a>
                  )}
                </div>
              )}

              {currentVenue.ceremonies.length > 0 && (
                <div className="pt-2 border-t border-[color:var(--wed-accent)]/20 space-y-2.5">
                  <p className="text-xs font-semibold uppercase tracking-[0.14em] text-[color:var(--wed-muted-ink)] inline-flex items-center gap-1.5">
                    <Sparkles className="w-3.5 h-3.5 text-[color:var(--wed-accent)]" />
                    <span>Hosted Here</span>
                  </p>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    {currentVenue.ceremonies.map((c) => {
                      const fmt = formatCeremonyTimeRange(
                        c.startTime,
                        c.endTime,
                        c.delayMinutes || 0,
                        venueTz
                      );
                      return (
                        <div
                          key={String(c._id)}
                          className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 px-4 py-3 space-y-0.5"
                        >
                          <p className="text-sm font-semibold text-[color:var(--wed-ink)]">
                            {c.localizedTitle?.[activeLocale] || c.title}
                          </p>
                          <p className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                            {fmt.dayLabel} · {fmt.rangeLabel}
                          </p>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}
            </section>
          )}
        </div>
      )}
    </GuestBottomNavShell>
  );
}
