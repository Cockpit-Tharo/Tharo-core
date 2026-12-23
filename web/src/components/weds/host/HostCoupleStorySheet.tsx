'use client';

import React, { useEffect, useState } from 'react';
import {
  CalendarHeart,
  HeartHandshake,
  ImagePlus,
  Loader2,
  Plus,
  Save,
  ShieldCheck,
  Trash2,
  Users,
} from 'lucide-react';
import { weddingApiFetch } from '@/weds/lib/apiClient';
import { GuestBottomSheet } from '../guest/GuestBottomSheet';
import { GuestCoupleStorySheet, CoupleStoryPayloadView } from '../guest/GuestCoupleStorySheet';
import { useWeddingLocale } from '../WeddingLocaleProvider';

interface HostCoupleStorySheetProps {
  open: boolean;
  onClose: () => void;
  weddingId: string;
  wedding: any;
  coupleLabel: string;
  canEdit: boolean;
  onSaved: () => Promise<void> | void;
}

const RELATION_CHIPS = [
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

export function HostCoupleStorySheet({
  open,
  onClose,
  weddingId,
  wedding,
  coupleLabel,
  canEdit,
  onSaved,
}: HostCoupleStorySheetProps) {
  const { t } = useWeddingLocale();
  const viewerSideRaw = wedding?.viewerHostSide;
  const isolateSide =
    Boolean(wedding?.hostSideIsolation) &&
    (viewerSideRaw === 'bride' || viewerSideRaw === 'groom');
  const lockedSide: 'bride' | 'groom' | null = isolateSide ? viewerSideRaw : null;

  const [sectionTab, setSectionTab] = useState<'story' | 'family'>('story');
  const [enabled, setEnabled] = useState<boolean>(Boolean(wedding?.coupleStory?.enabled));
  const [headline, setHeadline] = useState<string>(String(wedding?.coupleStory?.headline || ''));
  const [milestones, setMilestones] = useState<any[]>(
    Array.isArray(wedding?.coupleStory?.milestones) ? wedding.coupleStory.milestones : []
  );
  const [keyPeople, setKeyPeople] = useState<any[]>(
    Array.isArray(wedding?.coupleStory?.keyPeople) ? wedding.coupleStory.keyPeople : []
  );
  const [uploadingKey, setUploadingKey] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    setEnabled(Boolean(wedding?.coupleStory?.enabled));
    setHeadline(String(wedding?.coupleStory?.headline || ''));
    setMilestones(
      Array.isArray(wedding?.coupleStory?.milestones) ? wedding.coupleStory.milestones : []
    );
    setKeyPeople(
      Array.isArray(wedding?.coupleStory?.keyPeople) ? wedding.coupleStory.keyPeople : []
    );
    setError(null);
  }, [wedding?.coupleStory, open]);

  if (!canEdit) {
    return (
      <GuestCoupleStorySheet
        open={open}
        onClose={onClose}
        story={wedding?.coupleStory as CoupleStoryPayloadView}
        coupleLabel={coupleLabel}
      />
    );
  }

  const handleUpload = async (kind: 'milestone' | 'person', itemId: string, file: File | null) => {
    if (!file) return;
    setUploadingKey(`${kind}:${itemId}`);
    setError(null);
    try {
      const form = new FormData();
      form.append('file', file);
      form.append('kind', kind);
      const res = await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(weddingId)}/couple-story/upload`,
        { method: 'POST', body: form }
      );
      if (kind === 'milestone') {
        setMilestones((prev) =>
          prev.map((m) =>
            m.id === itemId ? { ...m, photoStorageKey: res.storageKey, photoUrl: res.url } : m
          )
        );
      } else {
        setKeyPeople((prev) =>
          prev.map((p) =>
            p.id === itemId ? { ...p, photoStorageKey: res.storageKey, photoUrl: res.url } : p
          )
        );
      }
    } catch (err: any) {
      setError(err?.message || 'Unable to upload photo.');
    } finally {
      setUploadingKey(null);
    }
  };

  const handleSave = async () => {
    setSaving(true);
    setError(null);
    try {
      const scopedPeople = (lockedSide
        ? keyPeople.filter((p) => p.side === lockedSide)
        : keyPeople
      ).map((p, idx) => ({
        id: String(p.id),
        side: lockedSide || (p.side === 'groom' ? 'groom' : 'bride'),
        name: String(p.name || '').trim(),
        relationLabel: String(p.relationLabel || 'Family').trim(),
        shortBio: String(p.shortBio || '').trim(),
        photoStorageKey: String(p.photoStorageKey || ''),
        sortOrder: idx,
      }));

      await weddingApiFetch(
        `/host/weddings/${encodeURIComponent(weddingId)}/couple-story`,
        {
          method: 'PATCH',
          body: JSON.stringify({
            enabled,
            headline: headline.trim(),
            milestones: milestones.map((m, idx) => ({
              id: String(m.id),
              title: String(m.title || '').trim(),
              dateLabel: String(m.dateLabel || '').trim(),
              description: String(m.description || '').trim(),
              photoStorageKey: String(m.photoStorageKey || ''),
              sortOrder: idx,
            })),
            keyPeople: scopedPeople,
          }),
        }
      );
      await onSaved();
      onClose();
    } catch (err: any) {
      setError(err?.message || 'Unable to save story updates.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <GuestBottomSheet
      open={open}
      onClose={onClose}
      title={t('title_edit_story_family')}
      subtitle={coupleLabel}
      maxWidth="lg"
    >
      {lockedSide && (
        <div className="rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-badge-warn-bg)] text-[color:var(--wed-badge-warn-ink)] text-xs font-medium flex items-center gap-2">
          <ShieldCheck className="w-4 h-4 shrink-0" />
          <span>{t('msg_host_story_side_locked')}</span>
        </div>
      )}

      {error && (
        <div className="rounded-2xl px-3.5 py-2.5 bg-[color:var(--wed-badge-danger-bg)] text-[color:var(--wed-badge-danger-ink)] text-xs font-medium">
          {error}
        </div>
      )}

      <div className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3.5 space-y-3">
        <div className="flex items-center justify-between gap-3">
          <span className="text-xs sm:text-sm font-semibold text-[color:var(--wed-ink)]">
            {t('label_our_story_family')}
          </span>
          <button
            type="button"
            role="switch"
            aria-checked={enabled}
            onClick={() => setEnabled((v) => !v)}
            className={`min-h-[44px] px-3.5 rounded-full text-xs font-semibold cursor-pointer ${
              enabled
                ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-muted-ink)] border border-[color:var(--wed-accent)]/35'
            }`}
          >
            {enabled ? t('badge_active') : t('badge_paused')}
          </button>
        </div>

        <label className="block space-y-1">
          <span className="text-xs font-semibold text-[color:var(--wed-muted-ink)]">
            {t('label_story_headline')}
          </span>
          <input
            type="text"
            maxLength={120}
            value={headline}
            onChange={(e) => setHeadline(e.target.value)}
            placeholder="Two families, one celebration"
            className="w-full min-h-[44px] rounded-xl px-3 text-base md:text-xs bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30 text-[color:var(--wed-ink)]"
          />
        </label>
      </div>

      <div className="grid grid-cols-2 gap-2 p-1 rounded-full bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/30">
        <button
          type="button"
          onClick={() => setSectionTab('story')}
          className={`min-h-[44px] rounded-full text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
            sectionTab === 'story'
              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
              : 'text-[color:var(--wed-ink)]'
          }`}
        >
          <HeartHandshake className="w-4 h-4 shrink-0" />
          <span>{t('tab_our_story')} ({milestones.length}/8)</span>
        </button>
        <button
          type="button"
          onClick={() => setSectionTab('family')}
          className={`min-h-[44px] rounded-full text-xs sm:text-sm font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer ${
            sectionTab === 'family'
              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
              : 'text-[color:var(--wed-ink)]'
          }`}
        >
          <Users className="w-4 h-4 shrink-0" />
          <span>{t('tab_meet_families')}</span>
        </button>
      </div>

      {sectionTab === 'story' ? (
        <div className="space-y-3">
          {milestones.map((m, idx) => (
            <div
              key={m.id || idx}
              className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3.5 space-y-2.5"
            >
              <div className="flex items-center justify-between">
                <span className="inline-flex items-center gap-1 text-xs font-semibold text-[color:var(--wed-primary)]">
                  <CalendarHeart className="w-3.5 h-3.5" />
                  #{idx + 1}
                </span>
                <button
                  type="button"
                  onClick={() => setMilestones((prev) => prev.filter((x) => x.id !== m.id))}
                  className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-rose-600 cursor-pointer"
                >
                  <Trash2 className="w-4 h-4" />
                </button>
              </div>
              <input
                type="text"
                maxLength={80}
                value={m.title}
                onChange={(e) =>
                  setMilestones((prev) =>
                    prev.map((x) => (x.id === m.id ? { ...x, title: e.target.value } : x))
                  )
                }
                placeholder={t('label_milestone_title')}
                className="w-full min-h-[44px] rounded-xl px-3 text-base md:text-xs bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30"
              />
              <input
                type="text"
                maxLength={40}
                value={m.dateLabel || ''}
                onChange={(e) =>
                  setMilestones((prev) =>
                    prev.map((x) => (x.id === m.id ? { ...x, dateLabel: e.target.value } : x))
                  )
                }
                placeholder={t('label_milestone_date')}
                className="w-full min-h-[44px] rounded-xl px-3 text-base md:text-xs bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30"
              />
              <textarea
                rows={2}
                maxLength={300}
                value={m.description || ''}
                onChange={(e) =>
                  setMilestones((prev) =>
                    prev.map((x) => (x.id === m.id ? { ...x, description: e.target.value } : x))
                  )
                }
                placeholder={t('label_milestone_note')}
                className="w-full rounded-xl p-3 text-base md:text-xs bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30"
              />
              <div className="flex items-center gap-2">
                {m.photoUrl && (
                  <img
                    src={m.photoUrl}
                    alt={m.title || 'Story'}
                    className="w-12 h-10 rounded-lg object-cover border border-black/10"
                  />
                )}
                <label className="min-h-[44px] px-3 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                  {uploadingKey === `milestone:${m.id}` ? (
                    <Loader2 className="w-3.5 h-3.5 animate-spin" />
                  ) : (
                    <ImagePlus className="w-3.5 h-3.5 text-[color:var(--wed-primary)]" />
                  )}
                  <span>{m.photoStorageKey ? 'Replace Photo' : 'Add Photo'}</span>
                  <input
                    type="file"
                    accept="image/webp,image/png,image/jpeg"
                    className="hidden"
                    onChange={(e) => {
                      const f = e.target.files?.[0] || null;
                      void handleUpload('milestone', m.id, f);
                      e.currentTarget.value = '';
                    }}
                  />
                </label>
              </div>
            </div>
          ))}

          <button
            type="button"
            disabled={milestones.length >= 8}
            onClick={() =>
              setMilestones((prev) => [
                ...prev,
                {
                  id: `ms_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  title: '',
                  dateLabel: '',
                  description: '',
                  photoStorageKey: '',
                  photoUrl: '',
                },
              ])
            }
            className="w-full min-h-[44px] rounded-full border border-dashed border-[color:var(--wed-accent)]/45 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Plus className="w-4 h-4" />
            <span>{t('cta_add_milestone')}</span>
          </button>
        </div>
      ) : (
        <div className="space-y-3">
          {keyPeople
            .filter((p) => !lockedSide || p.side === lockedSide)
            .map((p, idx) => (
              <div
                key={p.id || idx}
                className="rounded-2xl bg-[color:var(--wed-bg)] border border-[color:var(--wed-accent)]/25 p-3.5 space-y-2.5"
              >
                <div className="flex items-center justify-between gap-2">
                  {lockedSide ? (
                    <span className="px-2.5 py-1 rounded-full text-[11px] font-semibold bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]">
                      {lockedSide === 'bride' ? t('label_brides_side') : t('label_grooms_side')}
                    </span>
                  ) : (
                    <div className="flex gap-1.5">
                      {(['bride', 'groom'] as const).map((s) => (
                        <button
                          key={s}
                          type="button"
                          onClick={() =>
                            setKeyPeople((prev) =>
                              prev.map((x) => (x.id === p.id ? { ...x, side: s } : x))
                            )
                          }
                          className={`min-h-[36px] px-3 rounded-full text-xs font-semibold cursor-pointer ${
                            p.side === s
                              ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                              : 'bg-[color:var(--wed-surface)] text-[color:var(--wed-ink)] border border-[color:var(--wed-accent)]/30'
                          }`}
                        >
                          {s === 'bride' ? t('label_brides_side') : t('label_grooms_side')}
                        </button>
                      ))}
                    </div>
                  )}
                  <button
                    type="button"
                    onClick={() => setKeyPeople((prev) => prev.filter((x) => x.id !== p.id))}
                    className="min-h-[44px] min-w-[44px] rounded-full inline-flex items-center justify-center text-rose-600 cursor-pointer"
                  >
                    <Trash2 className="w-4 h-4" />
                  </button>
                </div>

                <div className="flex flex-wrap gap-1.5">
                  {RELATION_CHIPS.map((rel) => (
                    <button
                      key={rel}
                      type="button"
                      onClick={() =>
                        setKeyPeople((prev) =>
                          prev.map((x) => (x.id === p.id ? { ...x, relationLabel: rel } : x))
                        )
                      }
                      className={`px-2.5 py-1 rounded-full text-[11px] font-semibold cursor-pointer ${
                        p.relationLabel === rel
                          ? 'bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)]'
                          : 'bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/25'
                      }`}
                    >
                      {rel}
                    </button>
                  ))}
                </div>

                <input
                  type="text"
                  maxLength={80}
                  value={p.name}
                  onChange={(e) =>
                    setKeyPeople((prev) =>
                      prev.map((x) => (x.id === p.id ? { ...x, name: e.target.value } : x))
                    )
                  }
                  placeholder={t('label_family_member_name')}
                  className="w-full min-h-[44px] rounded-xl px-3 text-base md:text-xs bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30"
                />
                <input
                  type="text"
                  maxLength={50}
                  value={p.relationLabel}
                  onChange={(e) =>
                    setKeyPeople((prev) =>
                      prev.map((x) =>
                        x.id === p.id ? { ...x, relationLabel: e.target.value } : x
                      )
                    )
                  }
                  placeholder={t('label_relation_label')}
                  className="w-full min-h-[44px] rounded-xl px-3 text-base md:text-xs bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30"
                />
                <input
                  type="text"
                  maxLength={200}
                  value={p.shortBio || ''}
                  onChange={(e) =>
                    setKeyPeople((prev) =>
                      prev.map((x) => (x.id === p.id ? { ...x, shortBio: e.target.value } : x))
                    )
                  }
                  placeholder={t('label_short_bio')}
                  className="w-full min-h-[44px] rounded-xl px-3 text-base md:text-xs bg-[color:var(--wed-surface)] border border-[color:var(--wed-accent)]/30"
                />
                <div className="flex items-center gap-2">
                  {p.photoUrl && (
                    <img
                      src={p.photoUrl}
                      alt={p.name || 'Portrait'}
                      className="w-11 h-11 rounded-xl object-cover border border-black/10"
                    />
                  )}
                  <label className="min-h-[44px] px-3 rounded-full border border-[color:var(--wed-accent)]/35 bg-[color:var(--wed-surface)] text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer">
                    {uploadingKey === `person:${p.id}` ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <ImagePlus className="w-3.5 h-3.5 text-[color:var(--wed-primary)]" />
                    )}
                    <span>{p.photoStorageKey ? 'Replace Portrait' : 'Add Portrait'}</span>
                    <input
                      type="file"
                      accept="image/webp,image/png,image/jpeg"
                      className="hidden"
                      onChange={(e) => {
                        const f = e.target.files?.[0] || null;
                        void handleUpload('person', p.id, f);
                        e.currentTarget.value = '';
                      }}
                    />
                  </label>
                </div>
              </div>
            ))}

          <button
            type="button"
            disabled={keyPeople.length >= 30}
            onClick={() =>
              setKeyPeople((prev) => [
                ...prev,
                {
                  id: `fam_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`,
                  side: lockedSide || 'bride',
                  name: '',
                  relationLabel: 'Parents',
                  shortBio: '',
                  photoStorageKey: '',
                  photoUrl: '',
                },
              ])
            }
            className="w-full min-h-[44px] rounded-full border border-dashed border-[color:var(--wed-accent)]/45 text-xs font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer disabled:opacity-45"
          >
            <Plus className="w-4 h-4" />
            <span>{t('cta_add_family_member')}</span>
          </button>
        </div>
      )}

      <button
        type="button"
        disabled={saving}
        onClick={() => void handleSave()}
        className="w-full min-h-[48px] rounded-full bg-[color:var(--wed-primary)] text-[color:var(--wed-primary-ink)] text-sm font-semibold inline-flex items-center justify-center gap-2 cursor-pointer disabled:opacity-50"
      >
        {saving ? <Loader2 className="w-4 h-4 animate-spin" /> : <Save className="w-4 h-4" />}
        <span>{t('label_save_story')}</span>
      </button>
    </GuestBottomSheet>
  );
}

