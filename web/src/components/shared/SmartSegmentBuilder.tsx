'use client';

import React, { useEffect, useState } from 'react';
import { Filter, Plus, Trash2, Users } from 'lucide-react';
import { apiClient } from '@/lib/api';
import { SalonSelect } from '@/components/salon/shared/SalonSelect';

export interface SegmentCondition {
  field: string;
  operator: 'equals' | 'not_equals' | 'contains' | 'gt' | 'lt' | 'exists';
  value: string;
}

export interface SmartSegmentRuleSet {
  logic: 'AND' | 'OR';
  conditions: SegmentCondition[];
}

export interface CustomAttributeDefinition {
  _id?: string;
  key: string;
  label: string;
  type: 'text' | 'number' | 'date' | 'boolean' | 'select';
  options?: string[];
}

interface SmartSegmentBuilderProps {
  tenantId: string;
  value: SmartSegmentRuleSet;
  onChange: (next: SmartSegmentRuleSet) => void;
  attributes?: CustomAttributeDefinition[];
  excludeOptedOut?: boolean;
  compact?: boolean;
}

const STANDARD_FIELDS: Array<{ value: string; label: string }> = [
  { value: 'tags', label: 'Tag' },
  { value: 'sourceChannel', label: 'Source Channel' },
  { value: 'leadStage', label: 'Lead Stage' },
  { value: 'chatStatus', label: 'Chat Status' },
  { value: 'optInStatus', label: 'Opt-In Status' },
  { value: 'lastInteractionDays', label: 'Last Visit / Active (Days Ago)' },
  { value: 'customFields.totalSpent', label: 'Salon LTV / Total Spend (INR)' },
  { value: 'customFields.totalVisits', label: 'Total Salon Visits' },
  { value: 'customFields.membershipTier', label: 'Salon Membership Tier' },
];

const SELECT_CLS =
  'h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-xs font-medium text-slate-800 dark:text-zinc-100';

const INPUT_CLS =
  'h-8 px-2.5 rounded-xl border border-slate-200/80 dark:border-white/12 bg-white/80 dark:bg-white/[0.06] text-xs text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none focus:border-slate-400 dark:focus:border-white/30';

