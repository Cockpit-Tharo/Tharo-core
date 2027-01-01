'use client';

import React, { useState } from 'react';
import { ChevronDown, Plus, Trash2 } from 'lucide-react';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import { TahoeConfirmPopover } from '@/components/shared/TahoeConfirmPopover';
import {
  InviteHeroVideoUploader,
  type InviteHeroVideoDraft,
} from './InviteHeroVideoUploader';
import {
  InviteHeroDeckUploader,
  type InviteHeroSlideDraft,
} from './InviteHeroDeckUploader';

export interface InviteHeroOverrideDraft {
  id: string;
  targetType: 'guest_group' | 'function_group' | 'invite_tier';
  targetId: string;
  priority: number;
  heroMode: 'video' | 'image_carousel';
  video: InviteHeroVideoDraft | null;
  slides: InviteHeroSlideDraft[];
}

interface InviteHeroOverridesPanelProps {
  sectionId?: string;
  sectionDragHandle?: React.ReactNode;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  dragWrapperProps?: React.HTMLAttributes<HTMLDivElement>;
  highlightClassName?: string;
  weddingId: string;
  overrides: InviteHeroOverrideDraft[];
  guestGroups: Array<{ _id: string; name: string }>;
  functionGroups: Array<{ groupId: string; label: string }>;
  ceremonies: Array<{ _id: string; title: string }>;
  onChange: (next: InviteHeroOverrideDraft[]) => void;
  disabled?: boolean;
}

