'use client';

import React, { useState, useEffect, useCallback, useMemo } from 'react';
import { MotionConfig, motion, AnimatePresence } from 'framer-motion';
import {
  X,
  FileDown,
  RefreshCw,
  Calendar,
  TrendingUp,
  TrendingDown,
  Minus,
  Layers,
  Loader2,
  AlertCircle,
} from 'lucide-react';
import {
  ResponsiveContainer,
  AreaChart,
  Area,
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
} from 'recharts';
import { apiClient } from '@/lib/api';
import { SalonSegmentedControl } from '@/components/salon/shared/SalonSegmentedControl';
import type {
  ReportChartSeries,
  ReportKpiDelta,
  ReportScope,
  ReportSection,
  ReportSubsection,
  ReportTableData,
  VerticalReportPayload,
} from './reportClientTypes';
import { exportVerticalReportToPdf } from './pdfReportExporter';

export interface VerticalReportModalProps {
  isOpen: boolean;
  onClose: () => void;
  endpointPath: string; // e.g. '/api/salon/reports/summary' (pluggable per vertical)
  initialScope: ReportScope;
  anchorDate?: string;
  branchId?: string;
  branchName?: string;
  isDarkMode?: boolean;
}

function formatAxisTick(value: unknown, valueFormat?: 'currency' | 'number' | 'percent'): string {
  const num = Number(value || 0);
  if (Number.isNaN(num)) return String(value ?? '');
  if (valueFormat === 'percent') return `${num}%`;
  if (valueFormat === 'currency') {
    if (Math.abs(num) >= 100000) return `₹${(num / 100000).toFixed(1)}L`;
    if (Math.abs(num) >= 1000) return `₹${(num / 1000).toFixed(0)}k`;
    return `₹${Math.round(num)}`;
  }
  return num.toLocaleString('en-IN');
}

function formatTooltipVal(value: unknown, valueFormat?: 'currency' | 'number' | 'percent'): string {
  const num = Number(value || 0);
  if (Number.isNaN(num)) return String(value ?? '');
  if (valueFormat === 'percent') return `${num}%`;
  if (valueFormat === 'currency') return `₹${Math.round(num).toLocaleString('en-IN')}`;
  return Math.round(num).toLocaleString('en-IN');
}

