'use client';

import React, { useState } from 'react';
import { ChevronDown, ImagePlus, Music, Save, Trash2 } from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { WEDDING_SLATE_INPUT_CLASS } from './WeddingFormControls';
import { ROYAL_HAVELI_ASSETS } from '../guest/royal-haveli/assets';

export interface RoyalHaveliSlotPhotoDraft {
  storageKey: string;
  url?: string;
  caption?: string;
  isTemplateDefault?: boolean;
}

export interface RoyalHaveliMediaDraft {
  storyPortrait?: RoyalHaveliSlotPhotoDraft | null;
  ambientAudio?: RoyalHaveliSlotPhotoDraft | null;
  baraatStrip: RoyalHaveliSlotPhotoDraft[];
  shehnaiStrip: RoyalHaveliSlotPhotoDraft[];
  gallerySlots: {
    mehndi: RoyalHaveliSlotPhotoDraft[];
    myra: RoyalHaveliSlotPhotoDraft[];
    reception: RoyalHaveliSlotPhotoDraft[];
  };
  album: RoyalHaveliSlotPhotoDraft[];
}

interface WeddingSlotRecord {
  _id: string;
  themePresetKey?: string;
  audioUrl?: string;
  royalHaveliMedia?: {
    storyPortrait?: { storageKey?: string; url?: string };
    storyPortraitKey?: string;
    ambientAudio?: { storageKey?: string; url?: string };
    ambientAudioKey?: string;
    baraatStrip?: unknown[];
    baraatStripKeys?: unknown[];
    shehnaiStrip?: unknown[];
    shehnaiStripKeys?: unknown[];
    gallerySlots?: Record<string, unknown[]>;
    gallerySlotKeys?: Record<string, unknown[]>;
    album?: unknown[];
    albumKeys?: unknown[];
  };
}

