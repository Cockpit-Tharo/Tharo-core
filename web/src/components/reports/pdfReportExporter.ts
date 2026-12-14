import jsPDF from 'jspdf';
import type {
  ReportChartSeries,
  ReportKpiDelta,
  ReportSection,
  ReportSubsection,
  ReportTableData,
  VerticalReportPayload,
} from './reportClientTypes';

export function toPdfSafeText(raw: string): string {
  return String(raw || '')
    .replace(/₹\s*/g, 'INR ')
    .replace(/[–—]/g, '-')
    .replace(/·/g, '|')
    .replace(/≤/g, '<=')
    .replace(/≥/g, '>=')
    .replace(/[^\x20-\x7E\n]/g, ' ')
    .replace(/[ \t]{2,}/g, ' ')
    .trim();
}

function hexToRgb(hex: string): [number, number, number] {
  const clean = hex.replace('#', '').trim();
  if (clean.length === 3) {
    const r = parseInt(clean[0] + clean[0], 16);
    const g = parseInt(clean[1] + clean[1], 16);
    const b = parseInt(clean[2] + clean[2], 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  if (clean.length === 6) {
    const r = parseInt(clean.slice(0, 2), 16);
    const g = parseInt(clean.slice(2, 4), 16);
    const b = parseInt(clean.slice(4, 6), 16);
    if (!Number.isNaN(r) && !Number.isNaN(g) && !Number.isNaN(b)) return [r, g, b];
  }
  return [15, 118, 110];
}

function formatCompactChartVal(
  val: number,
  valueFormat?: 'currency' | 'number' | 'percent'
): string {
  const num = Number(val || 0);
  if (valueFormat === 'percent') return `${Math.round(num)}%`;
  if (valueFormat === 'currency') {
    const abs = Math.abs(num);
    const prefix = num < 0 ? '-' : '';
    if (abs >= 100000) return `${prefix}INR ${(abs / 100000).toFixed(1)}L`;
    if (abs >= 1000) return `${prefix}INR ${(abs / 1000).toFixed(0)}k`;
    return `${prefix}INR ${Math.round(abs)}`;
  }
  return Math.round(num).toLocaleString('en-IN');
}

export async function exportVerticalReportToPdf(
  report: VerticalReportPayload,
  visibleSectionIds?: string[]
): Promise<void> {
  const doc = new jsPDF({
    orientation: 'portrait',
    unit: 'mm',
    format: 'a4',
    compress: true,
  });

  const pageWidth = 210;
  const pageHeight = 297;
  const marginX = 14;
  const contentWidth = pageWidth - marginX * 2;
  const bottomLimit = pageHeight - 16;
  let y = 16;

  const ensureSpace = (neededMm: number) => {
    if (y + neededMm > bottomLimit) {
      doc.addPage();
      y = 16;
    }
  };

  // Header Banner
  doc.setFillColor(15, 118, 110); // Teal-700
  doc.roundedRect(marginX, y, contentWidth, 24, 2.5, 2.5, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(14);
  const scopeTitle =
    report.scope === 'week'
      ? 'Weekly Operations Report'
      : report.scope === 'month'
        ? 'Monthly Operations Report'
        : report.scope === 'quarter'
          ? 'Quarterly Operations Report'
          : 'Annual Operations Report';
  doc.text(toPdfSafeText(`${report.businessName} - ${scopeTitle}`), marginX + 5, y + 8.5);

  doc.setFont('helvetica', 'normal');
  doc.setFontSize(9);
  doc.text(
    toPdfSafeText(`Branch: ${report.branchName}  |  Period: ${report.periodLabel}`),
    marginX + 5,
    y + 15
  );
  doc.text(
    toPdfSafeText(`Compared Against: ${report.previousPeriodLabel}`),
    marginX + 5,
    y + 20
  );

  y += 30;

  const renderKpisGrid = (kpis: ReportKpiDelta[]) => {
    if (!kpis || kpis.length === 0) return;
    const cols = Math.min(kpis.length, 4);
    const gap = 3;
    const cardW = (contentWidth - gap * (cols - 1)) / cols;
    const cardH = 19;

    for (let i = 0; i < kpis.length; i += cols) {
      ensureSpace(cardH + 3);
      const rowSlice = kpis.slice(i, i + cols);
      rowSlice.forEach((kpi, colIdx) => {
        const x = marginX + colIdx * (cardW + gap);
        doc.setFillColor(248, 250, 252);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(x, y, cardW, cardH, 2, 2, 'FD');

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        doc.setTextColor(100, 116, 139);
        doc.text(toPdfSafeText(kpi.label).slice(0, 28), x + 2.5, y + 5);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10.5);
        doc.setTextColor(15, 23, 42);
        doc.text(toPdfSafeText(kpi.formattedValue).slice(0, 22), x + 2.5, y + 11.2);

        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7);
        if (kpi.isSnapshot) {
          doc.setTextColor(71, 85, 105);
          doc.text('Current Snapshot', x + 2.5, y + 16);
        } else {
          const pctStr = kpi.deltaPct !== null ? ` (${kpi.deltaPct >= 0 ? '+' : ''}${kpi.deltaPct}%)` : '';
          if (kpi.direction === 'up') doc.setTextColor(15, 118, 110);
          else if (kpi.direction === 'down') doc.setTextColor(190, 18, 60);
          else doc.setTextColor(100, 116, 139);
          doc.text(toPdfSafeText(`${kpi.deltaAbsoluteFormatted}${pctStr}`).slice(0, 30), x + 2.5, y + 16);
        }
      });
      y += cardH + 3;
    }
  };

  const renderNarratives = (lines: string[]) => {
    if (!lines || lines.length === 0) return;
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.setTextColor(51, 65, 85);
    for (const line of lines) {
      const wrapped = doc.splitTextToSize(toPdfSafeText(`- ${line}`), contentWidth - 4);
      ensureSpace(wrapped.length * 4.3 + 2);
      doc.text(wrapped, marginX + 2, y);
      y += wrapped.length * 4.3 + 1.5;
    }
    y += 1.5;
  };

  const renderCharts = async (charts: ReportChartSeries[] | undefined) => {
    if (!charts || charts.length === 0) return;
    for (const chart of charts) {
      if (!chart.data || chart.data.length === 0 || chart.seriesKeys.length === 0) continue;

      const labelKey =
        Object.keys(chart.data[0]).find((k) => typeof chart.data[0][k] === 'string') ||
        Object.keys(chart.data[0])[0] ||
        'bucket';

      const maxVal = Math.max(
        1,
        ...chart.data.flatMap((row) =>
          chart.seriesKeys.map((s) => Math.max(0, Number(row[s.key] || 0)))
        )
      );

      if (chart.kind === 'horizontal_bar') {
        const rows = chart.data.slice(0, 8);
        const rowH = Math.max(7.5, chart.seriesKeys.length * 4 + 3);
        const legendH = 6;
        const boxH = 10 + legendH + rows.length * rowH + 4;
        ensureSpace(boxH + 8);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(30, 41, 59);
        doc.text(toPdfSafeText(chart.title), marginX, y + 3.5);
        y += 5;

        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(marginX, y, contentWidth, boxH, 2, 2, 'FD');

        // Legend row
        let legX = marginX + 4;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        for (const s of chart.seriesKeys) {
          const [r, g, b] = hexToRgb(s.color);
          doc.setFillColor(r, g, b);
          doc.rect(legX, y + 3.5, 2.5, 2.5, 'F');
          doc.setTextColor(71, 85, 105);
          const lbl = toPdfSafeText(s.label);
          doc.text(lbl, legX + 4, y + 5.6);
          legX += doc.getTextWidth(lbl) + 10;
        }

        const labelColW = 42;
        const valColW = 24;
        const barAreaX = marginX + labelColW + 4;
        const barAreaW = contentWidth - labelColW - valColW - 10;
        let curY = y + 10 + legendH;

        for (const row of rows) {
          doc.setFont('helvetica', 'normal');
          doc.setFontSize(7.5);
          doc.setTextColor(51, 65, 85);
          doc.text(toPdfSafeText(String(row[labelKey] || '')).slice(0, 24), marginX + 4, curY + 3);

          chart.seriesKeys.forEach((s, sIdx) => {
            const rawV = Math.max(0, Number(row[s.key] || 0));
            const barW = Math.max(rawV > 0 ? 1.5 : 0, (rawV / maxVal) * barAreaW);
            const [r, g, b] = hexToRgb(s.color);
            const barY = curY + sIdx * 3.6;

            doc.setFillColor(241, 245, 249);
            doc.rect(barAreaX, barY, barAreaW, 2.8, 'F');
            if (barW > 0) {
              doc.setFillColor(r, g, b);
              doc.rect(barAreaX, barY, barW, 2.8, 'F');
            }
            doc.setFontSize(7);
            doc.setTextColor(71, 85, 105);
            doc.text(
              toPdfSafeText(formatCompactChartVal(rawV, chart.valueFormat)),
              marginX + contentWidth - 4,
              barY + 2.4,
              { align: 'right' }
            );
          });
          curY += rowH;
        }

        y += boxH + 4;
      } else {
        // Vertical / Grouped Bar Vector Chart
        const rows = chart.data.slice(0, 12);
        const boxH = 58;
        ensureSpace(boxH + 10);

        doc.setFont('helvetica', 'bold');
        doc.setFontSize(9);
        doc.setTextColor(30, 41, 59);
        doc.text(toPdfSafeText(chart.title), marginX, y + 3.5);
        y += 5;

        doc.setFillColor(255, 255, 255);
        doc.setDrawColor(226, 232, 240);
        doc.roundedRect(marginX, y, contentWidth, boxH, 2, 2, 'FD');

        // Legend row
        let legX = marginX + 4;
        doc.setFont('helvetica', 'normal');
        doc.setFontSize(7.5);
        for (const s of chart.seriesKeys) {
          const [r, g, b] = hexToRgb(s.color);
          doc.setFillColor(r, g, b);
          doc.rect(legX, y + 3.5, 2.5, 2.5, 'F');
          doc.setTextColor(71, 85, 105);
          const lbl = toPdfSafeText(s.label);
          doc.text(lbl, legX + 4, y + 5.6);
          legX += doc.getTextWidth(lbl) + 10;
        }

        const plotLeft = marginX + 20;
        const plotRight = marginX + contentWidth - 5;
        const plotTop = y + 11;
        const plotBottom = y + boxH - 10;
        const plotW = plotRight - plotLeft;
        const plotH = plotBottom - plotTop;

        // Horizontal gridlines + Y-axis labels (0, 50%, 100%)
        doc.setFontSize(6.8);
        doc.setTextColor(100, 116, 139);
        [0, 0.5, 1].forEach((ratio) => {
          const gy = plotBottom - ratio * plotH;
          doc.setDrawColor(226, 232, 240);
          doc.setLineWidth(0.2);
          doc.line(plotLeft, gy, plotRight, gy);
          doc.text(
            toPdfSafeText(formatCompactChartVal(maxVal * ratio, chart.valueFormat)),
            plotLeft - 2,
            gy + 1,
            { align: 'right' }
          );
        });

        const groupW = plotW / Math.max(rows.length, 1);
        const seriesCount = chart.seriesKeys.length;
        const barW = Math.min(7, Math.max(2, (groupW * 0.72) / Math.max(seriesCount, 1)));
        const barsBlockW = barW * seriesCount + Math.max(0, seriesCount - 1) * 0.8;

        rows.forEach((row, idx) => {
          const groupStartX = plotLeft + idx * groupW + (groupW - barsBlockW) / 2;
          chart.seriesKeys.forEach((s, sIdx) => {
            const rawV = Math.max(0, Number(row[s.key] || 0));
            const h = rawV > 0 ? Math.max(1, (rawV / maxVal) * plotH) : 0;
            if (h > 0) {
              const [r, g, b] = hexToRgb(s.color);
              doc.setFillColor(r, g, b);
              doc.rect(groupStartX + sIdx * (barW + 0.8), plotBottom - h, barW, h, 'F');
            }
          });

          const xLabel = toPdfSafeText(String(row[labelKey] || '')).slice(0, rows.length > 8 ? 6 : 11);
          doc.setFontSize(6.6);
          doc.setTextColor(71, 85, 105);
          doc.text(xLabel, plotLeft + idx * groupW + groupW / 2, plotBottom + 4.2, { align: 'center' });
        });

        y += boxH + 4;
      }
    }
  };

  const renderTable = (table: ReportTableData | undefined) => {
    if (!table || table.rows.length === 0) return;
    const cols = table.columns;
    const colW = contentWidth / Math.max(cols.length, 1);
    const maxTextW = Math.max(colW - 4, 8);

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(8);
    const headerWrappedCols: string[][] = cols.map((col) =>
      doc.splitTextToSize(toPdfSafeText(col.label), maxTextW) as string[]
    );
    const maxHeaderLines = Math.max(1, ...headerWrappedCols.map((lines) => Math.max(1, lines.length)));
    const headerHeight = Math.max(7, maxHeaderLines * 3.6 + 2.6);

    ensureSpace(headerHeight + 7);
    doc.setFillColor(241, 245, 249);
    doc.rect(marginX, y, contentWidth, headerHeight, 'F');
    doc.setTextColor(51, 65, 85);
    cols.forEach((col, cIdx) => {
      const x = marginX + cIdx * colW + (col.align === 'right' ? colW - 2 : 2);
      const lines = headerWrappedCols[cIdx] || [toPdfSafeText(col.label)];
      doc.text(lines, x, y + 4.4, {
        align: col.align === 'right' ? 'right' : 'left',
      });
    });
    y += headerHeight;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8);
    for (const row of table.rows) {
      const wrappedCells: string[][] = cols.map((col) =>
        doc.splitTextToSize(toPdfSafeText(String(row[col.key] ?? '-')), maxTextW) as string[]
      );
      const maxRowLines = Math.max(1, ...wrappedCells.map((lines) => Math.max(1, lines.length)));
      const rowHeight = Math.max(6, maxRowLines * 3.6 + 2.4);

      ensureSpace(rowHeight + 0.5);
      doc.setDrawColor(226, 232, 240);
      doc.line(marginX, y + rowHeight, marginX + contentWidth, y + rowHeight);
      doc.setTextColor(30, 41, 59);
      cols.forEach((col, cIdx) => {
        const x = marginX + cIdx * colW + (col.align === 'right' ? colW - 2 : 2);
        const lines = wrappedCells[cIdx] || ['-'];
        doc.text(lines, x, y + 4.1, { align: col.align === 'right' ? 'right' : 'left' });
      });
      y += rowHeight;
    }
    y += 4;
  };

  const selectedIds = visibleSectionIds && visibleSectionIds.length > 0
    ? new Set(visibleSectionIds)
    : null;
  const sectionsToRender: ReportSection[] = selectedIds
    ? report.sections.filter((s) => selectedIds.has(s.id))
    : report.sections;

  for (const section of sectionsToRender) {
    ensureSpace(26);
    doc.setDrawColor(15, 118, 110);
    doc.setLineWidth(0.5);
    doc.line(marginX, y, marginX + contentWidth, y);
    y += 5;

    doc.setFont('helvetica', 'bold');
    doc.setFontSize(12);
    doc.setTextColor(15, 23, 42);
    doc.text(toPdfSafeText(section.title), marginX, y);
    y += 4.5;

    doc.setFont('helvetica', 'normal');
    doc.setFontSize(8.5);
    doc.setTextColor(100, 116, 139);
    const subtitleLines = doc.splitTextToSize(toPdfSafeText(section.subtitle || ''), contentWidth) as string[];
    if (subtitleLines.length > 0) {
      doc.text(subtitleLines, marginX, y);
      y += subtitleLines.length * 3.9 + 1.5;
    } else {
      y += 2;
    }

    renderKpisGrid(section.kpis);
    renderNarratives(section.narratives);
    await renderCharts(section.charts);
    renderTable(section.table);

    if (Array.isArray(section.subsections)) {
      for (const sub of section.subsections as ReportSubsection[]) {
        ensureSpace(20);
        doc.setFont('helvetica', 'bold');
        doc.setFontSize(10);
        doc.setTextColor(15, 118, 110);
        const subTitle = sub.badgeText ? `${sub.title} (${sub.badgeText})` : sub.title;
        doc.text(toPdfSafeText(subTitle), marginX, y + 2);
        y += 6;

        renderKpisGrid(sub.kpis);
        renderNarratives(sub.narratives);
        await renderCharts(sub.charts);
        renderTable(sub.table);
      }
    }

    y += 3;
  }

  // Footers across all pages
  const totalPages = doc.getNumberOfPages();
  const generatedStr = new Date(report.generatedAt).toLocaleString('en-IN', {
    day: '2-digit',
    month: 'short',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  });
  for (let p = 1; p <= totalPages; p += 1) {
    doc.setPage(p);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(7.5);
    doc.setTextColor(148, 163, 184);
    doc.text(
      toPdfSafeText(`Generated ${generatedStr}  |  Tharo OS Reporting`),
      marginX,
      pageHeight - 8
    );
    doc.text(`Page ${p} of ${totalPages}`, pageWidth - marginX, pageHeight - 8, { align: 'right' });
  }

  const safeSlug = report.branchName.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '') || 'salon';
  doc.save(`${safeSlug}-${report.scope}-report-${report.anchorDate}.pdf`);
}
