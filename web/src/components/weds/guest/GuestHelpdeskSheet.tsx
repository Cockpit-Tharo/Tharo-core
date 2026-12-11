'use client';

import React from 'react';
import {
  BedDouble,
  Building2,
  Car,
  HeartPulse,
  MessageCircle,
  Phone,
  Sparkles,
  Users,
} from 'lucide-react';
import { GuestBottomSheet } from './GuestBottomSheet';
import { WeddingQrCode } from '@/weds/lib/qrSvg';
import { buildWeddingAbsoluteUrl } from '@/weds/lib/routing';
import {
  buildHospitalityEntries,
  formatUnitLabel,
  HospitalityDirectoryEntry,
} from '../shared/consumerHelpers';

interface GuestHelpdeskSheetProps {
  open: boolean;
  onClose: () => void;
  slug: string;
  host: string;
  data: any;
}

function getCategoryIcon(category: HospitalityDirectoryEntry['category']) {
  if (category === 'hotel') return Building2;
  if (category === 'transport') return Car;
  if (category === 'medical') return HeartPulse;
  return Sparkles;
}

export function GuestHelpdeskSheet({
  open,
  onClose,
  slug,
  host,
  data,
}: GuestHelpdeskSheetProps) {
  const wedding = data?.wedding;
  const household = data?.household;
  const members: any[] = data?.unlockedDetails?.members || [];
  const publishedRooms: any[] = data?.unlockedDetails?.publishedRooms || [];
  const primaryRoom = publishedRooms[0] || null;

  const attendingCount = members.filter((m) =>
    (m.ceremonyRsvps || []).some((r: any) => r.status === 'attending')
  ).length;
  const displayHeadcount = attendingCount > 0 ? attendingCount : members.length || household?.memberCount || 1;

  const familyTitle = household?.householdName
    ? `${household.salutation ? `${household.salutation} ` : ''}${household.householdName}`.trim()
    : 'Honoured Guest';

  const qrValue = household?.accessToken
    ? buildWeddingAbsoluteUrl(slug, `g/${household.accessToken}`, host)
    : buildWeddingAbsoluteUrl(slug, '', host);

  const directoryEntries = buildHospitalityEntries(wedding, familyTitle);

  return (
    <GuestBottomSheet
      open={open}
      onClose={onClose}
      title="Concierge & Gate Pass"
      subtitle="Show your QR pass at the venue or call our team directly"
      maxWidth="md"
    >
      {/* Family Gate QR Pass */}
      <section className="rounded-[24px] bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 p-4 sm:p-5 flex flex-col items-center text-center gap-3.5">
        <div className="space-y-1">
          <p className="text-[11px] font-semibold uppercase tracking-[0.18em] text-[color:var(--wed-accent)]">
            Family Gate Pass
          </p>
          <h4 className="weds-editorial-heading text-xl font-semibold text-[color:var(--wed-ink)]">
            {familyTitle}
          </h4>
        </div>

        <div className="rounded-2xl bg-white p-3 shadow-sm border border-black/10">
          <WeddingQrCode
            value={qrValue}
            size={156}
            fgColor="#18181b"
            bgColor="#ffffff"
            ariaLabel={`Gate QR Pass for ${familyTitle}`}
          />
        </div>

        <div className="flex flex-wrap items-center justify-center gap-2">
          <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)] weds-tabular">
            <Users className="w-3.5 h-3.5 shrink-0" />
            <span>
              {displayHeadcount} {displayHeadcount === 1 ? 'Guest' : 'Guests'}
            </span>
          </span>
          {primaryRoom && (
            <span className="inline-flex items-center gap-1.5 rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] weds-tabular">
              <BedDouble className="w-3.5 h-3.5 shrink-0" />
              <span>
                {formatUnitLabel(primaryRoom)}
                {primaryRoom.wing ? ` · ${primaryRoom.wing}` : ''}
              </span>
            </span>
          )}
        </div>
      </section>

      {/* Populated Hospitality & Helpdesk Directory */}
      <section className="space-y-2.5">
        <p className="text-xs font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-muted-ink)] px-1">
          Hospitality Directory
        </p>

        {directoryEntries.length === 0 ? (
          <div className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-4 text-center text-sm text-[color:var(--wed-muted-ink)]">
            Hospitality desk contacts will appear here once shared by the wedding team.
          </div>
        ) : (
          <div className="space-y-2.5">
            {directoryEntries.map((entry) => {
              const Icon = getCategoryIcon(entry.category);
              return (
                <div
                  key={entry.id}
                  className="rounded-2xl bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25 p-3.5 flex flex-col gap-3"
                >
                  <div className="flex items-start gap-3">
                    <span className="w-9 h-9 rounded-full bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)] inline-flex items-center justify-center shrink-0 mt-0.5">
                      <Icon className="w-4 h-4" />
                    </span>
                    <div className="min-w-0 flex-1">
                      <p className="text-sm font-semibold text-[color:var(--wed-ink)] leading-snug">
                        {entry.label}
                      </p>
                      <p className="text-xs text-[color:var(--wed-muted-ink)] leading-snug mt-0.5">
                        {entry.subtitle}
                      </p>
                    </div>
                  </div>
                  <div className="grid grid-cols-2 gap-2">
                    <a
                      href={entry.telHref}
                      className="min-h-[44px] px-3 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <Phone className="w-3.5 h-3.5 shrink-0" />
                      <span>Call Desk</span>
                    </a>
                    <a
                      href={entry.whatsappHref}
                      target="_blank"
                      rel="noreferrer"
                      className="min-h-[44px] px-3 rounded-full border border-[color:var(--wed-accent)]/40 bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] text-xs font-semibold inline-flex items-center justify-center gap-1.5"
                    >
                      <MessageCircle className="w-3.5 h-3.5 shrink-0" />
                      <span>WhatsApp</span>
                    </a>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>
    </GuestBottomSheet>
  );
}
