'use client';

import React, { useCallback, useEffect, useState } from 'react';
import {
  Camera,
  Check,
  CheckCircle2,
  Gamepad2,
  Lock,
  Sparkles,
  Trophy,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import {
  prepareMediaForUpload,
  putFileWithProgress,
} from '@/weds/lib/mediaUploadHelpers';

interface LeaderboardRow {
  householdId: string;
  familyName: string;
  side?: string;
  totalPoints: number;
  gamePoints: number;
  milestones?: {
    rsvpDone?: boolean;
    travelDone?: boolean;
    idUploaded?: boolean;
  };
}

interface GuestMomentsGamesPanelProps {
  slug: string;
  games: any[];
  householdId?: string;
  householdName?: string;
  isReadOnlyPreview?: boolean;
  reload: () => Promise<void>;
}

const GAME_TYPE_LABEL: Record<string, string> = {
  trivia: 'Couple Trivia',
  bingo: 'Wedding Bingo',
  predictions: 'Live Poll',
  this_or_that: 'This or That',
  ispy: 'Photo Scavenger',
};

export function GuestMomentsGamesPanel({
  slug,
  games,
  householdId,
  householdName,
  isReadOnlyPreview = false,
  reload,
}: GuestMomentsGamesPanelProps) {
  const [leaderboard, setLeaderboard] = useState<LeaderboardRow[]>([]);
  const [loadingBoard, setLoadingBoard] = useState(true);

  const [answersByGame, setAnswersByGame] = useState<Record<string, Record<string, any>>>({});
  const [bingoMarksByGame, setBingoMarksByGame] = useState<Record<string, string[]>>({});
  const [scavengerPhotoKey, setScavengerPhotoKey] = useState<Record<string, string>>({});
  const [uploadingScavengerId, setUploadingScavengerId] = useState<string | null>(null);
  const [submittingGameId, setSubmittingGameId] = useState<string | null>(null);
  const [gameFeedback, setGameFeedback] = useState<Record<string, { ok: boolean; text: string }>>({});

  const loadLeaderboard = useCallback(async () => {
    try {
      const res = await weddingApiFetch<{ leaderboard?: LeaderboardRow[] }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/games/leaderboard`
      );
      setLeaderboard(Array.isArray(res?.leaderboard) ? res.leaderboard : []);
    } catch {
      // Keep quiet offline
    } finally {
      setLoadingBoard(false);
    }
  }, [slug]);

  useEffect(() => {
    loadLeaderboard();
  }, [loadLeaderboard]);

  // Hydrate previously submitted answers cleanly
  useEffect(() => {
    const nextAns: Record<string, Record<string, any>> = {};
    const nextBingo: Record<string, string[]> = {};
    for (const g of games) {
      const gid = String(g._id);
      if (g.myResponse?.answers && typeof g.myResponse.answers === 'object') {
        nextAns[gid] = { ...g.myResponse.answers };
        if (g.type === 'bingo') {
          const marked = Array.isArray(g.myResponse.answers.markedTileIds)
            ? g.myResponse.answers.markedTileIds.map(String)
            : (g.bingoTiles || [])
                .filter((t: any, idx: number) =>
                  Boolean(g.myResponse.answers[t.tileId] || g.myResponse.answers[String(idx)])
                )
                .map((t: any) => String(t.tileId));
          nextBingo[gid] = marked;
        }
      }
    }
    setAnswersByGame((prev) => ({ ...nextAns, ...prev }));
    setBingoMarksByGame((prev) => ({ ...nextBingo, ...prev }));
  }, [games]);

  const handleToggleBingoTile = (gameId: string, tileId: string) => {
    setBingoMarksByGame((prev) => {
      const current = new Set(prev[gameId] || []);
      if (current.has(tileId)) current.delete(tileId);
      else current.add(tileId);
      return { ...prev, [gameId]: Array.from(current) };
    });
  };

  const handleScavengerPhoto = async (gameId: string, file: File | undefined) => {
    if (!file) return;
    setUploadingScavengerId(gameId);
    setGameFeedback((prev) => {
      const copy = { ...prev };
      delete copy[gameId];
      return copy;
    });
    try {
      const prepared = await prepareMediaForUpload(file);
      const signed = await weddingApiFetch<{ storageKey: string; uploadUrl: string }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/upload-url`,
        {
          method: 'POST',
          body: JSON.stringify({
            category: 'guest_cam',
            fileName: prepared.file.name,
            mimeType: prepared.mimeType,
          }),
        }
      );
      await putFileWithProgress(signed.uploadUrl, prepared.file, prepared.mimeType);
      setScavengerPhotoKey((prev) => ({ ...prev, [gameId]: signed.storageKey }));
      setGameFeedback((prev) => ({
        ...prev,
        [gameId]: { ok: true, text: 'Photo proof attached (+20 bonus points on submit).' },
      }));
    } catch (err: any) {
      setGameFeedback((prev) => ({
        ...prev,
        [gameId]: { ok: false, text: err?.message || 'Could not attach scavenger photo.' },
      }));
    } finally {
      setUploadingScavengerId(null);
    }
  };

  const handleSubmitGame = async (game: any) => {
    const gid = String(game._id);
    setSubmittingGameId(gid);
    try {
      let answersPayload: Record<string, any> = { ...(answersByGame[gid] || {}) };
      if (game.type === 'bingo') {
        const markedTileIds = bingoMarksByGame[gid] || [];
        answersPayload = { markedTileIds };
        for (const tid of markedTileIds) {
          answersPayload[tid] = true;
        }
      }

      const res = await weddingApiFetch<{ score: number; totalResponses: number }>(
        `/guest/portal/${encodeURIComponent(slug)}/me/games/${encodeURIComponent(gid)}/submit`,
        {
          method: 'POST',
          body: JSON.stringify({
            memberName: householdName || 'Guest Family',
            answers: answersPayload,
            ...(scavengerPhotoKey[gid] ? { photoStorageKey: scavengerPhotoKey[gid] } : {}),
          }),
        }
      );

      setGameFeedback((prev) => ({
        ...prev,
        [gid]: {
          ok: true,
          text: `Saved! You earned ${res.score} points toward the Family Leaderboard.`,
        },
      }));
      await Promise.all([reload(), loadLeaderboard()]);
    } catch (err: any) {
      setGameFeedback((prev) => ({
        ...prev,
        [gid]: { ok: false, text: err?.message || 'Could not submit right now.' },
      }));
    } finally {
      setSubmittingGameId(null);
    }
  };

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
      {/* Left: Interactive Wedding Games */}
      <div className="lg:col-span-7 space-y-4">
        {games.length === 0 ? (
          <div className="weds-ornamental-card rounded-[26px] p-8 text-center space-y-2">
            <Gamepad2 className="w-7 h-7 mx-auto text-[color:var(--wed-accent)]" />
            <p className="weds-editorial-heading text-xl font-semibold">Games Opening Soon</p>
            <p className="text-sm text-[color:var(--wed-muted-ink)]">
              Couple trivia, wedding bingo, and fun predictions will unlock here during the festivities.
            </p>
          </div>
        ) : (
          games.map((g) => {
            const gid = String(g._id);
            const hasAnswered = Boolean(g.myResponse);
            const markedTiles = bingoMarksByGame[gid] || [];
            const feedback = gameFeedback[gid];
            const typeLabel = GAME_TYPE_LABEL[g.type] || 'Wedding Game';

            return (
              <article
                key={gid}
                className="weds-ornamental-card rounded-[26px] p-5 space-y-4"
              >
                <div className="flex flex-wrap items-start justify-between gap-2">
                  <div className="space-y-0.5">
                    <span className="inline-flex items-center gap-1 text-[11px] font-semibold uppercase tracking-[0.15em] text-[color:var(--wed-accent)]">
                      <Sparkles className="w-3.5 h-3.5 shrink-0" />
                      <span>{typeLabel}</span>
                    </span>
                    <h2 className="weds-editorial-heading text-xl font-semibold text-[color:var(--wed-ink)]">
                      {g.title}
                    </h2>
                  </div>

                  {g.isPaused ? (
                    <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)]">
                      <Lock className="w-3.5 h-3.5 shrink-0" />
                      <span>Paused</span>
                    </span>
                  ) : hasAnswered ? (
                    <span className="inline-flex items-center gap-1 rounded-full px-3 py-1 text-xs font-semibold bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] weds-tabular">
                      <CheckCircle2 className="w-3.5 h-3.5 shrink-0" />
                      <span>{g.myResponse.score} pts</span>
                    </span>
                  ) : null}
                </div>

                {g.isPaused ? (
                  <p className="text-sm text-[color:var(--wed-muted-ink)] leading-relaxed">
                    Paused during the ongoing sacred ceremony. Check back right after!
                  </p>
                ) : g.type === 'bingo' ? (
                  /* 3x3 Interactive Wedding Bingo Board */
                  <div className="space-y-3">
                    <p className="text-xs text-[color:var(--wed-muted-ink)]">
                      Tap squares you&apos;ve spotted (+10 pts each, +25 bonus per completed row/column).
                    </p>
                    <div className="grid grid-cols-3 gap-2">
                      {(g.bingoTiles || []).slice(0, 9).map((tile: any) => {
                        const tid = String(tile.tileId);
                        const isMarked = markedTiles.includes(tid);
                        return (
                          <button
                            key={tid}
                            type="button"
                            disabled={isReadOnlyPreview}
                            onClick={() => handleToggleBingoTile(gid, tid)}
                            className={`min-h-[78px] rounded-2xl p-2.5 text-center text-xs font-semibold leading-snug border transition flex flex-col items-center justify-center gap-1 cursor-pointer disabled:opacity-60 ${
                              isMarked
                                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent shadow-sm'
                                : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                            }`}
                          >
                            {isMarked && <Check className="w-3.5 h-3.5 shrink-0" />}
                            <span className="whitespace-normal break-words">{tile.label}</span>
                          </button>
                        );
                      })}
                    </div>
                  </div>
                ) : (
                  /* Trivia, Predictions, This-or-That, and Photo Scavenger */
                  <div className="space-y-4">
                    {(g.questions || []).map((q: any) => {
                      const pickedIdx = answersByGame[gid]?.[q.questionId];
                      const counts: number[] = Array.isArray(q.optionCounts) ? q.optionCounts : [];
                      const totalVotes = counts.reduce((acc, n) => acc + (Number(n) || 0), 0);
                      const showPollBars =
                        hasAnswered &&
                        (g.type === 'predictions' || g.type === 'this_or_that') &&
                        totalVotes > 0;

                      return (
                        <div key={q.questionId} className="space-y-2">
                          <p className="text-sm font-semibold text-[color:var(--wed-ink)] leading-snug">
                            {q.prompt}
                          </p>
                          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                            {(q.options || []).map((opt: string, idx: number) => {
                              const selected =
                                pickedIdx !== undefined && Number(pickedIdx) === idx;
                              const isCorrect =
                                hasAnswered &&
                                typeof q.correctOptionIndex === 'number' &&
                                q.correctOptionIndex === idx;
                              const pct =
                                showPollBars && totalVotes > 0
                                  ? Math.round(((counts[idx] || 0) / totalVotes) * 100)
                                  : null;

                              return (
                                <button
                                  key={idx}
                                  type="button"
                                  disabled={isReadOnlyPreview}
                                  onClick={() =>
                                    setAnswersByGame((prev) => ({
                                      ...prev,
                                      [gid]: {
                                        ...(prev[gid] || {}),
                                        [q.questionId]: idx,
                                      },
                                    }))
                                  }
                                  className={`relative overflow-hidden min-h-[44px] px-3.5 py-2 rounded-2xl text-left text-xs sm:text-sm font-semibold border transition cursor-pointer disabled:opacity-65 ${
                                    selected
                                      ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] border-transparent'
                                      : isCorrect
                                      ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)] border-[color:var(--wed-badge-ok-ink)]/35'
                                      : 'bg-[color:var(--wed-bg)] text-[color:var(--wed-ink)] border-[color:var(--wed-accent)]/30'
                                  }`}
                                >
                                  {pct !== null && !selected && (
                                    <span
                                      aria-hidden="true"
                                      className="absolute inset-y-0 left-0 bg-[color:var(--wed-primary)]/12 pointer-events-none"
                                      style={{ width: `${pct}%` }}
                                    />
                                  )}
                                  <span className="relative z-10 flex items-center justify-between gap-2">
                                    <span>{opt}</span>
                                    {pct !== null && (
                                      <span className="text-[11px] font-bold weds-tabular opacity-90">
                                        {pct}%
                                      </span>
                                    )}
                                    {isCorrect && pct === null && (
                                      <Check className="w-3.5 h-3.5 shrink-0" />
                                    )}
                                  </span>
                                </button>
                              );
                            })}
                          </div>
                        </div>
                      );
                    })}

                    {/* Photo Scavenger Proof Uploader */}
                    {g.type === 'ispy' && !isReadOnlyPreview && (
                      <div className="pt-1">
                        <label className="min-h-[44px] px-4 rounded-full border border-[color:var(--wed-primary)]/40 bg-[color:var(--wed-bg)] text-[color:var(--wed-primary)] text-xs font-semibold inline-flex items-center gap-2 cursor-pointer">
                          <Camera className="w-4 h-4 shrink-0" />
                          <span>
                            {uploadingScavengerId === gid
                              ? 'Optimizing Photo...'
                              : scavengerPhotoKey[gid]
                              ? 'Photo Proof Attached (+20 pts)'
                              : 'Attach Scavenger Photo (+20 bonus pts)'}
                          </span>
                          <input
                            type="file"
                            accept="image/*"
                            disabled={Boolean(uploadingScavengerId)}
                            className="hidden"
                            onChange={(e) => {
                              const f = e.target.files?.[0];
                              e.target.value = '';
                              handleScavengerPhoto(gid, f);
                            }}
                          />
                        </label>
                      </div>
                    )}
                  </div>
                )}

                {!g.isPaused && !isReadOnlyPreview && (
                  <div className="flex flex-wrap items-center justify-between gap-3 pt-1">
                    <button
                      type="button"
                      disabled={submittingGameId === gid}
                      onClick={() => handleSubmitGame(g)}
                      className="min-h-[44px] px-5 rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-xs sm:text-sm font-semibold cursor-pointer disabled:opacity-50"
                    >
                      {submittingGameId === gid
                        ? 'Saving...'
                        : hasAnswered
                        ? 'Update Entry'
                        : 'Submit Entry'}
                    </button>
                    <span className="text-xs text-[color:var(--wed-muted-ink)] weds-tabular">
                      {g.responseCount || 0} {(g.responseCount || 0) === 1 ? 'family' : 'families'} played
                    </span>
                  </div>
                )}

                {feedback && (
                  <p
                    className={`rounded-2xl px-3.5 py-2 text-xs font-semibold ${
                      feedback.ok
                        ? 'bg-[color:var(--wed-badge-ok-bg)] text-[color:var(--wed-badge-ok-ink)]'
                        : 'bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)]'
                    }`}
                  >
                    {feedback.text}
                  </p>
                )}
              </article>
            );
          })
        )}
      </div>

      {/* Right: Single Clean Unified Family Leaderboard */}
      <aside className="lg:col-span-5 lg:sticky lg:top-20">
        <section className="weds-ornamental-card rounded-[26px] p-5 space-y-4">
          <div className="flex items-start justify-between gap-2">
            <div className="space-y-0.5">
              <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-[0.16em] text-[color:var(--wed-accent)]">
                <Trophy className="w-3.5 h-3.5 text-[color:var(--wed-primary)] shrink-0" />
                <span>Unified Leaderboard</span>
              </div>
              <h2 className="weds-editorial-heading text-xl font-semibold">Top Families</h2>
            </div>
            <span className="rounded-full px-2.5 py-1 text-[11px] font-semibold bg-[color:var(--wed-badge-neutral-bg)] text-[color:var(--wed-badge-neutral-ink)]">
              Games + RSVP + Stay
            </span>
          </div>

          <p className="text-xs text-[color:var(--wed-muted-ink)] leading-relaxed">
            Earn points from wedding games plus early milestones: RSVP (+20), Travel (+15), and Check-in ID (+15).
          </p>

          {loadingBoard ? (
            <div className="space-y-2 animate-pulse">
              <div className="h-12 rounded-2xl bg-[color:var(--wed-bg)]" />
              <div className="h-12 rounded-2xl bg-[color:var(--wed-bg)]" />
              <div className="h-12 rounded-2xl bg-[color:var(--wed-bg)]" />
            </div>
          ) : leaderboard.length === 0 ? (
            <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/20 p-5 text-center text-sm text-[color:var(--wed-muted-ink)]">
              Be the first family on the board by playing a game or completing your RSVP!
            </div>
          ) : (
            <div className="space-y-2">
              {leaderboard.slice(0, 10).map((row, idx) => {
                const isMine = householdId && row.householdId === householdId;
                return (
                  <div
                    key={row.householdId}
                    className={`rounded-2xl px-3.5 py-3 border flex items-center justify-between gap-3 ${
                      isMine
                        ? 'bg-[color:var(--wed-primary)]/12 border-[color:var(--wed-primary)]/45'
                        : 'bg-[color:var(--wed-bg)] border-[color:var(--wed-accent)]/20'
                    }`}
                  >
                    <div className="flex items-center gap-3 min-w-0">
                      <span
                        className={`w-7 h-7 rounded-full text-xs font-bold inline-flex items-center justify-center shrink-0 weds-tabular ${
                          idx < 3
                            ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                            : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)]'
                        }`}
                      >
                        {idx + 1}
                      </span>
                      <div className="min-w-0">
                        <p className="text-sm font-semibold text-[color:var(--wed-ink)] truncate">
                          {row.familyName}
                          {isMine ? ' (You)' : ''}
                        </p>
                        <div className="flex flex-wrap items-center gap-1 text-[10px] font-semibold text-[color:var(--wed-muted-ink)] mt-0.5">
                          {row.milestones?.rsvpDone && <span>RSVP ✓</span>}
                          {row.milestones?.travelDone && <span>· Travel ✓</span>}
                          {row.milestones?.idUploaded && <span>· ID ✓</span>}
                          {row.gamePoints > 0 && <span className="weds-tabular">· Games +{row.gamePoints}</span>}
                        </div>
                      </div>
                    </div>

                    <span className="text-sm font-bold text-[color:var(--wed-primary)] weds-tabular shrink-0">
                      {row.totalPoints} pts
                    </span>
                  </div>
                );
              })}
            </div>
          )}
        </section>
      </aside>
    </div>
  );
}
