import type { DocumentItem, TagItem } from '../types/app';

function escapeHtml(text: string): string {
  return text
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function isSafePrintUrl(url?: string): url is string {
  if (!url) return false;
  const trimmed = url.trim();
  return (
    trimmed.startsWith('blob:') ||
    trimmed.startsWith('/documents/') ||
    trimmed.startsWith('https://') ||
    trimmed.startsWith('http://')
  );
}

/**
 * Triggers a real browser print dialog for either:
 * - A real local uploaded file (PDF/image/TXT via validated fileUrl) in a hidden iframe
 * - A mock document rendered into a clean, print-ready HTML layout in a sandboxed iframe
 */
export function printDocumentItem(
  doc: DocumentItem,
  folderName: string,
  assignedTags: TagItem[]
): void {
  const safeFileUrl = isSafePrintUrl(doc.fileUrl) ? doc.fileUrl.trim() : undefined;

  // Real local PDF -> load directly into hidden iframe and invoke print
  if (safeFileUrl && (doc.format === 'PDF' || doc.mimeType === 'application/pdf')) {
    const iframe = document.createElement('iframe');
    iframe.style.position = 'fixed';
    iframe.style.right = '0';
    iframe.style.bottom = '0';
    iframe.style.width = '0';
    iframe.style.height = '0';
    iframe.style.border = '0';
    iframe.src = safeFileUrl;
    iframe.onload = () => {
      try {
        iframe.contentWindow?.focus();
        iframe.contentWindow?.print();
      } catch {
        window.open(safeFileUrl, '_blank', 'noopener,noreferrer');
      }
      window.setTimeout(() => iframe.remove(), 30000);
    };
    document.body.appendChild(iframe);
    return;
  }

  const isLocalImage =
    Boolean(safeFileUrl) &&
    (doc.format === 'PNG' ||
      doc.format === 'JPEG' ||
      doc.format === 'WEBP' ||
      Boolean(doc.mimeType?.startsWith('image/')));

  const tagsHtml =
    assignedTags.length > 0
      ? assignedTags
          .map(
            (t) =>
              `<span style="display:inline-block;padding:3px 10px;border-radius:999px;font-size:12px;font-weight:600;background:${escapeHtml(t.color)}20;color:${escapeHtml(t.color)};border:1px solid ${escapeHtml(t.color)}44;margin-right:6px;">${escapeHtml(t.name)}</span>`
          )
          .join('')
      : '<span style="color:#666;font-size:12px;">Nessun tag</span>';

  const bodyContent =
    isLocalImage && safeFileUrl
      ? `<div style="margin-top:20px;text-align:center;"><img src="${escapeHtml(safeFileUrl)}" alt="${escapeHtml(doc.name)}" style="max-width:100%;max-height:700px;border-radius:8px;border:1px solid #e5e5e5;" /></div>`
      : `<div style="margin-top:20px;line-height:1.7;font-size:15px;white-space:pre-wrap;color:#222;">${escapeHtml(
          doc.extractedText || doc.summary || doc.excerptBody
        )}</div>`;

  const highlightHtml = doc.highlightedClause
    ? `<div style="margin-top:20px;padding:14px 16px;background:#fff8dc;border-left:4px solid #e0a800;border-radius:0 8px 8px 0;">
        <div style="font-size:11px;font-weight:700;text-transform:uppercase;color:#8a5b00;margin-bottom:4px;">Passaggio evidenziato</div>
        <div style="font-size:14px;color:#1f1f1f;">${escapeHtml(doc.highlightedClause)}</div>
      </div>`
    : '';

  const html = `<!doctype html>
<html lang="it">
  <head>
    <meta charset="utf-8" />
    <title>${escapeHtml(doc.name)}</title>
    <style>
      body { font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; color: #141414; margin: 36px; }
      .header { border-bottom: 2px solid #0f6b52; padding-bottom: 14px; margin-bottom: 20px; }
      .brand { font-size: 12px; text-transform: uppercase; letter-spacing: 0.08em; color: #0f6b52; font-weight: 700; }
      h1 { margin: 6px 0 4px; font-size: 24px; }
      .meta { display: grid; grid-template-columns: repeat(2, minmax(0, 1fr)); gap: 8px 20px; background: #f7f7f7; padding: 14px 16px; border-radius: 12px; font-size: 13px; }
      .meta strong { color: #555; }
    </style>
  </head>
  <body>
    <div class="header">
      <div class="brand">Housedoc · Scheda Documento</div>
      <h1>${escapeHtml(doc.excerptTitle || doc.name)}</h1>
      <div style="font-size:13px;color:#616161;">${escapeHtml(doc.name)} · ${escapeHtml(doc.format)} · ${escapeHtml(doc.size)}</div>
    </div>
    <div class="meta">
      <div><strong>Cartella:</strong> ${escapeHtml(folderName)}</div>
      <div><strong>Archiviato il:</strong> ${escapeHtml(doc.archivedAt)}</div>
      <div><strong>Scadenza:</strong> ${escapeHtml(doc.expirationDate || 'Nessuna scadenza')}</div>
      <div><strong>Tag:</strong> ${tagsHtml}</div>
    </div>
    ${bodyContent}
    ${highlightHtml}
  </body>
</html>`;

  const iframe = document.createElement('iframe');
  iframe.style.position = 'fixed';
  iframe.style.right = '0';
  iframe.style.bottom = '0';
  iframe.style.width = '0';
  iframe.style.height = '0';
  iframe.style.border = '0';
  iframe.setAttribute('sandbox', 'allow-modals allow-same-origin');

  let printTriggered = false;
  const runPrint = () => {
    if (printTriggered) return;
    printTriggered = true;
    try {
      iframe.contentWindow?.focus();
      iframe.contentWindow?.print();
    } finally {
      window.setTimeout(() => iframe.remove(), 30000);
    }
  };

  iframe.onload = () => {
    const img = iframe.contentDocument?.querySelector('img');
    if (img && !img.complete) {
      img.addEventListener('load', runPrint, { once: true });
      img.addEventListener('error', runPrint, { once: true });
      window.setTimeout(runPrint, 2500);
      return;
    }
    window.setTimeout(runPrint, 100);
  };

  iframe.srcdoc = html;
  document.body.appendChild(iframe);
}
