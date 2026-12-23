'use client';

import React, { useCallback, useEffect, useState } from 'react';
import { Gamepad2, Plus, Save, Trash2 } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';

interface TriviaQuestionDraft {
  questionId: string;
  prompt: string;
  options: [string, string, string];
  correctOptionIndex: number;
}

interface PlannerCoupleTriviaPanelProps {
  weddingId: string;
}

interface GameRecord {
  _id: string;
  type: 'trivia' | 'predictions' | 'this_or_that';
  title?: string;
  isEnabled?: boolean;
  questions?: Array<{
    questionId?: string;
    prompt?: string;
    options?: string[];
    correctOptionIndex?: number;
  }>;
}

export function PlannerCoupleTriviaPanel({ weddingId }: PlannerCoupleTriviaPanelProps) {
  const [games, setGames] = useState<GameRecord[]>([]);
  const [loading, setLoading] = useState(true);
  const [editingGameId, setEditingGameId] = useState<string | null>(null);
  const [title, setTitle] = useState('Place Your Bets · Couple Trivia');
  const [gameType, setGameType] = useState<'trivia' | 'predictions' | 'this_or_that'>('trivia');
  const [isEnabled, setIsEnabled] = useState(true);
  const [questions, setQuestions] = useState<TriviaQuestionDraft[]>([
    {
      questionId: 'q1',
      prompt: 'Who said "I love you" first?',
      options: ['Bride', 'Groom', 'At the same time'],
      correctOptionIndex: 0,
    },
    {
      questionId: 'q2',
      prompt: 'Who takes longer to get dressed for Sangeet?',
      options: ['Bride', 'Groom', 'Depends on the lehenga'],
      correctOptionIndex: 1,
    },
  ]);
  const [saving, setSaving] = useState(false);
  const [feedback, setFeedback] = useState<string | null>(null);

  const hydrateFromGames = useCallback((list: GameRecord[]) => {
    setGames(list);
    const firstTrivia = list.find((g) => ['trivia', 'predictions', 'this_or_that'].includes(g.type));
    if (firstTrivia) {
      setEditingGameId(String(firstTrivia._id));
      setTitle(firstTrivia.title || 'Couple Trivia');
      setGameType(firstTrivia.type || 'trivia');
      setIsEnabled(firstTrivia.isEnabled !== false);
      if (Array.isArray(firstTrivia.questions) && firstTrivia.questions.length > 0) {
        setQuestions(
          firstTrivia.questions.map((q, idx) => ({
            questionId: q.questionId || `q${idx + 1}`,
            prompt: q.prompt || '',
            options: [
              q.options?.[0] || 'Bride',
              q.options?.[1] || 'Groom',
              q.options?.[2] || 'Both',
            ],
            correctOptionIndex: Number.isFinite(Number(q.correctOptionIndex))
              ? Number(q.correctOptionIndex)
              : 0,
          }))
        );
      }
    }
  }, []);

  const reloadGames = useCallback(async () => {
    try {
      const res = await weddingApiFetch<{ games?: GameRecord[] }>(
        `/planner/weddings/${encodeURIComponent(weddingId)}/games`
      );
      hydrateFromGames(Array.isArray(res?.games) ? res.games : []);
    } catch {
      // Quiet fallback
    } finally {
      setLoading(false);
    }
  }, [weddingId, hydrateFromGames]);

  useEffect(() => {
    let active = true;
    weddingApiFetch<{ games?: GameRecord[] }>(
      `/planner/weddings/${encodeURIComponent(weddingId)}/games`
    )
      .then((res) => {
        if (!active) return;
        hydrateFromGames(Array.isArray(res?.games) ? res.games : []);
      })
      .catch(() => {})
      .finally(() => {
        if (active) setLoading(false);
      });
    return () => {
      active = false;
    };
  }, [weddingId, hydrateFromGames]);

  const handleSave = async () => {
    const cleaned = questions
      .map((q, idx) => ({
        questionId: q.questionId || `q${idx + 1}`,
        prompt: q.prompt.trim(),
        options: q.options.map((o) => o.trim()).filter(Boolean),
        correctOptionIndex: q.correctOptionIndex,
      }))
      .filter((q) => q.prompt && q.options.length >= 2);
    if (cleaned.length === 0) {
      setFeedback('Add at least one trivia question with 2+ options.');
      return;
    }
    setSaving(true);
    setFeedback(null);
    try {
      if (editingGameId) {
        await weddingApiFetch(
          `/planner/weddings/${encodeURIComponent(weddingId)}/games/${encodeURIComponent(editingGameId)}/control`,
          {
            method: 'PATCH',
            body: JSON.stringify({
              title: title.trim() || 'Couple Trivia',
              isEnabled,
              questions: cleaned,
            }),
          }
        );
      } else {
        const res = await weddingApiFetch<{ game?: GameRecord }>(
          `/planner/weddings/${encodeURIComponent(weddingId)}/games`,
          {
            method: 'POST',
            body: JSON.stringify({
              type: gameType,
              title: title.trim() || 'Couple Trivia',
              isEnabled,
              questions: cleaned,
            }),
          }
        );
        if (res?.game?._id) setEditingGameId(String(res.game._id));
      }
      setFeedback('Couple Trivia saved live to guest portals & Royal Haveli!');
      await reloadGames();
    } catch (err: unknown) {
      setFeedback(err instanceof Error ? err.message : 'Unable to save trivia game.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <section className="salon-tahoe-grid-card rounded-2xl p-4 space-y-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
            <Gamepad2 className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
            <span>Couple Trivia &amp; &ldquo;Place Your Bets&rdquo;</span>
          </h4>
          <p className="text-[11px] text-slate-500 dark:text-zinc-400">
            Powers the interactive wax-envelope quiz card in Royal Haveli and Guest Moments.
          </p>
        </div>
        <button
          type="button"
          onClick={handleSave}
          disabled={saving || loading}
          className="h-8 px-3 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
        >
          <Save className="w-3.5 h-3.5" />
          <span>{saving ? 'Saving…' : editingGameId ? 'Update Trivia' : 'Create Trivia'}</span>
        </button>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <input
          type="text"
          value={title}
          onChange={(e) => setTitle(e.target.value)}
          placeholder="Card Title"
          className={`${WEDDING_SLATE_INPUT_CLASS} sm:col-span-2`}
        />
        <SalonSelect
          aria-label="Game style"
          value={gameType}
          onChange={(e) =>
            setGameType(e.target.value as 'trivia' | 'predictions' | 'this_or_that')
          }
          className="h-9 rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
        >
          <option value="trivia">Couple Trivia</option>
          <option value="predictions">Predictions</option>
          <option value="this_or_that">This or That</option>
        </SalonSelect>
      </div>

      <WeddingTahoeToggle
        compact
        checked={isEnabled}
        onChange={setIsEnabled}
        label="Show Trivia Card to Guests"
      />

      <div className="space-y-2">
        {questions.map((q, idx) => (
          <div
            key={q.questionId}
            className="rounded-xl p-2.5 bg-slate-50/85 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/10 space-y-2"
          >
            <div className="flex items-center gap-2">
              <span className="text-[11px] font-bold text-teal-700 dark:text-teal-300 shrink-0">
                Q{idx + 1}
              </span>
              <input
                type="text"
                value={q.prompt}
                onChange={(e) =>
                  setQuestions((prev) =>
                    prev.map((item, i) => (i === idx ? { ...item, prompt: e.target.value } : item))
                  )
                }
                placeholder="Enter fun couple question..."
                className="flex-1 h-8 rounded-lg bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
              />
              {questions.length > 1 && (
                <button
                  type="button"
                  onClick={() => setQuestions((prev) => prev.filter((_, i) => i !== idx))}
                  className="w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer"
                  aria-label="Remove trivia question"
                >
                  <Trash2 className="w-3.5 h-3.5" />
                </button>
              )}
            </div>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-1.5">
              {q.options.map((opt, oIdx) => (
                <div key={oIdx} className="flex items-center gap-1">
                  <input
                    type="radio"
                    name={`correct-${q.questionId}`}
                    checked={q.correctOptionIndex === oIdx}
                    onChange={() =>
                      setQuestions((prev) =>
                        prev.map((item, i) =>
                          i === idx ? { ...item, correctOptionIndex: oIdx } : item
                        )
                      )
                    }
                    title="Mark right answer"
                  />
                  <input
                    type="text"
                    value={opt}
                    onChange={(e) =>
                      setQuestions((prev) =>
                        prev.map((item, i) => {
                          if (i !== idx) return item;
                          const nextOpts = [...item.options] as [string, string, string];
                          nextOpts[oIdx] = e.target.value;
                          return { ...item, options: nextOpts };
                        })
                      )
                    }
                    placeholder={`Option ${oIdx + 1}`}
                    className="flex-1 h-7 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-[11px]"
                  />
                </div>
              ))}
            </div>
          </div>
        ))}
        {questions.length < 6 && (
          <button
            type="button"
            onClick={() =>
              setQuestions((prev) => [
                ...prev,
                {
                  questionId: `q_${Date.now().toString(36)}`,
                  prompt: '',
                  options: ['Bride', 'Groom', 'Both'],
                  correctOptionIndex: 0,
                },
              ])
            }
            className="w-full h-8 rounded-xl border border-dashed border-slate-300 dark:border-white/20 text-xs font-semibold text-teal-700 dark:text-teal-300 inline-flex items-center justify-center gap-1.5 cursor-pointer"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Trivia Question ({games.length} active games)</span>
          </button>
        )}
      </div>

      {feedback && (
        <p className="text-[11px] font-medium text-teal-800 dark:text-teal-200">{feedback}</p>
      )}
    </section>
  );
}
