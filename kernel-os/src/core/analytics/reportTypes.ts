export type ReportScope = 'week' | 'month' | 'quarter' | 'year';

export type SalonReportSectionId =
  | 'overview_revenue'
  | 'schedule'
  | 'expenses'
  | 'payroll'
  | 'inventory';

export interface ReportKpiDelta {
  id: string;
  label: string;
  currentValue: number;
  formattedValue: string;
  previousValue: number | null;
  formattedPreviousValue: string;
  deltaAbsoluteFormatted: string;
  deltaPct: number | null;
  direction: 'up' | 'down' | 'flat' | 'snapshot';
  isSnapshot?: boolean;
}

export interface ReportChartSeries {
  id: string;
  title: string;
  subtitle?: string;
  kind: 'bar' | 'grouped_bar' | 'area' | 'horizontal_bar';
  data: Array<Record<string, string | number>>;
  seriesKeys: Array<{ key: string; label: string; color: string }>;
  valueFormat?: 'currency' | 'number' | 'percent';
}

export interface ReportTableData {
  columns: Array<{ key: string; label: string; align?: 'left' | 'right' }>;
  rows: Array<Record<string, string | number>>;
}

export interface ReportSubsection {
  id: string;
  title: string;
  badgeText?: string;
  narratives: string[];
  kpis: ReportKpiDelta[];
  charts?: ReportChartSeries[];
  table?: ReportTableData;
}

export interface ReportSection {
  id: string;
  title: string;
  subtitle: string;
  narratives: string[];
  kpis: ReportKpiDelta[];
  charts: ReportChartSeries[];
  subsections?: ReportSubsection[];
  table?: ReportTableData;
}

export interface VerticalReportPayload {
  vertical: string;
  businessName: string;
  branchId: string;
  branchName: string;
  scope: ReportScope;
  periodLabel: string;
  previousPeriodLabel: string;
  anchorDate: string;
  generatedAt: string;
  sections: ReportSection[];
}
