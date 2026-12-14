import { apiClient } from '@/lib/api';
import { SalonFormSubmission, SalonFormTemplate } from '@/types/salon';

export const humanizeFormFieldKey = (key: string): string => {
  const cleaned = key
    .replace(/([a-z])([A-Z])/g, '$1 $2')
    .replace(/[_-]+/g, ' ')
    .trim();
  return cleaned ? cleaned.charAt(0).toUpperCase() + cleaned.slice(1) : 'Response';
};

const escapeHtml = (input: string): string =>
  input
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');

/**
 * Prints a formatted consultation & consent record after fetching the latest signature state.
 */
export async function printSalonFormSubmission(
  submission: SalonFormSubmission,
  template?: SalonFormTemplate | null,
  onSynced?: (updated: SalonFormSubmission) => void
): Promise<void> {
  let subToPrint = submission;
  try {
    const fresh = await apiClient<{ success: boolean; submission: SalonFormSubmission }>(
      `/api/salon/forms/submissions/${submission._id}`
    );
    if (fresh?.success && fresh.submission) {
      subToPrint = fresh.submission;
      if (
        fresh.submission.status !== submission.status ||
        fresh.submission.signatureData !== submission.signatureData
      ) {
        onSynced?.(fresh.submission);
      }
    }
  } catch {
    // Fallback to already-loaded submission payload if live sync fails
  }

  const fieldMetaMap = new Map<string, string>();
  (template?.fields || []).forEach((f) => {
    if (f.id && f.label) fieldMetaMap.set(f.id, f.label);
  });

  const answerRows =
    subToPrint.answers && Object.keys(subToPrint.answers).length > 0
      ? Object.entries(subToPrint.answers)
          .map(([key, val], idx) => {
            const label = fieldMetaMap.get(key) || humanizeFormFieldKey(key);
            const displayVal =
              typeof val === 'boolean' ? (val ? 'YES' : 'NO') : String(val || '—');
            return `<tr><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;color:#334155;">${idx + 1}. ${escapeHtml(label)}</td><td style="padding:8px 10px;border-bottom:1px solid #e2e8f0;font-weight:700;text-align:right;color:#0f172a;">${escapeHtml(displayVal)}</td></tr>`;
          })
          .join('')
      : `<tr><td colspan="2" style="padding:12px;color:#64748b;text-align:center;">${subToPrint.status === 'pending' ? 'Awaiting client responses via phone link.' : 'Standard consent declarations acknowledged by client.'}</td></tr>`;

  const safeSignatureImg =
    subToPrint.signatureData && /^data:image\/(png|jpeg|jpg|webp|gif);base64,[A-Za-z0-9+/=]+$/i.test(subToPrint.signatureData.trim())
      ? subToPrint.signatureData.trim()
      : null;

  const signatureBlock = safeSignatureImg
    ? `<img id="sig-img" src="${safeSignatureImg}" alt="Client Signature" style="display:block;margin:0 auto;max-height:110px;max-width:100%;object-fit:contain;" />`
    : subToPrint.signatureData
    ? `<div style="font-family:Georgia,serif;font-style:italic;font-size:20px;font-weight:700;color:#0f766e;">${escapeHtml(subToPrint.signatureData)}</div>`
    : `<div style="padding:14px 0;font-size:12.5px;color:#64748b;">Awaiting Client E-Signature</div>`;

  const allergyBlock =
    subToPrint.allergyDetails && subToPrint.allergyDetails.length > 0
      ? `<div style="margin:14px 0;padding:12px 14px;border-radius:10px;background:#fff1f2;border:1px solid #fecdd3;color:#9f1239;"><strong>Allergy / Sensitivity Declarations:</strong> ${escapeHtml(subToPrint.allergyDetails.join(', '))}</div>`
      : '';

  const htmlDoc = `<!doctype html>
<html>
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(subToPrint.formTitle)} — ${escapeHtml(subToPrint.clientName)}</title>
    <style>
      body { font-family: -apple-system, BlinkMacSystemFont, "Segoe UI", Roboto, sans-serif; color: #0f172a; margin: 28px; }
      .card { max-width: 720px; margin: 0 auto; border: 1px solid #cbd5e1; border-radius: 14px; padding: 24px; }
      .grid { display: grid; grid-template-columns: 1fr 1fr; gap: 12px; background: #f8fafc; border: 1px solid #e2e8f0; border-radius: 10px; padding: 14px; margin: 16px 0; font-size: 13px; }
      table { width: 100%; border-collapse: collapse; font-size: 13px; margin-top: 8px; }
      .sig-box { margin-top: 18px; padding: 14px; border: 1px solid #cbd5e1; border-radius: 10px; text-align: center; background: #ffffff; }
      @media print { body { margin: 0; } .card { border: none; } }
    </style>
  </head>
  <body>
    <div class="card">
      <div style="display:flex;justify-content:space-between;align-items:flex-start;border-bottom:1px solid #e2e8f0;padding-bottom:14px;">
        <div>
          <h1 style="margin:0;font-size:18px;">${escapeHtml(subToPrint.formTitle)}</h1>
          <div style="font-size:12px;color:#64748b;margin-top:4px;">Official Digital Consultation &amp; Consent Record</div>
        </div>
        <div style="font-size:11px;font-weight:700;padding:4px 10px;border-radius:999px;background:${subToPrint.status === 'pending' ? '#fffbeb' : subToPrint.status === 'flagged' ? '#fff1f2' : '#ecfdf5'};color:${subToPrint.status === 'pending' ? '#b45309' : subToPrint.status === 'flagged' ? '#be123c' : '#047857'};border:1px solid ${subToPrint.status === 'pending' ? '#fde68a' : subToPrint.status === 'flagged' ? '#fecdd3' : '#a7f3d0'};">
          ${escapeHtml(subToPrint.status.toUpperCase())}
        </div>
      </div>
      ${allergyBlock}
      <div class="grid">
        <div><div style="color:#64748b;font-size:11px;">Client</div><strong>${escapeHtml(subToPrint.clientName)}</strong><br/>${escapeHtml(subToPrint.clientPhone)}</div>
        <div><div style="color:#64748b;font-size:11px;">Attending Stylist</div><strong>${escapeHtml(subToPrint.stylistName)}</strong><br/>${escapeHtml(subToPrint.category)}</div>
        <div><div style="color:#64748b;font-size:11px;">Submitted On</div><strong>${subToPrint.status !== 'pending' && subToPrint.submittedAt ? escapeHtml(new Date(subToPrint.submittedAt).toLocaleString('en-IN')) : 'Pending Signature'}</strong></div>
        <div><div style="color:#64748b;font-size:11px;">Consent Validity</div><strong>${subToPrint.expiresAt ? escapeHtml(new Date(subToPrint.expiresAt).toLocaleDateString('en-IN')) : subToPrint.status === 'pending' ? '6 Months from Sign' : '6 Months'}</strong></div>
      </div>
      <h3 style="font-size:13px;margin:16px 0 6px;">Client Declarations</h3>
      <table><tbody>${answerRows}</tbody></table>
      ${subToPrint.notes ? `<div style="margin-top:14px;padding:12px;border-radius:10px;background:#f8fafc;border:1px solid #e2e8f0;font-size:12.5px;"><strong>Notes:</strong> ${escapeHtml(subToPrint.notes)}</div>` : ''}
      <div class="sig-box">
        <div style="font-size:11px;color:#64748b;margin-bottom:8px;text-align:left;">Client E-Signature Verification · Audit #${escapeHtml(subToPrint._id.slice(-8).toUpperCase())}</div>
        ${signatureBlock}
      </div>
    </div>
  </body>
</html>`;

  const printTargetDocument = (docWin: Window, onCleanup?: () => void) => {
    let printed = false;
    const executePrint = () => {
      if (printed) return;
      printed = true;
      if (onCleanup) {
        docWin.addEventListener('afterprint', onCleanup, { once: true });
      }
      docWin.focus();
      docWin.print();
      if (onCleanup) {
        window.setTimeout(onCleanup, 2000);
      }
    };
    const img = docWin.document.getElementById('sig-img') as HTMLImageElement | null;
    if (img && !img.complete) {
      img.addEventListener('load', executePrint, { once: true });
      img.addEventListener('error', executePrint, { once: true });
      window.setTimeout(executePrint, 800);
    } else {
      docWin.requestAnimationFrame(() => {
        docWin.requestAnimationFrame(executePrint);
      });
    }
  };

  const win = window.open('', '_blank', 'width=820,height=920');
  if (!win) {
    // Popup blocked: print formatted submission record via an inline hidden iframe instead of blank host window
    const existingFrame = document.getElementById('salon-print-submission-frame');
    if (existingFrame && existingFrame.parentNode) {
      existingFrame.parentNode.removeChild(existingFrame);
    }
    const iframe = document.createElement('iframe');
    iframe.id = 'salon-print-submission-frame';
    iframe.setAttribute('aria-hidden', 'true');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    document.body.appendChild(iframe);

    const frameWin = iframe.contentWindow;
    const frameDoc = iframe.contentDocument || frameWin?.document;
    if (frameWin && frameDoc) {
      frameDoc.open();
      frameDoc.write(htmlDoc);
      frameDoc.close();
      const removeFrame = () => {
        if (iframe.parentNode) iframe.parentNode.removeChild(iframe);
      };
      printTargetDocument(frameWin, removeFrame);
    }
    return;
  }

  win.document.open();
  win.document.write(htmlDoc);
  win.document.close();
  printTargetDocument(win);
}
