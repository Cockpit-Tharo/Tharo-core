'use client';

import React, { useEffect, useRef } from 'react';
import {
  Calendar,
  Camera,
  Check,
  Clock,
  Edit3,
  HeartHandshake,
  MapPin,
  Music,
  Phone,
  Shirt,
  Sparkles,
  Users,
} from 'lucide-react';
import { IPhone18ProFrame } from '../themes/IPhone18ProFrame';
import { ROYAL_HAVELI_ASSETS } from '../guest/royal-haveli/assets';
import { formatWeddingSideParentsLine } from '../shared/consumerHelpers';
import { SHEHNAI_PRELUDE } from '../guest/royal-haveli/royalHaveliCopy';
import type { RoyalHaveliEtiquetteDraft } from './PlannerRoyalHaveliEtiquettePanel';
import type { RoyalHaveliMediaDraft } from './PlannerRoyalHaveliStudioPanel';
import type { PlannerCoupleStoryDraft } from './PlannerCoupleStoryEditor';

export type RoyalHaveliEditorSectionId =
  | 'rh-editor-couple'
  | 'rh-editor-story-copy'
  | 'rh-editor-ceremonies'
  | 'rh-editor-studio'
  | 'rh-editor-audio'
  | 'rh-editor-etiquette';

export interface PreviewCeremonyDraft {
  _id: string;
  title: string;
  phaseKey?: string;
  startTime?: string;
  endTime?: string;
  venueName?: string;
  fullAddress?: string;
  dressCode?: string;
  programNotes?: string;
  poeticSubtitle?: string;
  layoutStyle?: 'arch' | 'silk_scroll';
  subRituals?: Array<{ label: string; time: string }>;
  mediaUrls?: string[];
}

interface RoyalHaveliInteractivePreviewProps {
  partner1: string;
  partner2: string;
  brideParents?: string;
  groomParents?: string;
  brideFather?: string;
  brideMother?: string;
  groomFather?: string;
  groomMother?: string;
  sacredCrest: string;
  venueCity: string;
  dateRangeLabel: string;
  etiquette: RoyalHaveliEtiquetteDraft;
  mediaDraft: RoyalHaveliMediaDraft;
  storyDraft?: PlannerCoupleStoryDraft | null;
  ceremonies: PreviewCeremonyDraft[];
  selectedCeremonyId?: string | null;
  activeSection?: RoyalHaveliEditorSectionId | null;
  /** Monotonic click-only scroll trigger emitted by the side rail, section cards, or ceremony picks */
  scrollRequest?: {
    sectionId: string;
    ceremonyId?: string;
    seq: number;
  } | null;
  /** Render only inner scrollable content when hosted inside the persistent shared iPhone stage */
  embedded?: boolean;
  onSelectSection: (sectionId: RoyalHaveliEditorSectionId, ceremonyId?: string) => void;
}

const SECTION_TO_PREVIEW_DOM_ID: Record<string, string> = {
  'theme-sec-format': 'prev-doors',
  'theme-sec-overrides': 'prev-doors',
  'rh-editor-couple': 'prev-welcome',
  'rh-editor-story-copy': 'prev-story',
  'rh-editor-ceremonies': 'prev-events',
  'theme-sec-tone': 'prev-welcome',
  'theme-sec-themes': 'prev-doors',
  'theme-sec-artwork': 'prev-welcome',
  'theme-sec-couple-story': 'prev-story',
  'rh-editor-studio': 'prev-audio',
  'rh-editor-etiquette': 'prev-etiquette',
  'theme-sec-destination': 'prev-welcome',
};

function getRelativeOffsetTop(el: HTMLElement, container: HTMLElement): number {
  let top = 0;
  let cur: HTMLElement | null = el;
  while (cur && cur !== container) {
    top += cur.offsetTop;
    cur = cur.offsetParent as HTMLElement | null;
  }
  if (cur !== container) {
    const elRect = el.getBoundingClientRect();
    const containerRect = container.getBoundingClientRect();
    return elRect.top - containerRect.top + container.scrollTop;
  }
  return top;
}

