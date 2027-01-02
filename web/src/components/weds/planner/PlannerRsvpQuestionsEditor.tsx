'use client';

import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  ChevronUp,
  GripVertical,
  Pencil,
  Plus,
  Trash2,
  X,
} from 'lucide-react';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { WEDDING_SLATE_INPUT_CLASS } from './WeddingFormControls';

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
  groupHeading?: string;
}

export const STANDARD_CARE_ENGAGEMENT_KEYS = new Set<string>([
  'wheelchair_assist',
  'wheelchair_need',
  'baby_crib',
  'crib_need',
  'high_chair',
  'sangeet_dance',
  'song_request',
]);

interface PlannerRsvpQuestionsEditorProps {
  questions: HospQuestionDraft[];
  ceremonies: Array<{ _id: string; title: string }>;
  onChange: (nextQuestions: HospQuestionDraft[]) => void;
  disabled?: boolean;
  /** Hides the 4 standard care & engagement toggles (shown in Card 2B) to prevent duplication. */
  excludeStandardCare?: boolean;
  /** Controlled open state for the Add Custom Question composer (triggered from Card 2C header). */
  composerOpen?: boolean;
  onComposerOpenChange?: (open: boolean) => void;
}

const INFRA_ONLY_KEYS = new Set(['stay_needed', 'arrival_travel']);

const PLACEMENT_LABELS: Record<HospQuestionDraft['pageGroup'], string> = {
  attendance: 'With Ceremonies',
  dietary: 'With Meals & Preferences',
  travel_stay: 'With Stay & Travel',
};

const TYPE_LABELS: Record<HospQuestionDraft['type'], string> = {
  boolean: 'Yes / No',
  text: 'Short Text',
  single_choice: 'Single Choice',
  multi_choice: 'Multi Choice',
};

export const QUESTION_PRESET_LIBRARY: Array<{
  key: string;
  chipLabel: string;
  question: Omit<HospQuestionDraft, 'sortOrder'>;
}> = [
  {
    key: 'wheelchair_assist',
    chipLabel: 'Wheelchair / Elder Care',
    question: {
      key: 'wheelchair_assist',
      label: 'Wheelchair or elder mobility assistance needed?',
      type: 'boolean',
      enabled: true,
      pageGroup: 'travel_stay',
      groupHeading: 'Care & Accessibility',
    },
  },
  {
    key: 'baby_crib',
    chipLabel: 'Baby Crib / High Chair',
    question: {
      key: 'baby_crib',
      label: 'Baby crib or high chair needed?',
      type: 'boolean',
      enabled: true,
      pageGroup: 'travel_stay',
      groupHeading: 'Care & Accessibility',
    },
  },
  {
    key: 'welcome_hamper',
    chipLabel: 'Welcome Hamper Preference',
    question: {
      key: 'welcome_hamper',
      label: 'Welcome hamper preference',
      type: 'single_choice',
      options: ['Traditional Sweets', 'Savoury & Dry Fruits', 'Tea & Artisan Snacks', 'Skip Hamper'],
      enabled: true,
      pageGroup: 'travel_stay',
      groupHeading: 'Hospitality',
    },
  },
  {
    key: 'baraat_safa',
    chipLabel: 'Baraat Safa / Turban Count',
    question: {
      key: 'baraat_safa',
      label: 'How many Baraat safas / turbans needed?',
      type: 'text',
      enabled: true,
      pageGroup: 'attendance',
      groupHeading: 'Celebration Details',
    },
  },
  {
    key: 'mehendi_slot',
    chipLabel: 'Mehendi Artist Slot',
    question: {
      key: 'mehendi_slot',
      label: 'Preferred Mehendi artist slot',
      type: 'single_choice',
      options: ['Morning', 'Afternoon', 'Bridal Family Group', 'Not Needed'],
      enabled: true,
      pageGroup: 'attendance',
      groupHeading: 'Celebration Details',
    },
  },
  {
    key: 'kids_zone',
    chipLabel: 'Kids Zone / Babysitting',
    question: {
      key: 'kids_zone',
      label: 'Will you need Kids Zone or babysitting?',
      type: 'boolean',
      enabled: true,
      pageGroup: 'attendance',
      groupHeading: 'Family Comfort',
    },
  },
  {
    key: 'sangeet_dance',
    chipLabel: 'Sangeet Dance Opt-In',
    question: {
      key: 'sangeet_dance',
      label: 'Would your family like to perform at Sangeet?',
      type: 'boolean',
      enabled: true,
      pageGroup: 'attendance',
      groupHeading: 'Sangeet & Music',
    },
  },
  {
    key: 'song_request',
    chipLabel: 'DJ Song Request',
    question: {
      key: 'song_request',
      label: 'One song request for the DJ',
      type: 'text',
      enabled: true,
      pageGroup: 'attendance',
      groupHeading: 'Sangeet & Music',
    },
  },
  {
    key: 'venue_shuttle',
    chipLabel: 'Venue Shuttle Needed',
    question: {
      key: 'venue_shuttle',
      label: 'Will you use the hotel-to-venue shuttle?',
      type: 'boolean',
      enabled: true,
      pageGroup: 'travel_stay',
      groupHeading: 'Hospitality',
    },
  },
  {
    key: 'elders_seating',
    chipLabel: 'Elders / Family Seating',
    question: {
      key: 'elders_seating',
      label: 'Need ground-floor or front-row seating for elders?',
      type: 'boolean',
      enabled: true,
      pageGroup: 'attendance',
      groupHeading: 'Care & Accessibility',
    },
  },
];

