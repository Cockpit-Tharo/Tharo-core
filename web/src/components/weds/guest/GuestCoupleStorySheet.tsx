'use client';

import React, { useMemo, useState } from 'react';
import { CalendarHeart, HeartHandshake, Users } from 'lucide-react';
import { GuestBottomSheet } from './GuestBottomSheet';
import { useWeddingLocale } from '../WeddingLocaleProvider';

export interface CoupleStoryMilestoneView {
  id: string;
  title: string;
  dateLabel?: string;
  description?: string;
  photoUrl?: string;
  sortOrder?: number;
}

export interface CoupleStoryPersonView {
  id: string;
  side: 'bride' | 'groom';
  name: string;
  relationLabel: string;
  shortBio?: string;
  photoUrl?: string;
  sortOrder?: number;
}

export interface CoupleStoryPayloadView {
  enabled: boolean;
  headline?: string;
  milestones?: CoupleStoryMilestoneView[];
  keyPeople?: CoupleStoryPersonView[];
}

interface GuestCoupleStorySheetProps {
  open: boolean;
  onClose: () => void;
  story: CoupleStoryPayloadView | null | undefined;
  coupleLabel: string;
}

function getInitials(name: string): string {
  const parts = String(name || '')
    .trim()
    .split(/\s+/)
    .filter(Boolean);
  if (parts.length === 0) return '•';
  if (parts.length === 1) return parts[0].slice(0, 2).toUpperCase();
  return `${parts[0][0]}${parts[parts.length - 1][0]}`.toUpperCase();
}

export function GuestCoupleStorySheet({
  open,
  onClose,
  story,
  coupleLabel,
}: GuestCoupleStorySheetProps) {
  const { t } = useWeddingLocale();
  const [activeSection, setActiveSection] = useState<'story' | 'family'>('story');
  const [familySide, setFamilySide] = useState<'bride' | 'groom'>('bride');

  const milestones = useMemo(
    () =>
      [...(story?.milestones || [])].sort(
        (a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0)
      ),
    [story?.milestones]
  );

  const sidePeople = useMemo(() => {
    const all = [...(story?.keyPeople || [])].sort(
      (a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0)
    );
    return all.filter((p) => p.side === familySide);
  }, [story?.keyPeople, familySide]);

  return (
    <GuestBottomSheet
      open={open}
      onClose={onClose}
      title={t('label_our_story_family')}
      subtitle={story?.headline?.trim() || coupleLabel}
      maxWidth="lg"
    >
      {/* Top 2-Tab Switcher (No 6th Dock Tab) */}
      <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30">
        <button
          type="button"
          onClick={() => setActiveSection('story')}
          className={`min-h-[44px] rounded-full text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            activeSection === 'story'
              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
              : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
          }`}
        >
          <HeartHandshake className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('tab_our_story')}</span>
        </button>
        <button
          type="button"
          onClick={() => setActiveSection('family')}
          className={`min-h-[44px] rounded-full text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer transition-colors ${
            activeSection === 'family'
              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
              : 'text-[color:var(--wed-ink)]/80 hover:bg-[color:var(--wed-surface)]'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span className="truncate">{t('tab_meet_families')}</span>
        </button>
      </div>

      {activeSection === 'story' ? (
        milestones.length === 0 ? (
          <div className="rounded-[24px] bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-6 text-center text-sm text-[color:var(--wed-muted-ink)]">
            {t('msg_story_empty')}
          </div>
        ) : (
          <ol className="relative space-y-4 before:content-[''] before:absolute before:left-[15px] before:top-4 before:bottom-4 before:w-[2px] before:bg-[color:var(--wed-accent)]/25">
            {milestones.map((m, idx) => (
              <li key={m.id || idx} className="relative pl-10">
                <span className="absolute left-0 top-3 w-8 h-8 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs font-bold flex items-center justify-center shadow-xs weds-tabular">
                  {idx + 1}
                </span>
                <article className="rounded-[22px] bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 overflow-hidden">
                  {m.photoUrl && (
                    <div className="w-full max-h-[240px] bg-black/5 overflow-hidden">
                      <img
                        src={m.photoUrl}
                        alt={m.title}
                        className="w-full h-48 sm:h-56 object-cover block"
                      />
                    </div>
                  )}
                  <div className="p-4 space-y-1.5">
                    {m.dateLabel && (
                      <span className="inline-flex items-center gap-1 rounded-full px-2.5 py-0.5 text-[11px] font-semibold bg-[color:var(--wed-primary)]/12 text-[color:var(--wed-primary)]">
                        <CalendarHeart className="w-3 h-3 shrink-0" />
                        <span>{m.dateLabel}</span>
                      </span>
                    )}
                    <h4 className="weds-editorial-heading text-lg font-semibold text-[color:var(--wed-ink)] leading-snug">
                      {m.title}
                    </h4>
                    {m.description && (
                      <p className="text-xs sm:text-sm text-[color:var(--wed-muted-ink)] leading-relaxed">
                        {m.description}
                      </p>
                    )}
                  </div>
                </article>
              </li>
            ))}
          </ol>
        )
      ) : (
        <div className="space-y-4">
          {/* Bride's Side | Groom's Side Pill Toggle */}
          <div className="flex items-center gap-2">
            <button
              type="button"
              onClick={() => setFamilySide('bride')}
              className={`min-h-[44px] flex-1 px-4 rounded-full text-xs sm:text-sm font-semibold border cursor-pointer transition-colors ${
                familySide === 'bride'
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                  : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/35'
              }`}
            >
              {t('label_brides_side')}
            </button>
            <button
              type="button"
              onClick={() => setFamilySide('groom')}
              className={`min-h-[44px] flex-1 px-4 rounded-full text-xs sm:text-sm font-semibold border cursor-pointer transition-colors ${
                familySide === 'groom'
                  ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                  : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/35'
              }`}
            >
              {t('label_grooms_side')}
            </button>
          </div>

          {sidePeople.length === 0 ? (
            <div className="rounded-[24px] bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-6 text-center text-sm text-[color:var(--wed-muted-ink)]">
              {t('msg_family_empty')}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              {sidePeople.map((person, idx) => (
                <article
                  key={person.id || idx}
                  className="rounded-[22px] bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3.5 flex items-start gap-3"
                >
                  {person.photoUrl ? (
                    <img
                      src={person.photoUrl}
                      alt={person.name}
                      className="w-14 h-14 rounded-2xl object-cover shrink-0 border border-[color:var(--wed-accent)]/30"
                    />
                  ) : (
                    <div className="w-14 h-14 rounded-2xl bg-[color:var(--wed-primary)]/14 text-[color:var(--wed-primary)] font-semibold text-base flex items-center justify-center shrink-0">
                      {getInitials(person.name)}
                    </div>
                  )}
                  <div className="min-w-0 flex-1 space-y-1">
                    <span className="inline-block rounded-full px-2 py-0.5 text-[10.5px] font-semibold bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)]">
                      {person.relationLabel}
                    </span>
                    <h4 className="weds-editorial-heading text-base font-semibold text-[color:var(--wed-ink)] leading-snug break-words">
                      {person.name}
                    </h4>
                    {person.shortBio && (
                      <p className="text-xs text-[color:var(--wed-muted-ink)] leading-snug">
                        {person.shortBio}
                      </p>
                    )}
                  </div>
                </article>
              ))}
            </div>
          )}
        </div>
      )}
    </GuestBottomSheet>
  );
}

