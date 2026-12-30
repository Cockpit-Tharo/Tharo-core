'use client';

import React, { useState } from 'react';
import { ArrowDown, ArrowUp, Plus, Trash2, X } from 'lucide-react';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';

export interface HospQuestionDraft {
  key: string;
  label: string;
  type: 'boolean' | 'text' | 'single_choice' | 'multi_choice';
  options?: string[];
  required?: boolean;
  enabled: boolean;
  pageGroup: 'attendance' | 'dietary' | 'travel_stay';
  sortOrder: number;
  ceremonyIds?: string[];
  helperText?: string;
}

interface PlannerRsvpQuestionsEditorProps {
  questions: HospQuestionDraft[];
  ceremonies: Array<{ _id: string; title: string }>;
  onChange: (nextQuestions: HospQuestionDraft[]) => void;
  disabled?: boolean;
}

const STANDARD_KEYS = new Set([
  'song_request',
  'wheelchair_need',
  'crib_need',
  'wheelchair_assist',
  'baby_crib',
  'stay_needed',
  'arrival_travel',
]);

export function PlannerRsvpQuestionsEditor({
  questions,
  ceremonies,
  onChange,
  disabled = false,
}: PlannerRsvpQuestionsEditorProps) {
  const [newLabel, setNewLabel] = useState('');
  const [newType, setNewType] = useState<HospQuestionDraft['type']>('boolean');
  const [newPageGroup, setNewPageGroup] = useState<HospQuestionDraft['pageGroup']>('attendance');
  const [newRequired, setNewRequired] = useState(false);
  const [newHelperText, setNewHelperText] = useState('');
  const [newOptionsText, setNewOptionsText] = useState('');
  const [newCeremonyIds, setNewCeremonyIds] = useState<string[]>([]);
  const [optionInputByKey, setOptionInputByKey] = useState<Record<string, string>>({});

  const customQuestions = questions
    .filter((q) => !STANDARD_KEYS.has(q.key))
    .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0));

  const updateCustomList = (nextCustom: HospQuestionDraft[]) => {
    const standard = questions.filter((q) => STANDARD_KEYS.has(q.key));
    const reindexed = nextCustom.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
    onChange([...standard, ...reindexed]);
  };

  const patchQuestion = (key: string, patch: Partial<HospQuestionDraft>) => {
    updateCustomList(customQuestions.map((q) => (q.key === key ? { ...q, ...patch } : q)));
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= customQuestions.length) return;
    const copy = [...customQuestions];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    updateCustomList(copy);
  };

  const addQuestion = () => {
    if (disabled) return;
    const cleanLabel = newLabel.trim();
    if (!cleanLabel) return;
    const baseKey = cleanLabel.toLowerCase().replace(/[^a-z0-9]+/g, '_').replace(/^_|_$/g, '');
    let candidate = baseKey || `custom_${questions.length + 1}`;
    let suffix = questions.length + 1;
    while (questions.some((q) => q.key === candidate)) {
      candidate = `${baseKey || 'question'}_${suffix}`;
      suffix++;
    }
    const parsedOptions =
      newType === 'single_choice' || newType === 'multi_choice'
        ? Array.from(
            new Set(
              newOptionsText
                .split(',')
                .map((s) => s.trim())
                .filter(Boolean)
            )
          )
        : undefined;

    updateCustomList([
      ...customQuestions,
      {
        key: candidate,
        label: cleanLabel,
        type: newType,
        ...(parsedOptions && parsedOptions.length > 0 ? { options: parsedOptions } : {}),
        required: newRequired,
        enabled: true,
        pageGroup: newPageGroup,
        sortOrder: customQuestions.length + 1,
        ...(newCeremonyIds.length > 0 ? { ceremonyIds: newCeremonyIds } : {}),
        ...(newHelperText.trim() ? { helperText: newHelperText.trim() } : {}),
      },
    ]);

    setNewLabel('');
    setNewHelperText('');
    setNewOptionsText('');
    setNewCeremonyIds([]);
    setNewRequired(false);
  };

  const addChipOption = (q: HospQuestionDraft) => {
    const raw = (optionInputByKey[q.key] || '').trim();
    if (!raw) return;
    const nextOpts = Array.from(new Set([...(q.options || []), raw]));
    patchQuestion(q.key, { options: nextOpts });
    setOptionInputByKey((prev) => ({ ...prev, [q.key]: '' }));
  };

  return (
    <div className="space-y-3 pt-1">
      {customQuestions.length === 0 && (
        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
          No custom questions yet. Add optional prompts below only if needed for this wedding.
        </p>
      )}

      {customQuestions.length > 0 && (
        <div className="space-y-2.5">
          {customQuestions.map((q, idx) => {
            const hasChoices = q.type === 'single_choice' || q.type === 'multi_choice';
            const scopedIds = q.ceremonyIds || [];
            return (
              <div
                key={q.key}
                className="rounded-xl p-3 space-y-2.5 border border-slate-200/80 dark:border-white/10 bg-slate-50/75 dark:bg-[#17181b]"
              >
                <div className="flex flex-col sm:flex-row sm:items-center gap-2">
                  <div className="flex items-center gap-2 flex-1 min-w-0">
                    <button
                      type="button"
                      role="switch"
                      aria-checked={Boolean(q.enabled)}
                      aria-label={`Show question ${q.label || idx + 1}`}
                      disabled={disabled}
                      onClick={() => patchQuestion(q.key, { enabled: !q.enabled })}
                      className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors cursor-pointer disabled:opacity-40 ${
                        q.enabled
                          ? 'bg-teal-600 dark:bg-teal-500'
                          : 'bg-slate-300 dark:bg-[#2a2d36]'
                      }`}
                    >
                      <span
                        className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform ${
                          q.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                        }`}
                      />
                    </button>
                    <input
                      type="text"
                      disabled={disabled}
                      value={q.label}
                      onChange={(e) => patchQuestion(q.key, { label: e.target.value })}
                      className="flex-1 min-w-[140px] h-9 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs font-medium text-slate-900 dark:text-white"
                      aria-label="Question label"
                      placeholder="Enter question text"
                    />
                  </div>
                  <div className="flex items-center gap-1 shrink-0 self-end sm:self-center">
                    <button
                      type="button"
                      disabled={disabled || idx === 0}
                      onClick={() => moveQuestion(idx, -1)}
                      aria-label="Move question up"
                      className="tahoe-touch-target relative w-8 h-8 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#14151a] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || idx === customQuestions.length - 1}
                      onClick={() => moveQuestion(idx, 1)}
                      aria-label="Move question down"
                      className="tahoe-touch-target relative w-8 h-8 rounded-lg border border-slate-200/80 dark:border-white/10 bg-white dark:bg-[#14151a] inline-flex items-center justify-center text-slate-500 hover:text-slate-900 dark:hover:text-white disabled:opacity-35 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" />
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      data-wedding-mutating="true"
                      onClick={() =>
                        updateCustomList(customQuestions.filter((item) => item.key !== q.key))
                      }
                      aria-label={`Remove question ${q.label}`}
                      className="tahoe-touch-target relative w-8 h-8 rounded-lg hover:bg-rose-50 dark:hover:bg-rose-950/40 text-slate-400 hover:text-rose-600 inline-flex items-center justify-center cursor-pointer disabled:opacity-35"
                    >
                      <Trash2 className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                  <SalonSelect
                    aria-label="Question type"
                    disabled={disabled}
                    value={q.type}
                    onChange={(e) =>
                      patchQuestion(q.key, { type: e.target.value as HospQuestionDraft['type'] })
                    }
                    className="h-9 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                  >
                    <option value="boolean">Yes / No</option>
                    <option value="text">Text Answer</option>
                    <option value="single_choice">Single Choice</option>
                    <option value="multi_choice">Multi Choice</option>
                  </SalonSelect>
                  <SalonSelect
                    aria-label="Wizard page group"
                    disabled={disabled}
                    value={q.pageGroup || 'attendance'}
                    onChange={(e) =>
                      patchQuestion(q.key, {
                        pageGroup: e.target.value as HospQuestionDraft['pageGroup'],
                      })
                    }
                    className="h-9 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                  >
                    <option value="attendance">Step 1 · Attendance</option>
                    <option value="dietary">Step 2 · Meals &amp; Care</option>
                    <option value="travel_stay">Step 3 · Travel &amp; Stay</option>
                  </SalonSelect>
                </div>

                <WeddingTahoeToggle
                  compact
                  disabled={disabled}
                  checked={Boolean(q.required)}
                  onChange={(v) => patchQuestion(q.key, { required: v })}
                  label="Required answer"
                />

                <input
                  type="text"
                  disabled={disabled}
                  value={q.helperText || ''}
                  onChange={(e) => patchQuestion(q.key, { helperText: e.target.value })}
                  placeholder="Optional helper note shown below the question"
                  className="w-full h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/12 px-2.5 text-base md:text-xs text-slate-800 dark:text-zinc-200"
                />

                {hasChoices && (
                  <div className="space-y-1.5">
                    <div className="flex flex-wrap gap-1.5">
                      {(q.options || []).map((opt) => (
                        <span
                          key={opt}
                          className="inline-flex items-center gap-1 rounded-full bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/15 px-2.5 py-0.5 text-[11px] text-slate-700 dark:text-zinc-200"
                        >
                          <span>{opt}</span>
                          <button
                            type="button"
                            disabled={disabled}
                            onClick={() =>
                              patchQuestion(q.key, {
                                options: (q.options || []).filter((x) => x !== opt),
                              })
                            }
                            className="text-slate-400 hover:text-rose-600 cursor-pointer"
                            aria-label={`Remove option ${opt}`}
                          >
                            <X className="w-3 h-3" />
                          </button>
                        </span>
                      ))}
                    </div>
                    <div className="flex items-center gap-1.5">
                      <input
                        type="text"
                        disabled={disabled}
                        value={optionInputByKey[q.key] || ''}
                        onChange={(e) =>
                          setOptionInputByKey((prev) => ({ ...prev, [q.key]: e.target.value }))
                        }
                        onKeyDown={(e) => {
                          if (e.key === 'Enter') {
                            e.preventDefault();
                            addChipOption(q);
                          }
                        }}
                        placeholder="Add choice option"
                        className="flex-1 h-8 rounded-lg bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/12 px-2.5 text-base md:text-xs"
                      />
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => addChipOption(q)}
                        className="tahoe-touch-target relative h-8 px-3 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold cursor-pointer"
                      >
                        Add
                      </button>
                    </div>
                  </div>
                )}

                {ceremonies.length > 0 && (
                  <div className="space-y-1">
                    <span className="text-[10.5px] font-semibold text-slate-500 dark:text-zinc-400 block">
                      Show for ({scopedIds.length === 0 ? 'All Ceremonies' : `${scopedIds.length} Selected`})
                    </span>
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        disabled={disabled}
                        onClick={() => patchQuestion(q.key, { ceremonyIds: [] })}
                        className={`tahoe-touch-target relative px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                          scopedIds.length === 0
                            ? 'bg-teal-700 text-white border-teal-700'
                            : 'bg-white dark:bg-[#14151a] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                        }`}
                      >
                        All Ceremonies
                      </button>
                      {ceremonies.map((c) => {
                        const cid = String(c._id);
                        const active = scopedIds.includes(cid);
                        return (
                          <button
                            key={cid}
                            type="button"
                            disabled={disabled}
                            onClick={() => {
                              const next = active
                                ? scopedIds.filter((id) => id !== cid)
                                : [...scopedIds, cid];
                              patchQuestion(q.key, { ceremonyIds: next });
                            }}
                            className={`tahoe-touch-target relative px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                              active
                                ? 'bg-teal-700 text-white border-teal-700'
                                : 'bg-white dark:bg-[#14151a] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                            }`}
                          >
                            {c.title}
                          </button>
                        );
                      })}
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Add New Custom Question */}
      <div className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/85 dark:border-white/10 p-3 space-y-2.5">
        <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-200 block">
          Add Custom Question
        </span>
        <input
          type="text"
          disabled={disabled}
          value={newLabel}
          onChange={(e) => setNewLabel(e.target.value)}
          placeholder="Question (e.g. Need Mehendi Artist Slot?)"
          className={WEDDING_SLATE_INPUT_CLASS}
        />
        <input
          type="text"
          disabled={disabled}
          value={newHelperText}
          onChange={(e) => setNewHelperText(e.target.value)}
          placeholder="Optional helper note"
          className={WEDDING_SLATE_INPUT_CLASS}
        />
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
          <SalonSelect
            aria-label="New question type"
            disabled={disabled}
            value={newType}
            onChange={(e) => setNewType(e.target.value as HospQuestionDraft['type'])}
            className="h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
          >
            <option value="boolean">Yes / No</option>
            <option value="text">Text Answer</option>
            <option value="single_choice">Single Choice</option>
            <option value="multi_choice">Multi Choice</option>
          </SalonSelect>
          <SalonSelect
            aria-label="New question step group"
            disabled={disabled}
            value={newPageGroup}
            onChange={(e) => setNewPageGroup(e.target.value as HospQuestionDraft['pageGroup'])}
            className="h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
          >
            <option value="attendance">Step 1 · Attendance</option>
            <option value="dietary">Step 2 · Meals &amp; Care</option>
            <option value="travel_stay">Step 3 · Travel &amp; Stay</option>
          </SalonSelect>
        </div>

        <WeddingTahoeToggle
          compact
          disabled={disabled}
          checked={newRequired}
          onChange={setNewRequired}
          label="Required answer"
        />

        {(newType === 'single_choice' || newType === 'multi_choice') && (
          <input
            type="text"
            disabled={disabled}
            value={newOptionsText}
            onChange={(e) => setNewOptionsText(e.target.value)}
            placeholder="Comma-separated options (e.g. Morning, Afternoon, Evening)"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        )}

        {ceremonies.length > 0 && (
          <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
            <span className="text-[10.5px] text-slate-500 dark:text-zinc-400 mr-1">Show for:</span>
            <button
              type="button"
              disabled={disabled}
              onClick={() => setNewCeremonyIds([])}
              className={`tahoe-touch-target relative px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                newCeremonyIds.length === 0
                  ? 'bg-teal-700 text-white border-teal-700'
                  : 'bg-white dark:bg-[#14151a] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
              }`}
            >
              All Ceremonies
            </button>
            {ceremonies.map((c) => {
              const cid = String(c._id);
              const active = newCeremonyIds.includes(cid);
              return (
                <button
                  key={cid}
                  type="button"
                  disabled={disabled}
                  onClick={() =>
                    setNewCeremonyIds((prev) =>
                      prev.includes(cid) ? prev.filter((x) => x !== cid) : [...prev, cid]
                    )
                  }
                  className={`tahoe-touch-target relative px-2.5 py-1 rounded-full text-[11px] font-medium border cursor-pointer ${
                    active
                      ? 'bg-teal-700 text-white border-teal-700'
                      : 'bg-white dark:bg-[#14151a] border-slate-200/80 dark:border-white/10 text-slate-600 dark:text-zinc-300'
                  }`}
                >
                  {c.title}
                </button>
              );
            })}
          </div>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            disabled={disabled || !newLabel.trim()}
            data-wedding-mutating="true"
            onClick={addQuestion}
            className="tahoe-touch-target relative h-9 px-3.5 rounded-xl salon-tahoe-control-pill text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Question</span>
          </button>
        </div>
      </div>
    </div>
  );
}