export const SmartSegmentBuilder: React.FC<SmartSegmentBuilderProps> = ({
  tenantId,
  value,
  onChange,
  attributes = [],
  excludeOptedOut = true,
  compact = false,
}) => {
  const [previewCount, setPreviewCount] = useState<number | null>(null);
  const [isPreviewLoading, setIsPreviewLoading] = useState(false);

  const allFields = [
    ...STANDARD_FIELDS,
    ...attributes.map((a) => ({ value: `customFields.${a.key}`, label: `Attr: ${a.label}` })),
  ];

  useEffect(() => {
    if (!tenantId || !value.conditions || value.conditions.length === 0) return;
    const timer = window.setTimeout(async () => {
      setIsPreviewLoading(true);
      try {
        const res = await apiClient<{ count?: number }>(`/api/customers/segment-preview?tenantId=${tenantId}`, {
          method: 'POST',
          body: JSON.stringify({
            logic: value.logic,
            conditions: value.conditions,
            excludeOptedOut,
          }),
        });
        if (typeof res?.count === 'number') setPreviewCount(res.count);
      } catch {
        setPreviewCount(null);
      } finally {
        setIsPreviewLoading(false);
      }
    }, 250);
    return () => window.clearTimeout(timer);
  }, [tenantId, value, excludeOptedOut]);

  const handleAddCondition = () => {
    onChange({
      ...value,
      conditions: [
        ...(value.conditions || []),
        { field: 'tags', operator: 'equals', value: '' },
      ],
    });
  };

  const handleUpdateCondition = (idx: number, patch: Partial<SegmentCondition>) => {
    onChange({
      ...value,
      conditions: (value.conditions || []).map((c, i) => (i === idx ? { ...c, ...patch } : c)),
    });
  };

  const handleRemoveCondition = (idx: number) => {
    onChange({
      ...value,
      conditions: (value.conditions || []).filter((_, i) => i !== idx),
    });
  };

  return (
    <div className={`rounded-2xl border border-slate-200/80 dark:border-white/10 bg-slate-900/[0.02] dark:bg-white/[0.03] ${compact ? 'p-2.5 space-y-2' : 'p-3.5 space-y-2.5'}`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <Filter className="w-3.5 h-3.5 text-[#008069] dark:text-emerald-400 shrink-0" />
          <span className="text-xs font-semibold text-slate-900 dark:text-zinc-100">
            Smart Segment Rules
          </span>
          <div className="inline-flex rounded-lg bg-slate-900/[0.05] dark:bg-white/[0.07] p-0.5 text-[11px] font-semibold">
            {(['AND', 'OR'] as const).map((logicMode) => (
              <button
                key={logicMode}
                type="button"
                onClick={() => onChange({ ...value, logic: logicMode })}
                className={`px-2 py-0.5 rounded-md transition cursor-pointer ${
                  value.logic === logicMode
                    ? 'bg-white dark:bg-white/15 text-slate-900 dark:text-white shadow-xs'
                    : 'text-slate-500 dark:text-zinc-400 hover:text-slate-800 dark:hover:text-zinc-200'
                }`}
              >
                {logicMode === 'AND' ? 'Match All (AND)' : 'Match Any (OR)'}
              </button>
            ))}
          </div>
        </div>

        <div className="flex items-center gap-2">
          {value.conditions.length > 0 && (
            <span className="inline-flex items-center gap-1 px-2 py-0.5 rounded-lg bg-emerald-500/12 text-[#008069] dark:text-emerald-300 text-[11px] font-semibold tabular-nums">
              <Users className="w-3 h-3 shrink-0" />
              <span>{isPreviewLoading ? 'Counting...' : `${value.conditions.length > 0 ? (previewCount ?? 0) : 0} matched`}</span>
            </span>
          )}
          <button
            type="button"
            onClick={handleAddCondition}
            className="inline-flex items-center gap-1 px-2.5 h-7 rounded-xl bg-slate-900 dark:bg-white text-white dark:text-slate-950 text-[11px] font-semibold cursor-pointer hover:opacity-90 transition"
          >
            <Plus className="w-3 h-3 shrink-0" />
            <span>Add Rule</span>
          </button>
        </div>
      </div>

      {value.conditions.length === 0 ? (
        <p className="text-[11px] text-slate-500 dark:text-zinc-400">
          Add rules by tag, source channel, lead stage, or custom attributes to dynamically segment contacts.
        </p>
      ) : (
        <div className="space-y-1.5">
          {value.conditions.map((cond, idx) => (
            <div key={idx} className="grid grid-cols-1 sm:grid-cols-[1fr_132px_1fr_32px] gap-1.5 items-center">
              <SalonSelect
                value={cond.field}
                onValueChange={(val) => handleUpdateCondition(idx, { field: val })}
                className={SELECT_CLS}
                aria-label="Segment field"
              >
                {allFields.map((f) => (
                  <option key={f.value} value={f.value}>
                    {f.label}
                  </option>
                ))}
              </SalonSelect>

              <SalonSelect
                value={cond.operator}
                onValueChange={(val) =>
                  handleUpdateCondition(idx, { operator: val as SegmentCondition['operator'] })
                }
                className={SELECT_CLS}
                aria-label="Segment operator"
              >
                <option value="equals">Equals</option>
                <option value="not_equals">Not equals</option>
                <option value="contains">Contains</option>
                <option value="gt">Greater than</option>
                <option value="lt">Less than</option>
                <option value="exists">Has value</option>
              </SalonSelect>

              <input
                type="text"
                disabled={cond.operator === 'exists'}
                value={cond.operator === 'exists' ? '' : cond.value}
                onChange={(e) => handleUpdateCondition(idx, { value: e.target.value })}
                placeholder={cond.operator === 'exists' ? 'Any non-empty value' : 'Value...'}
                className={`${INPUT_CLS} disabled:opacity-50`}
              />

              <button
                type="button"
                onClick={() => handleRemoveCondition(idx)}
                className="w-8 h-8 rounded-xl flex items-center justify-center text-slate-400 hover:text-rose-600 hover:bg-rose-500/10 cursor-pointer transition"
                aria-label="Remove segment rule"
              >
                <Trash2 className="w-3.5 h-3.5" />
              </button>
            </div>
          ))}
        </div>
      )}
    </div>
  );
};
