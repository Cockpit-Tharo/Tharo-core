'use client';

import React from 'react';
import { WidgetDefinition, WidgetSize } from './WidgetRegistry';
import {
  Calendar,
  Users,
  FileText,
  Banknote,
  Activity,
  Smile,
  TrendingUp,
  PieChart,
  ShieldAlert,
  Building,
  Receipt,
  Clock,
  Scissors,
  Package,
  Building2,
  Layers,
  HardHat,
  ShieldCheck,
  Briefcase,
  CheckCircle2,
  FileSpreadsheet,
  Sparkles,
  Award,
  Target,
  ArrowUpRight,
  ExternalLink
} from 'lucide-react';

interface WidgetCardContentProps {
  definition: WidgetDefinition;
  size: WidgetSize;
  data: any;
  isDarkMode?: boolean;
}

// Comprehensive metric extractor that guarantees a rich, live display for all 40 widgets
function extractWidgetPrimaryMetric(d: any, definition: WidgetDefinition): string {
  if (!d) return '—';

  // Explicit formatted value if provided
  if (d.formatted) return d.formatted;

  // Financial amounts
  if (d.amount !== undefined && d.amount !== null) {
    if (d.amount >= 10000000) {
      return `₹ ${(d.amount / 10000000).toFixed(2)} Cr`;
    } else if (d.amount >= 100000) {
      return `₹ ${(d.amount / 100000).toFixed(2)} L`;
    }
    return `₹ ${d.amount.toLocaleString('en-IN')}`;
  }

  // Common count/metric properties
  if (d.total !== undefined) return `${d.total} ${d.unit || ''}`.trim();
  if (d.totalAvailable !== undefined) return `${d.totalAvailable} Avail`;
  if (d.activeChairsCount !== undefined) return `${d.activeChairsCount} Chairs`;
  if (d.dueCount !== undefined) return `${d.dueCount} Recalls`;
  if (d.pendingOrders !== undefined) return `${d.pendingOrders} Orders`;
  if (d.totalVisits !== undefined) return `${d.totalVisits} Visits`;
  if (d.scheduledShowings !== undefined) return `${d.scheduledShowings} Showings`;
  if (d.activeBrokers !== undefined) return `${d.activeBrokers} Brokers`;
  if (d.pendingSignatures !== undefined) return `${d.pendingSignatures} Pending`;
  if (d.lowStockCount !== undefined) return `${d.lowStockCount} SKUs`;
  if (d.totalPayoutsDue !== undefined) return `₹ ${d.totalPayoutsDue.toLocaleString('en-IN')}`;
  if (d.totalCommissionsDue !== undefined) return `₹ ${d.totalCommissionsDue.toLocaleString('en-IN')}`;
  if (d.designatedBalance !== undefined) return d.designatedBalance;
  if (d.tokenedGrossValue !== undefined) return `₹ ${d.tokenedGrossValue}`;
  if (d.monthlyRecurringRevenue !== undefined) return `₹ ${d.monthlyRecurringRevenue.toLocaleString('en-IN')}`;
  if (d.percentage !== undefined) return `${d.percentage}%`;
  if (d.payoutClearancePercent !== undefined) return `${d.payoutClearancePercent}%`;
  if (d.completionRate !== undefined) return d.completionRate;
  if (d.conversionRate !== undefined) return d.conversionRate;
  if (d.utilizationRate !== undefined) return d.utilizationRate;
  if (d.avgMinutes !== undefined) return `${d.avgMinutes} Mins`;
  if (d.chairs && Array.isArray(d.chairs)) return `${d.chairs.length} Chairs`;
  if (d.units && Array.isArray(d.units)) return `${d.units.length} Units`;
  if (d.deals && Array.isArray(d.deals)) return `${d.deals.length} Deals`;
  if (d.picks && Array.isArray(d.picks)) return `${d.picks.length} Picks`;
  if (d.agents && Array.isArray(d.agents)) return `${d.agents.length} Agents`;
  if (d.branches && Array.isArray(d.branches)) return `${d.branches.length} Branches`;
  if (d.outlets && Array.isArray(d.outlets)) return `${d.outlets.length} Outlets`;
  if (d.projects && Array.isArray(d.projects)) return `${d.projects.length} Sites`;
  if (d.offices && Array.isArray(d.offices)) return `${d.offices.length} Desks`;

  return 'Online';
}