export function hydrateRoyalHaveliMediaDraft(wedding: WeddingSlotRecord | null | undefined): RoyalHaveliMediaDraft {
  const signed = wedding?.royalHaveliMedia;
  const normList = (signedList: unknown, rawList?: unknown): RoyalHaveliSlotPhotoDraft[] => {
    const src = Array.isArray(signedList) ? signedList : Array.isArray(rawList) ? rawList : [];
    return src
      .map((item) => {
        const rec = (item && typeof item === 'object' ? item : {}) as Record<string, unknown>;
        return {
          storageKey: String(rec.storageKey || ''),
          url: typeof rec.url === 'string' ? rec.url : '',
          caption: typeof rec.caption === 'string' ? rec.caption : '',
        };
      })
      .filter((x) => Boolean(x.storageKey || x.url));
  };

  const portraitKey = signed?.storyPortrait?.storageKey || signed?.storyPortraitKey || '';
  const portraitUrl = signed?.storyPortrait?.url || '';
  const audioKey = signed?.ambientAudio?.storageKey || signed?.ambientAudioKey || '';
  const audioUrl = signed?.ambientAudio?.url || wedding?.audioUrl || '';

  const customBaraat = normList(signed?.baraatStrip, signed?.baraatStripKeys);
  const customShehnai = normList(signed?.shehnaiStrip, signed?.shehnaiStripKeys);
  const customMehndi = normList(signed?.gallerySlots?.mehndi, signed?.gallerySlotKeys?.mehndi);
  const customMyra = normList(signed?.gallerySlots?.myra, signed?.gallerySlotKeys?.myra);
  const customReception = normList(signed?.gallerySlots?.reception, signed?.gallerySlotKeys?.reception);
  const customAlbum = normList(signed?.album, signed?.albumKeys);

  return {
    storyPortrait:
      portraitKey || portraitUrl
        ? { storageKey: portraitKey, url: portraitUrl }
        : {
          storageKey: '',
          url: ROYAL_HAVELI_ASSETS.posters.aanganMobile,
          caption: 'Template Courtyard Portrait',
          isTemplateDefault: true,
        },
    ambientAudio:
      audioKey || audioUrl
        ? { storageKey: audioKey, url: audioUrl }
        : {
          storageKey: '',
          url: ROYAL_HAVELI_ASSETS.audio.ambient,
          caption: 'Royal Haveli Ambient Song (Default)',
          isTemplateDefault: true,
        },
    baraatStrip:
      customBaraat.length > 0
        ? customBaraat
        : [
          {
            storageKey: '',
            url: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
            caption: 'Welcome Haveli Courtyard',
            isTemplateDefault: true,
          },
          {
            storageKey: '',
            url: ROYAL_HAVELI_ASSETS.posters.haldiDesktop,
            caption: 'Sunlit Haldi Morning',
            isTemplateDefault: true,
          },
          {
            storageKey: '',
            url: ROYAL_HAVELI_ASSETS.posters.mandapDesktop,
            caption: 'Lakeside Sacred Mandap',
            isTemplateDefault: true,
          },
        ],
    shehnaiStrip:
      customShehnai.length > 0
        ? customShehnai
        : [
          {
            storageKey: '',
            url: ROYAL_HAVELI_ASSETS.posters.sangeetDesktop,
            caption: 'Twilight Sangeet Soiree',
            isTemplateDefault: true,
          },
          {
            storageKey: '',
            url: ROYAL_HAVELI_ASSETS.posters.mandapDesktop,
            caption: 'Evening Diyas & Music',
            isTemplateDefault: true,
          },
        ],
    gallerySlots: {
      mehndi:
        customMehndi.length > 0
          ? customMehndi
          : [
            {
              storageKey: '',
              url: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
              caption: 'Mehendi Garden Courtyard',
              isTemplateDefault: true,
            },
            {
              storageKey: '',
              url: ROYAL_HAVELI_ASSETS.posters.haldiDesktop,
              caption: 'Marigold Toran Moments',
              isTemplateDefault: true,
            },
          ],
      myra:
        customMyra.length > 0
          ? customMyra
          : [
            {
              storageKey: '',
              url: ROYAL_HAVELI_ASSETS.posters.haldiMobile,
              caption: 'Family Blessings & Swings',
              isTemplateDefault: true,
            },
            {
              storageKey: '',
              url: ROYAL_HAVELI_ASSETS.posters.aanganMobile,
              caption: 'Heritage Haveli Welcome',
              isTemplateDefault: true,
            },
          ],
      reception:
        customReception.length > 0
          ? customReception
          : [
            {
              storageKey: '',
              url: ROYAL_HAVELI_ASSETS.posters.sangeetMobile,
              caption: 'Starry Courtyard Celebration',
              isTemplateDefault: true,
            },
            {
              storageKey: '',
              url: ROYAL_HAVELI_ASSETS.posters.mandapMobile,
              caption: 'Golden Hour By The Lake',
              isTemplateDefault: true,
            },
          ],
    },
    album:
      customAlbum.length > 0
        ? customAlbum
        : [
          {
            storageKey: '',
            url: ROYAL_HAVELI_ASSETS.posters.aanganDesktop,
            caption: 'The Haveli Arrival',
            isTemplateDefault: true,
          },
          {
            storageKey: '',
            url: ROYAL_HAVELI_ASSETS.posters.haldiDesktop,
            caption: 'Haldi & Marigolds',
            isTemplateDefault: true,
          },
          {
            storageKey: '',
            url: ROYAL_HAVELI_ASSETS.posters.sangeetDesktop,
            caption: 'Under Starlit Arches',
            isTemplateDefault: true,
          },
          {
            storageKey: '',
            url: ROYAL_HAVELI_ASSETS.posters.mandapDesktop,
            caption: 'Vows By The Water',
            isTemplateDefault: true,
          },
        ],
  };
}

export function serializeRoyalHaveliMediaDraft(draft: RoyalHaveliMediaDraft) {
  const mapList = (list: RoyalHaveliSlotPhotoDraft[]) =>
    list
      .filter((item) => Boolean(item.storageKey))
      .map((item) => ({
        storageKey: item.storageKey,
        ...(item.caption?.trim() ? { caption: item.caption.trim() } : {}),
      }));

  return {
    ...(draft.storyPortrait?.storageKey
      ? { storyPortraitKey: draft.storyPortrait.storageKey }
      : {}),
    ...(draft.ambientAudio?.storageKey
      ? { ambientAudioKey: draft.ambientAudio.storageKey }
      : {}),
    baraatStripKeys: mapList(draft.baraatStrip),
    shehnaiStripKeys: mapList(draft.shehnaiStrip),
    gallerySlotKeys: {
      mehndi: mapList(draft.gallerySlots.mehndi),
      myra: mapList(draft.gallerySlots.myra),
      reception: mapList(draft.gallerySlots.reception),
    },
    albumKeys: mapList(draft.album),
  };
}

