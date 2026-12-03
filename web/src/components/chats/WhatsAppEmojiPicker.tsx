'use client';

import React, { useEffect, useMemo, useState } from 'react';
import { Clock, Hand, Heart, Search, Smile, Sparkles, Tag, X } from 'lucide-react';
import { TahoeAnchoredPopover } from '@/components/shared/TahoeAnchoredPopover';

interface EmojiEntry {
  emoji: string;
  keywords: string;
}

interface EmojiCategory {
  id: string;
  label: string;
  items: EmojiEntry[];
}

const RECENT_EMOJIS_STORAGE_KEY = 'tharo_wa_recent_emojis';
const DEFAULT_RECENT_EMOJIS = ['😊', '🙏', '✨', '👍', '❤️', '💇‍♀️', '💅', '📅'];

const EMOJI_CATEGORIES: EmojiCategory[] = [
  {
    id: 'smileys',
    label: 'Smileys',
    items: [
      { emoji: '😀', keywords: 'grin happy smile face' },
      { emoji: '😃', keywords: 'smile happy joy' },
      { emoji: '😄', keywords: 'laugh happy smile' },
      { emoji: '😁', keywords: 'grin teeth happy' },
      { emoji: '😊', keywords: 'blush warm smile friendly' },
      { emoji: '🙂', keywords: 'slight smile calm ok' },
      { emoji: '😉', keywords: 'wink playful' },
      { emoji: '😌', keywords: 'relieved calm relaxed peaceful' },
      { emoji: '😍', keywords: 'love heart eyes adore' },
      { emoji: '🥰', keywords: 'love hearts warm' },
      { emoji: '😘', keywords: 'kiss thank you love' },
      { emoji: '🤗', keywords: 'hug warm welcome' },
      { emoji: '🤩', keywords: 'star wow excited amazing' },
      { emoji: '🥳', keywords: 'party celebrate birthday' },
      { emoji: '😎', keywords: 'cool stylish confident' },
      { emoji: '🥹', keywords: 'touched grateful sweet' },
      { emoji: '😅', keywords: 'nervous relief haha' },
      { emoji: '😂', keywords: 'laugh lol funny' },
      { emoji: '🤣', keywords: 'rofl laugh funny' },
      { emoji: '😇', keywords: 'angel kind good' },
      { emoji: '🤔', keywords: 'think question hmm' },
      { emoji: '😮', keywords: 'surprised wow' },
      { emoji: '😢', keywords: 'sad tear sorry' },
      { emoji: '😔', keywords: 'sad sorry apologies' },
    ],
  },
  {
    id: 'gestures',
    label: 'Gestures',
    items: [
      { emoji: '🙏', keywords: 'namaste please thanks grateful' },
      { emoji: '👍', keywords: 'thumbs up ok yes approve' },
      { emoji: '👌', keywords: 'ok perfect good nice' },
      { emoji: '🙌', keywords: 'celebrate yay hands' },
      { emoji: '👏', keywords: 'clap congrats bravo' },
      { emoji: '👋', keywords: 'wave hello hi bye' },
      { emoji: '🤝', keywords: 'handshake deal welcome' },
      { emoji: '✌️', keywords: 'peace victory two' },
      { emoji: '🫶', keywords: 'heart hands love care' },
      { emoji: '🤞', keywords: 'fingers crossed luck hope' },
      { emoji: '💪', keywords: 'strong muscle great' },
      { emoji: '☝️', keywords: 'point up reminder note' },
      { emoji: '👉', keywords: 'right look link here' },
      { emoji: '👇', keywords: 'down below details' },
      { emoji: '🙇‍♀️', keywords: 'sorry apology bow' },
      { emoji: '💁‍♀️', keywords: 'help assistant salon service' },
    ],
  },
  {
    id: 'salon',
    label: 'Salon & Care',
    items: [
      { emoji: '💇‍♀️', keywords: 'haircut styling hair salon' },
      { emoji: '💇‍♂️', keywords: 'haircut men barber styling' },
      { emoji: '💅', keywords: 'nails manicure polish spa' },
      { emoji: '💆‍♀️', keywords: 'massage head spa facial relax' },
      { emoji: '🧖‍♀️', keywords: 'steam sauna skincare spa' },
      { emoji: '💄', keywords: 'makeup bridal beauty lipstick' },
      { emoji: '🪞', keywords: 'mirror vanity makeup look' },
      { emoji: '🧴', keywords: 'lotion serum skincare shampoo' },
      { emoji: '✂️', keywords: 'scissors trim cut hair' },
      { emoji: '🪮', keywords: 'comb hair brush' },
      { emoji: '🌸', keywords: 'flower bloom fresh gentle' },
      { emoji: '🌺', keywords: 'flower spa tropical glow' },
      { emoji: '🪷', keywords: 'lotus wellness calm spa' },
      { emoji: '🌿', keywords: 'herbal natural organic care' },
      { emoji: '☕', keywords: 'coffee tea welcome drink' },
      { emoji: '👑', keywords: 'vip bridal luxury queen' },
    ],
  },
  {
    id: 'hearts',
    label: 'Hearts',
    items: [
      { emoji: '❤️', keywords: 'red heart love care' },
      { emoji: '💚', keywords: 'green heart whatsapp care' },
      { emoji: '🩷', keywords: 'pink heart blush sweet' },
      { emoji: '🧡', keywords: 'orange heart warm' },
      { emoji: '💛', keywords: 'yellow heart glow' },
      { emoji: '💜', keywords: 'purple heart luxury' },
      { emoji: '🤍', keywords: 'white heart clean pure' },
      { emoji: '✨', keywords: 'sparkles glow shine magic clean' },
      { emoji: '🌟', keywords: 'star bright premium' },
      { emoji: '💫', keywords: 'sparkle glow swirl' },
      { emoji: '🎉', keywords: 'confetti party celebration' },
      { emoji: '🥳', keywords: 'celebrate treat reward' },
      { emoji: '🎁', keywords: 'gift voucher offer reward' },
      { emoji: '🏆', keywords: 'best award vip' },
      { emoji: '🔥', keywords: 'hot trending popular deal' },
      { emoji: '💯', keywords: '100 perfect guaranteed' },
    ],
  },
  {
    id: 'objects',
    label: 'Booking & Ops',
    items: [
      { emoji: '📅', keywords: 'calendar date appointment booking' },
      { emoji: '⏰', keywords: 'clock time reminder slot' },
      { emoji: '🕒', keywords: 'time schedule hours' },
      { emoji: '📍', keywords: 'location map address pin branch' },
      { emoji: '📞', keywords: 'phone call contact number' },
      { emoji: '💬', keywords: 'chat message whatsapp reply' },
      { emoji: '🎙️', keywords: 'voice mic audio note' },
      { emoji: '💳', keywords: 'card payment pay link' },
      { emoji: '🧾', keywords: 'receipt bill invoice gst' },
      { emoji: '💰', keywords: 'money price rupee discount' },
      { emoji: '🎟️', keywords: 'coupon voucher pass offer' },
      { emoji: '✅', keywords: 'check confirmed done verified' },
      { emoji: '☑️', keywords: 'tick confirm completed' },
      { emoji: '🔔', keywords: 'bell alert reminder' },
      { emoji: '⚡', keywords: 'fast quick express slot' },
      { emoji: '🏷️', keywords: 'tag offer price discount' },
    ],
  },
];

