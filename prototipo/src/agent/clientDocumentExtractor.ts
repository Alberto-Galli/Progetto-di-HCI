import * as pdfjsLib from 'pdfjs-dist';
import pdfWorkerUrl from 'pdfjs-dist/build/pdf.worker.min.mjs?url';

if (typeof window !== 'undefined' && !pdfjsLib.GlobalWorkerOptions.workerSrc) {
  pdfjsLib.GlobalWorkerOptions.workerSrc = pdfWorkerUrl;
}

export interface ClientPdfExtractionResult {
  extractedText: string;
  pageCount: number;
  charCount: number;
  isLikelyScanned: boolean;
  isPasswordProtected?: boolean;
  error?: string;
}

interface PositionedTextItem {
  str: string;
  x: number;
  y: number;
  width: number;
  height: number;
}

interface TextRow {
  y: number;
  height: number;
  items: PositionedTextItem[];
}

interface RowCell {
  text: string;
  x: number;
  endX: number;
}

const MAX_EXTRACTED_PAGES = 40;
const MIN_TOTAL_CHARS_NATIVE = 40;
const MIN_AVG_CHARS_PER_PAGE_NATIVE = 25;

function escapePipeCell(text: string): string {
  return text.replace(/\|/g, '\\|').trim();
}

/**
 * Groups raw pdf.js text items into horizontal lines sorted top-to-bottom, left-to-right.
 */
function groupItemsIntoRows(items: PositionedTextItem[]): TextRow[] {
  const rows: TextRow[] = [];

  for (const item of items) {
    if (!item.str || !item.str.trim()) continue;
    const tol = Math.max(2.8, item.height * 0.48);

    let matchedRow: TextRow | null = null;
    let bestDist = Infinity;
    for (const row of rows) {
      const dist = Math.abs(row.y - item.y);
      if (dist <= tol && dist < bestDist) {
        bestDist = dist;
        matchedRow = row;
      }
    }

    if (matchedRow) {
      matchedRow.items.push(item);
      matchedRow.height = Math.max(matchedRow.height, item.height);
    } else {
      rows.push({ y: item.y, height: item.height || 10, items: [item] });
    }
  }

  // Sort top-to-bottom (PDF coordinates: higher Y = higher on page)
  rows.sort((a, b) => b.y - a.y);

  for (const row of rows) {
    row.items.sort((a, b) => a.x - b.x);
  }

  return rows;
}

/**
 * Splits a horizontal row into logical cells whenever there is a significant X gap
 * (typical of PDF tables, aligned labels/values, and multi-column consumption breakdowns).
 */