interface PlannerRoyalHaveliStudioPanelProps {
  id?: string;
  sectionDragHandle?: React.ReactNode;
  collapsed?: boolean;
  onToggleCollapsed?: () => void;
  dragWrapperProps?: React.HTMLAttributes<HTMLElement>;
  wedding: WeddingSlotRecord;
  draft: RoyalHaveliMediaDraft;
  onChange: (next: RoyalHaveliMediaDraft) => void;
  onSaved: () => Promise<void> | void;
  forceOpenKey?: number;
  highlightClassName?: string;
}

export function PlannerRoyalHaveliStudioPanel({
  id,
  sectionDragHandle,
  collapsed,
  onToggleCollapsed,
  dragWrapperProps,
  wedding,
  draft,
  onChange,
  onSaved,
  forceOpenKey = 0,
  highlightClassName = '',
}: PlannerRoyalHaveliStudioPanelProps) {
  const defaultOpen =
    !wedding?.themePresetKey ||
    wedding?.themePresetKey === 'royal_haveli' ||
    wedding?.themePresetKey === 'royal_aangan_story';
  const [toggleState, setToggleState] = useState<{ forceKey: number; open: boolean } | null>(null);
  const isControlled = collapsed !== undefined && onToggleCollapsed !== undefined;
  const open = isControlled
    ? !collapsed
    : toggleState && toggleState.forceKey === forceOpenKey
      ? toggleState.open
      : forceOpenKey > 0
        ? true
        : defaultOpen;
  const handleToggle = () => {
    if (isControlled) {
      onToggleCollapsed();
    } else {
      setToggleState({ forceKey: forceOpenKey, open: !open });
    }
  };
  const [uploadingSlot, setUploadingSlot] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [statusMsg, setStatusMsg] = useState<string | null>(null);

  const uploadSingleFile = async (slotTag: string, file: File): Promise<RoyalHaveliSlotPhotoDraft> => {
    const mimeType = file.type || 'image/webp';
    const meta = await weddingApiFetch<{ uploadUrl: string; storageKey: string }>(
      `/planner/weddings/${encodeURIComponent(wedding._id)}/theme-artwork/upload-url`,
      {
        method: 'POST',
        body: JSON.stringify({
          slot: 'royal_haveli_slot',
          fileName: `${slotTag}-${file.name}`,
          mimeType,
          fileSizeBytes: file.size,
        }),
      }
    );
    const putRes = await fetch(meta.uploadUrl, {
      method: 'PUT',
      headers: { 'Content-Type': mimeType },
      body: file,
    });
    if (!putRes.ok) throw new Error('Image upload failed.');
    return {
      storageKey: meta.storageKey,
      url: URL.createObjectURL(file),
      caption: '',
    };
  };

  const handleUploadToList = async (
    slotKey: string,
    list: RoyalHaveliSlotPhotoDraft[],
    maxCount: number,
    setList: (next: RoyalHaveliSlotPhotoDraft[]) => void,
    file: File | null
  ) => {
    const customList = list.filter((x) => !x.isTemplateDefault);
    if (!file || customList.length >= maxCount) return;
    setUploadingSlot(slotKey);
    setStatusMsg(null);
    try {
      const uploaded = await uploadSingleFile(slotKey, file);
      setList([...customList, uploaded]);
      setStatusMsg('Uploaded photo — click Save Photo Slots or Publish Theme.');
    } catch (err: unknown) {
      setStatusMsg(err instanceof Error ? err.message : 'Unable to upload photo.');
    } finally {
      setUploadingSlot(null);
    }
  };

  const handleSaveSlots = async () => {
    setSaving(true);
    setStatusMsg(null);
    try {
      await weddingApiFetch(`/planner/weddings/${encodeURIComponent(wedding._id)}/theme-design`, {
        method: 'PATCH',
        body: JSON.stringify({
          royalHaveliMedia: serializeRoyalHaveliMediaDraft(draft),
        }),
      });
      setStatusMsg('Royal Haveli photo slots published live!');
      await onSaved();
    } catch (err: unknown) {
      setStatusMsg(
        err instanceof Error ? err.message : 'Unable to save Royal Haveli photo slots.'
      );
    } finally {
      setSaving(false);
    }
  };

  const renderSlotListEditor = (
    slotKey: string,
    title: string,
    maxCount: number,
    items: RoyalHaveliSlotPhotoDraft[],
    setItems: (next: RoyalHaveliSlotPhotoDraft[]) => void
  ) => {
    const customCount = items.filter((x) => !x.isTemplateDefault).length;
    return (
      <div className="rounded-xl bg-slate-50/85 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/10 p-3 space-y-2">
        <div className="flex items-center justify-between gap-2">
          <span className="text-[11px] font-semibold text-slate-800 dark:text-zinc-200">
            {title} ({customCount > 0 ? `${customCount}/${maxCount} uploaded` : `${items.length} starter default`})
          </span>
          {customCount < maxCount && (
            <label className="h-7 px-2.5 rounded-lg salon-tahoe-control-pill text-[11px] font-semibold inline-flex items-center gap-1 cursor-pointer">
              <ImagePlus className="w-3.5 h-3.5 text-teal-600" />
              <span>{uploadingSlot === slotKey ? 'Uploading…' : customCount === 0 ? 'Upload Custom' : 'Add Photo'}</span>
              <input
                type="file"
                accept="image/webp,image/png,image/jpeg"
                className="hidden"
                disabled={uploadingSlot !== null}
                onChange={(e) => {
                  const f = e.target.files?.[0] || null;
                  void handleUploadToList(slotKey, items, maxCount, setItems, f);
                  e.currentTarget.value = '';
                }}
              />
            </label>
          )}
        </div>

        {items.length > 0 && (
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {items.map((item, idx) => (
              <div
                key={`${slotKey}-${item.storageKey || idx}`}
                className="flex items-center gap-2 rounded-lg bg-white/90 dark:bg-[#17181b] border border-slate-200/80 dark:border-white/10 p-1.5"
              >
                {item.url && (
                  <img
                    src={item.url}
                    alt={item.caption || title}
                    className="w-11 h-11 rounded-md object-cover shrink-0 bg-slate-100"
                  />
                )}
                <div className="flex-1 min-w-0">
                  {item.isTemplateDefault && (
                    <span className="block text-[9px] font-semibold uppercase tracking-wider text-teal-700 dark:text-teal-300 mb-0.5">
                      Starter Template
                    </span>
                  )}
                  <input
                    type="text"
                    value={item.caption || ''}
                    readOnly={Boolean(item.isTemplateDefault)}
                    onChange={(e) =>
                      setItems(
                        items.map((x, i) => (i === idx ? { ...x, caption: e.target.value } : x))
                      )
                    }
                    placeholder="Caption..."
                    className="w-full h-7 rounded-md bg-slate-50 dark:bg-white/[0.04] border border-slate-200/75 dark:border-white/10 px-2 text-[11px]"
                  />
                </div>
                {!item.isTemplateDefault && (
                  <button
                    type="button"
                    onClick={() => setItems(items.filter((_, i) => i !== idx))}
                    className="w-7 h-7 rounded-md text-slate-400 hover:text-rose-600 inline-flex items-center justify-center shrink-0 cursor-pointer"
                    aria-label="Remove slot photo"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                )}
              </div>
            ))}
          </div>
        )}
      </div>
    );
  };

  return (
    <section
      id={id}
      {...dragWrapperProps}
      className={`salon-tahoe-grid-card rounded-2xl p-4 ${open ? 'space-y-3' : ''} transition-[border-color,box-shadow,opacity] duration-150 motion-reduce:transition-none ${highlightClassName} ${dragWrapperProps?.className || ''}`}
    >
      <div className="flex items-center justify-between gap-2">
        <div className="flex items-center gap-2 min-w-0 flex-1">
          {sectionDragHandle}
          <div className="min-w-0 flex-1">
            <h3 className="text-sm font-semibold text-slate-900 dark:text-white">
              Royal Haveli Photos &amp; Story Studio
            </h3>
            <p className="text-xs text-slate-500 dark:text-zinc-400">
              Assign photos per storybook placeholder (Beat 2 Portrait, Street Strips, Fallback Galleries &amp; Finale Album)
            </p>
          </div>
        </div>
        <button
          type="button"
          data-no-preview-jump="true"
          aria-expanded={open}
          aria-label={open ? 'Collapse Royal Haveli Photos & Story Studio' : 'Expand Royal Haveli Photos & Story Studio'}
          data-tahoe-tooltip={open ? 'Collapse section' : 'Expand section'}
          onMouseDown={(e) => e.stopPropagation()}
          onClick={(e) => {
            e.stopPropagation();
            handleToggle();
          }}
          className="tahoe-touch-target relative w-7 h-7 rounded-lg text-slate-500 hover:text-slate-900 dark:text-zinc-400 dark:hover:text-white hover:bg-slate-100 dark:hover:bg-white/[0.06] inline-flex items-center justify-center cursor-pointer transition-colors motion-reduce:transition-none shrink-0"
        >
          <ChevronDown
            className={`w-4 h-4 transition-transform duration-150 motion-reduce:transition-none ${
              open ? 'rotate-180' : ''
            }`}
            strokeWidth={1.75}
          />
        </button>
      </div>

      {open && (
        <div className="space-y-3 pt-1">
          {/* Beat 2 Story Arched Portrait */}
          <div className="rounded-xl bg-slate-50/85 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/10 p-3 flex items-center justify-between gap-3">
            <div className="flex items-center gap-2.5 min-w-0">
              {draft.storyPortrait?.url && (
                <img
                  src={draft.storyPortrait.url}
                  alt="Our Story Portrait"
                  className="w-12 h-14 rounded-lg object-cover border border-slate-200/80 shrink-0"
                />
              )}
              <div>
                <p className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-200">
                  Beat 2 · &ldquo;Our Story&rdquo; Arched Portrait
                </p>
                <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                  Displayed inside the carved arch with couple story highlights.
                </p>
              </div>
            </div>
            <div className="flex items-center gap-1.5 shrink-0">
              <label className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                <ImagePlus className="w-3.5 h-3.5 text-teal-600" />
                <span>{uploadingSlot === 'storyPortrait' ? 'Uploading…' : 'Upload Portrait'}</span>
                <input
                  type="file"
                  accept="image/webp,image/png,image/jpeg"
                  className="hidden"
                  disabled={uploadingSlot !== null}
                  onChange={async (e) => {
                    const f = e.target.files?.[0];
                    e.currentTarget.value = '';
                    if (!f) return;
                    setUploadingSlot('storyPortrait');
                    try {
                      const uploaded = await uploadSingleFile('storyPortrait', f);
                      onChange({ ...draft, storyPortrait: uploaded });
                      setStatusMsg('Uploaded portrait — click Save Photo Slots.');
                    } catch (err: unknown) {
                      setStatusMsg(err instanceof Error ? err.message : 'Upload failed.');
                    } finally {
                      setUploadingSlot(null);
                    }
                  }}
                />
              </label>
              {draft.storyPortrait && (
                <button
                  type="button"
                  onClick={() => onChange({ ...draft, storyPortrait: null })}
                  className="h-8 px-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                >
                  Clear
                </button>
              )}
            </div>
          </div>

          {renderSlotListEditor(
            'baraatStrip',
            'Beat 2 · Baraat Street Floating Strip',
            3,
            draft.baraatStrip,
            (next) => onChange({ ...draft, baraatStrip: next })
          )}

          {renderSlotListEditor(
            'shehnaiStrip',
            'Beat 6 · Shehnai Twilight Street Strip',
            2,
            draft.shehnaiStrip,
            (next) => onChange({ ...draft, shehnaiStrip: next })
          )}

          {renderSlotListEditor(
            'galleryMehndi',
            'Fallback Gallery · Mehndi / Pre-Haldi',
            4,
            draft.gallerySlots.mehndi,
            (next) =>
              onChange({ ...draft, gallerySlots: { ...draft.gallerySlots, mehndi: next } })
          )}

          {renderSlotListEditor(
            'galleryMyra',
            'Fallback Gallery · Family / Mid-Story',
            4,
            draft.gallerySlots.myra,
            (next) => onChange({ ...draft, gallerySlots: { ...draft.gallerySlots, myra: next } })
          )}

          {renderSlotListEditor(
            'galleryReception',
            'Fallback Gallery · Reception / Closing',
            4,
            draft.gallerySlots.reception,
            (next) =>
              onChange({ ...draft, gallerySlots: { ...draft.gallerySlots, reception: next } })
          )}

          {renderSlotListEditor(
            'album',
            'Beat 10 · Couple Album & Collage',
            8,
            draft.album,
            (next) => onChange({ ...draft, album: next })
          )}

          {/* Ambient Wedding Song (.mp3 / .wav / .m4a) */}
          <div
            id="rh-editor-audio"
            className="rounded-xl bg-slate-50/85 dark:bg-white/[0.03] border border-slate-200/75 dark:border-white/10 p-3 space-y-2"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex items-center gap-2 min-w-0">
                <span className="w-8 h-8 rounded-lg bg-amber-100/80 dark:bg-amber-500/15 text-amber-800 dark:text-amber-200 flex items-center justify-center shrink-0">
                  <Music className="w-4 h-4" />
                </span>
                <div>
                  <p className="text-[11.5px] font-semibold text-slate-800 dark:text-zinc-200">
                    Ambient Invitation Song (.mp3 / .wav / .m4a)
                  </p>
                  <p className="text-[10.5px] text-slate-500 dark:text-zinc-400">
                    Plays softly when guests open the haveli doors. Leave blank for the default wedding instrumental.
                  </p>
                </div>
              </div>
              <div className="flex items-center gap-1.5 shrink-0">
                <label className="h-8 px-3 rounded-xl salon-tahoe-control-pill text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  <Music className="w-3.5 h-3.5 text-teal-600" />
                  <span>{uploadingSlot === 'ambientAudio' ? 'Uploading…' : 'Upload Song'}</span>
                  <input
                    type="file"
                    accept="audio/mpeg,audio/mp3,audio/mp4,audio/wav,audio/aac,.mp3,.wav,.m4a"
                    className="hidden"
                    disabled={uploadingSlot !== null}
                    onChange={async (e) => {
                      const f = e.target.files?.[0];
                      e.currentTarget.value = '';
                      if (!f) return;
                      setUploadingSlot('ambientAudio');
                      setStatusMsg(null);
                      try {
                        const mimeType = f.type || 'audio/mpeg';
                        const meta = await weddingApiFetch<{ uploadUrl: string; storageKey: string }>(
                          `/planner/weddings/${encodeURIComponent(wedding._id)}/theme-artwork/upload-url`,
                          {
                            method: 'POST',
                            body: JSON.stringify({
                              slot: 'ambient_audio',
                              fileName: f.name,
                              mimeType,
                              fileSizeBytes: f.size,
                            }),
                          }
                        );
                        const putRes = await fetch(meta.uploadUrl, {
                          method: 'PUT',
                          headers: { 'Content-Type': mimeType },
                          body: f,
                        });
                        if (!putRes.ok) throw new Error('Audio upload failed.');
                        onChange({
                          ...draft,
                          ambientAudio: {
                            storageKey: meta.storageKey,
                            url: URL.createObjectURL(f),
                            caption: f.name,
                          },
                        });
                        setStatusMsg(`Uploaded "${f.name}" — click Save Photo & Audio Slots or Publish Theme.`);
                      } catch (err: unknown) {
                        setStatusMsg(err instanceof Error ? err.message : 'Unable to upload audio.');
                      } finally {
                        setUploadingSlot(null);
                      }
                    }}
                  />
                </label>
                {draft.ambientAudio && (
                  <button
                    type="button"
                    onClick={() => onChange({ ...draft, ambientAudio: null })}
                    className="h-8 px-2.5 rounded-xl text-xs font-semibold text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/30 cursor-pointer"
                  >
                    Reset Default
                  </button>
                )}
              </div>
            </div>
            {draft.ambientAudio?.url && (
              <div className="pt-1 flex items-center gap-2">
                <audio controls src={draft.ambientAudio.url} className="h-8 w-full max-w-sm" />
                {draft.ambientAudio.caption && (
                  <span className="text-[10.5px] text-slate-600 dark:text-zinc-300 truncate">
                    {draft.ambientAudio.caption}
                  </span>
                )}
              </div>
            )}
          </div>

          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <span className="text-[11px] text-slate-500 dark:text-zinc-400">
              {statusMsg || 'Priority: Slot Upload -> Couple Story -> Moments BTS Feed -> Heirloom Defaults'}
            </span>
            <button
              type="button"
              onClick={handleSaveSlots}
              disabled={saving}
              className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
            >
              <Save className="w-3.5 h-3.5" />
              <span>{saving ? 'Saving…' : 'Save Photo Slots'}</span>
            </button>
          </div>
        </div>
      )}
    </section>
  );
}
