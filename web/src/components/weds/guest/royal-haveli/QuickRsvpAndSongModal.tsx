'use client';

import React, { useState } from 'react';
import { X, Check, Music2, Sparkles, ChevronLeft, ChevronRight, Lock } from 'lucide-react';
import { ROYAL_HAVELI_ASSETS } from './assets';
import type {
  RoyalHaveliCeremonyItem,
  RoyalHaveliMediaItem,
  RoyalHaveliStoryModel,
} from './RoyalHaveliAdapter';
import { SafeHeritageImage } from './SafeHeritageImage';

interface QuickRsvpModalProps {
  open: boolean;
  ceremony: RoyalHaveliCeremonyItem | null;
  model: RoyalHaveliStoryModel;
  onClose: () => void;
  onRequestAuth: () => void;
  onSubmitCeremonyRsvp: (params: {
    ceremonyId: string;
    memberDecisions: Record<string, 'attending' | 'declined'>;
    dietaryByMember: Record<string, string>;
    beverageByMember?: Record<string, string>;
    rsvpAnswers?: Record<string, string | boolean | string[]>;
  }) => Promise<void>;
}

function QuickCeremonyRsvpForm({
  ceremony,
  model,
  onClose,
  onSubmitCeremonyRsvp,
}: {
  ceremony: RoyalHaveliCeremonyItem;
  model: RoyalHaveliStoryModel;
  onClose: () => void;
  onSubmitCeremonyRsvp: QuickRsvpModalProps['onSubmitCeremonyRsvp'];
}) {
  const [decisions, setDecisions] = useState<Record<string, 'attending' | 'declined'>>(() => {
    const initDec: Record<string, 'attending' | 'declined'> = {};
    for (const m of model.members) {
      initDec[m.memberId] = m.ceremonyRsvps[ceremony.id] === 'declined' ? 'declined' : 'attending';
    }
    return initDec;
  });
  const [dietary, setDietary] = useState<Record<string, string>>(() => {
    const initDiet: Record<string, string> = {};
    for (const m of model.members) {
      initDiet[m.memberId] = m.dietaryTags[0] || model.mealTagOptions[0] || 'Veg';
    }
    return initDiet;
  });
  const [beverages, setBeverages] = useState<Record<string, string>>(() => {
    const initBev: Record<string, string> = {};
    for (const m of model.members) {
      initBev[m.memberId] = m.beverageChoice || '';
    }
    return initBev;
  });
  const scopedQuestions = (model.rsvpConfig.questions || []).filter(
    (q) =>
      q.enabled &&
      Array.isArray(q.ceremonyIds) &&
      q.ceremonyIds.includes(ceremony.id)
  );
  const [scopedAnswers, setScopedAnswers] = useState<Record<string, string | boolean | string[]>>(
    () => ({ ...(model.members[0]?.rsvpAnswers || {}) })
  );
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    setError(null);
    try {
      await onSubmitCeremonyRsvp({
        ceremonyId: ceremony.id,
        memberDecisions: decisions,
        dietaryByMember: dietary,
        beverageByMember: beverages,
        ...(scopedQuestions.length > 0 ? { rsvpAnswers: scopedAnswers } : {}),
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Unable to save ceremony RSVP right now.');
    } finally {
      setSaving(false);
    }
  };

  const bevOptions = (model.rsvpConfig.beverageConfig?.options || []).filter((o) => o.enabled);

  return (
    <form onSubmit={handleSave} className="flex-1 overflow-y-auto p-5 space-y-4">
      <p className="text-xs text-[#6B4E4F]">
        {ceremony.dateLabel} · {ceremony.timeLabel} · {ceremony.venueName}
      </p>

      <div className="space-y-2.5">
        {model.members.map((m) => {
          const st = decisions[m.memberId] || 'attending';
          return (
            <div
              key={m.memberId}
              className="rounded-2xl p-3.5 bg-[#F5EFE2]/80 border border-[#C69749]/30 space-y-2.5"
            >
              <div className="flex items-center justify-between gap-2">
                <span className="font-semibold text-sm text-[#2E1402]">{m.fullName}</span>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() =>
                      setDecisions((prev) => ({ ...prev, [m.memberId]: 'attending' }))
                    }
                    className={`min-h-[38px] px-3 rounded-full text-xs font-semibold inline-flex items-center gap-1 cursor-pointer transition-colors ${
                      st === 'attending'
                        ? 'bg-[#8B1E24] text-[#FFFDF7]'
                        : 'bg-white/75 border border-[#C69749]/35 text-[#3C2F2F]'
                    }`}
                  >
                    {st === 'attending' && <Check className="w-3.5 h-3.5" />}
                    <span>Attending</span>
                  </button>
                  <button
                    type="button"
                    onClick={() =>
                      setDecisions((prev) => ({ ...prev, [m.memberId]: 'declined' }))
                    }
                    className={`min-h-[38px] px-3 rounded-full text-xs font-semibold cursor-pointer transition-colors ${
                      st === 'declined'
                        ? 'bg-[#3C2F2F] text-[#FFFDF7]'
                        : 'bg-white/75 border border-[#C69749]/35 text-[#6B4E4F]'
                    }`}
                  >
                    Regret
                  </button>
                </div>
              </div>

              {st === 'attending' && (
                <div className="flex flex-wrap items-center gap-1.5">
                  {model.mealTagOptions.map((opt) => {
                    const selected = dietary[m.memberId] === opt;
                    return (
                      <button
                        key={opt}
                        type="button"
                        onClick={() =>
                          setDietary((prev) => ({ ...prev, [m.memberId]: opt }))
                        }
                        className={`min-h-[32px] px-2.5 rounded-full text-[11px] font-medium cursor-pointer transition-colors ${
                          selected
                            ? 'bg-[#C69749] text-[#24130B] font-semibold'
                            : 'bg-white/70 border border-[#C69749]/25 text-[#5E4229]'
                        }`}
                      >
                        {opt}
                      </button>
                    );
                  })}
                </div>
              )}

              {st === 'attending' && model.rsvpConfig.beverageConfig?.enabled && bevOptions.length > 0 && (
                <div className="flex flex-wrap items-center gap-1.5 pt-1 border-t border-[#C69749]/20">
                  {bevOptions.map((b) => (
                    <button
                      key={b.key}
                      type="button"
                      onClick={() => setBeverages((prev) => ({ ...prev, [m.memberId]: b.label }))}
                      className={`min-h-[28px] px-2.5 rounded-full text-[10.5px] font-medium cursor-pointer ${
                        beverages[m.memberId] === b.label
                          ? 'bg-[#8B1E24] text-[#FFFDF7] font-semibold'
                          : 'bg-white/70 border border-[#C69749]/25 text-[#5E4229]'
                      }`}
                    >
                      {b.label}
                    </button>
                  ))}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {scopedQuestions.length > 0 && (
        <div className="space-y-2.5 pt-1">
          {scopedQuestions.map((q) => {
            const val = scopedAnswers[q.key];
            return (
              <div
                key={q.key}
                className="rounded-2xl p-3 bg-[#FFFDF9] border border-[#C69749]/35 space-y-2"
              >
                <p className="text-xs font-semibold text-[#2E1402]">{q.label}</p>
                {q.type === 'boolean' && (
                  <div className="flex gap-1.5">
                    {[
                      { l: 'Yes', v: true },
                      { l: 'No', v: false },
                    ].map((opt) => (
                      <button
                        key={opt.l}
                        type="button"
                        onClick={() => setScopedAnswers((prev) => ({ ...prev, [q.key]: opt.v }))}
                        className={`min-h-[30px] px-3.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                          val === opt.v
                            ? 'bg-[#8B1E24] text-[#FFFDF7]'
                            : 'bg-[#FAF5EB] border border-[#C69749]/35 text-[#3C2F2F]'
                        }`}
                      >
                        {opt.l}
                      </button>
                    ))}
                  </div>
                )}
                {q.type === 'text' && (
                  <input
                    type="text"
                    value={typeof val === 'string' ? val : ''}
                    onChange={(e) =>
                      setScopedAnswers((prev) => ({ ...prev, [q.key]: e.target.value }))
                    }
                    placeholder="Write your response..."
                    className="w-full h-9 rounded-xl px-3 text-xs bg-[#FAF5EB] border border-[#C69749]/40"
                  />
                )}
                {(q.type === 'single_choice' || q.type === 'multi_choice') && (
                  <div className="flex flex-wrap gap-1.5">
                    {(q.options || []).map((opt) => {
                      const active =
                        q.type === 'multi_choice'
                          ? Array.isArray(val) && val.includes(opt)
                          : val === opt;
                      return (
                        <button
                          key={opt}
                          type="button"
                          onClick={() => {
                            if (q.type === 'multi_choice') {
                              const arr = Array.isArray(val) ? val : [];
                              const next = active ? arr.filter((x) => x !== opt) : [...arr, opt];
                              setScopedAnswers((prev) => ({ ...prev, [q.key]: next }));
                            } else {
                              setScopedAnswers((prev) => ({ ...prev, [q.key]: opt }));
                            }
                          }}
                          className={`min-h-[30px] px-2.5 rounded-full text-[11px] font-semibold cursor-pointer ${
                            active
                              ? 'bg-[#8B1E24] text-[#FFFDF7]'
                              : 'bg-[#FAF5EB] border border-[#C69749]/35 text-[#3C2F2F]'
                          }`}
                        >
                          {opt}
                        </button>
                      );
                    })}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {error && <p className="text-xs font-medium text-[#8B1E24]">{error}</p>}

      <button
        type="submit"
        disabled={saving}
        className="w-full min-h-[48px] rounded-full bg-[#8B1E24] text-[#FFFDF7] font-semibold text-sm shadow-md hover:bg-[#73161B] transition-colors cursor-pointer disabled:opacity-60"
      >
        {saving ? 'Saving RSVP…' : `Confirm ${ceremony.title}`}
      </button>
    </form>
  );
}

export function QuickCeremonyRsvpModal({
  open,
  ceremony,
  model,
  onClose,
  onRequestAuth,
  onSubmitCeremonyRsvp,
}: QuickRsvpModalProps) {
  if (!open || !ceremony) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`RSVP for ${ceremony.title}`}
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/55 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[#F9F7F2] border border-[#C69749]/45 text-[#3C2F2F] shadow-2xl overflow-hidden max-h-[88dvh] flex flex-col">
        <div className="px-5 py-4 border-b border-[#C69749]/25 bg-[#F5EFE2] flex items-center justify-between gap-3">
          <div>
            <p className="rh-font-display text-[11px] uppercase tracking-[0.2em] text-[#8B1E24] font-semibold">
              Confirm Ceremony Attendance
            </p>
            <h3 className="rh-font-script text-3xl font-normal text-[#2E1402] leading-tight">
              {ceremony.title}
            </h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close RSVP dialog"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-black/5 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!model.isVerified || model.members.length === 0 ? (
          <div className="p-6 text-center space-y-4">
            <div className="w-12 h-12 rounded-full bg-[#8B1E24]/10 text-[#8B1E24] mx-auto flex items-center justify-center">
              <Lock className="w-5 h-5" />
            </div>
            <p className="text-sm text-[#3C2F2F] leading-relaxed">
              Verify with your family mobile number or invite code once to confirm seats for{' '}
              <strong>{ceremony.title}</strong>.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestAuth();
              }}
              className="w-full min-h-[48px] rounded-full bg-[#8B1E24] text-[#FFFDF7] font-semibold text-sm cursor-pointer"
            >
              Unlock Family Invitation
            </button>
          </div>
        ) : (
          <QuickCeremonyRsvpForm
            key={ceremony.id}
            ceremony={ceremony}
            model={model}
            onClose={onClose}
            onSubmitCeremonyRsvp={onSubmitCeremonyRsvp}
          />
        )}
      </div>
    </div>
  );
}

interface SongRequestModalProps {
  open: boolean;
  initialSong: string;
  initialOptIn: boolean;
  initialPerfNote: string;
  isVerified: boolean;
  onClose: () => void;
  onRequestAuth: () => void;
  onSubmitSong: (params: {
    songRequest: string;
    sangeetPerformanceOptIn: boolean;
    sangeetPerformanceNote: string;
  }) => Promise<void>;
}

function SongRequestForm({
  initialSong,
  initialOptIn,
  initialPerfNote,
  onClose,
  onSubmitSong,
}: {
  initialSong: string;
  initialOptIn: boolean;
  initialPerfNote: string;
  onClose: () => void;
  onSubmitSong: SongRequestModalProps['onSubmitSong'];
}) {
  const [songRequest, setSongRequest] = useState(initialSong);
  const [perfOptIn, setPerfOptIn] = useState(initialOptIn);
  const [perfNote, setPerfNote] = useState(initialPerfNote);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!songRequest.trim() && !perfOptIn) {
      setError('Enter a song title or opt in for a family Sangeet performance.');
      return;
    }
    setSaving(true);
    setError(null);
    try {
      await onSubmitSong({
        songRequest: songRequest.trim(),
        sangeetPerformanceOptIn: perfOptIn,
        sangeetPerformanceNote: perfNote.trim(),
      });
      onClose();
    } catch (err: unknown) {
      setError(err instanceof Error ? err.message : 'Could not save song request.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={handleSave} className="p-5 space-y-4">
      <label className="block space-y-1.5">
        <span className="text-xs font-medium text-[#D9CFC0]">
          Favourite Track for the Dance Floor
        </span>
        <input
          type="text"
          value={songRequest}
          onChange={(e) => setSongRequest(e.target.value)}
          placeholder="e.g. Gallan Goodiyaan / London Thumakda"
          className="w-full min-h-[46px] rounded-xl px-3.5 text-base bg-white/10 border border-[#C69749]/40 text-[#FFFDF7] placeholder:text-white/40 focus:outline-none focus:border-[#C69749]"
        />
      </label>

      <label className="flex items-start gap-3 p-3.5 rounded-2xl bg-white/5 border border-white/10 cursor-pointer">
        <input
          type="checkbox"
          checked={perfOptIn}
          onChange={(e) => setPerfOptIn(e.target.checked)}
          className="mt-1 h-4 w-4 accent-[#C69749]"
        />
        <span className="text-xs text-[#E5DEC9] leading-relaxed">
          Our family would love to prepare a short dance performance for the Sangeet evening
        </span>
      </label>

      {perfOptIn && (
        <label className="block space-y-1.5">
          <span className="text-xs font-medium text-[#D9CFC0]">Performers / Track Idea</span>
          <input
            type="text"
            value={perfNote}
            onChange={(e) => setPerfNote(e.target.value)}
            placeholder="Names & preferred medley track"
            className="w-full min-h-[46px] rounded-xl px-3.5 text-base bg-white/10 border border-[#C69749]/40 text-[#FFFDF7] placeholder:text-white/40 focus:outline-none focus:border-[#C69749]"
          />
        </label>
      )}

      {error && <p className="text-xs text-rose-300">{error}</p>}

      <button
        type="submit"
        disabled={saving}
        className="w-full min-h-[48px] rounded-full bg-[#C69749] text-[#131D35] font-semibold text-sm inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-60"
      >
        <Sparkles className="w-4 h-4" />
        <span>{saving ? 'Sending to DJ…' : 'Submit to Sangeet Playlist'}</span>
      </button>
    </form>
  );
}

export function SangeetSongRequestModal({
  open,
  initialSong,
  initialOptIn,
  initialPerfNote,
  isVerified,
  onClose,
  onRequestAuth,
  onSubmitSong,
}: SongRequestModalProps) {
  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Request a Sangeet Song"
      className="fixed inset-0 z-[130] flex items-end sm:items-center justify-center bg-black/65 backdrop-blur-xs p-0 sm:p-4"
    >
      <div className="w-full max-w-md rounded-t-[28px] sm:rounded-[28px] bg-[#131D35] border border-[#C69749]/45 text-[#FFFDF7] shadow-2xl overflow-hidden">
        <div className="px-5 py-4 border-b border-[#C69749]/25 flex items-center justify-between">
          <div className="flex items-center gap-2">
            <Music2 className="w-5 h-5 text-[#C69749]" />
            <h3 className="rh-font-serif text-2xl font-semibold">Request a Sangeet Song</h3>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close song request dialog"
            className="min-w-[44px] min-h-[44px] rounded-full hover:bg-white/10 inline-flex items-center justify-center cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {!isVerified ? (
          <div className="p-6 text-center space-y-4">
            <p className="text-sm text-[#D9CFC0]">
              Unlock your invitation once so our DJ &amp; family hosts can queue your track request under your family name.
            </p>
            <button
              type="button"
              onClick={() => {
                onClose();
                onRequestAuth();
              }}
              className="w-full min-h-[48px] rounded-full bg-[#C69749] text-[#131D35] font-semibold text-sm cursor-pointer"
            >
              Unlock Invitation to Request
            </button>
          </div>
        ) : (
          <SongRequestForm
            key={`${initialSong}-${initialOptIn}-${initialPerfNote}`}
            initialSong={initialSong}
            initialOptIn={initialOptIn}
            initialPerfNote={initialPerfNote}
            onClose={onClose}
            onSubmitSong={onSubmitSong}
          />
        )}
      </div>
    </div>
  );
}

interface MomentsLightboxProps {
  items: RoyalHaveliMediaItem[];
  activeIdx: number | null;
  onClose: () => void;
  onChangeIdx: (next: number) => void;
}

export function RoyalHaveliMomentsLightbox({
  items,
  activeIdx,
  onClose,
  onChangeIdx,
}: MomentsLightboxProps) {
  if (activeIdx === null || !items[activeIdx]) return null;
  const item = items[activeIdx];

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Couple Moments Gallery"
      className="fixed inset-0 z-[140] bg-black/92 backdrop-blur-md flex flex-col items-center justify-center p-4"
    >
      <button
        type="button"
        onClick={onClose}
        aria-label="Close gallery"
        className="absolute top-4 right-4 min-w-[44px] min-h-[44px] rounded-full bg-white/12 text-white inline-flex items-center justify-center cursor-pointer"
      >
        <X className="w-5 h-5" />
      </button>

      <div className="relative w-full max-w-2xl max-h-[76dvh] flex items-center justify-center">
        {item.mediaType === 'reel' ? (
          <video
            src={item.url}
            controls
            autoPlay
            playsInline
            className="max-h-[72dvh] max-w-full rounded-2xl border border-[#C69749]/35"
          />
        ) : (
          <div className="max-h-[72dvh] max-w-full rounded-2xl overflow-hidden border border-[#C69749]/35">
            <SafeHeritageImage
              src={item.url}
              fallbackSrc={item.fallbackUrl || ROYAL_HAVELI_ASSETS.posters.aanganDesktop}
              alt={item.caption || 'Wedding moment'}
              captionBadge={item.caption}
              className="max-h-[72dvh] max-w-full object-contain"
            />
          </div>
        )}
      </div>

      {item.caption && (
        <p className="mt-4 rh-font-serif text-lg text-[#F9F7F2] text-center max-w-lg">
          {item.caption}
        </p>
      )}

      {items.length > 1 && (
        <div className="mt-4 flex items-center gap-4">
          <button
            type="button"
            onClick={() => onChangeIdx((activeIdx - 1 + items.length) % items.length)}
            aria-label="Previous moment"
            className="min-w-[44px] min-h-[44px] rounded-full bg-white/12 text-white inline-flex items-center justify-center cursor-pointer"
          >
            <ChevronLeft className="w-5 h-5" />
          </button>
          <span className="text-xs text-white/75 weds-tabular">
            {activeIdx + 1} / {items.length}
          </span>
          <button
            type="button"
            onClick={() => onChangeIdx((activeIdx + 1) % items.length)}
            aria-label="Next moment"
            className="min-w-[44px] min-h-[44px] rounded-full bg-white/12 text-white inline-flex items-center justify-center cursor-pointer"
          >
            <ChevronRight className="w-5 h-5" />
          </button>
        </div>
      )}
    </div>
  );
}
