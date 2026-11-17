'use client';

export function formatCompactMoney(amount: number, currency: 'INR' | 'AED' | string = 'INR'): string {
  const safeAmount = Number.isFinite(amount) ? amount : 0;
  if (currency === 'AED') {
    if (Math.abs(safeAmount) >= 1_000_000) return `AED ${(safeAmount / 1_000_000).toFixed(2)}M`;
    if (Math.abs(safeAmount) >= 1_000) return `AED ${(safeAmount / 1_000).toFixed(1)}K`;
    return `AED ${Math.round(safeAmount).toLocaleString('en-US')}`;
  }
  if (Math.abs(safeAmount) >= 10_000_000) return `₹${(safeAmount / 10_000_000).toFixed(2)} Cr`;
  if (Math.abs(safeAmount) >= 100_000) return `₹${(safeAmount / 100_000).toFixed(2)} L`;
  return `₹${Math.round(safeAmount).toLocaleString('en-IN')}`;
}

export function formatMoney(amount: number, currency: 'INR' | 'AED' | string = 'INR'): string {
  const safeAmount = Number.isFinite(amount) ? Math.round(amount) : 0;
  if (currency === 'AED') return `AED ${safeAmount.toLocaleString('en-US')}`;
  return `₹${safeAmount.toLocaleString('en-IN')}`;
}

export function escapeHtml(value: string | number | boolean | null | undefined): string {
  const str = String(value ?? '');
  return str
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function sanitizeCsvCell(value: string | number | boolean | null | undefined): string {
  let str = String(value ?? '');
  if (/^[=+\-@\t\r]/.test(str)) {
    str = `'${str}`;
  }
  const escaped = str.replace(/"/g, '""');
  return `"${escaped}"`;
}

export function exportSafeCsv(
  filename: string,
  headers: string[],
  rows: (string | number | boolean | null | undefined)[][]
): void {
  if (typeof window === 'undefined') return;
  const csvLines = [
    headers.map(sanitizeCsvCell).join(','),
    ...rows.map((row) => row.map(sanitizeCsvCell).join(','))
  ];
  const blob = new Blob(['\uFEFF' + csvLines.join('\r\n')], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const link = document.createElement('a');
  link.href = url;
  link.setAttribute('download', filename.endsWith('.csv') ? filename : `${filename}.csv`);
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

export function openPrintableHtml(title: string, bodyHtml: string): boolean {
  if (typeof window === 'undefined') return false;
  const printWindow = window.open('', '_blank', 'width=900,height=1050');
  if (!printWindow) return false;
  const safeTitle = escapeHtml(title);
  printWindow.document.open();
  printWindow.document.write(`<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <title>${safeTitle}</title>
  <style>
    * { box-sizing: border-box; }
    body {
      font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, Inter, sans-serif;
      color: #111827;
      background: #ffffff;
      margin: 0;
      padding: 32px;
      line-height: 1.5;
    }
    .doc-shell { max-width: 820px; margin: 0 auto; border: 1px solid #e5e7eb; border-radius: 14px; padding: 28px 32px; }
    .doc-header { display: flex; justify-content: space-between; align-items: flex-start; border-bottom: 2px solid #059669; padding-bottom: 16px; margin-bottom: 20px; }
    .doc-brand { font-size: 20px; font-weight: 800; color: #064e3b; letter-spacing: -0.02em; }
    .doc-sub { font-size: 12px; color: #6b7280; margin-top: 2px; }
    .doc-meta { text-align: right; font-size: 12px; color: #374151; }
    .section-title { font-size: 12px; font-weight: 700; text-transform: uppercase; letter-spacing: 0.06em; color: #059669; margin: 20px 0 8px; }
    table { width: 100%; border-collapse: collapse; margin-top: 8px; font-size: 13px; }
    th, td { padding: 9px 10px; border-bottom: 1px solid #e5e7eb; text-align: left; }
    th { background: #f9fafb; font-weight: 600; color: #374151; }
    .text-right { text-align: right; }
    .total-row td { font-weight: 800; font-size: 14px; background: #ecfdf5; color: #064e3b; border-top: 2px solid #10b981; }
    .grid-2 { display: grid; grid-template-columns: 1fr 1fr; gap: 14px; background: #f9fafb; padding: 14px; border-radius: 10px; font-size: 13px; }
    .badge { display: inline-block; padding: 2px 8px; border-radius: 999px; background: #d1fae5; color: #065f46; font-size: 11px; font-weight: 700; }
    .footer-note { margin-top: 24px; padding-top: 12px; border-top: 1px dashed #d1d5db; font-size: 11px; color: #6b7280; }
    @media print { body { padding: 0; } .doc-shell { border: none; padding: 12px; } .no-print { display: none; } }
  </style>
</head>
<body>
  <div class="doc-shell">
    ${bodyHtml}
  </div>
  <script>
    window.addEventListener('load', function () {
      setTimeout(function () { window.focus(); window.print(); }, 200);
    });
  </script>
</body>
</html>`);
  printWindow.document.close();
  return true;
}

export function formatHoldCountdown(holdExpiresAt?: string | null, nowMs: number = Date.now()): string | null {
  if (!holdExpiresAt) return null;
  const target = new Date(holdExpiresAt).getTime();
  if (!Number.isFinite(target)) return null;
  const diff = target - nowMs;
  if (diff <= 0) return 'Hold Expired';
  const totalSec = Math.floor(diff / 1000);
  const hrs = Math.floor(totalSec / 3600);
  const mins = Math.floor((totalSec % 3600) / 60);
  const secs = totalSec % 60;
  if (hrs > 0) return `${hrs}h ${String(mins).padStart(2, '0')}m left`;
  return `${mins}m ${String(secs).padStart(2, '0')}s left`;
}

export function buildWhatsAppUrl(phone: string | undefined | null, text: string): string | null {
  const digits = String(phone || '').replace(/\D/g, '');
  if (!digits || digits.length < 7) return null;
  return `https://wa.me/${digits}?text=${encodeURIComponent(text)}`;
}

export function extractErrorMessage(err: unknown, fallback = 'Operation failed. Please verify inputs and try again.'): string {
  if (!err) return fallback;
  if (typeof err === 'object') {
    const anyErr = err as {
      response?: { data?: { error?: string; message?: string } };
      message?: string;
    };
    return anyErr.response?.data?.error || anyErr.response?.data?.message || anyErr.message || fallback;
  }
  return String(err);
}