function splitRowIntoCells(row: TextRow): RowCell[] {
  const cells: RowCell[] = [];

  for (const item of row.items) {
    const trimmed = item.str.replace(/\s+/g, ' ').trim();
    if (!trimmed) continue;

    const itemEnd = item.x + (item.width > 0 ? item.width : trimmed.length * item.height * 0.48);
    const prev = cells[cells.length - 1];

    if (!prev) {
      cells.push({ text: trimmed, x: item.x, endX: itemEnd });
      continue;
    }

    const gap = item.x - prev.endX;
    const columnGapThreshold = Math.max(14, row.height * 1.45);

    if (gap >= columnGapThreshold) {
      cells.push({ text: trimmed, x: item.x, endX: itemEnd });
    } else {
      const needsSpace =
        gap > 1.2 &&
        !/[([{\/-]$/.test(prev.text) &&
        !/^[,.;:!?%)\]]/.test(trimmed);
      prev.text = needsSpace ? `${prev.text} ${trimmed}` : `${prev.text}${trimmed}`;
      prev.endX = Math.max(prev.endX, itemEnd);
    }
  }

  return cells;
}

/**
 * Converts a page's rows into clean text, preserving consecutive multi-column blocks
 * as Markdown tables (`| col | col |`) so numbers, amounts, and headers stay aligned.
 */
function formatRowsWithTables(rows: TextRow[]): string {
  const cellRows = rows.map((row) => splitRowIntoCells(row)).filter((c) => c.length > 0);
  const outputLines: string[] = [];

  let i = 0;
  while (i < cellRows.length) {
    // Detect runs of >= 2 consecutive multi-cell rows to render as a Markdown table
    if (cellRows[i].length >= 2) {
      let end = i;
      while (end < cellRows.length && cellRows[end].length >= 2) {
        end++;
      }
      const runLength = end - i;
      if (runLength >= 2) {
        const tableRows = cellRows.slice(i, end);
        const colCount = Math.max(...tableRows.map((r) => r.length));
        const header = tableRows[0];
        const padRow = (cells: RowCell[]) => {
          const vals = cells.map((c) => escapePipeCell(c.text));
          while (vals.length < colCount) vals.push('');
          return `| ${vals.join(' | ')} |`;
        };
        outputLines.push(padRow(header));
        outputLines.push(`| ${Array.from({ length: colCount }, () => '---').join(' | ')} |`);
        for (let r = 1; r < tableRows.length; r++) {
          outputLines.push(padRow(tableRows[r]));
        }
        i = end;
        continue;
      }
    }

    // Normal text line (or single isolated multi-cell line joined cleanly)
    outputLines.push(cellRows[i].map((c) => c.text).join('  '));
    i++;
  }

  return outputLines.join('\n').trim();
}

/**
 * Extracts text, [PAGINA N] markers, and Markdown tables from a PDF directly in the browser
 * using pdf.js, avoiding slow/timeout-prone remote OCR on native PDFs.
 */
export async function extractPdfClientSide(file: Blob): Promise<ClientPdfExtractionResult> {
  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  try {
    const buffer = await file.arrayBuffer();
    if (!buffer || buffer.byteLength === 0) {
      return {
        extractedText: '',
        pageCount: 0,
        charCount: 0,
        isLikelyScanned: true,
        error: 'Il file PDF è vuoto.',
      };
    }

    const data = new Uint8Array(buffer.slice(0));
    loadingTask = pdfjsLib.getDocument({ data });
    const pdfDoc = await loadingTask.promise;
    const totalPages = pdfDoc.numPages;
    const pagesToRead = Math.min(totalPages, MAX_EXTRACTED_PAGES);
    const pageSections: string[] = [];
    let totalAlphaNum = 0;

    for (let pageNum = 1; pageNum <= pagesToRead; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const textContent = await page.getTextContent();

      const items: PositionedTextItem[] = [];
      for (const raw of textContent.items) {
        if (!('str' in raw) || !raw.str) continue;
        const tx = raw.transform as number[];
        const height = Math.hypot(tx[2] || 0, tx[3] || 0) || Math.abs(tx[0] || 0) || 10;
        items.push({
          str: raw.str,
          x: tx[4] ?? 0,
          y: tx[5] ?? 0,
          width: typeof raw.width === 'number' ? raw.width : 0,
          height,
        });
      }

      const rows = groupItemsIntoRows(items);
      const pageText = formatRowsWithTables(rows);
      const alphaNum = (pageText.match(/[a-zA-Z0-9À-ÖØ-öø-ÿ]/g) ?? []).length;
      totalAlphaNum += alphaNum;

      if (pageText) {
        pageSections.push(`[PAGINA ${pageNum}]\n${pageText}`);
      }
    }

    if (totalPages > pagesToRead) {
      pageSections.push(
        `[NOTA] Il documento ha ${totalPages} pagine; sono state estratte localmente le prime ${pagesToRead} pagine.`
      );
    }

    const extractedText = pageSections.join('\n\n').trim();
    const avgChars = pagesToRead > 0 ? totalAlphaNum / pagesToRead : 0;
    const isLikelyScanned =
      totalAlphaNum < MIN_TOTAL_CHARS_NATIVE || avgChars < MIN_AVG_CHARS_PER_PAGE_NATIVE;

    return {
      extractedText,
      pageCount: totalPages,
      charCount: totalAlphaNum,
      isLikelyScanned,
    };
  } catch (err) {
    const name = (err as { name?: string })?.name ?? '';
    const message = err instanceof Error ? err.message : String(err);
    const isPassword = name === 'PasswordException' || /password/i.test(message);
    return {
      extractedText: '',
      pageCount: 0,
      charCount: 0,
      isLikelyScanned: true,
      isPasswordProtected: isPassword,
      error: isPassword
        ? 'Il file PDF è protetto da password. Rimuovi la password prima di caricarlo.'
        : 'Impossibile leggere localmente la struttura del PDF.',
    };
  } finally {
    if (loadingTask) {
      try {
        await loadingTask.destroy();
      } catch {
        // Ignore cleanup errors
      }
    }
  }
}

/**
 * Renders the first pages of a scanned/image-only PDF directly in the browser to JPEG blobs
 * so multimodal vision models receive crisp lightweight images instead of large raw PDFs.
 */
export async function renderPdfPagesToImages(
  file: Blob,
  options?: { maxPages?: number; maxDimensionPx?: number; jpegQuality?: number }
): Promise<Array<{ pageNumber: number; blob: Blob; mimeType: 'image/jpeg' }>> {
  const maxPages = options?.maxPages ?? 4;
  const maxDimensionPx = options?.maxDimensionPx ?? 1600;
  const jpegQuality = options?.jpegQuality ?? 0.82;

  let loadingTask: pdfjsLib.PDFDocumentLoadingTask | null = null;
  const rendered: Array<{ pageNumber: number; blob: Blob; mimeType: 'image/jpeg' }> = [];

  try {
    const buffer = await file.arrayBuffer();
    const data = new Uint8Array(buffer.slice(0));
    loadingTask = pdfjsLib.getDocument({ data });
    const pdfDoc = await loadingTask.promise;
    const count = Math.min(pdfDoc.numPages, maxPages);

    for (let pageNum = 1; pageNum <= count; pageNum++) {
      const page = await pdfDoc.getPage(pageNum);
      const baseViewport = page.getViewport({ scale: 1 });
      const longestSide = Math.max(baseViewport.width, baseViewport.height) || 1;
      const scale = Math.min(2.0, Math.max(1.0, maxDimensionPx / longestSide));
      const viewport = page.getViewport({ scale });

      const canvas = document.createElement('canvas');
      canvas.width = Math.max(1, Math.floor(viewport.width));
      canvas.height = Math.max(1, Math.floor(viewport.height));
      const ctx = canvas.getContext('2d');
      if (!ctx) continue;

      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, canvas.width, canvas.height);

      await page.render({ canvas, canvasContext: ctx, viewport }).promise;

      const blob = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((res) => resolve(res), 'image/jpeg', jpegQuality);
      });

      if (blob && blob.size > 0) {
        rendered.push({ pageNumber: pageNum, blob, mimeType: 'image/jpeg' });
      }
    }
  } catch {
    return [];
  } finally {
    if (loadingTask) {
      try {
        await loadingTask.destroy();
      } catch {
        // Ignore cleanup errors
      }
    }
  }

  return rendered;
}
