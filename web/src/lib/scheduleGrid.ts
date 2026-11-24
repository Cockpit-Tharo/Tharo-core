export const HOUR_ROW_HEIGHT_PX = 112;
export const QUARTER_OFFSETS = [0, 15, 30, 45] as const;
export const DURATION_PRESET_MINUTES = [10, 15, 20, 30, 45, 60, 75, 90, 120] as const;

export type EventDensity = 'micro' | 'compact' | 'expanded';

export interface TimedEventLayout<T> {
  id: string;
  item: T;
  startMin: number;
  endMin: number;
  durationMin: number;
  topPx: number;
  heightPx: number;
  laneIndex: number;
  totalLanes: number;
  density: EventDensity;
}

/**
 * Formats any Date or ISO string into local YYYY-MM-DD without UTC midnight drift.
 */
export function toLocalIsoDate(dateInput: Date | string): string {
  if (typeof dateInput === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(dateInput.trim())) {
    return dateInput.trim();
  }
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return '';
  const yyyy = d.getFullYear();
  const mm = String(d.getMonth() + 1).padStart(2, '0');
  const dd = String(d.getDate()).padStart(2, '0');
  return `${yyyy}-${mm}-${dd}`;
}

/**
 * Extracts local minutes since 00:00 from a Date or ISO timestamp.
 */
export function parseLocalTimeMinutes(dateInput: Date | string): number {
  const d = new Date(dateInput);
  if (Number.isNaN(d.getTime())) return 0;
  return d.getHours() * 60 + d.getMinutes();
}

/**
 * Parses an "HH:MM" 24-hour string into minutes since 00:00.
 */
export function parseHHMMToMinutes(timeStr: string): number {
  if (!timeStr) return 0;
  const [hRaw, mRaw] = timeStr.split(':');
  const h = Number(hRaw);
  const m = Number(mRaw);
  if (!Number.isFinite(h) || !Number.isFinite(m)) return 0;
  return Math.max(0, Math.min(23, Math.trunc(h))) * 60 + Math.max(0, Math.min(59, Math.trunc(m)));
}

/**
 * Formats minutes since midnight into "HH:MM" 24-hour notation.
 */
export function formatMinutesToHHMM(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 59, Math.round(totalMinutes)));
  const hh = String(Math.floor(clamped / 60)).padStart(2, '0');
  const mm = String(clamped % 60).padStart(2, '0');
  return `${hh}:${mm}`;
}

/**
 * Formats start and end times cleanly as "HH:MM – HH:MM".
 */
export function formatTimeRangeFromMinutes(startMin: number, durationMinutes: number): string {
  const endMin = startMin + Math.max(1, durationMinutes);
  return `${formatMinutesToHHMM(startMin)} – ${formatMinutesToHHMM(endMin)}`;
}

/**
 * Formats a scheduled Date/ISO string and duration into "HH:MM – HH:MM".
 */
export function formatTimeRangeFromIso(scheduledTime: Date | string, durationMinutes: number): string {
  return formatTimeRangeFromMinutes(parseLocalTimeMinutes(scheduledTime), durationMinutes);
}

/**
 * Formats a compact duration label such as "15m", "1h 15m", or "45m".
 */
export function formatCompactDurationLabel(minutes: number): string {
  const safe = Math.max(1, Math.round(minutes));
  if (safe < 60 || safe % 60 !== 0) {
    return `${safe}m`;
  }
  const hrs = Math.floor(safe / 60);
  const rem = safe % 60;
  return rem === 0 ? `${hrs}h` : `${hrs}h ${rem}m`;
}

/**
 * Evaluates a clicked start minute against existing booked intervals inside a column
 * and returns occupancy state plus the maximum contiguous gap before the next booking.
 */
export function computeSmartSlotDuration(
  slotStartMin: number,
  existingIntervals: Array<{ startMin: number; endMin: number }>,
  preferredDuration: number = 30,
  dayEndMin: number = 20 * 60
): {
  isOccupied: boolean;
  maxAvailableMinutes: number;
  suggestedDurationMinutes: number;
} {
  const isOccupied = existingIntervals.some(
    iv => iv.startMin <= slotStartMin && iv.endMin > slotStartMin
  );

  let nextStart: number | null = null;
  for (const iv of existingIntervals) {
    if (iv.startMin > slotStartMin && (nextStart === null || iv.startMin < nextStart)) {
      nextStart = iv.startMin;
    }
  }

  const maxAvailableMinutes = Math.max(0, (nextStart ?? dayEndMin) - slotStartMin);
  if (isOccupied) {
    return {
      isOccupied: true,
      maxAvailableMinutes: 0,
      suggestedDurationMinutes: preferredDuration
    };
  }

  const boundedPreferred = Math.min(preferredDuration, maxAvailableMinutes || preferredDuration);
  const suggestedDurationMinutes =
    maxAvailableMinutes >= 10
      ? Math.max(10, Math.floor(boundedPreferred / 5) * 5 || boundedPreferred)
      : Math.max(10, Math.min(15, preferredDuration));

  return {
    isOccupied: false,
    maxAvailableMinutes,
    suggestedDurationMinutes
  };
}

