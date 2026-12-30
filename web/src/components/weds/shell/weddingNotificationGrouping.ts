import type { AppNotification } from '@/hooks/useNotificationManager';

export type WeddingAppNotification = Omit<AppNotification, 'type'> & {
  type: AppNotification['type'] | 'issue';
  issueId?: string;
  weddingId?: string;
  familyName?: string;
  priorityLevel?: 'normal' | 'urgent';
  isResolved?: boolean;
};

export type DateSectionKey = 'today' | 'yesterday' | 'earlier_this_week' | 'older';
export type NotificationFilterTab = 'all' | 'chats' | 'issues' | 'system';

export interface NotificationGroup {
  id: string;
  sectionKey: DateSectionKey;
  sourceApp: string;
  contextLabel?: string;
  items: WeddingAppNotification[];
  latest: WeddingAppNotification;
  unreadCount: number;
  hasUrgent: boolean;
}

export interface NotificationSection {
  key: DateSectionKey;
  label: string;
  groups: NotificationGroup[];
  totalCount: number;
  unreadCount: number;
}

const SECTION_META: Array<{ key: DateSectionKey; label: string }> = [
  { key: 'today', label: 'Today' },
  { key: 'yesterday', label: 'Yesterday' },
  { key: 'earlier_this_week', label: 'Earlier This Week' },
  { key: 'older', label: 'Older' },
];

function toValidDate(value: Date | string | number): Date {
  if (value instanceof Date) {
    return Number.isNaN(value.getTime()) ? new Date(0) : value;
  }
  const parsed = new Date(value);
  return Number.isNaN(parsed.getTime()) ? new Date(0) : parsed;
}

/**
 * Computes exact whole calendar days elapsed from `date` to `now` in the user's
 * local timezone without DST hour-drift.
 */
export function getLocalCalendarDayDiff(date: Date | string | number, now: Date = new Date()): number {
  const itemDate = toValidDate(date);
  const nowUtcMidnight = Date.UTC(now.getFullYear(), now.getMonth(), now.getDate());
  const itemUtcMidnight = Date.UTC(
    itemDate.getFullYear(),
    itemDate.getMonth(),
    itemDate.getDate()
  );
  return Math.floor((nowUtcMidnight - itemUtcMidnight) / 86_400_000);
}

export function getDateSectionKey(
  date: Date | string | number,
  now: Date = new Date()
): DateSectionKey {
  const diffDays = getLocalCalendarDayDiff(date, now);
  if (diffDays <= 0) return 'today';
  if (diffDays === 1) return 'yesterday';
  if (diffDays <= 6) return 'earlier_this_week';
  return 'older';
}

export function getSourceAppKey(item: WeddingAppNotification): string {
  const explicit = item.sourceApp?.trim().toLowerCase();
  if (explicit) return explicit;
  switch (item.type) {
    case 'message':
      return 'whatsapp';
    case 'call':
      return 'calls';
    case 'issue':
      return 'issues';
    case 'wallet':
      return 'billing';
    case 'system':
    default:
      return 'system';
  }
}

export function getSourceDisplayName(type: WeddingAppNotification['type']): string {
  switch (type) {
    case 'message':
      return 'WhatsApp';
    case 'call':
      return 'Call Log';
    case 'issue':
      return 'Guest Issues';
    case 'wallet':
      return 'Billing';
    case 'system':
    default:
      return 'System';
  }
}

export function normalizePhone(phone?: string): string {
  if (!phone) return '';
  const trimmed = phone.trim();
  if (!trimmed) return '';
  const digits = trimmed.replace(/\D/g, '');
  return digits.length >= 6 ? digits : trimmed.toLowerCase();
}

function normalizeName(name?: string): string {
  return name ? name.trim().replace(/\s+/g, ' ').toLowerCase() : '';
}

function cleanMetadataValue(value?: string): string {
  return value ? value.trim() : '';
}