function ReportChartBlock({
  chart,
  isDarkMode,
}: {
  chart: ReportChartSeries;
  isDarkMode?: boolean;
}) {
  const labelKey = useMemo(() => {
    const first = chart.data[0];
    if (!first) return 'bucket';
    return (
      Object.keys(first).find((k) => typeof first[k] === 'string') ||
      Object.keys(first)[0] ||
      'bucket'
    );
  }, [chart.data]);

  const tickColor = isDarkMode ? '#a1a1aa' : '#475569';
  const gridColor = isDarkMode ? 'rgba(255,255,255,0.08)' : '#e2e8f0';
  const isHorizontal = chart.kind === 'horizontal_bar';

  return (
    <div className="rounded-2xl bg-slate-50/90 dark:bg-[#1e2028] border border-slate-200/80 dark:border-white/[0.08] p-4 space-y-2.5">
      <div>
        <h4 className="text-[13px] font-semibold text-slate-900 dark:text-zinc-100 leading-snug">
          {chart.title}
        </h4>
        {chart.subtitle && (
          <p className="text-[11.5px] text-slate-500 dark:text-zinc-400 mt-0.5">{chart.subtitle}</p>
        )}
      </div>

      {chart.data.length === 0 ? (
        <div className="h-[180px] flex items-center justify-center text-xs text-slate-500 dark:text-zinc-400">
          No activity recorded in this window
        </div>
      ) : (
        <div data-report-chart-id={chart.id} className="w-full h-[220px]">
          <ResponsiveContainer width="100%" height={220}>
            {chart.kind === 'area' ? (
              <AreaChart
                data={chart.data}
                margin={{
                  top: 8,
                  right: 16,
                  left: 4,
                  bottom: 4,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={false} horizontal={true} />
                <XAxis
                  dataKey={labelKey}
                  tick={{ fontSize: 11, fill: tickColor }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  width={54}
                  tick={{ fontSize: 11, fill: tickColor }}
                  tickFormatter={(v) => formatAxisTick(v, chart.valueFormat)}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  formatter={(val) => formatTooltipVal(val, chart.valueFormat)}
                  contentStyle={{
                    backgroundColor: isDarkMode ? '#14151a' : '#ffffff',
                    borderColor: isDarkMode ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11.5 }} />
                {chart.seriesKeys.map((series) => (
                  <Area
                    key={series.key}
                    type="monotone"
                    dataKey={series.key}
                    name={series.label}
                    stroke={series.color}
                    fill={series.color}
                    fillOpacity={0.18}
                    strokeWidth={2}
                    isAnimationActive={false}
                  />
                ))}
              </AreaChart>
            ) : (
              <BarChart
                data={chart.data}
                layout={isHorizontal ? 'vertical' : 'horizontal'}
                margin={{
                  top: 8,
                  right: 16,
                  left: isHorizontal ? 16 : 4,
                  bottom: 4,
                }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke={gridColor} vertical={!isHorizontal} horizontal={true} />
                {isHorizontal ? (
                  <>
                    <XAxis
                      type="number"
                      tick={{ fontSize: 11, fill: tickColor }}
                      tickFormatter={(v) => formatAxisTick(v, chart.valueFormat)}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      type="category"
                      dataKey={labelKey}
                      width={118}
                      tick={{ fontSize: 11, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                  </>
                ) : (
                  <>
                    <XAxis
                      dataKey={labelKey}
                      tick={{ fontSize: 11, fill: tickColor }}
                      axisLine={false}
                      tickLine={false}
                    />
                    <YAxis
                      width={54}
                      tick={{ fontSize: 11, fill: tickColor }}
                      tickFormatter={(v) => formatAxisTick(v, chart.valueFormat)}
                      axisLine={false}
                      tickLine={false}
                    />
                  </>
                )}
                <Tooltip
                  formatter={(val) => formatTooltipVal(val, chart.valueFormat)}
                  contentStyle={{
                    backgroundColor: isDarkMode ? '#14151a' : '#ffffff',
                    borderColor: isDarkMode ? 'rgba(255,255,255,0.12)' : '#e2e8f0',
                    borderRadius: 12,
                    fontSize: 12,
                  }}
                />
                <Legend wrapperStyle={{ fontSize: 11.5 }} />
                {chart.seriesKeys.map((series) => (
                  <Bar
                    key={series.key}
                    dataKey={series.key}
                    name={series.label}
                    fill={series.color}
                    radius={isHorizontal ? [0, 5, 5, 0] : [5, 5, 0, 0]}
                    maxBarSize={32}
                    isAnimationActive={false}
                  />
                ))}
              </BarChart>
            )}
          </ResponsiveContainer>
        </div>
      )}
    </div>
  );
}

function ReportKpiGrid({ kpis }: { kpis: ReportKpiDelta[] }) {
  if (!kpis || kpis.length === 0) return null;
  return (
    <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
      {kpis.map((kpi) => (
        <div
          key={kpi.id}
          className="rounded-2xl bg-slate-50/90 dark:bg-[#1e2028] border border-slate-200/80 dark:border-white/[0.08] p-3.5 space-y-1"
        >
          <div className="flex items-center justify-between gap-2">
            <span className="text-[11.5px] font-medium text-slate-500 dark:text-zinc-400">
              {kpi.label}
            </span>
            {kpi.isSnapshot ? (
              <span className="text-[10.5px] font-medium text-slate-500 dark:text-zinc-400">
                Snapshot
              </span>
            ) : kpi.direction === 'up' ? (
              <TrendingUp className="w-3.5 h-3.5 text-teal-600 dark:text-teal-400 shrink-0" />
            ) : kpi.direction === 'down' ? (
              <TrendingDown className="w-3.5 h-3.5 text-rose-600 dark:text-rose-400 shrink-0" />
            ) : (
              <Minus className="w-3.5 h-3.5 text-slate-400 shrink-0" />
            )}
          </div>
          <div className="text-[18px] font-semibold text-slate-900 dark:text-zinc-50 tabular-nums leading-tight">
            {kpi.formattedValue}
          </div>
          <div className="text-[11.5px] tabular-nums text-slate-600 dark:text-zinc-300">
            {kpi.isSnapshot ? (
              <span>Current live balance</span>
            ) : (
              <span
                className={
                  kpi.direction === 'up'
                    ? 'text-teal-700 dark:text-teal-400'
                    : kpi.direction === 'down'
                      ? 'text-rose-700 dark:text-rose-400'
                      : 'text-slate-500 dark:text-zinc-400'
                }
              >
                {kpi.deltaAbsoluteFormatted}
                {kpi.deltaPct !== null ? ` (${kpi.deltaPct >= 0 ? '+' : ''}${kpi.deltaPct}%)` : ''} vs {kpi.formattedPreviousValue}
              </span>
            )}
          </div>
        </div>
      ))}
    </div>
  );
}

function ReportDataTable({ table }: { table?: ReportTableData }) {
  if (!table || table.rows.length === 0) return null;
  return (
    <div className="rounded-2xl border border-slate-200/80 dark:border-white/[0.08] overflow-x-auto bg-white dark:bg-[#191b22]">
      <table className="w-full border-collapse text-left">
        <thead>
          <tr className="bg-slate-50 dark:bg-white/[0.03] border-b border-slate-200/80 dark:border-white/[0.08]">
            {table.columns.map((col) => (
              <th
                key={col.key}
                className={`px-3.5 py-2.5 text-[11.5px] font-semibold text-slate-600 dark:text-zinc-300 ${
                  col.align === 'right' ? 'text-right' : 'text-left'
                }`}
              >
                {col.label}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {table.rows.map((row, rIdx) => (
            <tr
              key={rIdx}
              className="border-b last:border-b-0 border-slate-100 dark:border-white/[0.05]"
            >
              {table.columns.map((col) => (
                <td
                  key={col.key}
                  className={`px-3.5 py-2 text-[12.5px] text-slate-800 dark:text-zinc-200 tabular-nums ${
                    col.align === 'right' ? 'text-right' : 'text-left'
                  }`}
                >
                  {String(row[col.key] ?? '-')}
                </td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export const VerticalReportModal: React.FC<VerticalReportModalProps> = ({
  isOpen,
  onClose,
  endpointPath,
  initialScope,
  anchorDate,
  branchId,
  branchName,
  isDarkMode = false,
}) => {
  const [scopeOverride, setScopeOverride] = useState<{
    baseInitialScope: ReportScope;
    scope: ReportScope;
  } | null>(null);
  const scope: ReportScope =
    scopeOverride && scopeOverride.baseInitialScope === initialScope
      ? scopeOverride.scope
      : initialScope;

  const [selectedSectionId, setSelectedSectionId] = useState<string>('all');
  const [refreshTick, setRefreshTick] = useState(0);
  const [resultState, setResultState] = useState<{
    requestKey: string;
    report: VerticalReportPayload | null;
    errorMsg: string | null;
  } | null>(null);
  const [isExportingPdf, setIsExportingPdf] = useState(false);

  const requestKey = `${endpointPath}::${scope}::${anchorDate || ''}::${branchId || ''}::${refreshTick}`;
  const isCurrentRequestSettled = resultState?.requestKey === requestKey;
  const loading = isOpen && !isCurrentRequestSettled;
  const report = isCurrentRequestSettled ? resultState.report : null;
  const errorMsg = isCurrentRequestSettled ? resultState.errorMsg : null;

  const setScope = useCallback(
    (nextScope: ReportScope) => {
      setScopeOverride({ baseInitialScope: initialScope, scope: nextScope });
      setSelectedSectionId('all');
    },
    [initialScope]
  );

  const triggerRefresh = useCallback(() => {
    setRefreshTick((t) => t + 1);
  }, []);

  useEffect(() => {
    if (!isOpen) return;
    let cancelled = false;
    const params = new URLSearchParams();
    params.set('scope', scope);
    if (anchorDate) params.set('anchorDate', anchorDate);
    if (branchId) params.set('branchId', branchId);
    if (branchName) params.set('businessName', branchName);

    apiClient<{ success?: boolean; report?: VerticalReportPayload; error?: string }>(
      `${endpointPath}?${params.toString()}`
    )
      .then((res) => {
        if (cancelled) return;
        if (!res?.success || !res.report) {
          setResultState({
            requestKey,
            report: null,
            errorMsg: res?.error || 'Could not assemble report data',
          });
          return;
        }
        setResultState({
          requestKey,
          report: res.report,
          errorMsg: null,
        });
      })
      .catch((err: unknown) => {
        if (cancelled) return;
        const msg = err instanceof Error ? err.message : 'Unable to load report right now';
        setResultState({
          requestKey,
          report: null,
          errorMsg: msg,
        });
      });

    return () => {
      cancelled = true;
    };
  }, [isOpen, requestKey, scope, endpointPath, anchorDate, branchId, branchName]);

  useEffect(() => {
    if (!isOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        onClose();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isOpen, onClose]);

  const visibleSections: ReportSection[] = useMemo(() => {
    if (!report) return [];
    if (selectedSectionId === 'all') return report.sections;
    return report.sections.filter((s) => s.id === selectedSectionId);
  }, [report, selectedSectionId]);

  const handleDownloadPdf = async () => {
    if (!report || isExportingPdf) return;
    setIsExportingPdf(true);
    try {
      await exportVerticalReportToPdf(
        report,
        selectedSectionId === 'all' ? undefined : [selectedSectionId]
      );
    } finally {
      setIsExportingPdf(false);
    }
  };

  return (
    <MotionConfig reducedMotion="user">
      <AnimatePresence>
        {isOpen && (
          <div
            className="fixed inset-0 z-[260] flex items-center justify-center p-3 sm:p-6 bg-black/25 dark:bg-black/55"
            onClick={(e) => {
              if (e.target === e.currentTarget) onClose();
            }}
            role="dialog"
            aria-modal="true"
            aria-label="Consolidated Period Report"
          >
            <motion.div
              initial={{ opacity: 0, scale: 0.98, y: 8 }}
              animate={{ opacity: 1, scale: 1, y: 0 }}
              exit={{ opacity: 0, scale: 0.98, y: 6 }}
              transition={{ duration: 0.18, ease: [0.22, 1, 0.36, 1] }}
              className="w-full max-w-[1060px] max-h-[90vh] rounded-[24px] bg-white dark:bg-[#14161c] border border-slate-200/90 dark:border-white/[0.1] shadow-2xl flex flex-col overflow-hidden text-slate-900 dark:text-zinc-100"
            >
              {/* Modal Top Bar */}
              <div className="px-5 py-4 border-b border-slate-200/80 dark:border-white/[0.08] flex flex-col lg:flex-row lg:items-center justify-between gap-3 shrink-0">
                <div className="min-w-0 space-y-1">
                  <div className="flex items-center gap-2">
                    <Layers className="w-4 h-4 text-teal-600 dark:text-teal-400 shrink-0" />
                    <h2 className="text-[16px] font-semibold leading-tight text-slate-900 dark:text-white">
                      {report?.businessName || branchName || 'Workspace'} Performance Report
                    </h2>
                  </div>
                  {report ? (
                    <div className="flex flex-wrap items-center gap-x-3 gap-y-1 text-[12px] text-slate-500 dark:text-zinc-400 tabular-nums">
                      <span className="inline-flex items-center gap-1">
                        <Calendar className="w-3.5 h-3.5" />
                        <span>Period: {report.periodLabel}</span>
                      </span>
                      <span>Compared to: {report.previousPeriodLabel}</span>
                    </div>
                  ) : (
                    <p className="text-[12px] text-slate-500 dark:text-zinc-400">
                      Rolling completed window ending yesterday vs prior comparison window
                    </p>
                  )}
                </div>

                <div className="flex flex-wrap items-center gap-2 shrink-0">
                  <SalonSegmentedControl
                    layoutId="report-modal-scope"
                    ariaLabel="Report time window"
                    value={scope}
                    onChange={(val) => setScope(val as ReportScope)}
                    options={[
                      { value: 'week', label: 'Week' },
                      { value: 'month', label: 'Month' },
                      { value: 'quarter', label: 'Quarter' },
                      { value: 'year', label: 'Year' },
                    ]}
                  />

                  <button
                    type="button"
                    onClick={triggerRefresh}
                    disabled={loading}
                    data-tahoe-tooltip="Refresh Report Data"
                    aria-label="Refresh Report Data"
                    className="h-8 w-8 rounded-xl border border-slate-200/90 dark:border-white/[0.1] bg-white dark:bg-[#1e2028] hover:bg-slate-50 dark:hover:bg-[#262832] flex items-center justify-center cursor-pointer disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
                  </button>

                  <button
                    type="button"
                    onClick={() => void handleDownloadPdf()}
                    disabled={!report || loading || isExportingPdf}
                    className="h-8 px-3.5 rounded-xl bg-teal-700 hover:bg-teal-800 dark:bg-teal-600 dark:hover:bg-teal-700 text-white text-xs font-semibold inline-flex items-center gap-1.5 cursor-pointer disabled:opacity-50"
                  >
                    {isExportingPdf ? (
                      <Loader2 className="w-3.5 h-3.5 animate-spin" />
                    ) : (
                      <FileDown className="w-3.5 h-3.5" />
                    )}
                    <span>{isExportingPdf ? 'Generating PDF' : 'Download PDF'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={onClose}
                    aria-label="Close report"
                    className="h-8 w-8 rounded-xl border border-slate-200/90 dark:border-white/[0.1] bg-white dark:bg-[#1e2028] hover:bg-slate-50 dark:hover:bg-[#262832] flex items-center justify-center cursor-pointer"
                  >
                    <X className="w-4 h-4" />
                  </button>
                </div>
              </div>

              {/* Section Filter Bar */}
              {report && report.sections.length > 1 && (
                <div className="px-5 py-2.5 border-b border-slate-200/70 dark:border-white/[0.06] bg-slate-50/70 dark:bg-white/[0.02] flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => setSelectedSectionId('all')}
                    className={`h-7 px-3 rounded-lg text-[12px] font-semibold cursor-pointer transition-colors ${
                      selectedSectionId === 'all'
                        ? 'bg-slate-900 text-white dark:bg-white dark:text-slate-900'
                        : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
                    }`}
                  >
                    All Sections ({report.sections.length})
                  </button>
                  {report.sections.map((sec) => (
                    <button
                      key={sec.id}
                      type="button"
                      onClick={() => setSelectedSectionId(sec.id)}
                      className={`h-7 px-3 rounded-lg text-[12px] font-medium cursor-pointer transition-colors ${
                        selectedSectionId === sec.id
                          ? 'bg-teal-700 text-white dark:bg-teal-600'
                          : 'text-slate-600 dark:text-zinc-300 hover:bg-slate-200/70 dark:hover:bg-white/[0.08]'
                      }`}
                    >
                      {sec.title}
                    </button>
                  ))}
                </div>
              )}

              {/* Scrollable Report Body */}
              <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-8">
                {loading && !report && (
                  <div className="space-y-4 py-8">
                    <div className="h-5 w-52 rounded-lg bg-slate-200 dark:bg-white/[0.08] animate-pulse" />
                    <div className="grid grid-cols-1 sm:grid-cols-4 gap-3">
                      {[0, 1, 2, 3].map((i) => (
                        <div key={i} className="h-24 rounded-2xl bg-slate-100 dark:bg-white/[0.05] animate-pulse" />
                      ))}
                    </div>
                    <div className="h-56 rounded-2xl bg-slate-100 dark:bg-white/[0.05] animate-pulse" />
                  </div>
                )}

                {errorMsg && (
                  <div className="rounded-2xl border border-rose-200 dark:border-rose-500/30 bg-rose-50 dark:bg-rose-950/30 p-4 flex items-start gap-3">
                    <AlertCircle className="w-4.5 h-4.5 text-rose-600 dark:text-rose-400 shrink-0 mt-0.5" />
                    <div className="space-y-1">
                      <div className="text-[13.5px] font-semibold text-rose-900 dark:text-rose-100">
                        Report Unavailable
                      </div>
                      <p className="text-[12.5px] text-rose-800 dark:text-rose-200">{errorMsg}</p>
                    </div>
                  </div>
                )}

                {!errorMsg &&
                  visibleSections.map((section) => (
                    <section
                      key={section.id}
                      aria-label={section.title}
                      className="rounded-3xl bg-white dark:bg-[#181a21] border border-slate-200/90 dark:border-white/[0.08] p-5 space-y-5"
                    >
                      <div className="border-b border-slate-100 dark:border-white/[0.06] pb-3">
                        <h3 className="text-[15.5px] font-semibold text-slate-900 dark:text-zinc-50">
                          {section.title}
                        </h3>
                        <p className="text-[12.5px] text-slate-500 dark:text-zinc-400 mt-0.5">
                          {section.subtitle}
                        </p>
                      </div>

                      <ReportKpiGrid kpis={section.kpis} />

                      {/* Factual Textual Narrative Summary */}
                      {section.narratives.length > 0 && (
                        <div className="rounded-2xl bg-slate-50/80 dark:bg-white/[0.03] border border-slate-200/70 dark:border-white/[0.06] p-4 space-y-2">
                          <div className="text-[12px] font-semibold text-slate-700 dark:text-zinc-200">
                            Period Summary
                          </div>
                          <ul className="space-y-1.5 text-[13px] leading-relaxed text-slate-700 dark:text-zinc-300 list-disc pl-4">
                            {section.narratives.map((line, idx) => (
                              <li key={idx} className="whitespace-normal break-words">
                                {line}
                              </li>
                            ))}
                          </ul>
                        </div>
                      )}

                      {section.charts.length > 0 && (
                        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4">
                          {section.charts.map((chart) => (
                            <ReportChartBlock key={chart.id} chart={chart} isDarkMode={isDarkMode} />
                          ))}
                        </div>
                      )}

                      <ReportDataTable table={section.table} />

                      {/* Nested Sub-Sections (e.g., Inventory 5A / 5B / 5C inside one unified report page) */}
                      {Array.isArray(section.subsections) &&
                        section.subsections.map((sub: ReportSubsection) => (
                          <div
                            key={sub.id}
                            className="rounded-2xl border border-slate-200/80 dark:border-white/[0.07] bg-slate-50/40 dark:bg-white/[0.015] p-4 space-y-4"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <h4 className="text-[14px] font-semibold text-slate-900 dark:text-zinc-100">
                                {sub.title}
                              </h4>
                              {sub.badgeText && (
                                <span className="text-[11px] font-medium px-2.5 py-0.5 rounded-full bg-slate-200/70 dark:bg-white/[0.08] text-slate-700 dark:text-zinc-300">
                                  {sub.badgeText}
                                </span>
                              )}
                            </div>

                            <ReportKpiGrid kpis={sub.kpis} />

                            {sub.narratives.length > 0 && (
                              <ul className="space-y-1.5 text-[12.5px] leading-relaxed text-slate-700 dark:text-zinc-300 list-disc pl-4">
                                {sub.narratives.map((line, idx) => (
                                  <li key={idx}>{line}</li>
                                ))}
                              </ul>
                            )}

                            {sub.charts && sub.charts.length > 0 && (
                              <div className="grid grid-cols-1 gap-4">
                                {sub.charts.map((chart) => (
                                  <ReportChartBlock key={chart.id} chart={chart} isDarkMode={isDarkMode} />
                                ))}
                              </div>
                            )}

                            <ReportDataTable table={sub.table} />
                          </div>
                        ))}
                    </section>
                  ))}
              </div>
            </motion.div>
          </div>
        )}
      </AnimatePresence>
    </MotionConfig>
  );
};
