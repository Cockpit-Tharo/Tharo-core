'use client';

import React, { useState } from 'react';
import { ChevronDown, ScrollText, Users } from 'lucide-react';
import { WEDDING_SLATE_INPUT_CLASS, WeddingTahoeToggle } from './WeddingFormControls';
import { getWeddingParentSides } from '../shared/consumerHelpers';

export interface RoyalHaveliEtiquetteDraft {
  invocationLines?: string[];
  showGaneshaEmblem?: boolean;
  regionalGreeting?: string;
  destinationTagline?: string;
  storyEyebrow?: string;
  storyParagraph?: string;
  shehnaiPreludeTag?: string;
  shehnaiPreludeBody?: string;
  familyLineage?: {
    enabled: boolean;
    brideRelationLine?: string;
    brideGrandparents?: string[];
    brideSiblings?: string;
    groomRelationLine?: string;
    groomGrandparents?: string[];
    groomSiblings?: string;
    multiCitySchedule?: Array<{ dates: string; cityVenue: string }>;
  };
  sideContacts?: Array<{
    side: 'bride' | 'groom';
    name: string;
    role?: string;
    phone: string;
  }>;
  closingHierarchy?: {
    invitees?: string[];
    bestWishes?: string[];
    withLove?: string[];
    closingMessage?: string;
  };
  showCountdown?: boolean;
  showTrivia?: boolean;
}

interface PlannerRoyalHaveliEtiquettePanelProps {
  id?: string;
  sectionDragHandle?: React.ReactNode;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  dragWrapperProps?: React.HTMLAttributes<HTMLElement>;
  value: RoyalHaveliEtiquetteDraft;
  onChange: (next: RoyalHaveliEtiquetteDraft) => void;
  showStoryNarrativeFields?: boolean;
  highlightClassName?: string;
}

export function hydrateRoyalHaveliEtiquetteDraft(wedding?: {
  coupleNames?: { partner1?: string; partner2?: string };
  parentsNames?: {
    brideFather?: string;
    brideMother?: string;
    groomFather?: string;
    groomMother?: string;
    brideParents?: string;
    groomParents?: string;
  };
  venueCity?: string;
  sacredCrest?: string;
  royalHaveliEtiquette?: RoyalHaveliEtiquetteDraft | null;
} | null): RoyalHaveliEtiquetteDraft {
  const saved = wedding?.royalHaveliEtiquette || {};
  const p1 = String(wedding?.coupleNames?.partner1 || 'Aarav').trim() || 'Aarav';
  const p2 = String(wedding?.coupleNames?.partner2 || 'Diya').trim() || 'Diya';
  const city = String(wedding?.venueCity || 'Udaipur').trim() || 'Udaipur';
  const crest = String(wedding?.sacredCrest || '|| श्री गणेशाय नमः ||').trim() || '|| श्री गणेशाय नमः ||';
  const parentSides = getWeddingParentSides(wedding);
  const brideParents =
    parentSides.brideDisplay || 'Smt. Kavita & Shri Rajeshwar Singhania';
  const groomParents =
    parentSides.groomDisplay || 'Smt. Meenakshi & Shri Devendra Malhotra';

  return {
    invocationLines:
      Array.isArray(saved.invocationLines) && saved.invocationLines.length > 0
        ? saved.invocationLines
        : [crest, 'वक्रतुण्ड महाकाय सूर्यकोटि समप्रभ'],
    showGaneshaEmblem: saved.showGaneshaEmblem !== false,
    regionalGreeting: saved.regionalGreeting || 'पधारो म्हारे देश • Khamma Ghani',
    destinationTagline: saved.destinationTagline || `By the Shimmering Courtyards of ${city}`,
    storyEyebrow: saved.storyEyebrow || 'Our Story',
    storyParagraph:
      saved.storyParagraph ||
      `From quiet chai conversations and shared laughter to lifelong promises, ${p1} & ${p2} warmly invite your family to witness their new beginning in ${city}.`,
    shehnaiPreludeTag: saved.shehnaiPreludeTag || 'A MELODIOUS WELCOME',
    shehnaiPreludeBody:
      saved.shehnaiPreludeBody ||
      'As twilight gathers, the notes of the shehnai invite you into an evening of music, dance & celebration with {partner1} & {partner2}.',
    familyLineage: saved.familyLineage || {
      enabled: true,
      brideRelationLine: `Beloved daughter of ${brideParents}`,
      brideGrandparents: ['Granddaughter of Smt. Sushila & Late Shri Harishchandra'],
      brideSiblings: 'Sister of Rohan & Meera',
      groomRelationLine: `Beloved son of ${groomParents}`,
      groomGrandparents: ['Grandson of Smt. Shanta & Shri Mohanlal'],
      groomSiblings: 'Brother of Vikram & Riya',
    },
    sideContacts:
      Array.isArray(saved.sideContacts) && saved.sideContacts.length > 0
        ? saved.sideContacts
        : [
          { side: 'bride', name: 'Rohan Singhania', role: 'Bride Family Host', phone: '+91 98201 10001' },
          { side: 'groom', name: 'Vikram Malhotra', role: 'Groom Family Host', phone: '+91 98201 10002' },
        ],
    closingHierarchy: saved.closingHierarchy || {
      invitees: [`The ${p1} & ${p2} Families`],
      bestWishes: ['Elders, Relatives & Dear Friends'],
      withLove: ['Aarav, Vihaan & Tara'],
      closingMessage: 'Your presence and warm blessings are the only gift we ask for.',
    },
    showCountdown: saved.showCountdown !== false,
    showTrivia: saved.showTrivia !== false,
  };
}