export function matchesFilterTab(
  item: WeddingAppNotification,
  filter: NotificationFilterTab
): boolean {
  if (filter === 'all') return true;
  if (filter === 'chats') return item.type === 'message' || item.type === 'call';
  if (filter === 'issues') return item.type === 'issue';
  if (filter === 'system') return item.type === 'system' || item.type === 'wallet';
  return true;
}

/**
 * Formats timestamps so recent items stay concise while older sections preserve
 * weekday / calendar date legibility.
 */
export function formatNotificationTimestamp(
  timestamp: Date | string | number,
  now: Date = new Date(),
  sectionKey?: DateSectionKey
): string {
  const date = toValidDate(timestamp);
  const resolvedSection = sectionKey ?? getDateSectionKey(date, now);
  const diffMs = Math.max(0, now.getTime() - date.getTime());
  const diffMins = Math.floor(diffMs / 60_000);
  const diffHours = Math.floor(diffMs / 3_600_000);

  if (resolvedSection === 'today') {
    if (diffMins < 1) return 'Just now';
    if (diffMins < 60) return `${diffMins}m ago`;
    return `${diffHours}h ago`;
  }

  const timePart = date.toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });

  if (resolvedSection === 'yesterday') {
    return `Yesterday, ${timePart}`;
  }

  if (resolvedSection === 'earlier_this_week') {
    const weekday = date.toLocaleDateString([], { weekday: 'short' });
    return `${weekday}, ${timePart}`;
  }

  const sameYear = date.getFullYear() === now.getFullYear();
  const datePart = date.toLocaleDateString([], {
    month: 'short',
    day: 'numeric',
    ...(sameYear ? {} : { year: 'numeric' }),
  });
  return `${datePart}, ${timePart}`;
}

interface InternalBucket {
  id: string;
  sectionKey: DateSectionKey;
  sourceApp: string;
  normalizedPhone: string;
  normalizedName: string;
  contextLabel?: string;
  items: WeddingAppNotification[];
}

/**
 * Groups notifications strictly within each local-timezone chronological date
 * section in priority order:
 * 1) Application / source
 * 2) Explicit conversation / thread / group identifier
 * 3) Customer ID / normalized phone (with distinct-name guard) / customer name
 * 4) Explicit metadata category
 *
 * Notifications lacking reliable shared context remain individual cards so
 * unrelated alerts (e.g. separate WhatsApp leads or generic billing events)
 * never collapse together spuriously.
 */
