'use client';

import React, { useEffect } from 'react';
import { X } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ReferenceLine,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { DIRECTION_COLORS } from '@/features/vastuflow/core/geometry/types';

interface AreaAnalysisModalProps {
  isOpen: boolean;
  onClose: () => void;
  zoneResults: {
    direction: string;
    areaPixel: number;
    areaReal: number;
    areaPercent: number;
  }[];
  scaleUnit: string;
}

export default function AreaAnalysisModal({
  isOpen,
  onClose,
  zoneResults,
  scaleUnit,
}: AreaAnalysisModalProps) {
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const hasScale = zoneResults.some((z) => z.areaReal && z.areaReal > 0);
  const getValue = (z: (typeof zoneResults)[0]) => {
    const val = hasScale ? z.areaReal : z.areaPixel;
    return Number.isNaN(val) || val == null ? 0 : val;
  };

  const totalArea = zoneResults.reduce((sum, z) => sum + getValue(z), 0);
  const n = zoneResults.length;
  if (n === 0) return null;

  const maxArea = Math.max(...zoneResults.map(getValue));
  const minArea = Math.min(...zoneResults.map(getValue));
  const avgLine = totalArea / n;
  const maxLine = avgLine + maxArea / 2;
  const minLine = avgLine + minArea / 2;

  const data = zoneResults.map((z) => ({
    name: z.direction,
    area: Number(getValue(z).toFixed(2)),
    color: DIRECTION_COLORS[z.direction as keyof typeof DIRECTION_COLORS] || '#10b981',
  }));

  return (
    <div
      className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/35 backdrop-blur-xs p-4"
      onClick={onClose}
    >
      <div
        role="dialog"
        aria-modal="true"
        aria-labelledby="area-balance-chart-title"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-4xl max-h-[90vh] rounded-2xl border border-slate-200 dark:border-white/12 bg-white dark:bg-[#18181d] text-slate-900 dark:text-zinc-100 shadow-2xl p-6 flex flex-col overflow-y-auto"
      >
        <div className="flex items-start justify-between gap-4 mb-4">
          <div>
            <h2
              id="area-balance-chart-title"
              className="text-base font-semibold text-slate-900 dark:text-zinc-100"
            >
              Directional Area Balance
            </h2>
            <p className="text-xs text-slate-500 dark:text-zinc-400 mt-0.5">
              Distribution across all 16 directional sectors
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="Close chart"
            className="inline-flex items-center justify-center w-8 h-8 rounded-lg text-slate-500 hover:text-slate-900 hover:bg-slate-100 dark:text-zinc-400 dark:hover:text-zinc-100 dark:hover:bg-white/10 transition-colors cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="w-full" style={{ height: '380px', minHeight: '380px' }}>
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 20, right: 24, left: 10, bottom: 36 }}>
              <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="var(--border)" />
              <XAxis
                dataKey="name"
                tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                angle={-35}
                textAnchor="end"
                height={52}
                tickMargin={8}
                axisLine={{ stroke: 'var(--border-bright)' }}
                tickLine={false}
              />
              <YAxis
                tick={{ fill: 'var(--text-secondary)', fontSize: 11 }}
                axisLine={false}
                tickLine={false}
                domain={[0, Math.ceil(maxLine * 1.1)]}
                label={{
                  value: hasScale ? `Area (sq. ${scaleUnit})` : 'Relative Area (px²)',
                  angle: -90,
                  position: 'insideLeft',
                  fill: 'var(--text-secondary)',
                  fontSize: 12,
                  offset: -5,
                }}
              />
              <Tooltip
                cursor={{ fill: 'var(--surface-2)' }}
                contentStyle={{
                  backgroundColor: 'var(--surface)',
                  border: '1px solid var(--border-bright)',
                  borderRadius: '10px',
                  fontSize: '12px',
                  color: 'var(--text-primary)',
                  boxShadow: 'var(--shadow-md)',
                }}
                formatter={(value) => {
                  const raw = Array.isArray(value) ? value[0] : value;
                  return [
                    `${Number(raw ?? 0).toFixed(2)} ${hasScale ? `sq. ${scaleUnit}` : 'px²'}`,
                    'Area',
                  ];
                }}
              />
              <ReferenceLine
                y={maxLine}
                stroke="#e11d48"
                strokeDasharray="3 3"
                label={{
                  value: `Max (${maxLine.toFixed(1)})`,
                  position: 'insideTopLeft',
                  fill: '#e11d48',
                  fontSize: 11,
                }}
              />
              <ReferenceLine
                y={avgLine}
                stroke="#059669"
                strokeDasharray="3 3"
                label={{
                  value: `Avg (${avgLine.toFixed(1)})`,
                  position: 'insideTopLeft',
                  fill: '#059669',
                  fontSize: 11,
                }}
              />
              <ReferenceLine
                y={minLine}
                stroke="#0284c7"
                strokeDasharray="3 3"
                label={{
                  value: `Min (${minLine.toFixed(1)})`,
                  position: 'insideTopLeft',
                  fill: '#0284c7',
                  fontSize: 11,
                }}
              />
              <Bar dataKey="area" radius={[4, 4, 0, 0]} maxBarSize={38}>
                {data.map((entry, index) => (
                  <Cell key={`cell-${index}`} fill={entry.color} />
                ))}
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </div>
    </div>
  );
}