export const InviteHeroOverridesPanel: React.FC<InviteHeroOverridesPanelProps> = ({
  sectionId,
  sectionDragHandle,
  collapsed,
  onToggleCollapsed,
  dragWrapperProps,
  highlightClassName = '',
  weddingId,
  overrides,
  guestGroups,
  functionGroups,
  ceremonies,
  onChange,
  disabled = false,
}) => {
  const [internalExpanded, setInternalExpanded] = useState(overrides.length > 0);
  const isControlled = collapsed !== undefined && onToggleCollapsed !== undefined;
  const expanded = isControlled ? !collapsed : internalExpanded;
  const handleToggle = () => {
    if (isControlled) {
      onToggleCollapsed();
    } else {
      setInternalExpanded((v) => !v);
    }
  };
  const [deleteTarget, setDeleteTarget] = useState<{ id: string; anchor: HTMLElement | null } | null>(
    null
  );

  const handleAddOverride = () => {
    const defaultType: 'guest_group' | 'function_group' =
      guestGroups.length > 0 ? 'guest_group' : 'function_group';
    const defaultTargetId =
      defaultType === 'guest_group'
        ? String(guestGroups[0]?._id || '')
        : String(functionGroups[0]?.groupId || '');

    const nextItem: InviteHeroOverrideDraft = {
      id: `ov_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
      targetType: defaultType,
      targetId: defaultTargetId,
      priority: overrides.length + 1,
      heroMode: 'image_carousel',
      video: null,
      slides: [],
    };
    if (isControlled && collapsed) {
      onToggleCollapsed();
    } else if (!isControlled) {
      setInternalExpanded(true);
    }
    onChange([...overrides, nextItem]);
  };

  const updateOverride = (id: string, patch: Partial<InviteHeroOverrideDraft>) => {
    onChange(overrides.map((ov) => (ov.id === id ? { ...ov, ...patch } : ov)));
  };

  return (
    <div
      id={sectionId}
      {...dragWrapperProps}
      className={`rounded-2xl border border-slate-200/85 dark:border-white/10 bg-white dark:bg-[#14151a] overflow-hidden transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightClassName} ${dragWrapperProps?.className || ''}`}
    >
      <div className="px-4 py-3 flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {sectionDragHandle}
          <div className="min-w-0 flex-1">
            <p className="text-xs font-semibold text-slate-900 dark:text-white">
              Different invite for specific Guest Groups or Function Groups? (Optional)
            </p>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400 mt-0.5">
              Priority: <span className="font-semibold text-teal-700 dark:text-teal-300">Guest Group</span>{' '}
              &gt; <span className="font-semibold text-slate-700 dark:text-zinc-200">Function Group</span>{' '}
              &gt; Default Wedding Invite
            </p>
          </div>
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          {overrides.length > 0 && (
            <span className="px-2 py-0.5 rounded-full bg-teal-500/15 text-teal-700 dark:text-teal-300 text-[10.5px] font-semibold tabular-nums">
              {overrides.length} active
            </span>
          )}
          <button
            type="button"
            data-no-preview-jump="true"
            aria-expanded={expanded}
            aria-label={expanded ? 'Collapse Function Group Overrides' : 'Expand Function Group Overrides'}
            data-tahoe-tooltip={expanded ? 'Collapse section' : 'Expand section'}
            onMouseDown={(e) => e.stopPropagation()}
            onClick={(e) => {
              e.stopPropagation();
              handleToggle();
            }}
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
      </div>

      {expanded && (
        <div className="px-4 pb-4 pt-1 border-t border-slate-200/70 dark:border-white/[0.08] space-y-3">
          {overrides.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-zinc-400 pt-2">
              All guests currently see the default wedding invitation above. Add an override if Close Family,
              Bride Side, or Reception-Only guests should receive a custom video or PDF deck.
            </p>
          ) : (
            <div className="space-y-3 pt-2">
              {overrides.map((ov, idx) => {
                const isGuestGroup = ov.targetType === 'guest_group';
                const normalizedTargetType: 'guest_group' | 'function_group' = isGuestGroup
                  ? 'guest_group'
                  : 'function_group';
                const targets = isGuestGroup
                  ? guestGroups.map((g) => ({ id: String(g._id), label: g.name }))
                  : functionGroups.map((t) => ({ id: String(t.groupId), label: t.label }));
                return (
                  <div
                    key={ov.id}
                    className="rounded-xl border border-slate-200/85 dark:border-white/10 bg-slate-50/70 dark:bg-[#17181b] p-3 space-y-3"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2">
                      <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200">
                        Override #{idx + 1} ·{' '}
                        {isGuestGroup ? 'Guest Group (Highest Priority)' : 'Function Group'}
                      </span>
                      <button
                        type="button"
                        disabled={disabled}
                        data-wedding-mutating="true"
                        aria-label={`Remove override ${idx + 1}`}
                        onClick={(e) => setDeleteTarget({ id: ov.id, anchor: e.currentTarget })}
                        className="tahoe-touch-target relative h-7 px-2 rounded-lg text-rose-600 dark:text-rose-400 hover:bg-rose-500/10 text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer disabled:opacity-40"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Remove</span>
                      </button>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                      <div className="flex flex-col gap-1">
                        <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-400">
                          Apply To
                        </span>
                        <SalonSelect
                          value={normalizedTargetType}
                          disabled={disabled}
                          aria-label={`Override ${idx + 1} target type`}
                          onChange={(e) => {
                            const nextType = e.target.value as 'guest_group' | 'function_group';
                            const nextId =
                              nextType === 'guest_group'
                                ? String(guestGroups[0]?._id || '')
                                : String(functionGroups[0]?.groupId || '');
                            updateOverride(ov.id, { targetType: nextType, targetId: nextId });
                          }}
                          className="h-9 w-full rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                        >
                          <option value="guest_group">Guest Group</option>
                          <option value="function_group">Function Group</option>
                        </SalonSelect>
                      </div>

                      <div className="flex flex-col gap-1">
                        <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-400">
                          Choose {isGuestGroup ? 'Guest Group' : 'Function Group'}
                        </span>
                        <SalonSelect
                          value={ov.targetId}
                          disabled={disabled}
                          aria-label={`Override ${idx + 1} target value`}
                          onChange={(e) => updateOverride(ov.id, { targetId: e.target.value })}
                          className="h-9 w-full rounded-xl bg-white dark:bg-[#14151a] border border-slate-200/85 dark:border-white/12 px-2.5 text-base md:text-xs"
                        >
                          <option value="">Select {isGuestGroup ? 'guest group' : 'function group'}</option>
                          {targets.map((t) => (
                            <option key={t.id} value={t.id}>
                              {t.label}
                            </option>
                          ))}
                        </SalonSelect>
                      </div>
                    </div>

                    <div className="flex flex-col gap-1">
                      <span className="text-[10.5px] font-semibold text-slate-600 dark:text-zinc-400">
                        Override Format
                      </span>
                      <SalonSegmentedControl
                        layoutId={`hero-ov-mode-${ov.id}`}
                        ariaLabel="Override format"
                        value={ov.heroMode}
                        onChange={(next) =>
                          updateOverride(ov.id, { heroMode: next as 'video' | 'image_carousel' })
                        }
                        options={[
                          { value: 'image_carousel', label: 'Image / PDF Deck' },
                          { value: 'video', label: 'MP4 Video' },
                        ]}
                      />
                    </div>

                    {ov.heroMode === 'video' ? (
                      <InviteHeroVideoUploader
                        weddingId={weddingId}
                        value={ov.video}
                        onChange={(video) => updateOverride(ov.id, { video })}
                        disabled={disabled}
                        compact
                      />
                    ) : (
                      <InviteHeroDeckUploader
                        weddingId={weddingId}
                        slides={ov.slides}
                        ceremonies={ceremonies}
                        onChange={(slides) => updateOverride(ov.id, { slides })}
                        disabled={disabled}
                        compact
                      />
                    )}
                  </div>
                );
              })}
            </div>
          )}

          <button
            type="button"
            disabled={disabled || (guestGroups.length === 0 && functionGroups.length === 0)}
            data-wedding-mutating="true"
            onClick={handleAddOverride}
            className="tahoe-touch-target relative h-9 px-3.5 rounded-xl border border-slate-200/85 dark:border-white/12 bg-white dark:bg-[#17181b] hover:bg-slate-50 dark:hover:bg-[#1f2128] text-xs font-semibold text-slate-800 dark:text-zinc-100 inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
          >
            <Plus className="w-3.5 h-3.5" />
            <span>Add Group or Function Group Override</span>
          </button>
        </div>
      )}

      <TahoeConfirmPopover
        open={Boolean(deleteTarget)}
        anchorEl={deleteTarget?.anchor}
        title="Remove custom override?"
        description="Guests in that guest group or function group will fall back to the default wedding invite."
        confirmLabel="Remove"
        tone="danger"
        onConfirm={() => {
          if (deleteTarget) {
            onChange(overrides.filter((o) => o.id !== deleteTarget.id));
          }
          setDeleteTarget(null);
        }}
        onCancel={() => setDeleteTarget(null)}
      />
    </div>
  );
};