export function PlannerRsvpQuestionsEditor({
  questions,
  ceremonies,
  onChange,
  disabled = false,
  excludeStandardCare = false,
  composerOpen: controlledComposerOpen,
  onComposerOpenChange,
}: PlannerRsvpQuestionsEditorProps) {
  const [internalComposerOpen, setInternalComposerOpen] = useState(false);
  const isControlled = typeof controlledComposerOpen === 'boolean';
  const composerOpen = isControlled ? controlledComposerOpen : internalComposerOpen;
  const setComposerOpen = (next: boolean | ((prev: boolean) => boolean)) => {
    const resolved = typeof next === 'function' ? next(composerOpen) : next;
    if (isControlled) {
      onComposerOpenChange?.(resolved);
    } else {
      setInternalComposerOpen(resolved);
    }
  };

  const [expandedKey, setExpandedKey] = useState<string | null>(null);
  const [quickAddOpen, setQuickAddOpen] = useState(false);
  const quickAddRef = useRef<HTMLDivElement | null>(null);
  const [dragAllowedKey, setDragAllowedKey] = useState<string | null>(null);
  const [draggingIdx, setDraggingIdx] = useState<number | null>(null);
  const [dragOverIdx, setDragOverIdx] = useState<number | null>(null);
  const [newLabel, setNewLabel] = useState('');

  useEffect(() => {
    if (!quickAddOpen) return;
    const onPointerDown = (e: MouseEvent) => {
      if (!quickAddRef.current?.contains(e.target as Node)) {
        setQuickAddOpen(false);
      }
    };
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setQuickAddOpen(false);
    };
    window.addEventListener('mousedown', onPointerDown);
    window.addEventListener('keydown', onKeyDown);
    return () => {
      window.removeEventListener('mousedown', onPointerDown);
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [quickAddOpen]);
  const [newType, setNewType] = useState<HospQuestionDraft['type']>('boolean');
  const [newPageGroup, setNewPageGroup] = useState<HospQuestionDraft['pageGroup']>('attendance');
  const [newGroupHeading, setNewGroupHeading] = useState('');
  const [newRequired, setNewRequired] = useState(false);
  const [newHelperText, setNewHelperText] = useState('');
  const [newOptionsText, setNewOptionsText] = useState('');
  const [newCeremonyIds, setNewCeremonyIds] = useState<string[]>([]);
  const [optionInputByKey, setOptionInputByKey] = useState<Record<string, string>>({});

  const isHiddenKey = (key: string) =>
    INFRA_ONLY_KEYS.has(key) || (excludeStandardCare && STANDARD_CARE_ENGAGEMENT_KEYS.has(key));

  const visibleQuestions = useMemo(
    () =>
      questions
        .filter((q) => !INFRA_ONLY_KEYS.has(q.key) && !(excludeStandardCare && STANDARD_CARE_ENGAGEMENT_KEYS.has(q.key)))
        .sort((a, b) => Number(a.sortOrder || 0) - Number(b.sortOrder || 0)),
    [questions, excludeStandardCare]
  );

  const presentKeys = useMemo(
    () =>
      new Set(
        questions
          .filter((q) => !INFRA_ONLY_KEYS.has(q.key))
          .map((q) => {
            if (q.key === 'wheelchair_need') return 'wheelchair_assist';
            if (q.key === 'crib_need' || q.key === 'high_chair') return 'baby_crib';
            return q.key;
          })
      ),
    [questions]
  );

  const availablePresetChips = useMemo(
    () =>
      QUESTION_PRESET_LIBRARY.filter(
        (p) =>
          !presentKeys.has(p.key) &&
          !(excludeStandardCare && STANDARD_CARE_ENGAGEMENT_KEYS.has(p.key))
      ),
    [presentKeys, excludeStandardCare]
  );

  const updateList = (nextVisible: HospQuestionDraft[]) => {
    const preserved = questions.filter((q) => isHiddenKey(q.key));
    const reindexed = nextVisible.map((item, idx) => ({ ...item, sortOrder: idx + 1 }));
    onChange([...preserved, ...reindexed]);
  };

  const patchQuestion = (key: string, patch: Partial<HospQuestionDraft>) => {
    updateList(visibleQuestions.map((q) => (q.key === key ? { ...q, ...patch } : q)));
  };

  const moveQuestion = (idx: number, dir: -1 | 1) => {
    const target = idx + dir;
    if (target < 0 || target >= visibleQuestions.length) return;
    const copy = [...visibleQuestions];
    const [moved] = copy.splice(idx, 1);
    copy.splice(target, 0, moved);
    updateList(copy);
  };

  const addPreset = (preset: (typeof QUESTION_PRESET_LIBRARY)[number]) => {
    if (disabled || presentKeys.has(preset.key)) return;
    updateList([
      ...visibleQuestions,
      {
        ...preset.question,
        ...(preset.question.options ? { options: [...preset.question.options] } : {}),
        sortOrder: visibleQuestions.length + 1,
      },
    ]);
  };

  const resetComposer = () => {
    setNewLabel('');
    setNewType('boolean');
    setNewPageGroup('attendance');
    setNewGroupHeading('');
    setNewHelperText('');
    setNewOptionsText('');
    setNewCeremonyIds([]);
    setNewRequired(false);
    setComposerOpen(false);
  };

  const addQuestion = () => {
    if (disabled) return;
    const cleanLabel = newLabel.trim();
    if (!cleanLabel) return;
    const baseKey = cleanLabel
      .toLowerCase()
      .replace(/[^a-z0-9]+/g, '_')
      .replace(/^_|_$/g, '')
      .slice(0, 48);
    let candidate = baseKey || `custom_${questions.length + 1}`;
    let suffix = 2;
    while (questions.some((q) => q.key === candidate)) {
      candidate = `${baseKey || 'question'}_${suffix++}`;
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

    updateList([
      ...visibleQuestions,
      {
        key: candidate,
        label: cleanLabel,
        type: newType,
        ...(parsedOptions && parsedOptions.length > 0 ? { options: parsedOptions } : {}),
        required: newRequired,
        enabled: true,
        pageGroup: newPageGroup,
        sortOrder: visibleQuestions.length + 1,
        ...(newCeremonyIds.length > 0 ? { ceremonyIds: newCeremonyIds } : {}),
        ...(newHelperText.trim() ? { helperText: newHelperText.trim() } : {}),
        ...(newGroupHeading.trim() ? { groupHeading: newGroupHeading.trim() } : {}),
      },
    ]);

    resetComposer();
  };

  const addChipOption = (q: HospQuestionDraft) => {
    const raw = (optionInputByKey[q.key] || '').trim();
    if (!raw) return;
    const nextOpts = Array.from(new Set([...(q.options || []), raw]));
    patchQuestion(q.key, { options: nextOpts });
    setOptionInputByKey((prev) => ({ ...prev, [q.key]: '' }));
  };

  return (
    <div className="@container/qcard space-y-2.5">
      {/* Compact Quick Add Suggestions Dropdown (matches Meals & Drinks) */}
      {!disabled && availablePresetChips.length > 0 && (
        <div className="flex items-center justify-start gap-2">
          <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
            Suggested questions
          </span>
          <div ref={quickAddRef} className="relative">
            <button
              type="button"
              aria-haspopup="menu"
              aria-expanded={quickAddOpen}
              onClick={() => setQuickAddOpen((v) => !v)}
              className="h-7 px-2 rounded-lg border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] hover:bg-slate-100 dark:hover:bg-[#22242c] text-[11px] font-medium text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1 cursor-pointer transition-colors motion-reduce:transition-none"
            >
              <Plus className="w-3 h-3 shrink-0" strokeWidth={1.75} />
              <span>Quick add</span>
              <ChevronDown
                className={`w-3 h-3 text-slate-500 transition-transform motion-reduce:transition-none ${
                  quickAddOpen ? 'rotate-180' : ''
                }`}
                strokeWidth={1.75}
              />
            </button>
            {quickAddOpen && (
              <div
                role="menu"
                aria-label="Quick add suggested questions"
                className="absolute left-0 top-full mt-1 z-40 w-60 max-w-[calc(100vw-3rem)] rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 shadow-[0_12px_32px_rgba(15,23,42,0.12)] dark:shadow-[0_14px_36px_rgba(0,0,0,0.5)] p-1 space-y-0.5"
              >
                {availablePresetChips.map((preset) => (
                  <button
                    key={preset.key}
                    type="button"
                    role="menuitem"
                    onClick={() => {
                      addPreset(preset);
                      if (availablePresetChips.length <= 1) {
                        setQuickAddOpen(false);
                      }
                    }}
                    className="w-full rounded-xl px-2.5 py-2 text-left text-xs font-medium text-slate-800 dark:text-zinc-100 hover:bg-slate-100/90 dark:hover:bg-white/[0.06] inline-flex items-center gap-2 cursor-pointer transition-colors motion-reduce:transition-none"
                  >
                    <Plus className="w-3.5 h-3.5 text-teal-700 dark:text-teal-400 shrink-0" strokeWidth={1.75} />
                    <span className="truncate">{preset.chipLabel}</span>
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {/* Collapsible Add Question Composer (starts collapsed by default) */}
      {!disabled && composerOpen && (
        <div className="rounded-xl bg-slate-50/80 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2">
          <div className="flex items-center justify-between gap-2">
            <span className="text-xs font-semibold text-slate-900 dark:text-white">
              New Custom Question
            </span>
            <button
              type="button"
              onClick={resetComposer}
              aria-label="Close new question form"
              className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white inline-flex items-center justify-center cursor-pointer"
            >
              <X className="w-3.5 h-3.5" strokeWidth={1.75} />
            </button>
          </div>
          <label className="flex flex-col gap-1">
            <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
              Question
            </span>
            <input
              type="text"
              value={newLabel}
              onChange={(e) => setNewLabel(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') {
                  e.preventDefault();
                  addQuestion();
                }
              }}
              placeholder="e.g. Need valet parking pass?"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </label>
          <div className="grid grid-cols-1 @[320px]/qcard:grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                Helper Text (optional)
              </span>
              <input
                type="text"
                value={newHelperText}
                onChange={(e) => setNewHelperText(e.target.value)}
                placeholder="Shown subtly beneath the question"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                Group Heading (optional)
              </span>
              <input
                type="text"
                value={newGroupHeading}
                onChange={(e) => setNewGroupHeading(e.target.value)}
                placeholder="e.g. Transport"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>
          <div className="grid grid-cols-1 @[320px]/qcard:grid-cols-2 gap-2">
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                Answer Type
              </span>
              <SalonSelect
                aria-label="New question answer type"
                value={newType}
                onChange={(e) => setNewType(e.target.value as HospQuestionDraft['type'])}
                className="h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
              >
                <option value="boolean">Yes / No</option>
                <option value="single_choice">Single Choice</option>
                <option value="multi_choice">Multi Choice</option>
                <option value="text">Short Text</option>
              </SalonSelect>
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                Placement on Invite
              </span>
              <SalonSelect
                aria-label="New question placement"
                value={newPageGroup}
                onChange={(e) =>
                  setNewPageGroup(e.target.value as HospQuestionDraft['pageGroup'])
                }
                className="h-9 rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
              >
                <option value="attendance">With Ceremonies</option>
                <option value="dietary">With Meals &amp; Preferences</option>
                <option value="travel_stay">With Stay &amp; Travel</option>
              </SalonSelect>
            </label>
          </div>
          {(newType === 'single_choice' || newType === 'multi_choice') && (
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                Choices (comma-separated)
              </span>
              <input
                type="text"
                value={newOptionsText}
                onChange={(e) => setNewOptionsText(e.target.value)}
                placeholder="e.g. Morning, Afternoon, Evening"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          )}
          {ceremonies.length > 0 && (
            <div className="space-y-1">
              <span className="block text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                Show for: (leave empty for all ceremonies)
              </span>
              <div className="flex flex-wrap gap-1.5">
                {ceremonies.map((cer) => {
                  const cid = String(cer._id);
                  const active = newCeremonyIds.includes(cid);
                  return (
                    <button
                      key={cid}
                      type="button"
                      aria-pressed={active}
                      onClick={() =>
                        setNewCeremonyIds((prev) =>
                          active ? prev.filter((x) => x !== cid) : [...prev, cid]
                        )
                      }
                      className={`min-h-[30px] md:min-h-0 md:h-7 px-2.5 rounded-lg text-[11px] font-medium border cursor-pointer transition-colors motion-reduce:transition-none ${
                        active
                          ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                          : 'bg-white dark:bg-[#14151a] text-slate-600 dark:text-zinc-300 border-slate-200/85 dark:border-white/12'
                      }`}
                    >
                      {cer.title}
                    </button>
                  );
                })}
              </div>
            </div>
          )}
          <div className="pt-1 flex flex-wrap items-center justify-between gap-2">
            <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer">
              <button
                type="button"
                role="switch"
                aria-checked={newRequired}
                aria-label="Required answer"
                onClick={() => setNewRequired((v) => !v)}
                className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors motion-reduce:transition-none cursor-pointer ${
                  newRequired
                    ? 'bg-teal-600 dark:bg-teal-500'
                    : 'bg-slate-300 dark:bg-[#2a2d36]'
                }`}
              >
                <span
                  aria-hidden="true"
                  className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
                    newRequired ? 'translate-x-[18px]' : 'translate-x-[2px]'
                  }`}
                />
              </button>
              <span>Required answer</span>
            </label>
            <div className="flex items-center gap-2">
              <button
                type="button"
                onClick={resetComposer}
                className="tahoe-touch-target h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] text-xs font-medium text-slate-600 dark:text-zinc-300 hover:text-slate-900 dark:hover:text-white cursor-pointer"
              >
                Cancel
              </button>
              <button
                type="button"
                disabled={!newLabel.trim()}
                onClick={addQuestion}
                className="tahoe-touch-target h-9 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold cursor-pointer disabled:opacity-45"
              >
                Save Question
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Active Custom Questions List */}
      {visibleQuestions.length === 0 ? (
        <p className="text-xs text-slate-500 dark:text-zinc-400 rounded-xl border border-dashed border-slate-200/90 dark:border-white/12 bg-slate-50/50 dark:bg-[#17181b]/60 px-3 py-3 text-center">
          No custom questions yet — pick a suggestion above or click + Add Question
        </p>
      ) : (
        <div className="divide-y divide-slate-200/75 dark:divide-white/[0.08] border-y border-slate-200/75 dark:border-white/[0.08]">
          {visibleQuestions.map((q, idx) => {
            const isExpanded = expandedKey === q.key;
            const hasChoices = q.type === 'single_choice' || q.type === 'multi_choice';
            const scopedIds = q.ceremonyIds || [];
            const isDragging = draggingIdx === idx;
            const isDragTarget = dragOverIdx === idx && draggingIdx !== null && draggingIdx !== idx;
            return (
              <div
                key={q.key}
                draggable={!disabled && dragAllowedKey === q.key}
                onDragStart={(e) => {
                  if (disabled || dragAllowedKey !== q.key) {
                    e.preventDefault();
                    return;
                  }
                  setDraggingIdx(idx);
                  e.dataTransfer.effectAllowed = 'move';
                  e.dataTransfer.setData('text/plain', String(idx));
                }}
                onDragOver={(e) => {
                  if (disabled || draggingIdx === null) return;
                  e.preventDefault();
                  e.dataTransfer.dropEffect = 'move';
                  if (dragOverIdx !== idx) setDragOverIdx(idx);
                }}
                onDrop={(e) => {
                  if (disabled || draggingIdx === null) return;
                  e.preventDefault();
                  if (draggingIdx !== idx) {
                    const copy = [...visibleQuestions];
                    const [moved] = copy.splice(draggingIdx, 1);
                    copy.splice(idx, 0, moved);
                    updateList(copy);
                  }
                  setDraggingIdx(null);
                  setDragOverIdx(null);
                  setDragAllowedKey(null);
                }}
                onDragEnd={() => {
                  setDraggingIdx(null);
                  setDragOverIdx(null);
                  setDragAllowedKey(null);
                }}
                className={`py-2 space-y-2 rounded-lg transition-all motion-reduce:transition-none ${
                  isDragging ? 'opacity-50' : ''
                } ${
                  isDragTarget ? 'ring-1 ring-zinc-950/30 dark:ring-white/30 bg-slate-100/70 dark:bg-[#202227] px-1.5 rounded-lg' : ''
                }`}
              >
                <div className="flex flex-wrap @[320px]/qcard:flex-nowrap items-start gap-2 min-w-0">
                  {!disabled && (
                    <span
                      role="presentation"
                      onMouseDown={() => setDragAllowedKey(q.key)}
                      onMouseUp={() => setDragAllowedKey(null)}
                      title="Drag to reorder question"
                      className="mt-1 text-slate-400 hover:text-slate-700 dark:hover:text-zinc-200 cursor-grab active:cursor-grabbing shrink-0 select-none"
                    >
                      <GripVertical className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </span>
                  )}
                  <button
                    type="button"
                    role="switch"
                    aria-checked={Boolean(q.enabled)}
                    aria-label={`Ask "${q.label || idx + 1}"`}
                    disabled={disabled}
                    onClick={() => patchQuestion(q.key, { enabled: !q.enabled })}
                    className={`tahoe-touch-target relative mt-0.5 inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors motion-reduce:transition-none cursor-pointer disabled:opacity-40 ${
                      q.enabled
                        ? 'bg-teal-600 dark:bg-teal-500'
                        : 'bg-slate-300 dark:bg-[#2a2d36]'
                    }`}
                  >
                    <span
                      aria-hidden="true"
                      className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
                        q.enabled ? 'translate-x-[18px]' : 'translate-x-[2px]'
                      }`}
                    />
                  </button>

                  <div className="min-w-0 flex-1 space-y-1">
                    <span
                      className={`block text-xs font-medium leading-snug ${
                        q.enabled
                          ? 'text-slate-900 dark:text-white'
                          : 'text-slate-500 dark:text-zinc-500'
                      }`}
                    >
                      {q.label}
                    </span>
                    <div className="flex flex-wrap items-center gap-1">
                      <span className="h-5 px-1.5 rounded-md bg-slate-100 dark:bg-[#23252c] text-[10.5px] font-medium text-slate-600 dark:text-zinc-300 inline-flex items-center">
                        {TYPE_LABELS[q.type]}
                      </span>
                      {q.required && (
                        <span className="h-5 px-1.5 rounded-md bg-rose-500/10 text-[10.5px] font-medium text-rose-700 dark:text-rose-300 inline-flex items-center">
                          Required
                        </span>
                      )}
                      <span className="h-5 px-1.5 rounded-md bg-slate-100 dark:bg-[#23252c] text-[10.5px] font-medium text-slate-600 dark:text-zinc-300 inline-flex items-center">
                        {scopedIds.length > 0 ? `${scopedIds.length} ceremonies` : 'All ceremonies'}
                      </span>
                      {q.groupHeading && (
                        <span className="h-5 px-1.5 rounded-md bg-slate-100 dark:bg-[#23252c] text-[10.5px] font-medium text-slate-600 dark:text-zinc-300 inline-flex items-center">
                          {q.groupHeading}
                        </span>
                      )}
                    </div>
                  </div>

                  <div className="flex items-center gap-1.5 sm:gap-0.5 shrink-0 ml-auto">
                    <button
                      type="button"
                      disabled={disabled || idx === 0}
                      onClick={() => moveQuestion(idx, -1)}
                      aria-label="Move question up"
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowUp className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      disabled={disabled || idx === visibleQuestions.length - 1}
                      onClick={() => moveQuestion(idx, 1)}
                      aria-label="Move question down"
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center disabled:opacity-30 cursor-pointer"
                    >
                      <ArrowDown className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                    <button
                      type="button"
                      onClick={() => setExpandedKey(isExpanded ? null : q.key)}
                      aria-label={isExpanded ? 'Done editing question' : 'Edit question'}
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer"
                    >
                      {isExpanded ? (
                        <ChevronUp className="w-3.5 h-3.5" strokeWidth={1.75} />
                      ) : (
                        <Pencil className="w-3.5 h-3.5" strokeWidth={1.75} />
                      )}
                    </button>
                    <button
                      type="button"
                      disabled={disabled}
                      data-wedding-mutating="true"
                      onClick={() => {
                        if (expandedKey === q.key) setExpandedKey(null);
                        updateList(visibleQuestions.filter((item) => item.key !== q.key));
                      }}
                      aria-label={`Remove question ${q.label}`}
                      className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-400 hover:text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 inline-flex items-center justify-center cursor-pointer disabled:opacity-30"
                    >
                      <Trash2 className="w-3.5 h-3.5" strokeWidth={1.75} />
                    </button>
                  </div>
                </div>

                {isExpanded && (
                  <div className="pl-0 @[320px]/qcard:pl-11 pr-0 @[320px]/qcard:pr-1 pb-1 space-y-2">
                    <label className="flex flex-col gap-1">
                      <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                        Question
                      </span>
                      <input
                        type="text"
                        disabled={disabled}
                        value={q.label}
                        onChange={(e) => patchQuestion(q.key, { label: e.target.value })}
                        className={WEDDING_SLATE_INPUT_CLASS}
                        aria-label="Question label"
                        placeholder="Enter question text"
                      />
                    </label>
                    <div className="grid grid-cols-1 @[320px]/qcard:grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                          Answer Type
                        </span>
                        <SalonSelect
                          aria-label="Question type"
                          disabled={disabled}
                          value={q.type}
                          onChange={(e) =>
                            patchQuestion(q.key, {
                              type: e.target.value as HospQuestionDraft['type'],
                            })
                          }
                          className="h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                        >
                          <option value="boolean">Yes / No</option>
                          <option value="single_choice">Single Choice</option>
                          <option value="multi_choice">Multi Choice</option>
                          <option value="text">Short Text</option>
                        </SalonSelect>
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                          Placement on Invite
                        </span>
                        <SalonSelect
                          aria-label="Where shown to guests"
                          disabled={disabled}
                          value={q.pageGroup || 'attendance'}
                          onChange={(e) =>
                            patchQuestion(q.key, {
                              pageGroup: e.target.value as HospQuestionDraft['pageGroup'],
                            })
                          }
                          className="h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                        >
                          <option value="attendance">With Ceremonies</option>
                          <option value="dietary">With Meals &amp; Preferences</option>
                          <option value="travel_stay">With Stay &amp; Travel</option>
                        </SalonSelect>
                      </label>
                    </div>
                    <div className="grid grid-cols-1 @[320px]/qcard:grid-cols-2 gap-2">
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                          Group Heading (optional)
                        </span>
                        <input
                          type="text"
                          disabled={disabled}
                          value={q.groupHeading || ''}
                          onChange={(e) => patchQuestion(q.key, { groupHeading: e.target.value })}
                          placeholder="e.g. Hospitality"
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                      </label>
                      <label className="flex flex-col gap-1">
                        <span className="text-[11px] font-medium text-slate-600 dark:text-zinc-400">
                          Helper Text (optional)
                        </span>
                        <input
                          type="text"
                          disabled={disabled}
                          value={q.helperText || ''}
                          onChange={(e) => patchQuestion(q.key, { helperText: e.target.value })}
                          placeholder="Optional helper note"
                          className={WEDDING_SLATE_INPUT_CLASS}
                        />
                      </label>
                    </div>
                    <label className="inline-flex items-center gap-2.5 text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer">
                      <button
                        type="button"
                        role="switch"
                        aria-checked={Boolean(q.required)}
                        aria-label="Required answer"
                        disabled={disabled}
                        onClick={() => patchQuestion(q.key, { required: !q.required })}
                        className={`tahoe-touch-target relative inline-flex h-5 w-9 shrink-0 items-center rounded-full transition-colors motion-reduce:transition-none cursor-pointer disabled:opacity-40 ${
                          q.required
                            ? 'bg-teal-600 dark:bg-teal-500'
                            : 'bg-slate-300 dark:bg-[#2a2d36]'
                        }`}
                      >
                        <span
                          aria-hidden="true"
                          className={`inline-block h-4 w-4 rounded-full bg-white shadow-sm transition-transform motion-reduce:transition-none ${
                            q.required ? 'translate-x-[18px]' : 'translate-x-[2px]'
                          }`}
                        />
                      </button>
                      <span>Required answer</span>
                    </label>

                    {hasChoices && (
                      <div className="space-y-1.5">
                        <div className="flex flex-wrap gap-1.5">
                          {(q.options || []).map((opt) => (
                            <span
                              key={opt}
                              className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-[#23252c] border border-slate-200/80 dark:border-white/10 px-2 py-0.5 text-[11px] font-medium text-slate-700 dark:text-zinc-200"
                            >
                              {opt}
                              {!disabled && (
                                <button
                                  type="button"
                                  onClick={() =>
                                    patchQuestion(q.key, {
                                      options: (q.options || []).filter((o) => o !== opt),
                                    })
                                  }
                                  className="text-slate-400 hover:text-rose-500 cursor-pointer"
                                  aria-label={`Remove option ${opt}`}
                                >
                                  <X className="w-3 h-3" strokeWidth={1.75} />
                                </button>
                              )}
                            </span>
                          ))}
                        </div>
                        {!disabled && (
                          <div className="flex gap-1.5">
                            <input
                              type="text"
                              value={optionInputByKey[q.key] || ''}
                              onChange={(e) =>
                                setOptionInputByKey((prev) => ({
                                  ...prev,
                                  [q.key]: e.target.value,
                                }))
                              }
                              onKeyDown={(e) => {
                                if (e.key === 'Enter') {
                                  e.preventDefault();
                                  addChipOption(q);
                                }
                              }}
                              placeholder="Add choice option..."
                              className="flex-1 min-w-0 h-9 rounded-xl bg-white dark:bg-[#17181b] border border-slate-200/85 dark:border-white/12 px-3 text-base md:text-xs"
                            />
                            <button
                              type="button"
                              onClick={() => addChipOption(q)}
                              className="tahoe-touch-target h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] text-xs font-medium text-slate-700 dark:text-zinc-200 cursor-pointer"
                            >
                              Add
                            </button>
                          </div>
                        )}
                      </div>
                    )}

                    {ceremonies.length > 0 && (
                      <div className="space-y-1">
                        <span className="text-[11px] font-medium text-slate-500 dark:text-zinc-400">
                          Show for: (leave empty for all ceremonies)
                        </span>
                        <div className="flex flex-wrap gap-1.5">
                          {ceremonies.map((cer) => {
                            const cid = String(cer._id);
                            const active = scopedIds.includes(cid);
                            return (
                              <button
                                key={cid}
                                type="button"
                                aria-pressed={active}
                                disabled={disabled}
                                onClick={() => {
                                  const next = active
                                    ? scopedIds.filter((x) => x !== cid)
                                    : [...scopedIds, cid];
                                  patchQuestion(q.key, { ceremonyIds: next });
                                }}
                                className={`min-h-[30px] md:min-h-0 md:h-7 px-2.5 rounded-lg text-[11px] font-medium border transition-colors motion-reduce:transition-none cursor-pointer disabled:opacity-40 ${
                                  active
                                    ? 'bg-teal-700 text-white border-teal-700 dark:bg-teal-600 dark:border-teal-600'
                                    : 'bg-white dark:bg-[#17181b] text-slate-600 dark:text-zinc-300 border-slate-200/85 dark:border-white/12'
                                }`}
                              >
                                {cer.title}
                              </button>
                            );
                          })}
                        </div>
                      </div>
                    )}

                    <div className="flex justify-end pt-0.5">
                      <button
                        type="button"
                        onClick={() => setExpandedKey(null)}
                        className="tahoe-touch-target h-8 px-3 rounded-lg bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-[11px] font-semibold cursor-pointer"
                      >
                        Done
                      </button>
                    </div>
                  </div>
                )}
              </div>
            );
          })}
        </div>
      )}

      {/* Fallback Add trigger when rendered standalone without controlled header button */}
      {!disabled && !isControlled && !composerOpen && (
        <button
          type="button"
          onClick={() => setComposerOpen(true)}
          className="tahoe-touch-target relative h-9 px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#22242c] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer transition-colors motion-reduce:transition-none"
        >
          <Plus className="w-3.5 h-3.5" strokeWidth={1.75} />
          <span>Add Question</span>
        </button>
      )}
    </div>
  );
}