interface WhatsAppEmojiPickerProps {
  open: boolean;
  anchorEl: HTMLElement | null;
  onClose: () => void;
  onSelectEmoji: (emoji: string) => void;
}

/**
 * Anchored macOS Tahoe emoji picker matching phone-style categorized emoji keyboards.
 */
export function WhatsAppEmojiPicker({
  open,
  anchorEl,
  onClose,
  onSelectEmoji,
}: WhatsAppEmojiPickerProps) {
  const [activeCategory, setActiveCategory] = useState<string>('recent');
  const [searchQuery, setSearchQuery] = useState('');
  const [recentEmojis, setRecentEmojis] = useState<string[]>(DEFAULT_RECENT_EMOJIS);

  useEffect(() => {
    try {
      const saved = window.localStorage.getItem(RECENT_EMOJIS_STORAGE_KEY);
      if (saved) {
        const parsed = JSON.parse(saved);
        if (Array.isArray(parsed) && parsed.length > 0) {
          setRecentEmojis(parsed.slice(0, 24));
        }
      }
    } catch {
      // Ignore storage access errors
    }
  }, []);

  const handlePick = (emoji: string) => {
    onSelectEmoji(emoji);
    setRecentEmojis((prev) => {
      const next = [emoji, ...prev.filter((item) => item !== emoji)].slice(0, 24);
      try {
        window.localStorage.setItem(RECENT_EMOJIS_STORAGE_KEY, JSON.stringify(next));
      } catch {
        // Ignore storage errors
      }
      return next;
    });
  };

  const normalizedQuery = searchQuery.trim().toLowerCase();
  const visibleEmojis = useMemo(() => {
    if (normalizedQuery) {
      const seen = new Set<string>();
      const matches: string[] = [];
      for (const category of EMOJI_CATEGORIES) {
        for (const item of category.items) {
          if (
            !seen.has(item.emoji) &&
            (item.keywords.includes(normalizedQuery) || item.emoji.includes(normalizedQuery))
          ) {
            seen.add(item.emoji);
            matches.push(item.emoji);
          }
        }
      }
      return matches;
    }

    if (activeCategory === 'recent') {
      return recentEmojis;
    }
    const found = EMOJI_CATEGORIES.find((cat) => cat.id === activeCategory);
    return found ? found.items.map((item) => item.emoji) : recentEmojis;
  }, [activeCategory, normalizedQuery, recentEmojis]);

  const tabs = [
    { id: 'recent', label: 'Recent', icon: Clock },
    { id: 'smileys', label: 'Smileys', icon: Smile },
    { id: 'gestures', label: 'Gestures', icon: Hand },
    { id: 'salon', label: 'Salon', icon: Sparkles },
    { id: 'hearts', label: 'Hearts', icon: Heart },
    { id: 'objects', label: 'Booking', icon: Tag },
  ];

  return (
    <TahoeAnchoredPopover
      open={open}
      anchorEl={anchorEl}
      onClose={onClose}
      preferredPlacement="top-start"
      width={332}
      showArrow={false}
      mobileMode="sheet"
      ariaLabel="Emoji keyboard"
    >
      <div className="p-2.5 space-y-2.5 select-none">
        {/* Contained Monochrome Search Well */}
        <div className="salon-tahoe-search-well h-8 rounded-xl px-2.5 flex items-center gap-2">
          <Search className="w-3.5 h-3.5 text-slate-400 shrink-0" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="Search emojis (smile, hair, slot...)"
            aria-label="Search emojis"
            className="w-full bg-transparent text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none"
          />
          {searchQuery && (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="w-4 h-4 rounded-full bg-slate-200/80 dark:bg-white/15 flex items-center justify-center text-slate-600 dark:text-slate-300 hover:bg-slate-300 dark:hover:bg-white/25 transition cursor-pointer shrink-0"
              aria-label="Clear emoji search"
            >
              <X className="w-2.5 h-2.5" />
            </button>
          )}
        </div>

        {/* Phone-Style Category Switcher */}
        {!normalizedQuery && (
          <div className="grid grid-cols-6 gap-1 p-1 rounded-xl bg-black/[0.04] dark:bg-white/[0.06]">
            {tabs.map((tab) => {
              const Icon = tab.icon;
              const isSelected = activeCategory === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveCategory(tab.id)}
                  data-tahoe-tooltip={tab.label}
                  aria-label={tab.label}
                  className={`h-7 rounded-lg flex items-center justify-center transition-colors cursor-pointer ${
                    isSelected
                      ? 'bg-white dark:bg-white/15 text-[#008069] dark:text-emerald-400 shadow-2xs'
                      : 'text-slate-500 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                </button>
              );
            })}
          </div>
        )}

        {/* Section Heading */}
        <div className="px-1 flex items-center justify-between text-[11px] font-medium text-slate-500 dark:text-slate-400">
          <span>
            {normalizedQuery
              ? `Search results (${visibleEmojis.length})`
              : tabs.find((t) => t.id === activeCategory)?.label || 'Emojis'}
          </span>
        </div>

        {/* Emoji Grid */}
        <div className="h-[208px] overflow-y-auto scrollbar-none pr-0.5">
          {visibleEmojis.length > 0 ? (
            <div className="grid grid-cols-8 gap-1">
              {visibleEmojis.map((emoji) => (
                <button
                  key={emoji}
                  type="button"
                  onClick={() => handlePick(emoji)}
                  className="h-9 w-9 rounded-xl flex items-center justify-center text-[20px] leading-none hover:bg-black/[0.06] dark:hover:bg-white/[0.1] active:scale-95 transition cursor-pointer"
                  aria-label={`Insert emoji ${emoji}`}
                >
                  {emoji}
                </button>
              ))}
            </div>
          ) : (
            <div className="h-full flex flex-col items-center justify-center text-center px-4 text-xs text-slate-400">
              <span>No matching emojis found</span>
            </div>
          )}
        </div>
      </div>
    </TahoeAnchoredPopover>
  );
}