function formatCompactDateTime(startIso?: string): { date: string; time: string } {
  if (!startIso) return { date: 'Date TBA', time: 'Time TBA' };
  const dt = new Date(startIso);
  if (Number.isNaN(dt.getTime())) return { date: 'Date TBA', time: 'Time TBA' };
  return {
    date: dt.toLocaleDateString('en-IN', {
      weekday: 'short',
      day: 'numeric',
      month: 'short',
      year: 'numeric',
      timeZone: 'Asia/Kolkata',
    }),
    time: dt.toLocaleTimeString('en-IN', {
      hour: 'numeric',
      minute: '2-digit',
      hour12: true,
      timeZone: 'Asia/Kolkata',
    }),
  };
}

export function RoyalHaveliInteractivePreview({
  partner1,
  partner2,
  brideParents,
  groomParents,
  brideFather,
  brideMother,
  groomFather,
  groomMother,
  sacredCrest,
  venueCity,
  dateRangeLabel,
  etiquette,
  mediaDraft,
  storyDraft,
  ceremonies,
  selectedCeremonyId,
  activeSection,
  scrollRequest,
  embedded = false,
  onSelectSection,
}: RoyalHaveliInteractivePreviewProps) {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);

  // Sync phone viewport smoothly only on explicit clicks (side rail dots, left-pane section cards,
  // or ceremony picks). Uses relative offsetTop + scrollTo (never scrollIntoView) so CSS transform
  // scaling never scrolls the outer page.
  useEffect(() => {
    if (!scrollRequest?.sectionId) return;
    const scroller = scrollContainerRef.current;
    if (!scroller) return;

    const ceremonyDomId = scrollRequest.ceremonyId
      ? `prev-cer-${scrollRequest.ceremonyId}`
      : null;
    const fallbackDomId = SECTION_TO_PREVIEW_DOM_ID[scrollRequest.sectionId];
    const targetDomId =
      ceremonyDomId && scroller.querySelector(`#${CSS.escape(ceremonyDomId)}`)
        ? ceremonyDomId
        : fallbackDomId;
    if (!targetDomId) return;

    const node = scroller.querySelector(`#${CSS.escape(targetDomId)}`) as HTMLElement | null;
    if (!node) return;

    const reduced =
      typeof window !== 'undefined' &&
      window.matchMedia?.('(prefers-reduced-motion: reduce)').matches;
    const top = Math.max(0, getRelativeOffsetTop(node, scroller) - 6);
    scroller.scrollTo({ top, behavior: reduced ? 'auto' : 'smooth' });
  }, [scrollRequest?.seq, scrollRequest?.sectionId, scrollRequest?.ceremonyId]);

  const p1 = partner1.trim() || 'Aarav';
  const p2 = partner2.trim() || 'Diya';
  const city = venueCity.trim() || 'Udaipur';

  const invocationList =
    Array.isArray(etiquette.invocationLines) &&
    etiquette.invocationLines.filter((l) => l.trim()).length > 0
      ? etiquette.invocationLines.filter((l) => l.trim())
      : [sacredCrest.trim() || '|| श्री गणेशाय नमः ||'];

  const resolvedBrideParents = formatWeddingSideParentsLine(
    brideFather,
    brideMother,
    brideParents
  );
  const resolvedGroomParents = formatWeddingSideParentsLine(
    groomFather,
    groomMother,
    groomParents
  );
  const parentsSummary =
    resolvedBrideParents && resolvedGroomParents
      ? `${resolvedBrideParents} & ${resolvedGroomParents}`
      : resolvedBrideParents || resolvedGroomParents || 'Together with their loving families';

  const storyEyebrow = etiquette.storyEyebrow?.trim() || 'Our Story';
  const storyBody =
    etiquette.storyParagraph?.trim() ||
    storyDraft?.headline?.trim() ||
    `From quiet chai conversations to lifelong vows, ${p1} & ${p2} invite your family to witness their new beginning in ${city}.`;

  const shehnaiTag = etiquette.shehnaiPreludeTag?.trim() || SHEHNAI_PRELUDE.tag;
  const shehnaiBody = (etiquette.shehnaiPreludeBody?.trim() || SHEHNAI_PRELUDE.body(p1, p2))
    .replace(/\{partner1\}/g, p1)
    .replace(/\{partner2\}/g, p2);

  const renderSectionFrame = (
    domId: string,
    sectionId: RoyalHaveliEditorSectionId,
    badgeLabel: string,
    children: React.ReactNode,
    ceremonyId?: string
  ) => {
    const isActive =
      activeSection === sectionId && (!ceremonyId || selectedCeremonyId === ceremonyId);

    return (
      <div
        key={domId}
        id={domId}
        role="button"
        tabIndex={0}
        onClick={() => onSelectSection(sectionId, ceremonyId)}
        onKeyDown={(e) => {
          if (e.key === 'Enter' || e.key === ' ') {
            e.preventDefault();
            onSelectSection(sectionId, ceremonyId);
          }
        }}
        className={`group relative text-left w-full cursor-pointer transition-all rounded-2xl overflow-hidden ${
          isActive
            ? 'ring-2 ring-[#8B1E24] ring-offset-2 ring-offset-[#FAF6EE] shadow-md'
            : 'ring-1 ring-[#C69749]/40 hover:ring-[#8B1E24]/75'
        }`}
      >
        <span
          className={`pointer-events-none absolute top-2 left-2 z-30 inline-flex items-center gap-1 rounded-full px-2 py-0.5 text-[9px] font-semibold tracking-wide transition-all shadow-xs ${
            isActive
              ? 'bg-[#8B1E24] text-[#FAF6EE]'
              : 'bg-[#FAF6EE]/92 text-[#3C2F2F] border border-[#C69749]/55 opacity-85 group-hover:opacity-100'
          }`}
        >
          <Edit3 className="w-2.5 h-2.5" />
          <span>{badgeLabel}</span>
        </span>
        {children}
      </div>
    );
  };

  const innerScrollContent = (
      <div
        ref={scrollContainerRef}
        className="relative flex-1 min-h-0 overflow-y-auto overscroll-contain scrollbar-none bg-[#FAF6EE] px-2.5 py-2 space-y-3"
      >
        {/* BEAT 0 — Haveli Entrance Doors */}
        {renderSectionFrame(
          'prev-doors',
          'rh-editor-couple',
          'Edit Door Crest',
              <div className="relative h-[220px] rounded-2xl overflow-hidden bg-[#1D120D]">
                <img
                  src={ROYAL_HAVELI_ASSETS.posters.aanganMobile}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover opacity-80"
                />
                <div className="absolute inset-0 grid grid-cols-2 opacity-92">
                  <img
                    src={ROYAL_HAVELI_ASSETS.doors.left}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                  <img
                    src={ROYAL_HAVELI_ASSETS.doors.right}
                    alt=""
                    className="w-full h-full object-cover"
                  />
                </div>
                <img
                  src={ROYAL_HAVELI_ASSETS.doors.frame}
                  alt=""
                  className="absolute inset-0 w-full h-full object-cover z-10"
                />
                <div className="relative z-20 h-full flex flex-col items-center justify-between py-4 px-3 text-center">
                  <div className="flex flex-col items-center gap-1 pt-2">
                    {etiquette.showGaneshaEmblem !== false && (
                      <img
                        src={ROYAL_HAVELI_ASSETS.props.bappa}
                        alt="Ganesh Ji"
                        className="w-8 h-8 object-contain drop-shadow"
                      />
                    )}
                    <div className="rounded-lg bg-[#FAF6EE]/92 px-2.5 py-0.5 border border-[#C69749]/60">
                      {invocationList.slice(0, 2).map((line, i) => (
                        <p key={i} className="text-[9px] font-semibold text-[#8B1E24] leading-tight">
                          {line}
                        </p>
                      ))}
                    </div>
                  </div>
                  <div className="rounded-xl bg-[#FAF6EE]/95 border border-[#C69749]/70 px-3 py-1.5 shadow">
                    <p
                      className="text-base font-semibold text-[#2E1402] leading-tight"
                      style={{ fontFamily: 'var(--font-serif), Georgia, serif' }}
                    >
                      {p1} <span className="text-[#8B1E24]">&amp;</span> {p2}
                    </p>
                    <p className="text-[9px] uppercase tracking-[0.16em] text-[#7A5936] mt-0.5">
                      Tap to Open Invitation
                    </p>
                  </div>
                </div>
              </div>
            )}

          {/* BEAT 1 — Welcome Courtyard Dome */}
          {renderSectionFrame(
            'prev-welcome',
            'rh-editor-couple',
            'Edit Names & Crest',
            <div className="relative min-h-[235px] rounded-2xl overflow-hidden bg-[#F7F1E3]">
              <img
                src={ROYAL_HAVELI_ASSETS.posters.aanganMobile}
                alt="Haveli Courtyard"
                className="absolute inset-0 w-full h-full object-cover object-bottom"
              />
              <img
                src={ROYAL_HAVELI_ASSETS.props.toran}
                alt=""
                className="absolute top-0 inset-x-0 w-full h-11 object-cover object-top z-10 pointer-events-none"
              />
              <div className="relative z-20 pt-9 pb-5 px-3 text-center flex flex-col items-center justify-center">
                <div className="w-full rounded-2xl bg-[#FAF6EE]/90 border border-[#C69749]/50 px-3 py-3 shadow-sm space-y-1">
                  <p className="text-[9px] tracking-[0.16em] uppercase font-bold text-[#8B1E24]">
                    {invocationList[0]}
                  </p>
                  {etiquette.regionalGreeting?.trim() && (
                    <p className="text-[10px] italic text-[#7A5936]">
                      {etiquette.regionalGreeting.trim()}
                    </p>
                  )}
                  <h4
                    className="text-xl font-semibold text-[#2E1402] leading-tight"
                    style={{ fontFamily: 'var(--font-serif), Georgia, serif' }}
                  >
                    {p1} <span className="text-[#8B1E24]">&amp;</span> {p2}
                  </h4>
                  {etiquette.destinationTagline?.trim() && (
                    <p className="text-[10px] text-[#5E4229]">{etiquette.destinationTagline.trim()}</p>
                  )}
                  <p className="text-[10px] font-semibold text-[#6C4B2C]">
                    {dateRangeLabel} &bull; {city}
                  </p>
                  <p className="text-[9.5px] text-[#6B4E4F] line-clamp-2 pt-0.5">
                    {parentsSummary}
                  </p>
                </div>
              </div>
            </div>
          )}

          {/* BEAT 2 — Baraat Street & Our Story */}
          {renderSectionFrame(
            'prev-story',
            'rh-editor-story-copy',
            'Edit Story Copy',
            <div className="relative rounded-2xl overflow-hidden bg-[#F5EFE2] p-3 space-y-2.5">
              <img
                src={ROYAL_HAVELI_ASSETS.backdrops.baraat}
                alt=""
                className="absolute inset-0 w-full h-full object-cover opacity-20"
              />
              <div className="relative z-10 rounded-xl bg-[#FFFDF8]/95 border border-[#C69749]/50 p-3 text-center space-y-2">
                <div className="mx-auto w-20 h-24 rounded-t-full overflow-hidden border border-[#C69749]/55 bg-[#F5EFE2]">
                  <img
                    src={mediaDraft.storyPortrait?.url || ROYAL_HAVELI_ASSETS.posters.aanganDesktop}
                    alt="Story portrait"
                    className="w-full h-full object-cover"
                  />
                </div>
                <p className="text-[9px] tracking-[0.2em] uppercase font-bold text-[#8B1E24]">
                  {storyEyebrow}
                </p>
                <p
                  className="text-base font-semibold text-[#2E1402] leading-tight"
                  style={{ fontFamily: 'var(--font-serif), Georgia, serif' }}
                >
                  {p1} &amp; {p2}
                </p>
                <p className="text-[10.5px] text-[#5E4229] leading-relaxed">{storyBody}</p>
                <div className="pt-1 flex items-center justify-center gap-1.5">
                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      onSelectSection('rh-editor-studio');
                    }}
                    className="px-2 py-1 rounded-full bg-[#FAF6EE] border border-[#C69749]/55 text-[9.5px] font-semibold text-[#3C2F2F] inline-flex items-center gap-1 cursor-pointer hover:border-[#8B1E24]"
                  >
                    <Camera className="w-2.5 h-2.5 text-[#8B1E24]" />
                    <span>
                      Edit Story Photos ({(mediaDraft.baraatStrip?.length || 0) + (mediaDraft.storyPortrait ? 1 : 0)})
                    </span>
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* CEREMONY PORTALS */}
          <div id="prev-events" className="space-y-2.5">
            {ceremonies.length === 0 ? (
              renderSectionFrame(
                'prev-ceremony-empty',
                'rh-editor-ceremonies',
                'Configure Events',
                <div className="rounded-2xl bg-[#FFFDF8] border border-dashed border-[#C69749]/70 p-4 text-center space-y-1.5">
                  <Calendar className="w-4 h-4 text-[#8B1E24] mx-auto" />
                  <p className="text-xs font-semibold text-[#2E1402]">No Ceremonies Added Yet</p>
                  <p className="text-[10.5px] text-[#6B4E4F]">
                    Click here or add functions in Ceremonies to preview each Jarokha / Silk Scroll card.
                  </p>
                </div>
              )
            ) : (
              ceremonies.map((cer) => {
                const { date, time } = formatCompactDateTime(cer.startTime);
                const lower = `${cer.phaseKey || ''} ${cer.title}`.toLowerCase();
                const isSangeet = lower.includes('sangeet') || lower.includes('cocktail');
                const isHaldi = lower.includes('haldi') || lower.includes('pithi');
                const isMandap =
                  lower.includes('phera') ||
                  lower.includes('vivah') ||
                  lower.includes('wedding') ||
                  lower.includes('mandap');

                return renderSectionFrame(
                  `prev-cer-${cer._id}`,
                  'rh-editor-ceremonies',
                  `Edit ${cer.title}`,
                  <div
                    className={`relative rounded-2xl overflow-hidden p-3 pt-7 ${
                      isSangeet
                        ? 'bg-[#131D35] text-[#FAF6EE]'
                        : isHaldi
                          ? 'bg-[#FFF8E4] text-[#2E1402]'
                          : isMandap
                            ? 'bg-[#FBECE2] text-[#2E1402]'
                            : 'bg-[#FAF3E6] text-[#2E1402]'
                    }`}
                  >
                    <div
                      className={`rounded-xl p-3 space-y-1.5 border ${
                        isSangeet
                          ? 'bg-[#182442]/92 border-[#C69749]/50'
                          : 'bg-[#FFFDF9]/94 border-[#C69749]/55'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span
                          className={`text-[8.5px] uppercase tracking-[0.18em] font-bold ${
                            isSangeet ? 'text-[#E5C787]' : 'text-[#8B1E24]'
                          }`}
                        >
                          {cer.layoutStyle === 'silk_scroll' ? 'Silk Scroll' : 'Carved Arch'}
                        </span>
                        <span
                          className={`text-[9px] font-medium ${
                            isSangeet ? 'text-[#D4C5A9]' : 'text-[#7A5936]'
                          }`}
                        >
                          {date}
                        </span>
                      </div>
                      <h5
                        className="text-base font-semibold leading-snug"
                        style={{ fontFamily: 'var(--font-serif), Georgia, serif' }}
                      >
                        {cer.title}
                      </h5>
                      {cer.poeticSubtitle && (
                        <p
                          className={`text-[10px] italic ${
                            isSangeet ? 'text-[#E5C787]/90' : 'text-[#6B4E4F]'
                          }`}
                        >
                          {cer.poeticSubtitle}
                        </p>
                      )}
                      <div
                        className={`text-[10px] space-y-0.5 pt-0.5 ${
                          isSangeet ? 'text-[#ECE4D6]' : 'text-[#4E3524]'
                        }`}
                      >
                        <p className="flex items-center gap-1">
                          <Clock className="w-3 h-3 text-[#C69749] shrink-0" />
                          <span>{time}</span>
                        </p>
                        <p className="flex items-center gap-1">
                          <MapPin className="w-3 h-3 text-[#C69749] shrink-0" />
                          <span className="truncate">{cer.venueName || city}</span>
                        </p>
                        {cer.dressCode && (
                          <p className="flex items-center gap-1">
                            <Shirt className="w-3 h-3 text-[#C69749] shrink-0" />
                            <span className="truncate">{cer.dressCode}</span>
                          </p>
                        )}
                      </div>
                      {Array.isArray(cer.subRituals) && cer.subRituals.length > 0 && (
                        <div className="flex flex-wrap gap-1 pt-1">
                          {cer.subRituals.slice(0, 3).map((sr, i) => (
                            <span
                              key={i}
                              className={`text-[9px] px-1.5 py-0.5 rounded-md border ${
                                isSangeet
                                  ? 'border-[#C69749]/40 bg-white/5 text-[#FAF6EE]'
                                  : 'border-[#C69749]/35 bg-[#FAF6EE] text-[#3C2F2F]'
                              }`}
                            >
                              {sr.label} · {sr.time}
                            </span>
                          ))}
                        </div>
                      )}
                      {cer.programNotes && (
                        <p
                          className={`text-[9.5px] leading-relaxed line-clamp-2 ${
                            isSangeet ? 'text-[#CBD5E1]' : 'text-[#6B4E4F]'
                          }`}
                        >
                          {cer.programNotes}
                        </p>
                      )}
                      <div className="pt-1 flex items-center justify-between">
                        <span className="inline-flex items-center gap-1 rounded-full bg-[#8B1E24] text-[#FAF6EE] px-2.5 py-0.5 text-[9.5px] font-semibold">
                          <Check className="w-2.5 h-2.5" />
                          <span>RSVP</span>
                        </span>
                        {Array.isArray(cer.mediaUrls) && cer.mediaUrls.length > 0 && (
                          <span className="text-[9px] text-[#C69749] font-semibold">
                            {cer.mediaUrls.length} photo{cer.mediaUrls.length === 1 ? '' : 's'}
                          </span>
                        )}
                      </div>
                    </div>
                  </div>,
                  cer._id
                );
              })
            )}
          </div>

          {/* BEAT 6 — Twilight Shehnai Prelude */}
          {renderSectionFrame(
            'prev-shehnai',
            'rh-editor-story-copy',
            'Edit Shehnai Quote',
            <div className="relative rounded-2xl overflow-hidden bg-[#131D35] text-[#FAF6EE] p-3 pt-7 space-y-2 text-center">
              <p className="text-[9px] tracking-[0.2em] uppercase font-bold text-[#E5C787]">
                {shehnaiTag}
              </p>
              <p
                className="text-xs italic text-[#FAF6EE]/95 leading-relaxed"
                style={{ fontFamily: 'var(--font-serif), Georgia, serif' }}
              >
                {shehnaiBody}
              </p>
              <img
                src={ROYAL_HAVELI_ASSETS.staticChars.shehnai}
                alt="Shehnai Musician"
                className="h-16 mx-auto object-contain opacity-90"
              />
            </div>
          )}

          {/* BEAT 8 — Royal Varmala Convergence */}
          {renderSectionFrame(
            'prev-varmala',
            'rh-editor-couple',
            'Edit Couple Banner',
            <div className="relative rounded-2xl overflow-hidden bg-[#26181A] text-[#FAF6EE] p-3 pt-7 text-center space-y-1.5">
              <p className="text-[8.5px] tracking-[0.22em] uppercase text-[#E5C787] font-semibold">
                The Royal Varmala
              </p>
              <p
                className="text-base font-semibold"
                style={{ fontFamily: 'var(--font-serif), Georgia, serif' }}
              >
                Two Souls, One Forever &bull; {p1} &amp; {p2}
              </p>
              <img
                src={ROYAL_HAVELI_ASSETS.staticChars.varmala}
                alt="Varmala Couple"
                className="h-24 mx-auto object-contain"
              />
            </div>
          )}

          {/* BEAT 10 — Ambient Song + Heritage Finale Hub */}
          <div id="prev-finale" className="space-y-2.5 pb-3">
            {renderSectionFrame(
              'prev-audio',
              'rh-editor-audio',
              'Edit Song',
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#C69749]/45 p-3 pt-7 flex items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <span className="w-7 h-7 rounded-full bg-[#8B1E24] text-[#FAF6EE] flex items-center justify-center shrink-0">
                    <Music className="w-3.5 h-3.5" />
                  </span>
                  <div className="min-w-0">
                    <p className="text-[10.5px] font-semibold text-[#2E1402] truncate">
                      {mediaDraft.ambientAudio?.caption || 'Default Wedding Song'}
                    </p>
                    <p className="text-[9px] text-[#7A5936]">
                      {mediaDraft.ambientAudio?.url
                        ? 'Custom wedding MP3 active'
                        : 'Built-in ambient track ready'}
                    </p>
                  </div>
                </div>
                <span className="text-[9px] font-semibold text-[#8B1E24] shrink-0">Audio</span>
              </div>
            )}

            {renderSectionFrame(
              'prev-etiquette',
              'rh-editor-etiquette',
              'Edit Lineage & Closing',
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#C69749]/45 p-3 pt-7 space-y-2.5 text-center">
                <div className="flex items-center justify-center gap-1.5 text-[#8B1E24]">
                  <HeartHandshake className="w-3.5 h-3.5" />
                  <span className="text-[9.5px] uppercase tracking-[0.18em] font-bold">
                    Family Heritage &amp; RSVP Finale
                  </span>
                </div>

                {etiquette.familyLineage?.enabled ? (
                  <div className="rounded-xl bg-[#FAF6EE] border border-[#C69749]/35 p-2 text-[9.5px] text-[#4E3524] space-y-0.5">
                    {etiquette.familyLineage.brideRelationLine && (
                      <p className="font-medium">{etiquette.familyLineage.brideRelationLine}</p>
                    )}
                    {etiquette.familyLineage.groomRelationLine && (
                      <p className="font-medium">{etiquette.familyLineage.groomRelationLine}</p>
                    )}
                    {!etiquette.familyLineage.brideRelationLine &&
                      !etiquette.familyLineage.groomRelationLine && (
                        <p className="italic text-[#7A5936]">
                          3-Generation Lineage enabled — add parents &amp; grandparents on left
                        </p>
                      )}
                  </div>
                ) : (
                  <p className="text-[9.5px] text-[#7A5936]">
                    Family Lineage Card hidden — click here to enable
                  </p>
                )}

                {Array.isArray(etiquette.sideContacts) && etiquette.sideContacts.length > 0 && (
                  <div className="flex flex-wrap items-center justify-center gap-1">
                    {etiquette.sideContacts.slice(0, 4).map((c, idx) => (
                      <span
                        key={idx}
                        className="inline-flex items-center gap-1 rounded-full bg-[#FAF6EE] border border-[#C69749]/40 px-2 py-0.5 text-[9px] text-[#3C2F2F]"
                      >
                        <Phone className="w-2.5 h-2.5 text-[#8B1E24]" />
                        <span>{c.name}</span>
                      </span>
                    ))}
                  </div>
                )}

                <div className="rounded-xl bg-[#8B1E24] text-[#FAF6EE] py-2 px-3 text-[10px] font-semibold">
                  Royal Folio RSVP Wizard (Zero-OTP + Multi-Step)
                </div>

                {((etiquette.closingHierarchy?.invitees?.length || 0) > 0 ||
                  (etiquette.closingHierarchy?.bestWishes?.length || 0) > 0 ||
                  (etiquette.closingHierarchy?.withLove?.length || 0) > 0) && (
                  <div className="pt-1 border-t border-[#C69749]/30 text-[9px] text-[#5E4229] space-y-0.5">
                    {(etiquette.closingHierarchy?.invitees?.length || 0) > 0 && (
                      <p>Invitees: {etiquette.closingHierarchy?.invitees?.join(', ')}</p>
                    )}
                    {(etiquette.closingHierarchy?.bestWishes?.length || 0) > 0 && (
                      <p>Best Wishes: {etiquette.closingHierarchy?.bestWishes?.join(', ')}</p>
                    )}
                    {(etiquette.closingHierarchy?.withLove?.length || 0) > 0 && (
                      <p>With Love: {etiquette.closingHierarchy?.withLove?.join(', ')}</p>
                    )}
                  </div>
                )}

                <div className="flex items-center justify-center gap-2 pt-1 text-[9px] text-[#7A5936]">
                  <Sparkles className="w-3 h-3 text-[#C69749]" />
                  <span>
                    Countdown: {etiquette.showCountdown !== false ? 'On' : 'Off'} &bull; Trivia:{' '}
                    {etiquette.showTrivia !== false ? 'On' : 'Off'}
                  </span>
                </div>
              </div>
            )}

            {renderSectionFrame(
              'prev-album',
              'rh-editor-studio',
              'Edit Album Collage',
              <div className="rounded-2xl bg-[#FFFDF8] border border-[#C69749]/45 p-3 pt-7 space-y-2">
                <div className="flex items-center justify-between text-[10px] font-semibold text-[#3C2F2F]">
                  <span className="inline-flex items-center gap-1">
                    <Users className="w-3 h-3 text-[#8B1E24]" />
                    <span>Couple Album &amp; Collage Spread</span>
                  </span>
                  <span className="text-[#7A5936]">
                    {mediaDraft.album.some((x) => !x.isTemplateDefault)
                      ? `${mediaDraft.album.filter((x) => !x.isTemplateDefault).length}/8 custom`
                      : `${mediaDraft.album.length} starter`}
                  </span>
                </div>
                <div className="grid grid-cols-4 gap-1">
                  {(mediaDraft.album.length > 0
                    ? mediaDraft.album.slice(0, 4).map((x) => x.url || ROYAL_HAVELI_ASSETS.posters.aanganDesktop)
                    : [
                        ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
                        ROYAL_HAVELI_ASSETS.posters.haldiDesktop,
                        ROYAL_HAVELI_ASSETS.posters.sangeetDesktop,
                        ROYAL_HAVELI_ASSETS.posters.mandapDesktop,
                      ]
                  ).map((src, i) => (
                    <div key={i} className="aspect-square rounded-lg overflow-hidden bg-[#EFE5D1]">
                      <img src={src} alt="" className="w-full h-full object-cover" />
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        </div>
  );

  if (embedded) return innerScrollContent;

  return (
    <IPhone18ProFrame
      maxWidthClass="max-w-[294px]"
      statusTone="dark"
      screenClassName="h-[600px] bg-[#FAF6EE] text-[#2E1402]"
    >
      {innerScrollContent}
    </IPhone18ProFrame>
  );
}
