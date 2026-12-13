import { ReportKpiDelta, ReportScope } from './reportTypes';

export function formatInr(amount: number): string {
  const rounded = Math.round(Number(amount || 0));
  const absFormatted = Math.abs(rounded).toLocaleString('en-IN');
  return rounded < 0 ? `-₹${absFormatted}` : `₹${absFormatted}`;
}

export function formatSignedInr(delta: number): string {
  const rounded = Math.round(Number(delta || 0));
  if (rounded === 0) return '₹0';
  const absFormatted = Math.abs(rounded).toLocaleString('en-IN');
  return rounded > 0 ? `+₹${absFormatted}` : `-₹${absFormatted}`;
}

export function formatCount(val: number): string {
  return Math.round(Number(val || 0)).toLocaleString('en-IN');
}

export function formatSignedCount(delta: number): string {
  const rounded = Math.round(Number(delta || 0));
  if (rounded === 0) return '0';
  return rounded > 0 ? `+${rounded.toLocaleString('en-IN')}` : `-${Math.abs(rounded).toLocaleString('en-IN')}`;
}

export function computePctDelta(current: number, previous: number): number | null {
  if (!Number.isFinite(previous) || previous <= 0) {
    return null;
  }
  const pct = ((current - previous) / previous) * 100;
  if (!Number.isFinite(pct)) return null;
  return Number(pct.toFixed(1));
}

export function buildKpiDelta(params: {
  id: string;
  label: string;
  currentValue: number;
  previousValue: number | null;
  kind?: 'currency' | 'count' | 'percent';
  isSnapshot?: boolean;
}): ReportKpiDelta {
  const kind = params.kind || 'currency';
  const cur = Number(params.currentValue || 0);
  const formatVal = (v: number) =>
    kind === 'currency' ? formatInr(v) : kind === 'percent' ? `${Number(v.toFixed(1))}%` : formatCount(v);

  if (params.isSnapshot || params.previousValue === null) {
    return {
      id: params.id,
      label: params.label,
      currentValue: cur,
      formattedValue: formatVal(cur),
      previousValue: null,
      formattedPreviousValue: 'Current snapshot',
      deltaAbsoluteFormatted: 'Live balance',
      deltaPct: null,
      direction: 'snapshot',
      isSnapshot: true,
    };
  }

  const prev = Number(params.previousValue || 0);
  const diff = cur - prev;
  const pct = computePctDelta(cur, prev);
  const direction: 'up' | 'down' | 'flat' = diff > 0 ? 'up' : diff < 0 ? 'down' : 'flat';

  const deltaAbsoluteFormatted =
    kind === 'currency'
      ? formatSignedInr(diff)
      : kind === 'percent'
        ? `${diff > 0 ? '+' : ''}${diff.toFixed(1)} pts`
        : formatSignedCount(diff);

  return {
    id: params.id,
    label: params.label,
    currentValue: cur,
    formattedValue: formatVal(cur),
    previousValue: prev,
    formattedPreviousValue: formatVal(prev),
    deltaAbsoluteFormatted,
    deltaPct: pct,
    direction,
  };
}

export function scopeNoun(scope: ReportScope): string {
  switch (scope) {
    case 'week':
      return 'the prior 7 days';
    case 'month':
      return 'the prior 30 days';
    case 'quarter':
      return 'the prior 90 days';
    case 'year':
      return 'the prior 365 days';
  }
}

/**
 * Generates strictly factual comparative wording ("what was more, what was less")
 * with zero NaN/Infinity risks and zero unsolicited advice.
 */
export function describeComparisonSentence(params: {
  subject: string;
  current: number;
  previous: number;
  kind?: 'currency' | 'count' | 'percent';
  unitLabel?: string;
  priorLabel: string;
}): string {
  const { subject, current, previous, kind = 'currency', unitLabel = '', priorLabel } = params;
  const fmt = (v: number) =>
    kind === 'currency'
      ? formatInr(v)
      : kind === 'percent'
        ? `${Number(v.toFixed(1))}%`
        : `${formatCount(v)}${unitLabel ? ` ${unitLabel}` : ''}`;

  if (current === 0 && previous === 0) {
    return `${subject} recorded zero activity in both the current period and ${priorLabel}.`;
  }
  if (previous <= 0 && current > 0) {
    return `${subject} totaled ${fmt(current)}, compared with no activity in ${priorLabel}.`;
  }
  if (previous > 0 && current === 0) {
    return `${subject} dropped to ${fmt(0)} from ${fmt(previous)} in ${priorLabel}.`;
  }

  const diff = current - previous;
  const pct = computePctDelta(current, previous);
  const diffFmt =
    kind === 'currency'
      ? formatInr(Math.abs(diff))
      : kind === 'percent'
        ? `${Math.abs(diff).toFixed(1)} pts`
        : `${formatCount(Math.abs(diff))}${unitLabel ? ` ${unitLabel}` : ''}`;

  if (Math.abs(diff) < 0.01) {
    return `${subject} held steady at ${fmt(current)} (unchanged from ${fmt(previous)} in ${priorLabel}).`;
  }

  const verb = diff > 0 ? 'increased by' : 'decreased by';
  const pctClause = pct !== null ? ` (${Math.abs(pct).toFixed(1)}%)` : '';
  return `${subject} reached ${fmt(current)}, which ${verb} ${diffFmt}${pctClause} compared to ${fmt(previous)} in ${priorLabel}.`;
}