export function buildNotificationSections(
  notifications: WeddingAppNotification[],
  filter: NotificationFilterTab = 'all',
  now: Date = new Date()
): NotificationSection[] {
  const filtered = notifications.filter((item) => matchesFilterTab(item, filter));
  if (filtered.length === 0) return [];

  const sorted = [...filtered].sort((a, b) => {
    if (filter === 'issues') {
      const aRes = a.isResolved ? 1 : 0;
      const bRes = b.isResolved ? 1 : 0;
      if (aRes !== bRes) return aRes - bRes;
    }
    return toValidDate(b.timestamp).getTime() - toValidDate(a.timestamp).getTime();
  });

  const sectionBuckets: Record<DateSectionKey, InternalBucket[]> = {
    today: [],
    yesterday: [],
    earlier_this_week: [],
    older: [],
  };

  const sectionKeyIndex: Record<DateSectionKey, Map<string, InternalBucket>> = {
    today: new Map(),
    yesterday: new Map(),
    earlier_this_week: new Map(),
    older: new Map(),
  };

  for (const item of sorted) {
    const sectionKey = getDateSectionKey(item.timestamp, now);
    const sourceApp = getSourceAppKey(item);
    const keyMap = sectionKeyIndex[sectionKey];
    const list = sectionBuckets[sectionKey];

    const explicitThread =
      cleanMetadataValue(item.conversationId) ||
      cleanMetadataValue(item.threadId) ||
      cleanMetadataValue(item.groupKey);
    const customerId = cleanMetadataValue(item.customerId);
    const normPhone = normalizePhone(item.phone);
    const normName = normalizeName(item.customerName);
    const explicitCategory = cleanMetadataValue(item.category);

    let bucket: InternalBucket | undefined;
    let deterministicKey: string | undefined;

    if (explicitThread) {
      deterministicKey = `${sectionKey}::${sourceApp}::thread::${explicitThread.toLowerCase()}`;
      bucket = keyMap.get(deterministicKey);
    } else if (customerId) {
      deterministicKey = `${sectionKey}::${sourceApp}::cust::${customerId.toLowerCase()}`;
      bucket = keyMap.get(deterministicKey);
    } else if (normPhone) {
      // Match existing bucket on same phone + source ONLY if customer names do not conflict
      bucket = list.find((existing) => {
        if (existing.sourceApp !== sourceApp) return false;
        if (existing.normalizedPhone !== normPhone) return false;
        if (existing.normalizedName && normName && existing.normalizedName !== normName) {
          return false;
        }
        return true;
      });
      if (!bucket) {
        const suffix = normName ? `${normPhone}::${normName}` : normPhone;
        deterministicKey = `${sectionKey}::${sourceApp}::phone::${suffix}`;
      }
    } else if (normName) {
      deterministicKey = `${sectionKey}::${sourceApp}::name::${normName}`;
      bucket = keyMap.get(deterministicKey);
    } else if (explicitCategory) {
      deterministicKey = `${sectionKey}::${sourceApp}::cat::${explicitCategory.toLowerCase()}`;
      bucket = keyMap.get(deterministicKey);
    } else {
      // Metadata-less generic notification remains solo
      deterministicKey = `${sectionKey}::${sourceApp}::solo::${item.id}`;
    }

    if (bucket) {
      bucket.items.push(item);
      if (!bucket.normalizedName && normName) {
        bucket.normalizedName = normName;
      }
      if (!bucket.contextLabel && item.customerName?.trim()) {
        bucket.contextLabel = item.customerName.trim();
      }
    } else {
      const id = deterministicKey ?? `${sectionKey}::${sourceApp}::solo::${item.id}`;
      const newBucket: InternalBucket = {
        id,
        sectionKey,
        sourceApp,
        normalizedPhone: normPhone,
        normalizedName: normName,
        contextLabel:
          item.customerName?.trim() ||
          cleanMetadataValue(item.category) ||
          undefined,
        items: [item],
      };
      list.push(newBucket);
      if (deterministicKey) {
        keyMap.set(deterministicKey, newBucket);
      }
    }
  }

  const sections: NotificationSection[] = [];
  for (const meta of SECTION_META) {
    const buckets = sectionBuckets[meta.key];
    if (buckets.length === 0) continue;

    const groups: NotificationGroup[] = buckets.map((bucket) => {
      const items = [...bucket.items].sort(
        (a, b) => toValidDate(b.timestamp).getTime() - toValidDate(a.timestamp).getTime()
      );
      let unreadCount = 0;
      let hasUrgent = false;
      for (const n of items) {
        if (!n.read) unreadCount += 1;
        if (!n.isResolved && n.priority === 'urgent') hasUrgent = true;
      }
      return {
        id: bucket.id,
        sectionKey: bucket.sectionKey,
        sourceApp: bucket.sourceApp,
        contextLabel: bucket.contextLabel,
        items,
        latest: items[0],
        unreadCount,
        hasUrgent,
      };
    });

    const totalCount = groups.reduce((acc, g) => acc + g.items.length, 0);
    const unreadCount = groups.reduce((acc, g) => acc + g.unreadCount, 0);

    sections.push({
      key: meta.key,
      label: meta.label,
      groups,
      totalCount,
      unreadCount,
    });
  }

  return sections;
}
