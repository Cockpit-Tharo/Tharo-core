'use client';

import React, { useEffect, useState } from 'react';
import { Check, Copy, Heart, MapPin, Phone, Send, Sparkles } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import type { RoyalHaveliStoryModel } from './RoyalHaveliAdapter';

function computeCountdown(targetIso: string) {
  const targetMs = new Date(targetIso).getTime();
  if (!Number.isFinite(targetMs)) {
    return { mode: 'upcoming' as const, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const diff = targetMs - Date.now();
  if (diff <= -86_400_000) {
    return { mode: 'past' as const, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  if (diff <= 0) {
    return { mode: 'today' as const, days: 0, hours: 0, minutes: 0, seconds: 0 };
  }
  const totalSec = Math.floor(diff / 1000);
  return {
    mode: 'upcoming' as const,
    days: Math.floor(totalSec / 86400),
    hours: Math.floor((totalSec % 86400) / 3600),
    minutes: Math.floor((totalSec % 3600) / 60),
    seconds: totalSec % 60,
  };
}

export function RoyalHaveliCountdownBanner({
  startDate,
  partner1,
  partner2,
}: {
  startDate: string;
  partner1: string;
  partner2: string;
}) {
  const [countdown, setCountdown] = useState<ReturnType<typeof computeCountdown> | null>(null);

  useEffect(() => {
    const sync = () => setCountdown(computeCountdown(startDate));
    const init = window.setTimeout(sync, 0);
    const id = window.setInterval(sync, 1000);
    return () => {
      window.clearTimeout(init);
      window.clearInterval(id);
    };
  }, [startDate]);

  if (countdown?.mode === 'past') return null;

  return (
    <div className="rounded-[24px] bg-[#FAF5EB] border border-[#C69749]/45 px-5 py-5 text-center space-y-3 shadow-[0_14px_40px_-24px_rgba(46,20,2,0.22)]">
      <p className="rh-font-display text-[10.5px] tracking-[0.22em] uppercase text-[#8B1E24] font-semibold">
        {countdown?.mode === 'today'
          ? 'Celebrations Begin Today'
          : `Counting Down to ${partner1} & ${partner2}`}
      </p>
      {(!countdown || countdown.mode === 'upcoming') && (
        <div className="grid grid-cols-4 gap-2 max-w-sm mx-auto">
          {[
            { val: countdown ? String(countdown.days).padStart(2, '0') : '--', label: 'Days' },
            { val: countdown ? String(countdown.hours).padStart(2, '0') : '--', label: 'Hours' },
            { val: countdown ? String(countdown.minutes).padStart(2, '0') : '--', label: 'Mins' },
            { val: countdown ? String(countdown.seconds).padStart(2, '0') : '--', label: 'Secs' },
          ].map((box) => (
            <div
              key={box.label}
              className="rounded-2xl bg-[#FFFDF9] border border-[#C69749]/35 py-2.5 px-1"
            >
              <p className="rh-font-serif text-2xl sm:text-3xl font-semibold text-[#2E1402] weds-tabular leading-none">
                {box.val}
              </p>
              <p className="text-[10px] uppercase tracking-[0.14em] text-[#6B4E4F] mt-1 font-medium">
                {box.label}
              </p>
            </div>
          ))}
        </div>
      )}
    </div>
  );
}

export function RoyalHaveliLineageCard({ model }: { model: RoyalHaveliStoryModel }) {
  const lin = model.etiquette.familyLineage;
  if (!lin?.enabled) return null;

  return (
    <div className="rounded-[26px] bg-[#FAF5EB] border border-[#C69749]/45 p-5 sm:p-7 space-y-5 text-center shadow-[0_16px_46px_-24px_rgba(46,20,2,0.25)]">
      <div className="space-y-1">
        <p className="rh-font-display text-[10.5px] tracking-[0.22em] uppercase text-[#8B1E24] font-semibold">
          With Reverence &amp; Family Blessings
        </p>
        <h3 className="rh-font-script text-3xl sm:text-4xl text-[#2E1402]">
          {model.partner1} &amp; {model.partner2}
        </h3>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 text-left">
        <div className="rounded-2xl bg-[#FFFDF9] border border-[#C69749]/30 p-4 space-y-1.5">
          <p className="rh-font-display text-[10px] tracking-[0.16em] uppercase text-[#8B1E24] font-semibold">
            {model.partner1}
          </p>
          {lin.brideRelationLine && (
            <p className="text-xs font-semibold text-[#2E1402]">{lin.brideRelationLine}</p>
          )}
          {(lin.brideGrandparents || []).map((gp, i) => (
            <p key={i} className="text-[11px] text-[#5E4229]">
              {gp}
            </p>
          ))}
          {lin.brideSiblings && (
            <p className="text-[11px] text-[#6B4E4F] italic pt-0.5">{lin.brideSiblings}</p>
          )}
        </div>

        <div className="rounded-2xl bg-[#FFFDF9] border border-[#C69749]/30 p-4 space-y-1.5">
          <p className="rh-font-display text-[10px] tracking-[0.16em] uppercase text-[#8B1E24] font-semibold">
            {model.partner2}
          </p>
          {lin.groomRelationLine && (
            <p className="text-xs font-semibold text-[#2E1402]">{lin.groomRelationLine}</p>
          )}
          {(lin.groomGrandparents || []).map((gp, i) => (
            <p key={i} className="text-[11px] text-[#5E4229]">
              {gp}
            </p>
          ))}
          {lin.groomSiblings && (
            <p className="text-[11px] text-[#6B4E4F] italic pt-0.5">{lin.groomSiblings}</p>
          )}
        </div>
      </div>

      {Array.isArray(lin.multiCitySchedule) && lin.multiCitySchedule.length > 0 && (
        <div className="flex flex-wrap items-center justify-center gap-2 pt-1">
          {lin.multiCitySchedule.map((row, idx) => (
            <span
              key={idx}
              className="px-3 py-1 rounded-full bg-[#FFFDF9] border border-[#C69749]/35 text-[11px] font-medium text-[#2E1402] inline-flex items-center gap-1"
            >
              <MapPin className="w-3 h-3 text-[#8B1E24]" />
              <span>{row.dates}</span>
              {row.cityVenue && <span className="text-[#6B4E4F]">· {row.cityVenue}</span>}
            </span>
          ))}
        </div>
      )}
    </div>
  );
}

export function RoyalHaveliCoupleTriviaCard({ model }: { model: RoyalHaveliStoryModel }) {
  const game = model.triviaGame;
  const fallbackQuestions: Array<{
    questionId: string;
    prompt: string;
    options: string[];
    selectedOptionIndex?: number;
  }> = [
    {
      questionId: 'preview-1',
      prompt: `Who took longer to say "I do" to wedding planning?`,
      options: [model.partner1, model.partner2, 'Both at once'],
    },
    {
      questionId: 'preview-2',
      prompt: 'Who owns the Sangeet dance floor first?',
      options: [model.partner1, model.partner2, 'The Cousins'],
    },
    {
      questionId: 'preview-3',
      prompt: 'Who picks the honeymoon destination?',
      options: [model.partner1, model.partner2, 'Rock-Paper-Scissors'],
    },
    {
      questionId: 'preview-4',
      prompt: 'Midnight craving after Pheras?',
      options: ['Masala Chai', 'Ice Cream', 'Street Chaat'],
    },
  ];
  const questions = game?.questions?.length ? game.questions.slice(0, 4) : fallbackQuestions;
  const [selected, setSelected] = useState<Record<string, number>>(() => {
    const init: Record<string, number> = {};
    for (const q of questions) {
      if (typeof q.selectedOptionIndex === 'number') {
        init[q.questionId] = q.selectedOptionIndex;
      }
    }
    return init;
  });
  const [submittedScore, setSubmittedScore] = useState<number | null>(
    typeof game?.myScore === 'number' ? game.myScore : null
  );
  const [busy, setBusy] = useState(false);

  if (model.etiquette.showTrivia === false) return null;

  const handleVote = async (qId: string, optionIdx: number) => {
    const next = { ...selected, [qId]: optionIdx };
    setSelected(next);
    if (!model.isVerified || !game?._id) return;
    setBusy(true);
    try {
      const payload = {
        answers: Object.entries(next).map(([questionId, selectedOptionIndex]) => ({
          questionId,
          selectedOptionIndex,
        })),
      };
      const url = `/guest/portal/${encodeURIComponent(model.slug)}/me/games/${encodeURIComponent(
        game._id
      )}/submit`;
      const res = await weddingApiFetch<{ score?: number }>(url, {
        method: 'POST',
        body: JSON.stringify(payload),
      });
      if (typeof res?.score === 'number') setSubmittedScore(res.score);
    } catch {
      // Preserve local optimistic selection quietly
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="rounded-[26px] bg-[#FAF5EB] border border-[#C69749]/45 p-5 sm:p-7 space-y-5 shadow-[0_16px_46px_-24px_rgba(46,20,2,0.22)]">
      <div className="text-center space-y-1">
        <p className="rh-font-display text-[10.5px] tracking-[0.22em] uppercase text-[#8B1E24] font-semibold">
          {game?.title || 'Place Your Bets · Couple Trivia'}
        </p>
        <h3 className="rh-font-serif text-3xl font-semibold text-[#2E1402]">
          How Well Do You Know {model.partner1} &amp; {model.partner2}?
        </h3>
        {submittedScore !== null && (
          <p className="text-xs font-semibold text-[#8B1E24] inline-flex items-center gap-1 pt-0.5">
            <Sparkles className="w-3.5 h-3.5" />
            <span>Your Trivia Score: {submittedScore} pts</span>
          </p>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
        {questions.map((q, idx) => {
          const picked = selected[q.questionId];
          return (
            <div
              key={q.questionId}
              className="rounded-2xl bg-[#FFFDF9] border border-[#C69749]/40 p-4 space-y-3"
            >
              <div className="flex items-start justify-between gap-2">
                <span className="px-2 py-0.5 rounded-full bg-[#8B1E24] text-[#FFFDF7] text-[9.5px] font-bold tracking-wider uppercase">
                  Card 0{idx + 1}
                </span>
                {picked !== undefined && (
                  <Check className="w-4 h-4 text-[#1B5E43] shrink-0" />
                )}
              </div>
              <p className="rh-font-serif text-lg font-semibold text-[#2E1402] leading-snug">
                {q.prompt}
              </p>
              <div className="flex flex-wrap gap-1.5">
                {q.options.map((opt, oIdx) => (
                  <button
                    key={opt}
                    type="button"
                    disabled={busy}
                    onClick={() => void handleVote(q.questionId, oIdx)}
                    className={`min-h-[34px] px-3 rounded-full text-[11px] font-semibold cursor-pointer transition-colors ${
                      picked === oIdx
                        ? 'bg-[#8B1E24] text-[#FFFDF7]'
                        : 'bg-[#FAF5EB] border border-[#C69749]/40 text-[#3C2F2F] hover:border-[#8B1E24]/50'
                    }`}
                  >
                    {opt}
                  </button>
                ))}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

export function RoyalHaveliSplitContactsCard({ model }: { model: RoyalHaveliStoryModel }) {
  const [copiedPhone, setCopiedPhone] = useState<string | null>(null);
  const sideContacts = model.etiquette.sideContacts || [];
  const brideContacts = sideContacts.filter((c) => c.side === 'bride');
  const groomContacts = sideContacts.filter((c) => c.side === 'groom');

  if (sideContacts.length === 0) return null;

  const copyNumber = (phone: string) => {
    void navigator.clipboard?.writeText(phone);
    setCopiedPhone(phone);
    window.setTimeout(() => setCopiedPhone(null), 1800);
  };

  const renderGroup = (title: string, list: typeof sideContacts) => {
    if (list.length === 0) return null;
    return (
      <div className="space-y-2">
        <p className="text-[11px] font-semibold uppercase tracking-wider text-[#8B1E24]">
          {title}
        </p>
        {list.map((c, idx) => (
          <div
            key={`${c.name}-${idx}`}
            className="rounded-xl p-3 bg-[#FFFDF9] border border-[#C69749]/30 flex flex-wrap items-center justify-between gap-2 text-xs"
          >
            <div>
              <p className="font-semibold text-[#2E1402]">{c.name}</p>
              <p className="text-[#6B4E4F] weds-tabular">
                {c.role ? `${c.role} · ` : ''}
                {c.phone}
              </p>
            </div>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => copyNumber(c.phone)}
                className="min-h-[34px] px-2.5 rounded-full border border-[#C69749]/40 text-[#2E1402] font-semibold inline-flex items-center gap-1 cursor-pointer"
              >
                {copiedPhone === c.phone ? (
                  <>
                    <Check className="w-3 h-3 text-[#1B5E43]" />
                    <span>Copied</span>
                  </>
                ) : (
                  <>
                    <Copy className="w-3 h-3 text-[#8B1E24]" />
                    <span>Copy</span>
                  </>
                )}
              </button>
              <a
                href={`tel:${c.phone}`}
                className="min-h-[34px] px-2.5 rounded-full border border-[#C69749]/40 text-[#2E1402] font-semibold inline-flex items-center gap-1"
              >
                <Phone className="w-3 h-3 text-[#8B1E24]" />
                <span>Call</span>
              </a>
              <a
                href={`https://wa.me/${c.phone.replace(/\D/g, '')}`}
                target="_blank"
                rel="noreferrer"
                className="min-h-[34px] px-2.5 rounded-full bg-[#8B1E24] text-[#FFFDF7] font-semibold inline-flex items-center gap-1"
              >
                <Send className="w-3 h-3" />
                <span>WhatsApp</span>
              </a>
            </div>
          </div>
        ))}
      </div>
    );
  };

  return (
    <div className="rounded-[24px] bg-[#FAF5EB] border border-[#C69749]/40 p-5 space-y-4">
      <h3 className="rh-font-serif text-2xl font-semibold text-[#2E1402]">
        We&rsquo;re a Call Away
      </h3>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {renderGroup(`${model.partner1}'s Family`, brideContacts)}
        {renderGroup(`${model.partner2}'s Family`, groomContacts)}
      </div>
    </div>
  );
}

export function RoyalHaveliClosingHierarchyBlock({
  model,
}: {
  model: RoyalHaveliStoryModel;
}) {
  const ch = model.etiquette.closingHierarchy;
  const giftText =
    model.rsvpConfig.giftPolicy === 'blessings_only'
      ? 'No gifts, only your heartfelt blessings'
      : model.rsvpConfig.giftPolicy === 'no_boxed_gifts'
        ? 'No boxed gifts please'
        : model.rsvpConfig.giftPolicy === 'custom' && model.rsvpConfig.giftPolicyNote
          ? model.rsvpConfig.giftPolicyNote
          : '';

  const hasLists =
    (ch?.invitees?.length || 0) > 0 ||
    (ch?.bestWishes?.length || 0) > 0 ||
    (ch?.withLove?.length || 0) > 0;

  if (!hasLists && !giftText && !ch?.closingMessage) return null;

  return (
    <div className="rounded-[24px] bg-[#FAF5EB] border border-[#C69749]/40 p-5 sm:p-6 max-w-2xl mx-auto space-y-4 text-center">
      {hasLists && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
          {(ch?.invitees?.length || 0) > 0 && (
            <div className="space-y-1">
              <p className="rh-font-display text-[10px] tracking-[0.18em] uppercase text-[#8B1E24] font-semibold">
                Invitees
              </p>
              {ch!.invitees!.map((name, i) => (
                <p key={i} className="text-xs text-[#2E1402]">
                  {name}
                </p>
              ))}
            </div>
          )}
          {(ch?.bestWishes?.length || 0) > 0 && (
            <div className="space-y-1">
              <p className="rh-font-display text-[10px] tracking-[0.18em] uppercase text-[#8B1E24] font-semibold">
                Best Wishes
              </p>
              {ch!.bestWishes!.map((name, i) => (
                <p key={i} className="text-xs text-[#2E1402]">
                  {name}
                </p>
              ))}
            </div>
          )}
          {(ch?.withLove?.length || 0) > 0 && (
            <div className="space-y-1">
              <p className="rh-font-display text-[10px] tracking-[0.18em] uppercase text-[#8B1E24] font-semibold">
                With Love
              </p>
              {ch!.withLove!.map((name, i) => (
                <p key={i} className="text-xs text-[#2E1402]">
                  {name}
                </p>
              ))}
            </div>
          )}
        </div>
      )}

      {ch?.closingMessage && (
        <p className="rh-font-serif italic text-sm text-[#5E4229]">{ch.closingMessage}</p>
      )}

      {giftText && (
        <p className="text-xs font-medium text-[#8B1E24] inline-flex items-center justify-center gap-1.5">
          <Heart className="w-3.5 h-3.5 fill-current" />
          <span>({giftText})</span>
        </p>
      )}
    </div>
  );
}