export function PlannerRoyalHaveliEtiquettePanel({
  id,
  sectionDragHandle,
  collapsed,
  onToggleCollapsed,
  dragWrapperProps,
  value,
  onChange,
  showStoryNarrativeFields = true,
  highlightClassName = '',
}: PlannerRoyalHaveliEtiquettePanelProps) {
  const [internalCollapsed, setInternalCollapsed] = useState(false);
  const isControlled = collapsed !== undefined && onToggleCollapsed !== undefined;
  const isCollapsed = isControlled ? collapsed : internalCollapsed;
  const handleToggle = () => {
    if (isControlled) {
      onToggleCollapsed();
    } else {
      setInternalCollapsed((v) => !v);
    }
  };
  const lineage = value.familyLineage || { enabled: false };
  const closing = value.closingHierarchy || {};
  const contacts = value.sideContacts || [];

  const updateLineage = (patch: Partial<NonNullable<RoyalHaveliEtiquetteDraft['familyLineage']>>) =>
    onChange({ ...value, familyLineage: { ...lineage, enabled: Boolean(lineage.enabled), ...patch } });

  const updateClosing = (
    patch: Partial<NonNullable<RoyalHaveliEtiquetteDraft['closingHierarchy']>>
  ) => onChange({ ...value, closingHierarchy: { ...closing, ...patch } });

  const splitLines = (txt: string) =>
    txt
      .split('\n')
      .map((s) => s.trim())
      .filter(Boolean);

  return (
    <section
      id={id}
      {...dragWrapperProps}
      className={`salon-tahoe-grid-card rounded-2xl p-4 ${isCollapsed ? '' : 'space-y-3'} transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightClassName} ${dragWrapperProps?.className || ''}`}
    >
      <div className="flex items-start justify-between gap-2">
        <div className="flex items-start gap-2 min-w-0 flex-1">
          {sectionDragHandle ? <div className="pt-0.5 shrink-0">{sectionDragHandle}</div> : null}
          <div className="space-y-0.5 min-w-0">
            <h4 className="text-xs font-semibold text-slate-900 dark:text-white inline-flex items-center gap-1.5">
              <ScrollText className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
              <span>Royal Heritage Etiquette, Lineage &amp; Closing Cards</span>
            </h4>
            <p className="text-[11px] text-slate-500 dark:text-zinc-400">
              Customize sacred invocation lines, Ganesha emblem, 3-generation lineage, split side contacts, and formal closing blessing card.
            </p>
          </div>
        </div>
        <button
          type="button"
          data-no-preview-jump="true"
          aria-expanded={!isCollapsed}
          aria-label={isCollapsed ? 'Expand Royal Heritage Etiquette' : 'Collapse Royal Heritage Etiquette'}
          data-tahoe-tooltip={isCollapsed ? 'Expand section' : 'Collapse section'}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            handleToggle();
          }}
          className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer transition-colors motion-reduce:transition-none shrink-0"
        >
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-150 motion-reduce:transition-none ${
              isCollapsed ? '' : 'rotate-180'
            }`}
            strokeWidth={1.75}
          />
        </button>
      </div>

      {!isCollapsed && (
      <>
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <label className="flex flex-col gap-1 sm:col-span-2">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
            Sacred Invocation Lines (1–3 lines, one per line)
          </span>
          <textarea
            rows={2}
            value={(value.invocationLines || []).join('\n')}
            onChange={(e) =>
              onChange({ ...value, invocationLines: e.target.value.split('\n').slice(0, 3) })
            }
            placeholder={'|| श्री गणेशाय नमः ||\nवक्रतुण्ड महाकाय सूर्यकोटि समप्रभ'}
            className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5 text-xs"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
            Regional Greeting
          </span>
          <input
            type="text"
            value={value.regionalGreeting || ''}
            onChange={(e) => onChange({ ...value, regionalGreeting: e.target.value })}
            placeholder="e.g. पधारो म्हारे देश / Khamma Ghani"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
            Destination Tagline
          </span>
          <input
            type="text"
            value={value.destinationTagline || ''}
            onChange={(e) => onChange({ ...value, destinationTagline: e.target.value })}
            placeholder="e.g. By the Shimmering Lakes of Udaipur"
            className={WEDDING_SLATE_INPUT_CLASS}
          />
        </label>
        {showStoryNarrativeFields && (
          <>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Story Card Eyebrow
              </span>
              <input
                type="text"
                value={value.storyEyebrow || ''}
                onChange={(e) => onChange({ ...value, storyEyebrow: e.target.value })}
                placeholder="e.g. Our Story / हमारी कहानी"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Shehnai Twilight Prelude Tag
              </span>
              <input
                type="text"
                value={value.shehnaiPreludeTag || ''}
                onChange={(e) => onChange({ ...value, shehnaiPreludeTag: e.target.value })}
                placeholder="e.g. A MELODIOUS WELCOME"
                className={WEDDING_SLATE_INPUT_CLASS}
              />
            </label>
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Our Story Narrative Paragraph
              </span>
              <textarea
                rows={2}
                value={value.storyParagraph || ''}
                onChange={(e) => onChange({ ...value, storyParagraph: e.target.value })}
                placeholder="Custom couple story note shown on the Baraat street arch card..."
                className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5 text-xs"
              />
            </label>
            <label className="flex flex-col gap-1 sm:col-span-2">
              <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
                Shehnai Prelude Quote (supports &#123;partner1&#125; &amp; &#123;partner2&#125;)
              </span>
              <textarea
                rows={2}
                value={value.shehnaiPreludeBody || ''}
                onChange={(e) => onChange({ ...value, shehnaiPreludeBody: e.target.value })}
                placeholder="As twilight gathers, the notes of the shehnai invite you..."
                className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2.5 text-xs"
              />
            </label>
          </>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <WeddingTahoeToggle
          compact
          checked={value.showGaneshaEmblem !== false}
          onChange={(v) => onChange({ ...value, showGaneshaEmblem: v })}
          label="Show Ganesha on Doors"
        />
        <WeddingTahoeToggle
          compact
          checked={value.showCountdown !== false}
          onChange={(v) => onChange({ ...value, showCountdown: v })}
          label="Live Wedding Countdown"
        />
        <WeddingTahoeToggle
          compact
          checked={value.showTrivia !== false}
          onChange={(v) => onChange({ ...value, showTrivia: v })}
          label="Couple Trivia Section"
        />
      </div>

      {/* 3-Generation Lineage */}
      <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/10 p-3 space-y-2.5">
        <WeddingTahoeToggle
          compact
          checked={Boolean(lineage.enabled)}
          onChange={(v) => updateLineage({ enabled: v })}
          label="Show Formal 3-Generation Family Lineage Card"
          description="Displays D/o & S/o parents, paternal/maternal grandparents, siblings, and multi-city itinerary."
        />
        {lineage.enabled && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 pt-1">
            <input
              type="text"
              value={lineage.brideRelationLine || ''}
              onChange={(e) => updateLineage({ brideRelationLine: e.target.value })}
              placeholder="Bride line (D/o Smt. Meera & Shri Rajesh Sharma)"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
            <input
              type="text"
              value={lineage.groomRelationLine || ''}
              onChange={(e) => updateLineage({ groomRelationLine: e.target.value })}
              placeholder="Groom line (S/o Smt. Kavita & Shri Vikram Singhania)"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
            <textarea
              rows={2}
              value={(lineage.brideGrandparents || []).join('\n')}
              onChange={(e) => updateLineage({ brideGrandparents: splitLines(e.target.value) })}
              placeholder="Bride grandparents (one per line)"
              className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2 text-xs"
            />
            <textarea
              rows={2}
              value={(lineage.groomGrandparents || []).join('\n')}
              onChange={(e) => updateLineage({ groomGrandparents: splitLines(e.target.value) })}
              placeholder="Groom grandparents (one per line)"
              className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2 text-xs"
            />
            <input
              type="text"
              value={lineage.brideSiblings || ''}
              onChange={(e) => updateLineage({ brideSiblings: e.target.value })}
              placeholder="Bride siblings"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
            <input
              type="text"
              value={lineage.groomSiblings || ''}
              onChange={(e) => updateLineage({ groomSiblings: e.target.value })}
              placeholder="Groom siblings"
              className={WEDDING_SLATE_INPUT_CLASS}
            />
          </div>
        )}
      </div>

      {/* Split Family Contacts */}
      <div className="rounded-xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/10 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-700 dark:text-zinc-200 inline-flex items-center gap-1.5">
            <Users className="w-3.5 h-3.5 text-teal-600" />
            <span>Split Family Contacts (&ldquo;We&rsquo;re a Call Away&rdquo;)</span>
          </span>
          <button
            type="button"
            onClick={() =>
              onChange({
                ...value,
                sideContacts: [...contacts, { side: 'bride', name: '', role: '', phone: '' }],
              })
            }
            className="h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold cursor-pointer"
          >
            + Add Family Contact
          </button>
        </div>
        {contacts.map((c, idx) => (
          <div key={idx} className="grid grid-cols-2 sm:grid-cols-5 gap-1.5 items-center">
            <select
              value={c.side}
              onChange={(e) =>
                onChange({
                  ...value,
                  sideContacts: contacts.map((item, i) =>
                    i === idx ? { ...item, side: e.target.value as 'bride' | 'groom' } : item
                  ),
                })
              }
              className="h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
            >
              <option value="bride">Bride&rsquo;s Side</option>
              <option value="groom">Groom&rsquo;s Side</option>
            </select>
            <input
              type="text"
              value={c.name}
              onChange={(e) =>
                onChange({
                  ...value,
                  sideContacts: contacts.map((item, i) =>
                    i === idx ? { ...item, name: e.target.value } : item
                  ),
                })
              }
              placeholder="Name"
              className="h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
            />
            <input
              type="text"
              value={c.role || ''}
              onChange={(e) =>
                onChange({
                  ...value,
                  sideContacts: contacts.map((item, i) =>
                    i === idx ? { ...item, role: e.target.value } : item
                  ),
                })
              }
              placeholder="Relation / Role"
              className="h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
            />
            <input
              type="text"
              value={c.phone}
              onChange={(e) =>
                onChange({
                  ...value,
                  sideContacts: contacts.map((item, i) =>
                    i === idx ? { ...item, phone: e.target.value } : item
                  ),
                })
              }
              placeholder="+91 98..."
              className="h-8 rounded-lg bg-white/85 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 px-2 text-xs"
            />
            <button
              type="button"
              onClick={() =>
                onChange({ ...value, sideContacts: contacts.filter((_, i) => i !== idx) })
              }
              className="h-8 px-2 rounded-lg text-rose-600 text-[11px] font-semibold hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
            >
              Remove
            </button>
          </div>
        ))}
      </div>

      {/* Closing Hierarchy */}
      <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
            Invitees (दर्शनाभिलाषी)
          </span>
          <textarea
            rows={2}
            value={(closing.invitees || []).join('\n')}
            onChange={(e) => updateClosing({ invitees: splitLines(e.target.value) })}
            placeholder="One name/family per line"
            className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2 text-xs"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
            Best Wishes (शुभेच्छु)
          </span>
          <textarea
            rows={2}
            value={(closing.bestWishes || []).join('\n')}
            onChange={(e) => updateClosing({ bestWishes: splitLines(e.target.value) })}
            placeholder="One name/family per line"
            className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2 text-xs"
          />
        </label>
        <label className="flex flex-col gap-1">
          <span className="text-[11px] font-semibold text-slate-600 dark:text-zinc-300">
            With Love / Kids (बाल आग्रह)
          </span>
          <textarea
            rows={2}
            value={(closing.withLove || []).join('\n')}
            onChange={(e) => updateClosing({ withLove: splitLines(e.target.value) })}
            placeholder="Ahaan, Mishka, Vihaan..."
            className="w-full rounded-xl bg-white/82 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-2 text-xs"
          />
        </label>
      </div>
      </>
      )}
    </section>
  );
}
