'use client';

import React, { useEffect, useState } from 'react';
import {
  ArrowDown,
  ArrowUp,
  ChevronDown,
  HeartHandshake,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  Trash2,
  Users,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';

export interface PlannerCoupleStoryDraft {
  enabled: boolean;
  headline: string;
  milestones: Array<{
    id: string;
    title: string;
    dateLabel: string;
    description: string;
    photoStorageKey?: string;
    photoUrl?: string;
    sortOrder: number;
  }>;
  keyPeople: Array<{
    id: string;
    side: 'bride' | 'groom';
    name: string;
    relationLabel: string;
    shortBio?: string;
    photoStorageKey?: string;
    photoUrl?: string;
    sortOrder: number;
  }>;
}

const INDIAN_RELATION_CHIPS = [
  'Parents',
  'Dada-Dadi',
  'Nana-Nani',
  'Chacha-Chachi',
  'Mama-Mami',
  'Bua-Fufa',
  'Mausi-Mausa',
  'Siblings',
  'Squad',
];

function createEmptyDraft(story: any): PlannerCoupleStoryDraft {
  return {
    enabled: Boolean(story?.enabled),
    headline: String(story?.headline || ''),
    milestones: Array.isArray(story?.milestones)
      ? story.milestones.map((m: any, idx: number) => ({
        id: String(m.id || `ms_${Date.now()}_${idx}`),
        title: String(m.title || ''),
        dateLabel: String(m.dateLabel || ''),
        description: String(m.description || ''),
        photoStorageKey: String(m.photoStorageKey || ''),
        photoUrl: String(m.photoUrl || ''),
        sortOrder: idx,
      }))
      : [],
    keyPeople: Array.isArray(story?.keyPeople)
      ? story.keyPeople.map((p: any, idx: number) => ({
        id: String(p.id || `fam_${Date.now()}_${idx}`),
        side: p.side === 'groom' ? 'groom' : 'bride',
        name: String(p.name || ''),
        relationLabel: String(p.relationLabel || ''),
        shortBio: String(p.shortBio || ''),
        photoStorageKey: String(p.photoStorageKey || ''),
        photoUrl: String(p.photoUrl || ''),
        sortOrder: idx,
      }))
      : [],
  };
}

interface PlannerCoupleStoryEditorProps {
  sectionId?: string;
  sectionDragHandle?: React.ReactNode;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  dragWrapperProps?: React.HTMLAttributes<HTMLElement>;
  highlightClassName?: string;
  wedding: any;
  onSaved: () => Promise<void> | void;
  onPreviewChange?: (draft: PlannerCoupleStoryDraft) => void;
}

export function PlannerCoupleStoryEditor({
  sectionId,
  sectionDragHandle,
  collapsed,
  onToggleCollapsed,
  dragWrapperProps,
  highlightClassName = '',
  wedding,
  onSaved,
  onPreviewChange,
}: PlannerCoupleStoryEditorProps) {
  const [internalExpanded, setInternalExpanded] = useState(Boolean(wedding?.coupleStory?.enabled));
  const isControlled = collapsed !== undefined && onToggleCollapsed !== undefined;
  const expanded = isControlled ? !collapsed : internalExpanded;
  const handleToggle = () => {
    if (isControlled) {
      onToggleCollapsed();
    } else {
      setInternalExpanded((v) => !v);
    }
  };
  const [activeTab, setActiveTab] = useState<'milestones' | 'family'>('milestones');
  const [draft, setDraft] = useState<PlannerCoupleStoryDraft>(() =>
    createEmptyDraft(wedding?.coupleStory)
  );
  const [uploadingTarget, setUploadingTarget] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState<{ text: string; tone: 'success' | 'error' } | null>(null);

  useEffect(() => {
    const next = createEmptyDraft(wedding?.coupleStory);
    setDraft(next);
    onPreviewChange?.(next);
    // Reset only when switching weddings so unrelated updates never wipe unsaved edits
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [wedding?._id]);

  const updateDraft = (updater: (prev: PlannerCoupleStoryDraft) => PlannerCoupleStoryDraft) => {
    setDraft((prev) => {
      const next = updater(prev);
      onPreviewChange?.(next);
      return next;
    });
  };

  const handleUploadImage = async (
    kind: 'milestone' | 'person',
    itemId: string,
    file: File | null
  ) => {
    if (!file) return;
    setUploadingTarget(`${kind}:${itemId}`);
    setNotice(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('kind', kind);
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/couple-story/upload`,
        {
          method: 'POST',
          body: form,
        }
      );
      if (kind === 'milestone') {
        updateDraft((prev) => ({
          ...prev,
          milestones: prev.milestones.map((m) =>
            m.id === itemId
              ? { ...m, photoStorageKey: res.storageKey, photoUrl: res.url }
              : m
          ),
        }));
      } else {
        updateDraft((prev) => ({
          ...prev,
          keyPeople: prev.keyPeople.map((p) =>
            p.id === itemId
              ? { ...p, photoStorageKey: res.storageKey, photoUrl: res.url }
              : p
          ),
        }));
      }
      setNotice({ text: 'Optimized photo uploaded cleanly.', tone: 'success' });
    } catch (err: any) {
      setNotice({ text: err?.message || 'Unable to upload photo.', tone: 'error' });
    } finally {
      setUploadingTarget(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setNotice(null);
    try {
      const payload = {
        enabled: draft.enabled,
        headline: draft.headline.trim(),
        milestones: draft.milestones.map((m, idx) => ({
          id: m.id,
          title: m.title.trim(),
          dateLabel: m.dateLabel.trim(),
          description: m.description.trim(),
          photoStorageKey: m.photoStorageKey || '',
          sortOrder: idx,
        })),
        keyPeople: draft.keyPeople.map((p, idx) => ({
          id: p.id,
          side: p.side,
          name: p.name.trim(),
          relationLabel: p.relationLabel.trim(),
          shortBio: (p.shortBio || '').trim(),
          photoStorageKey: p.photoStorageKey || '',
          sortOrder: idx,
        })),
      };
      const res = await weddingApiFetch(
        `/planner/weddings/${encodeURIComponent(wedding._id)}/couple-story`,
        {
          method: 'PATCH',
          body: JSON.stringify(payload),
        }
      );
      if (res?.coupleStory) {
        const synced = createEmptyDraft(res.coupleStory);
        setDraft(synced);
        onPreviewChange?.(synced);
      }
      setNotice({ text: 'Saved Couple Story & Family Tree.', tone: 'success' });
      await onSaved();
    } catch (err: any) {
      setNotice({ text: err?.message || 'Failed to save Couple Story.', tone: 'error' });
    } finally {
      setSaving(false);
    }
  };

  const moveMilestone = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= draft.milestones.length) return;
    updateDraft((prev) => {
      const copy = [...prev.milestones];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return {
        ...prev,
        milestones: copy.map((m, i) => ({ ...m, sortOrder: i })),
      };
    });
  };

  const movePerson = (idx: number, dir: -1 | 1) => {
    const nextIdx = idx + dir;
    if (nextIdx < 0 || nextIdx >= draft.keyPeople.length) return;
    updateDraft((prev) => {
      const copy = [...prev.keyPeople];
      const [item] = copy.splice(idx, 1);
      copy.splice(nextIdx, 0, item);
      return {
        ...prev,
        keyPeople: copy.map((p, i) => ({ ...p, sortOrder: i })),
      };
    });
  };

  return (
    <section
      id={sectionId}
      {...dragWrapperProps}
      className={`salon-tahoe-grid-card rounded-2xl overflow-hidden border border-slate-200/80 dark:border-white/10 transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightClassName} ${dragWrapperProps?.className || ''}`}
    >
      <div className="p-4 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {sectionDragHandle}
          <div className="min-w-0 flex-1">
            <div className="flex flex-wrap items-center gap-2">
              <HeartHandshake className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
              <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
                Know the Couple &amp; Family Tree
              </h3>
              <span
                className={`px-2 py-0.5 rounded-full text-[10px] font-semibold ${
                  draft.enabled
                    ? 'bg-[#008069] text-white dark:bg-[#80ef80] dark:text-slate-950'
                    : 'bg-slate-100 dark:bg-white/10 text-slate-600 dark:text-zinc-300'
                }`}
              >
                {draft.enabled
                  ? `Live · ${draft.milestones.length}/8 Story · ${draft.keyPeople.length}/30 Family`
                  : 'Off'}
              </span>
            </div>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Optional couple journey &amp; family portraits shown inside the Guest Portal.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-no-preview-jump="true"
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            handleToggle();
          }}
          aria-expanded={expanded}
          aria-label={expanded ? 'Collapse Know the Couple & Family Tree' : 'Expand Know the Couple & Family Tree'}
          data-tahoe-tooltip={expanded ? 'Collapse section' : 'Expand section'}
          className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer transition-colors motion-reduce:transition-none shrink-0"
        >
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-150 motion-reduce:transition-none ${
              expanded ? 'rotate-180' : ''
            }`}
            strokeWidth={1.75}
          />
        </button>
      </div>

      {expanded && (
        <div className="px-4 pb-4 pt-2 border-t border-slate-200/70 dark:border-white/[0.08] space-y-4">
          {notice && (
            <div
              className={`rounded-xl px-3 py-2 text-xs font-medium border ${notice.tone === 'error'
                ? 'bg-rose-50/90 dark:bg-rose-950/40 border-rose-200 dark:border-rose-500/30 text-rose-800 dark:text-rose-200'
                : 'bg-emerald-50/90 dark:bg-emerald-950/40 border-emerald-200 dark:border-emerald-500/30 text-emerald-900 dark:text-emerald-200'
                }`}
            >
              {notice.text}
            </div>
          )}

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3 items-start">
            <WeddingTahoeToggle
              checked={draft.enabled}
              onChange={(checked) => updateDraft((prev) => ({ ...prev, enabled: checked }))}
              label="Show on Guest Portal & Invite"
              description="Opens inside a smooth bottom sheet with zero extra navigation tabs."
            />
            <label className="block space-y-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Story Card Headline (max 120 chars)
              </span>
              <input
                type="text"
                maxLength={120}
                value={draft.headline}
                onChange={(e) =>
                  updateDraft((prev) => ({ ...prev, headline: e.target.value }))
                }
                placeholder="Two families, one unforgettable celebration"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2">
            <SalonSegmentedControl
              layoutId="planner-couple-story-subtab"
              ariaLabel="Story editor section"
              value={activeTab}
              onChange={(v) => setActiveTab(v as 'milestones' | 'family')}
              options={[
                { value: 'milestones', label: `Our Story (${draft.milestones.length}/8)` },
                { value: 'family', label: `Family Tree (${draft.keyPeople.length}/30)` },
              ]}
            />
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              Names, relations &amp; portraits only (no phone numbers or room numbers).
            </span>
          </div>

          {activeTab === 'milestones' ? (
            <div className="space-y-3">
              {draft.milestones.map((ms, idx) => (
                <div
                  key={ms.id}
                  className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5"
                >
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                      Milestone #{idx + 1}
                    </span>
                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => moveMilestone(idx, -1)}
                        aria-label="Move milestone up"
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#14151a] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.milestones.length - 1}
                        onClick={() => moveMilestone(idx, 1)}
                        aria-label="Move milestone down"
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#14151a] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            milestones: prev.milestones
                              .filter((x) => x.id !== ms.id)
                              .map((m, i) => ({ ...m, sortOrder: i })),
                          }))
                        }
                        aria-label="Delete milestone"
                        className="w-8 h-8 rounded-lg border border-rose-200 dark:border-rose-500/25 bg-white dark:bg-[#14151a] inline-flex items-center justify-center text-rose-600 dark:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Title
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={ms.title}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            milestones: prev.milestones.map((x) =>
                              x.id === ms.id ? { ...x, title: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="e.g. First Coffee in Udaipur"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Date / Year Label
                      </span>
                      <input
                        type="text"
                        maxLength={40}
                        value={ms.dateLabel}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            milestones: prev.milestones.map((x) =>
                              x.id === ms.id ? { ...x, dateLabel: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="e.g. Monsoon 2022"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Short Story Note (max 300 chars)
                    </span>
                    <textarea
                      rows={2}
                      maxLength={300}
                      value={ms.description}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          milestones: prev.milestones.map((x) =>
                            x.id === ms.id ? { ...x, description: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="What started as a rain delay turned into four hours of filter coffee."
                      className="w-full rounded-xl bg-white/82 dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-3 py-2 text-base md:text-xs text-slate-900 dark:text-white focus:outline-none"
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {ms.photoUrl && (
                      <img
                        src={ms.photoUrl}
                        alt={ms.title || 'Milestone preview'}
                        className="w-16 h-12 rounded-lg object-cover border border-slate-200 dark:border-white/10"
                      />
                    )}
                    <label className="min-h-[36px] px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] text-xs font-semibold text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer">
                      {uploadingTarget === `milestone:${ms.id}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      )}
                      <span>{ms.photoStorageKey ? 'Replace Photo' : 'Upload Photo'}</span>
                      <input
                        type="file"
                        accept="image/webp,image/png,image/jpeg"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          void handleUploadImage('milestone', ms.id, f);
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                    {ms.photoStorageKey && (
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            milestones: prev.milestones.map((x) =>
                              x.id === ms.id ? { ...x, photoStorageKey: '', photoUrl: '' } : x
                            ),
                          }))
                        }
                        className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                      >
                        Remove Photo
                      </button>
                    )}
                  </div>
                </div>
              ))}

              <button
                type="button"
                disabled={draft.milestones.length >= 8}
                onClick={() =>
                  updateDraft((prev) => ({
                    ...prev,
                    milestones: [
                      ...prev.milestones,
                      {
                        id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                        title: '',
                        dateLabel: '',
                        description: '',
                        photoStorageKey: '',
                        photoUrl: '',
                        sortOrder: prev.milestones.length,
                      },
                    ],
                  }))
                }
                className="min-h-[44px] sm:min-h-[34px] px-3.5 rounded-xl border border-dashed border-slate-300 dark:border-white/20 text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Plus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Add Milestone ({draft.milestones.length}/8)</span>
              </button>
            </div>
          ) : (
            <div className="space-y-3">
              {draft.keyPeople.map((person, idx) => (
                <div
                  key={person.id}
                  className="rounded-xl bg-slate-50/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-3 space-y-2.5"
                >
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                      <Users className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      <span className="text-xs font-semibold text-slate-800 dark:text-zinc-100">
                        Family Member #{idx + 1}
                      </span>
                      <div className="inline-flex rounded-lg border border-slate-200 dark:border-white/10 overflow-hidden text-[11px] font-semibold">
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              keyPeople: prev.keyPeople.map((x) =>
                                x.id === person.id ? { ...x, side: 'bride' } : x
                              ),
                            }))
                          }
                          className={`px-2.5 py-1 cursor-pointer ${person.side === 'bride'
                            ? 'bg-[#008069] text-white dark:bg-[#80ef80] dark:text-slate-950'
                            : 'bg-white dark:bg-[#14151a] text-slate-600 dark:text-zinc-300'
                            }`}
                        >
                          Bride&apos;s Side
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            updateDraft((prev) => ({
                              ...prev,
                              keyPeople: prev.keyPeople.map((x) =>
                                x.id === person.id ? { ...x, side: 'groom' } : x
                              ),
                            }))
                          }
                          className={`px-2.5 py-1 cursor-pointer ${person.side === 'groom'
                            ? 'bg-[#008069] text-white dark:bg-[#80ef80] dark:text-slate-950'
                            : 'bg-white dark:bg-[#14151a] text-slate-600 dark:text-zinc-300'
                            }`}
                        >
                          Groom&apos;s Side
                        </button>
                      </div>
                    </div>

                    <div className="flex items-center gap-1">
                      <button
                        type="button"
                        disabled={idx === 0}
                        onClick={() => movePerson(idx, -1)}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#14151a] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowUp className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        disabled={idx === draft.keyPeople.length - 1}
                        onClick={() => movePerson(idx, 1)}
                        className="w-8 h-8 rounded-lg border border-slate-200 dark:border-white/10 bg-white dark:bg-[#14151a] inline-flex items-center justify-center text-slate-600 dark:text-zinc-300 disabled:opacity-35 cursor-pointer"
                      >
                        <ArrowDown className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            keyPeople: prev.keyPeople
                              .filter((x) => x.id !== person.id)
                              .map((p, i) => ({ ...p, sortOrder: i })),
                          }))
                        }
                        className="w-8 h-8 rounded-lg border border-rose-200 dark:border-rose-500/25 bg-white dark:bg-[#14151a] inline-flex items-center justify-center text-rose-600 dark:text-rose-400 cursor-pointer"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>

                  {/* 1-Tap Indian Relation Chips */}
                  <div className="flex flex-wrap gap-1.5">
                    {INDIAN_RELATION_CHIPS.map((rel) => (
                      <button
                        key={rel}
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            keyPeople: prev.keyPeople.map((x) =>
                              x.id === person.id ? { ...x, relationLabel: rel } : x
                            ),
                          }))
                        }
                        className={`px-2 py-0.5 rounded-full text-[10.5px] font-semibold cursor-pointer transition-colors ${person.relationLabel === rel
                          ? 'bg-teal-700 text-white'
                          : 'bg-white dark:bg-[#14151a] border border-slate-200/80 dark:border-white/10 text-slate-700 dark:text-zinc-300'
                          }`}
                      >
                        {rel}
                      </button>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Full Name
                      </span>
                      <input
                        type="text"
                        maxLength={80}
                        value={person.name}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            keyPeople: prev.keyPeople.map((x) =>
                              x.id === person.id ? { ...x, name: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="e.g. Rajesh & Sunita Sharma"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>
                    <label className="block space-y-1">
                      <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                        Relation Label
                      </span>
                      <input
                        type="text"
                        maxLength={50}
                        value={person.relationLabel}
                        onChange={(e) =>
                          updateDraft((prev) => ({
                            ...prev,
                            keyPeople: prev.keyPeople.map((x) =>
                              x.id === person.id ? { ...x, relationLabel: e.target.value } : x
                            ),
                          }))
                        }
                        placeholder="e.g. Mama-Mami"
                        className={WEDDING_SLATE_INPUT_CLASS}
                      />
                    </label>
                  </div>

                  <label className="block space-y-1">
                    <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                      Short Intro / Note (optional)
                    </span>
                    <input
                      type="text"
                      maxLength={200}
                      value={person.shortBio || ''}
                      onChange={(e) =>
                        updateDraft((prev) => ({
                          ...prev,
                          keyPeople: prev.keyPeople.map((x) =>
                            x.id === person.id ? { ...x, shortBio: e.target.value } : x
                          ),
                        }))
                      }
                      placeholder="Always the first to start the Sangeet dance floor"
                      className={WEDDING_SLATE_INPUT_CLASS}
                    />
                  </label>

                  <div className="flex flex-wrap items-center gap-2.5">
                    {person.photoUrl && (
                      <img
                        src={person.photoUrl}
                        alt={person.name || 'Portrait preview'}
                        className="w-11 h-11 rounded-xl object-cover border border-slate-200 dark:border-white/10"
                      />
                    )}
                    <label className="min-h-[36px] px-3 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#14151a] text-xs font-semibold text-slate-800 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer">
                      {uploadingTarget === `person:${person.id}` ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin text-teal-600" />
                      ) : (
                        <ImagePlus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                      )}
                      <span>{person.photoStorageKey ? 'Replace Portrait' : 'Upload Portrait'}</span>
                      <input
                        type="file"
                        accept="image/webp,image/png,image/jpeg"
                        className="hidden"
                        onChange={(e) => {
                          const f = e.target.files?.[0] || null;
                          void handleUploadImage('person', person.id, f);
                          e.currentTarget.value = '';
                        }}
                      />
                    </label>
                    {person.photoStorageKey && (
                      <button
                        type="button"
                        onClick={() =>
                          updateDraft((prev) => ({
                            ...prev,
                            keyPeople: prev.keyPeople.map((x) =>
                              x.id === person.id ? { ...x, photoStorageKey: '', photoUrl: '' } : x
                            ),
                          }))
                        }
                        className="text-[11px] font-semibold text-rose-600 dark:text-rose-400 cursor-pointer"
                      >
                        Remove Portrait
                      </button>
                    )}
                  </div>
                </div>
              ))}

              <button
                type="button"
                disabled={draft.keyPeople.length >= 30}
                onClick={() =>
                  updateDraft((prev) => ({
                    ...prev,
                    keyPeople: [
                      ...prev.keyPeople,
                      {
                        id: `fam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                        side: 'bride',
                        name: '',
                        relationLabel: 'Parents',
                        shortBio: '',
                        photoStorageKey: '',
                        photoUrl: '',
                        sortOrder: prev.keyPeople.length,
                      },
                    ],
                  }))
                }
                className="min-h-[44px] sm:min-h-[34px] px-3.5 rounded-xl border border-dashed border-slate-300 dark:border-white/20 text-xs font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-45"
              >
                <Plus className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400" />
                <span>Add Family Member ({draft.keyPeople.length}/30)</span>
              </button>
            </div>
          )}

          <div className="flex justify-end pt-1">
            <button
              type="button"
              disabled={saving}
              onClick={() => void handleSave()}
              className="min-h-[44px] sm:min-h-[36px] px-4 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-500 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              {saving ? <Loader2 className="w-3.5 h-3.5 animate-spin" /> : <Save className="w-3.5 h-3.5" />}
              <span>{saving ? 'Saving' : 'Save Story & Family'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}

