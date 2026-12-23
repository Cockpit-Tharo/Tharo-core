'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { useRouter } from 'next/navigation';
import {
  BedDouble,
  Clock,
  Compass,
  ExternalLink,
  MapPin,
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
  const { activeLocale, t } = useWeddingLocale();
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
          : c.venueName || wedding?.venueName || wedding?.venueCity || t('label_celebration_venue')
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
        pillLabel: isActive ? `${t('label_up_next_short')} · ${name}` : name,
        eyebrow: isActive
          ? ceremonyView?.ongoingCeremony
            ? t('label_happening_now')
            : t('label_next_ceremony_venue')
          : mode === 'in_property'
          ? t('label_inside_property')
          : t('label_event_venue'),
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
          pillLabel: `${t('label_your_hotel')} · ${primaryRoom.hotelName}`,
          eyebrow: t('label_your_stay'),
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
        eyebrow: t('label_celebration_venue'),
        venueName: wedding.venueName || wedding.venueCity,
        subtitle: wedding.venueCity,
        venueMode: 'external_map',
        mapUrl: wedding.venueMapUrl || '',
        ceremonies: [],
      });
    }

    return options;
  }, [activeCeremony, ceremonyView?.ongoingCeremony, visibleCeremonies, wedding, isLocal, primaryRoom, t]);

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
          {t('msg_loading_venue')}
        </div>
      ) : error && !data ? (
        <div className="weds-ornamental-card rounded-[28px] p-6 text-center text-sm font-semibold">
          {error}
        </div>
      ) : (
        <div className="space-y-5">
          <div className="space-y-1 pb-2 border-b border-[color:var(--wed-accent)]/25">
            <p className="weds-eyebrow">Destination</p>
            <h1 className="weds-editorial-heading text-3xl sm:text-4xl font-semibold leading-tight">{t('title_venue_directions')}</h1>
            <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
              {t('msg_venue_subtitle')}
            </p>
          </div>

          {/* Underline Switcher */}
          {venueOptions.length > 1 && (
            <div className="flex items-center gap-5 overflow-x-auto border-b border-[color:var(--wed-accent)]/20 pb-0">
              {venueOptions.map((opt) => {
                const active = opt.id === currentVenue?.id;
                return (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSelectedId(opt.id)}
                    className={`min-h-[44px] pb-2.5 text-xs tracking-[0.08em] font-semibold whitespace-nowrap shrink-0 border-b-2 transition-colors cursor-pointer ${
                      active
                        ? 'border-[color:var(--wed-primary)] text-[color:var(--wed-primary)]'
                        : 'border-transparent text-[color:var(--wed-muted-ink)] hover:text-[color:var(--wed-ink)]'
                    }`}
                  >
                    {opt.pillLabel}
                  </button>
                );
              })}
            </div>
          )}

          {currentVenue && (
            <section className="weds-ornamental-card rounded-[20px] overflow-hidden">
              <div className="relative h-36 sm:h-44 overflow-hidden bg-[#F5EFE2]">
                <img
                  src="/themes/royal-haveli/bg-mandap.webp"
                  alt=""
                  aria-hidden="true"
                  className="w-full h-full object-cover object-center opacity-85"
                />
                <div
                  aria-hidden="true"
                  className="pointer-events-none absolute inset-0 bg-gradient-to-t from-[#FAF5EB] via-[#FAF5EB]/58 to-transparent"
                />
                <span className="absolute bottom-3 left-5 inline-flex items-center gap-1.5 weds-eyebrow !text-[color:var(--wed-primary)]">
                  {currentVenue.isStayHotel ? (
                    <BedDouble strokeWidth={1.6} className="w-3.5 h-3.5 shrink-0" />
                  ) : currentVenue.venueMode === 'in_property' ? (
                    <Compass strokeWidth={1.6} className="w-3.5 h-3.5 shrink-0" />
                  ) : (
                    <MapPin strokeWidth={1.6} className="w-3.5 h-3.5 shrink-0" />
                  )}
                  <span>{currentVenue.eyebrow}</span>
                </span>
              </div>

              <div className="p-5 sm:p-7 space-y-5">
                <div className="space-y-1">
                  <h2 className="weds-editorial-heading text-3xl sm:text-4xl font-semibold leading-tight">
                    {currentVenue.venueName}
                  </h2>

                  {currentVenue.subtitle && (
                    <p className="text-xs sm:text-sm uppercase tracking-[0.14em] text-[color:var(--wed-muted-ink)]">
                      {currentVenue.subtitle}
                    </p>
                  )}
                </div>

                {currentVenue.venueMode === 'in_property' ? (
                  <div className="pt-3 border-t border-[color:var(--wed-accent)]/25 space-y-1.5">
                    <p className="weds-eyebrow !text-[color:var(--wed-accent)]">
                      {t('label_property_wayfinding')}
                    </p>
                    <p className="text-sm sm:text-base text-[color:var(--wed-ink)] leading-relaxed">
                      {currentVenue.wayfindingNote || t('msg_wayfinding_default')}
                    </p>
                  </div>
                ) : (
                  <div className="space-y-4 pt-3 border-t border-[color:var(--wed-accent)]/25">
                    <div className="flex items-center gap-2.5 text-xs sm:text-sm text-[color:var(--wed-muted-ink)]">
                      <Clock strokeWidth={1.6} className="w-4 h-4 text-[color:var(--wed-accent)] shrink-0" />
                      <span className="weds-tabular">
                        {t('msg_transit_buffer_prefix')}{transitBuffer} {t('msg_transit_buffer_suffix')}
                      </span>
                    </div>

                    {currentVenue.mapUrl && (
                      <a
                        href={currentVenue.mapUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="w-full sm:w-auto min-h-[46px] px-6 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs tracking-[0.08em] uppercase font-semibold inline-flex items-center justify-center gap-2 hover:opacity-95 transition-opacity"
                      >
                        <MapPin strokeWidth={1.6} className="w-4 h-4 shrink-0" />
                        <span>{t('cta_open_google_maps')}</span>
                        <ExternalLink strokeWidth={1.6} className="w-3.5 h-3.5 shrink-0" />
                      </a>
                    )}
                  </div>
                )}

                {currentVenue.ceremonies.length > 0 && (
                  <div className="pt-4 border-t border-[color:var(--wed-accent)]/25 space-y-1">
                    <p className="weds-eyebrow !text-[color:var(--wed-muted-ink)] pb-1">
                      {t('label_hosted_here')}
                    </p>
                    <div className="divide-y divide-[color:var(--wed-accent)]/20">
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
                            className="py-2.5 flex flex-col sm:flex-row sm:items-baseline justify-between gap-0.5 sm:gap-3"
                          >
                            <p className="weds-editorial-heading text-lg font-semibold text-[color:var(--wed-ink)]">
                              {c.localizedTitle?.[activeLocale] || c.title}
                            </p>
                            <p className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular shrink-0">
                              {fmt.dayLabel} · {fmt.rangeLabel}
                            </p>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            </section>
          )}
        </div>
      )}
    </GuestBottomNavShell>
  );
}