function extractWidgetSecondaryMetric(d: any): { text: string; positive?: boolean } {
  if (!d) return { text: 'Optimal' };

  if (d.change) return { text: d.change, positive: !d.change.includes('-') };
  if (d.onTimeRate) return { text: `On-Time: ${d.onTimeRate}`, positive: true };
  if (d.absorptionRate) return { text: d.absorptionRate, positive: true };
  if (d.realizationRate) return { text: `Realized: ${d.realizationRate}`, positive: true };
  if (d.velocity) return { text: d.velocity, positive: true };
  if (d.sla) return { text: `SLA: ${d.sla}`, positive: true };
  if (d.avgSla) return { text: `SLA: ${d.avgSla}`, positive: true };
  if (d.status) return { text: d.status, positive: true };
  if (d.occupancyRate) return { text: `Occ: ${d.occupancyRate}`, positive: true };
  if (d.margin) return { text: `Margin: ${d.margin}`, positive: true };
  if (d.percentOfGross) return { text: `${d.percentOfGross} Gross`, positive: true };

  return { text: 'Live Telemetry' };
}

export const WidgetCardContent: React.FC<WidgetCardContentProps> = ({
  definition,
  size,
  data,
  isDarkMode
}) => {
  // Render appropriate Lucide Icon by name
  const renderIcon = (name: string, className = 'w-4 h-4') => {
    switch (name) {
      case 'Calendar': return <Calendar className={className} />;
      case 'Users': return <Users className={className} />;
      case 'FileText': return <FileText className={className} />;
      case 'Banknote': return <Banknote className={className} />;
      case 'Activity': return <Activity className={className} />;
      case 'Smile': return <Smile className={className} />;
      case 'TrendingUp': return <TrendingUp className={className} />;
      case 'PieChart': return <PieChart className={className} />;
      case 'ShieldAlert': return <ShieldAlert className={className} />;
      case 'Building': return <Building className={className} />;
      case 'Receipt': return <Receipt className={className} />;
      case 'Clock': return <Clock className={className} />;
      case 'Scissors': return <Scissors className={className} />;
      case 'Package': return <Package className={className} />;
      case 'Building2': return <Building2 className={className} />;
      case 'Layers': return <Layers className={className} />;
      case 'HardHat': return <HardHat className={className} />;
      case 'ShieldCheck': return <ShieldCheck className={className} />;
      case 'Briefcase': return <Briefcase className={className} />;
      case 'CheckCircle2': return <CheckCircle2 className={className} />;
      case 'FileSpreadsheet': return <FileSpreadsheet className={className} />;
      case 'Sparkles': return <Sparkles className={className} />;
      case 'Award': return <Award className={className} />;
      case 'Target': return <Target className={className} />;
      default: return <Activity className={className} />;
    }
  };

  const d = data || {};
  const primaryMetric = extractWidgetPrimaryMetric(d, definition);
  const secondaryMetric = extractWidgetSecondaryMetric(d);

  // ─────────────────────────────────────────────────────────────────────────────
  // 1. SMALL FOOTPRINT (1x1 Compact Apple KPI Pulse)
  // ─────────────────────────────────────────────────────────────────────────────
  if (size === 'sm') {
    return (
      <div className="h-full flex flex-col justify-between">
        <div className="flex items-center justify-between">
          <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400 uppercase tracking-wider truncate pr-6">
            {definition.title}
          </span>
          <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            {renderIcon(definition.iconName, 'w-3.5 h-3.5')}
          </div>
        </div>

        <div className="my-auto py-1">
          <div className="text-xl sm:text-2xl font-black tracking-tight text-slate-900 dark:text-white leading-none">
            {primaryMetric}
          </div>
          <div className="flex items-center gap-1 mt-1.5 text-[10.5px] font-bold text-emerald-600 dark:text-emerald-400">
            <ArrowUpRight className="w-3 h-3" />
            <span>{secondaryMetric.text}</span>
          </div>
          {d.avgWaitTime && (
            <div className="text-[10px] text-blue-600 dark:text-blue-400 font-medium mt-1">
              Avg Wait: {d.avgWaitTime}
            </div>
          )}
        </div>

        <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[10px] text-slate-400 truncate">
          <span className="truncate">{definition.sublabel}</span>
          {d.breakdown ? (
            <span className="font-semibold text-slate-700 dark:text-slate-300 shrink-0 ml-1">
              Done: {d.breakdown.done}
            </span>
          ) : (
            <span className="font-medium text-emerald-600 dark:text-emerald-400 shrink-0 ml-1">Live</span>
          )}
        </div>
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 2. MEDIUM FOOTPRINT (2x1 Dual Metric + Sparkline / Sub-Breakdown)
  // ─────────────────────────────────────────────────────────────────────────────
  if (size === 'md') {
    return (
      <div className="h-full flex flex-col justify-between">
        <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/5 pb-1.5">
          <div className="flex items-center gap-2 min-w-0 pr-2">
            <div className="w-7 h-7 rounded-lg bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
              {renderIcon(definition.iconName, 'w-3.5 h-3.5')}
            </div>
            <div className="min-w-0">
              <h4 className="text-xs font-bold text-slate-900 dark:text-white leading-tight truncate">
                {definition.title}
              </h4>
              <p className="text-[10px] text-slate-400 dark:text-slate-500 truncate">
                {definition.sublabel}
              </p>
            </div>
          </div>
          <span className="px-2 py-0.5 rounded-full text-[9.5px] font-bold bg-emerald-50 dark:bg-emerald-950/40 text-emerald-600 dark:text-emerald-400 border border-emerald-200/60 dark:border-emerald-800/60 shrink-0">
            Real-Time
          </span>
        </div>

        <div className="grid grid-cols-2 gap-3 my-auto py-1">
          <div>
            <div className="text-lg sm:text-xl font-black text-slate-900 dark:text-white leading-tight">
              {primaryMetric}
            </div>
            <div className="text-[10px] text-slate-400 font-medium">Primary Measure</div>
          </div>
          <div className="border-l border-slate-100 dark:border-white/5 pl-3">
            <div className="text-sm font-bold text-emerald-600 dark:text-emerald-400 leading-tight">
              {secondaryMetric.text}
            </div>
            <div className="text-[10px] text-slate-400 font-medium">Target Variance</div>
          </div>
        </div>

        {/* Dynamic sub-elements */}
        {d.chairs && (
          <div className="grid grid-cols-4 gap-1.5 pt-1.5 border-t border-slate-100 dark:border-white/5 text-[9.5px]">
            {d.chairs.map((chair: any) => (
              <div key={chair.id} className="p-1 rounded bg-slate-50 dark:bg-white/5 text-center truncate">
                <span className="font-bold text-slate-700 dark:text-slate-200 block truncate text-[9px]">{chair.name}</span>
                <span className={`text-[8.5px] font-semibold ${chair.status === 'in_procedure' ? 'text-amber-500' : chair.status === 'cleaning' ? 'text-blue-500' : 'text-emerald-500'}`}>
                  {chair.status === 'in_procedure' ? 'In Use' : chair.status === 'cleaning' ? 'Sanitizing' : 'Free'}
                </span>
              </div>
            ))}
          </div>
        )}

        {d.stations && (
          <div className="grid grid-cols-6 gap-1 pt-1.5 border-t border-slate-100 dark:border-white/5 text-[9px]">
            {d.stations.map((st: any) => (
              <div key={st.station} className="p-0.5 rounded bg-slate-50 dark:bg-white/5 text-center truncate">
                <span className="font-bold text-slate-700 dark:text-slate-200 block text-[8.5px]">St {st.station}</span>
                <span className="text-[8px] text-emerald-600 truncate">{st.remaining}</span>
              </div>
            ))}
          </div>
        )}

        {d.breakdown && (
          <div className="flex items-center justify-between text-[10px] text-slate-500 pt-1.5 border-t border-slate-100 dark:border-white/5">
            <span>Done: <strong className="text-emerald-600">{d.breakdown.done}</strong></span>
            <span>In-Chair: <strong className="text-amber-600">{d.breakdown.inChair}</strong></span>
            <span>Pending: <strong className="text-blue-600">{d.breakdown.pending}</strong></span>
            <span>Canc: <strong className="text-rose-500">{d.breakdown.cancelled}</strong></span>
          </div>
        )}

        {!d.chairs && !d.stations && !d.breakdown && (
          <div className="pt-1.5 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[10px] text-slate-400">
            <span className="truncate pr-2">{definition.description.slice(0, 48)}...</span>
            <ExternalLink className="w-2.5 h-2.5 text-slate-400 shrink-0" />
          </div>
        )}
      </div>
    );
  }

  // ─────────────────────────────────────────────────────────────────────────────
  // 3. LARGE FOOTPRINT (2x2 / 4x2 Deep Command Deck)
  // ─────────────────────────────────────────────────────────────────────────────
  return (
    <div className="h-full flex flex-col justify-between">
      <div className="flex items-center justify-between border-b border-slate-100 dark:border-white/5 pb-2.5">
        <div className="flex items-center gap-2.5">
          <div className="w-8 h-8 rounded-xl bg-emerald-500/10 text-emerald-600 dark:text-emerald-400 flex items-center justify-center shrink-0">
            {renderIcon(definition.iconName, 'w-4 h-4')}
          </div>
          <div>
            <h3 className="text-sm font-extrabold text-slate-900 dark:text-white leading-tight">
              {definition.title}
            </h3>
            <p className="text-[10.5px] text-slate-400 dark:text-slate-500">
              {definition.description}
            </p>
          </div>
        </div>
        <span className="px-2.5 py-1 rounded-full text-[10px] font-bold bg-[#008069] text-white shadow-2xs">
          Executive Cockpit
        </span>
      </div>

      <div className="py-3 flex-1 flex flex-col justify-center">
        {d.chairs ? (
          <div className="grid grid-cols-2 gap-2 text-xs">
            {d.chairs.map((chair: any) => (
              <div key={chair.id} className="p-2 rounded-xl border border-slate-200/60 dark:border-white/10 bg-slate-50/60 dark:bg-white/5 flex items-center justify-between">
                <div>
                  <span className="font-bold text-slate-800 dark:text-white block">{chair.name}</span>
                  <span className="text-[10px] text-slate-400">{chair.doctor} • {chair.procedure}</span>
                </div>
                <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white dark:bg-slate-800 border text-emerald-600 dark:text-emerald-400">
                  {chair.duration}
                </span>
              </div>
            ))}
          </div>
        ) : d.queue ? (
          <div className="space-y-1.5">
            {d.queue.map((item: any, i: number) => (
              <div key={i} className="flex items-center justify-between p-2 rounded-lg bg-slate-50/80 dark:bg-white/5 text-xs">
                <span className="font-bold text-slate-800 dark:text-white">{item.name}</span>
                <span className="text-[11px] text-slate-500">{item.procedure}</span>
                <span className="px-2 py-0.5 rounded text-[9.5px] font-bold bg-emerald-100 dark:bg-emerald-950 text-emerald-700 dark:text-emerald-300">
                  {item.status}
                </span>
              </div>
            ))}
          </div>
        ) : d.units ? (
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-2 text-xs">
            {d.units.map((unit: any, i: number) => (
              <div key={i} className="p-2 rounded-lg border border-slate-200/60 dark:border-white/10 bg-slate-50/50 dark:bg-white/5">
                <div className="font-bold text-slate-800 dark:text-white">{unit.unit}</div>
                <div className="text-[10px] text-slate-400">{unit.type} • {unit.sqft} sqft</div>
                <div className="text-[11px] font-semibold text-emerald-600 mt-1">{unit.price}</div>
              </div>
            ))}
          </div>
        ) : (
          <div className="p-4 rounded-xl bg-slate-50/60 dark:bg-white/5 border border-dashed border-slate-200 dark:border-white/10 flex items-center justify-around text-center">
            <div>
              <div className="text-2xl font-black text-slate-900 dark:text-white">
                {primaryMetric}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Primary Output</div>
            </div>
            <div className="h-8 w-px bg-slate-200 dark:border-white/10" />
            <div>
              <div className="text-lg font-bold text-emerald-600 dark:text-emerald-400">
                {secondaryMetric.text}
              </div>
              <div className="text-[10px] text-slate-400 mt-0.5">Velocity</div>
            </div>
          </div>
        )}
      </div>

      <div className="pt-2 border-t border-slate-100 dark:border-white/5 flex items-center justify-between text-[10px] text-slate-400">
        <span>Continuous Real-Time Telemetry</span>
        <span className="font-mono text-slate-500">Auto-Refreshed</span>
      </div>
    </div>
  );
};