/**
 * Google Calendar sweep-line interval partitioning for a single timeline column.
 * Computes exact proportional topPx/heightPx and non-overlapping parallel lane columns.
 */
export function computeTimedEventLayouts<T>(
  events: T[],
  config: {
    getId: (item: T) => string;
    getStartMin: (item: T) => number;
    getDurationMin: (item: T) => number;
    startHour: number;
    endHour: number;
    hourHeightPx?: number;
  }
): Array<TimedEventLayout<T>> {
  if (events.length === 0) return [];

  const hourHeightPx = config.hourHeightPx ?? HOUR_ROW_HEIGHT_PX;
  const gridStartMin = config.startHour * 60;
  const gridEndMin = (config.endHour + 1) * 60;

  interface NormalizedItem {
    id: string;
    item: T;
    startMin: number;
    endMin: number;
    durationMin: number;
    clampedStartMin: number;
    clampedEndMin: number;
  }

  const normalized: NormalizedItem[] = events
    .map(item => {
      const startMin = config.getStartMin(item);
      const durationMin = Math.max(10, config.getDurationMin(item) || 15);
      const endMin = startMin + durationMin;
      return {
        id: config.getId(item),
        item,
        startMin,
        endMin,
        durationMin,
        clampedStartMin: Math.max(gridStartMin, Math.min(gridEndMin - 10, startMin)),
        clampedEndMin: Math.max(gridStartMin + 10, Math.min(gridEndMin, endMin))
      };
    })
    .filter(n => n.endMin > gridStartMin && n.startMin < gridEndMin)
    .sort((a, b) => {
      if (a.clampedStartMin !== b.clampedStartMin) return a.clampedStartMin - b.clampedStartMin;
      if (b.durationMin !== a.durationMin) return b.durationMin - a.durationMin;
      return a.id.localeCompare(b.id);
    });

  if (normalized.length === 0) return [];

  // Partition sorted events into connected collision clusters
  const clusters: NormalizedItem[][] = [];
  let currentCluster: NormalizedItem[] = [];
  let clusterMaxEnd = -1;

  for (const item of normalized) {
    if (currentCluster.length === 0 || item.clampedStartMin < clusterMaxEnd) {
      currentCluster.push(item);
      clusterMaxEnd = Math.max(clusterMaxEnd, item.clampedEndMin);
    } else {
      clusters.push(currentCluster);
      currentCluster = [item];
      clusterMaxEnd = item.clampedEndMin;
    }
  }
  if (currentCluster.length > 0) {
    clusters.push(currentCluster);
  }

  const results: Array<TimedEventLayout<T>> = [];

  for (const cluster of clusters) {
    const laneEndTimes: number[] = [];
    const laneAssignments: Array<{ entry: NormalizedItem; laneIndex: number }> = [];

    for (const entry of cluster) {
      let assignedLane = laneEndTimes.findIndex(endMin => endMin <= entry.clampedStartMin);
      if (assignedLane === -1) {
        assignedLane = laneEndTimes.length;
        laneEndTimes.push(entry.clampedEndMin);
      } else {
        laneEndTimes[assignedLane] = entry.clampedEndMin;
      }
      laneAssignments.push({ entry, laneIndex: assignedLane });
    }

    const totalLanes = Math.max(1, laneEndTimes.length);

    for (let i = 0; i < laneAssignments.length; i++) {
      const { entry, laneIndex } = laneAssignments[i];

      // Check next item in the same lane to avoid visual collision
      let nextSameLaneStartMin: number | null = null;
      for (let j = i + 1; j < laneAssignments.length; j++) {
        if (laneAssignments[j].laneIndex === laneIndex) {
          nextSameLaneStartMin = laneAssignments[j].entry.clampedStartMin;
          break;
        }
      }

      const topPx = ((entry.clampedStartMin - gridStartMin) / 60) * hourHeightPx + 1;
      const spanHours = (entry.clampedEndMin - entry.clampedStartMin) / 60;
      const rawHeightPx = spanHours * hourHeightPx - 2;

      let heightPx = Math.max(24, rawHeightPx);
      if (nextSameLaneStartMin !== null) {
        const nextTopPx = ((nextSameLaneStartMin - gridStartMin) / 60) * hourHeightPx;
        const maxAvailablePx = Math.max(22, nextTopPx - topPx - 2);
        heightPx = Math.min(heightPx, maxAvailablePx);
      }

      const density: EventDensity =
        entry.durationMin <= 20 || heightPx < 38
          ? 'micro'
          : entry.durationMin <= 45 || heightPx < 68
          ? 'compact'
          : 'expanded';

      results.push({
        id: entry.id,
        item: entry.item,
        startMin: entry.startMin,
        endMin: entry.endMin,
        durationMin: entry.durationMin,
        topPx,
        heightPx,
        laneIndex,
        totalLanes,
        density
      });
    }
  }

  return results;
}
