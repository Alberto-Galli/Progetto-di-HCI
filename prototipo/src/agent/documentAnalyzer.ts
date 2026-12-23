import { GoogleGenAI, type Decisions } from '@google/genai';
import type { DocumentFormat, DocumentScanIssue, DocumentScanReport } from '../types/app';

export interface AnalyzedFileMetadata {
  cleanTitle: string;
  format: DocumentFormat;
  sizeLabel: string;
  category: string;
  summary: string;
  expiryDate: string | null;
  expiryLabel?: string;
  highlightedClause?: string;
  extractedText?: string;
  pageCount?: number;
  readStatus: 'ok' | 'warning' | 'unreadable' | 'too_large';
  readErrorMessage?: string;
  scanReport?: DocumentScanReport;
}

interface ServerAnalyzeResponse {
  title?: string;
  category?: string;
  summary?: string;
  expiryDate?: string | null;
  expiryLabel?: string | null;
  highlightedClause?: string;
  extractedText?: string;
  pageCount?: number;
  readStatus?: 'ok' | 'warning' | 'unreadable';
  readErrorMessage?: string;
  scanReport?: DocumentScanReport;
}

const ACCEPTED_EXTENSIONS = ['.pdf', '.png', '.jpg', '.jpeg', '.webp', '.txt'];
const IMAGE_COMPRESSION_THRESHOLD_BYTES = 1.4 * 1024 * 1024;
const IMAGE_MAX_DIMENSION_PX = 2048;
const IMAGE_JPEG_QUALITY = 0.85;
const MAX_REMOTE_PAYLOAD_BYTES = 3.5 * 1024 * 1024;
const ANALYSIS_TIMEOUT_MS = 25000;

const EXTRACTION_MODEL_CHAIN = [
  'gemini-2.5-flash',
  'gemini-3.5-flash-lite',
  'gemini-3.8-flash',
] as const;

const RETRYABLE_ERROR_RE =
  /404|NOT_FOUND|503|UNAVAILABLE|429|overloaded|high demand|no longer available/i;

const CATEGORY_LABELS: Record<string, string> = {
  contratto_locazione: 'Contratto di locazione',
  bolletta_utenza: 'Bolletta / Utenza',
  manutenzione: 'Manutenzione',
  polizza_assicurazione: 'Polizza assicurativa',
  documento_identita: 'Documento d’identità',
  fiscale_tributi: 'Fiscale / Tributi',
  altro: 'Documento',
};

const VALID_ISSUE_KINDS = new Set<DocumentScanIssue['kind']>([
  'readability',
  'missing_data',
  'inconsistency',
  'deadline',
  'clause',
]);

const VALID_ISSUE_SEVERITIES = new Set<DocumentScanIssue['severity']>([
  'info',
  'warning',
  'error',
]);

export function isSupportedUploadFile(file: File): boolean {
  const lower = file.name.toLowerCase();
  if (ACCEPTED_EXTENSIONS.some((ext) => lower.endsWith(ext))) return true;
  if (file.type === 'application/pdf' || file.type === 'text/plain') return true;
  if (file.type.startsWith('image/')) return true;
  return false;
}

export function formatFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${Math.max(1, Math.round(bytes / 1024))} KB`;
  return `${(bytes / (1024 * 1024)).toFixed(1).replace('.', ',')} MB`;
}

export function detectFormat(file: File): DocumentFormat {
  const lower = file.name.toLowerCase();
  if (lower.endsWith('.pdf') || file.type === 'application/pdf') return 'PDF';
  if (lower.endsWith('.png') || file.type === 'image/png') return 'PNG';
  if (lower.endsWith('.webp') || file.type === 'image/webp') return 'WEBP';
  if (lower.endsWith('.txt') || file.type === 'text/plain') return 'TXT';
  return 'JPEG';
}

export function cleanFileTitle(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || fileName;
}

function defaultCategoryForFormat(format: DocumentFormat): string {
  if (format === 'PDF') return 'Documento PDF';
  if (format === 'TXT') return 'Nota di testo';
  return 'Immagine';
}

function extractFallbackExpiryDate(sourceText: string): string | null {
  if (!sourceText) return null;
  const isoNear = sourceText.match(/scadenz[^\n]{0,40}?(\d{4}-\d{2}-\d{2})/i);
  if (isoNear?.[1]) return isoNear[1];
  const itNear = sourceText.match(
    /(?:scadenz|entro\s+il|valid[oa]\s+fino\s+al)[^\n]{0,40}?(\d{1,2})[\/.-](\d{1,2})[\/.-](\d{4})/i
  );
  if (itNear) {
    const [, dd, mm, yyyy] = itNear;
    return `${yyyy}-${mm.padStart(2, '0')}-${dd.padStart(2, '0')}`;
  }
  const anyIso = sourceText.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
  if (anyIso?.[1]) return anyIso[1];
  return null;
}

function resolveMimeType(file: File, format: DocumentFormat): string {
  if (file.type) return file.type;
  if (format === 'PDF') return 'application/pdf';
  if (format === 'PNG') return 'image/png';
  if (format === 'WEBP') return 'image/webp';
  if (format === 'TXT') return 'text/plain';
  return 'image/jpeg';
}

function blobToBase64(blob: Blob): Promise<string> {
  return new Promise((resolve, reject) => {
    const reader = new FileReader();
    reader.onload = () => {
      const result = String(reader.result ?? '');
      const commaIdx = result.indexOf(',');
      resolve(commaIdx >= 0 ? result.slice(commaIdx + 1) : result);
    };
    reader.onerror = () => reject(reader.error ?? new Error('Errore lettura file'));
    reader.readAsDataURL(blob);
  });
}

function loadImageElement(file: Blob): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => {
      URL.revokeObjectURL(url);
      resolve(img);
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      reject(new Error('Impossibile decodificare l’immagine per la compressione'));
    };
    img.src = url;
  });
}

/**
 * Compresses large JPEG/PNG/WEBP images (> 1.4 MB) client-side via <canvas>
 * resizing the longest side to 2048px and encoding as JPEG 0.85.
 * Returns the original file unchanged if compression fails or doesn't save bytes.
 */
async function compressImageIfNeeded(
  file: File,
  format: DocumentFormat,
  originalMimeType: string
): Promise<{ blob: Blob; mimeType: string }> {
  const isCompressibleImage = format === 'JPEG' || format === 'PNG' || format === 'WEBP';
  if (!isCompressibleImage || file.size <= IMAGE_COMPRESSION_THRESHOLD_BYTES) {
    return { blob: file, mimeType: originalMimeType };
  }

  try {
    const canvas = document.createElement('canvas');
    const ctx = canvas.getContext('2d');
    if (!ctx) return { blob: file, mimeType: originalMimeType };

    let sourceWidth = 0;
    let sourceHeight = 0;
    let drawSource: CanvasImageSource;
    let cleanup: (() => void) | undefined;

    if (typeof createImageBitmap === 'function') {
      const bitmap = await createImageBitmap(file);
      sourceWidth = bitmap.width;
      sourceHeight = bitmap.height;
      drawSource = bitmap;
      cleanup = () => bitmap.close();
    } else {
      const img = await loadImageElement(file);
      sourceWidth = img.naturalWidth || img.width;
      sourceHeight = img.naturalHeight || img.height;
      drawSource = img;
    }

    try {
      if (sourceWidth <= 0 || sourceHeight <= 0) {
        return { blob: file, mimeType: originalMimeType };
      }

      const maxDim = Math.max(sourceWidth, sourceHeight);
      const scale = maxDim > IMAGE_MAX_DIMENSION_PX ? IMAGE_MAX_DIMENSION_PX / maxDim : 1;
      const targetWidth = Math.max(1, Math.round(sourceWidth * scale));
      const targetHeight = Math.max(1, Math.round(sourceHeight * scale));

      canvas.width = targetWidth;
      canvas.height = targetHeight;

      // White background prevents black transparency artifacts when encoding PNG/WEBP -> JPEG
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, targetWidth, targetHeight);
      ctx.drawImage(drawSource, 0, 0, targetWidth, targetHeight);

      const compressed = await new Promise<Blob | null>((resolve) => {
        canvas.toBlob((result) => resolve(result), 'image/jpeg', IMAGE_JPEG_QUALITY);
      });

      if (compressed && compressed.size > 0 && compressed.size < file.size) {
        return { blob: compressed, mimeType: 'image/jpeg' };
      }
    } finally {
      cleanup?.();
    }
  } catch {
    // Keep original image on any canvas failure
  }

  return { blob: file, mimeType: originalMimeType };
}

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = window.setTimeout(() => reject(new Error('TIMEOUT')), ms);
    promise
      .then((val) => {
        window.clearTimeout(timer);
        resolve(val);
      })
      .catch((err) => {
        window.clearTimeout(timer);
        reject(err);
      });
  });
}

function getNoulScore(answer: unknown): number | null {
  if (!answer || typeof answer !== 'object') return null;
  const candidate = answer as { type?: string; noul?: unknown };
  if (
    candidate.type === 'noul' &&
    typeof candidate.noul === 'number' &&
    Number.isFinite(candidate.noul)
  ) {
    return Math.min(1, Math.max(0, candidate.noul));
  }
  return null;
}

function getChoiceValue(answer: unknown): string | null {
  if (!answer || typeof answer !== 'object') return null;
  const candidate = answer as { type?: string; choice?: unknown };
  if (candidate.type === 'choice' && typeof candidate.choice === 'string' && candidate.choice.trim()) {
    return candidate.choice.trim();
  }
  return null;
}

function normalizeExpiryDate(value: unknown): string | null {
  if (typeof value !== 'string') return null;
  const trimmed = value.trim();
  if (!trimmed || trimmed.toLowerCase() === 'null') return null;
  if (/^\d{4}-\d{2}-\d{2}$/.test(trimmed)) return trimmed;
  return null;
}

function normalizeIssues(raw: unknown): DocumentScanIssue[] {
  if (!Array.isArray(raw)) return [];
  const out: DocumentScanIssue[] = [];
  for (const item of raw) {
    if (!item || typeof item !== 'object') continue;
    const rec = item as Record<string, unknown>;
    const kind = String(rec.kind ?? '').trim() as DocumentScanIssue['kind'];
    const severity = String(rec.severity ?? '').trim() as DocumentScanIssue['severity'];
    const message = String(rec.message ?? '').trim();
    if (!VALID_ISSUE_KINDS.has(kind) || !VALID_ISSUE_SEVERITIES.has(severity) || !message) {
      continue;
    }
    const issue: DocumentScanIssue = { kind, severity, message };
    if (typeof rec.page === 'number' && Number.isInteger(rec.page) && rec.page > 0) {
      issue.page = rec.page;
    }
    out.push(issue);
  }
  return out;
}

function mergeIssues(
  stage1Issues: DocumentScanIssue[],
  stage2Issues: DocumentScanIssue[]
): DocumentScanIssue[] {
  const stage2Kinds = new Set(stage2Issues.map((i) => i.kind));
  const merged: DocumentScanIssue[] = [];

  for (const issue of stage1Issues) {
    if (stage2Kinds.has(issue.kind)) continue;
    merged.push(issue);
  }

  const seen = new Set(merged.map((i) => `${i.kind}|${i.severity}|${i.message.toLowerCase()}`));
  for (const issue of stage2Issues) {
    const key = `${issue.kind}|${issue.severity}|${issue.message.toLowerCase()}`;
    if (!seen.has(key)) {
      seen.add(key);
      merged.push(issue);
    }
  }

  return merged;
}

function parseJsonObject(rawText: string): Record<string, unknown> | null {
  const cleaned = rawText
    .trim()
    .replace(/^```(?:json)?\s*/i, '')
    .replace(/\s*```$/i, '')
    .trim();

  try {
    const parsed: unknown = JSON.parse(cleaned);
    if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
      return parsed as Record<string, unknown>;
    }
  } catch {
    // Fall through to brace slice
  }

  const start = cleaned.indexOf('{');
  const end = cleaned.lastIndexOf('}');
  if (start >= 0 && end > start) {
    try {
      const parsed: unknown = JSON.parse(cleaned.slice(start, end + 1));
      if (parsed && typeof parsed === 'object' && !Array.isArray(parsed)) {
        return parsed as Record<string, unknown>;
      }
    } catch {
      return null;
    }
  }

  return null;
}

function buildStage2Prompt(
  fileName: string,
  scanReport: DocumentScanReport,
  isText: boolean,
  rawText?: string
): string {
  const stage1Hints: string[] = [];
  if (scanReport.hasTables) {
    stage1Hints.push(
      'Attenzione: la pre-analisi ha rilevato tabelle/prospetti dati. Trascrivi OGNI singola tabella integralmente in sintassi Markdown (`| Colonna | Colonna |`) senza omettere righe, colonne o totali.'
    );
  }
  if (scanReport.hasScanOrOcrIssues) {
    stage1Hints.push(
      'Attenzione: la pre-analisi ha rilevato possibili difetti di scansione/OCR. Non inventare cifre o parole incerte: scrivi [ILLEGGIBILE] dove non sei sicuro e segnala il punto in `issues`.'
    );
  }
  if (scanReport.hasMissingOrAnomalousData) {
    stage1Hints.push(
      'Attenzione: verifica con cura eventuali dati mancanti, campi vuoti, firme assenti o incongruenze tra importi/date e riportali in `issues`.'
    );
  }
  if (scanReport.hasUrgentDeadlineOrCriticalClause) {
    stage1Hints.push(
      'Attenzione: evidenzia con precisione eventuali scadenze imminenti, penali, rinnovi automatici o clausole vincolanti in `expiryDate`, `expiryLabel`, `highlightedClause` e `issues`.'
    );
  }

  const hintsBlock =
    stage1Hints.length > 0 ? `\nINDICAZIONI PRE-ANALISI:\n- ${stage1Hints.join('\n- ')}\n` : '';
  const textBlock =
    isText && rawText
      ? `\nCONTENUTO DEL FILE DI TESTO (${fileName}):\n${rawText.slice(0, 24000)}\n`
      : `\nNome file: ${fileName}\n`;

  return `Sei un esperto di analisi documentale e trascrizione fedele di documenti domestici, contratti, bollette, manutenzioni, polizze e atti italiani.
Analizza l'intero documento allegato e rispondi ESCLUSIVAMENTE con un JSON valido (senza markdown esterno o backtick) con questa struttura esatta:
{
  "title": "titolo breve e chiaro in italiano",
  "category": "categoria specifica in italiano (es. Contratto di locazione, Bolletta luce, Bolletta gas, Manutenzione caldaia, Polizza assicurativa, Documento d’identità, Fiscale / Tributi, Documento)",
  "summary": "riassunto chiaro di 2-3 frasi in italiano con parti coinvolte, oggetto, importi principali e scadenze rilevanti",
  "expiryDate": "YYYY-MM-DD oppure null se non presente",
  "expiryLabel": "etichetta specifica in italiano (es. Scadenza pagamento, Fine prima durata contratto, Prossima revisione caldaia, Scadenza documento) oppure null",
  "highlightedClause": "singola clausola chiave, importo totale o scadenza critica riportata fedelmente, oppure null",
  "pageCount": 1,
  "extractedText": "TRASCRIZIONE COMPLETA E FEDELE di tutto il documento",
  "issues": [
    {
      "kind": "readability | missing_data | inconsistency | deadline | clause",
      "severity": "info | warning | error",
      "message": "descrizione sintetica e utile in italiano",
      "page": 1
    }
  ]
}

REGOLE FONDAMENTALI PER "extractedText":
1. Trascrivi TUTTO il testo leggibile del documento, parola per parola, senza riassumere o tagliare sezioni.
2. Organizza sempre il testo con marcatori di pagina espliciti: [PAGINA 1], [PAGINA 2], ecc., preservando titoli e paragrafi.
3. OGNI tabella, prospetto consumi, dettaglio costi, riepilogo IVA o elenco incolonnato DEVE essere trascritto fedelmente come tabella Markdown (\`| Colonna 1 | Colonna 2 |\\n| --- | --- |\\n| ... |\`), mantenendo OGNI riga, colonna, subtotale e totale.
4. Conserva esatti e verificati tutti i codici e riferimenti: POD, PDR, IBAN, codici avviso PagoPA, Codice Fiscale, Partita IVA, numeri contratto/polizza, date e importi con valuta.
5. Se un testo o una cifra è davvero illeggibile, scrivi [ILLEGGIBILE] e inserisci un elemento in \`issues\` con \`kind: "readability"\`. Non inventare mai numeri o date.
6. \`pageCount\` deve essere un numero intero >= 1 coerente con il numero effettivo di pagine/immagini.
7. \`issues\` deve contenere solo segnalazioni reali e utili (lascia [] se il documento è pulito e completo).
${hintsBlock}${textBlock}`;
}

function mapServerResponse(
  parsed: ServerAnalyzeResponse,
  params: {
    cleanTitle: string;
    format: DocumentFormat;
    sizeLabel: string;
    defaultCategory: string;
    rawText?: string;
    fallbackExpiryDate: string | null;
  }
): AnalyzedFileMetadata {
  const { cleanTitle, format, sizeLabel, defaultCategory, rawText, fallbackExpiryDate } = params;
  const isTxt = format === 'TXT' && typeof rawText === 'string';

  const extractedText = isTxt
    ? rawText!.trim() || (typeof parsed.extractedText === 'string' ? parsed.extractedText.trim() : '')
    : typeof parsed.extractedText === 'string'
      ? parsed.extractedText.trim()
      : '';

  const readStatus: AnalyzedFileMetadata['readStatus'] = isTxt
    ? 'ok'
    : parsed.readStatus === 'unreadable' || parsed.readStatus === 'warning' || parsed.readStatus === 'ok'
      ? parsed.readStatus
      : extractedText.length >= 15
        ? 'ok'
        : 'unreadable';

  const expiryDate = normalizeExpiryDate(parsed.expiryDate) ?? (isTxt ? fallbackExpiryDate : null);
  const expiryLabel =
    typeof parsed.expiryLabel === 'string' &&
    parsed.expiryLabel.trim() &&
    parsed.expiryLabel.trim().toLowerCase() !== 'null'
      ? parsed.expiryLabel.trim()
      : undefined;
  const highlightedClause =
    typeof parsed.highlightedClause === 'string' &&
    parsed.highlightedClause.trim() &&
    parsed.highlightedClause.trim().toLowerCase() !== 'null'
      ? parsed.highlightedClause.trim()
      : undefined;

  const pageCount =
    typeof parsed.pageCount === 'number' && Number.isFinite(parsed.pageCount)
      ? Math.max(0, Math.round(parsed.pageCount))
      : extractedText
        ? 1
        : 0;

  const readErrorMessage =
    readStatus === 'unreadable'
      ? parsed.readErrorMessage?.trim() ||
        'Non è stato possibile leggere il contenuto del file. Carica una scansione più nitida o un PDF leggibile.'
      : parsed.readErrorMessage?.trim() || undefined;

  return {
    cleanTitle: parsed.title?.trim() || cleanTitle,
    format,
    sizeLabel,
    category: parsed.category?.trim() || defaultCategory,
    summary:
      parsed.summary?.trim() ||
      (isTxt
        ? rawText!.replace(/\s+/g, ' ').trim().slice(0, 220)
        : `Documento ${format} (${sizeLabel}) caricato dal dispositivo locale.`),
    expiryDate,
    ...(expiryLabel ? { expiryLabel } : {}),
    ...(highlightedClause ? { highlightedClause } : {}),
    extractedText,
    pageCount,
    readStatus,
    ...(readErrorMessage ? { readErrorMessage } : {}),
    ...(parsed.scanReport ? { scanReport: parsed.scanReport } : {}),
  };
}

async function runLocalTwoStagePipeline(params: {
  apiKey: string;
  fileName: string;
  cleanTitle: string;
  format: DocumentFormat;
  mimeType: string;
  sizeLabel: string;
  defaultCategory: string;
  rawText?: string;
  base64Data?: string;
}): Promise<AnalyzedFileMetadata> {
  const {
    apiKey,
    fileName,
    cleanTitle,
    format,
    mimeType,
    sizeLabel,
    defaultCategory,
    rawText,
    base64Data,
  } = params;

  const ai = new GoogleGenAI({ apiKey });
  const isText = format === 'TXT' && typeof rawText === 'string' && rawText.trim().length > 0;

  // --- Stage 1: gemini-decision-2 fast pre-screening ---
  let stage1Ran = false;
  let isReadableScore = 1;
  let hasScanOrOcrIssues = false;
  let hasTables = false;
  let hasMissingOrAnomalousData = false;
  let hasUrgentDeadlineOrCriticalClause = false;
  let detectedCategory: string | undefined;
  const stage1Issues: DocumentScanIssue[] = [];

  try {
    const decisionInput: Array<Decisions.DecisionInputContent> = [];
    if (isText && rawText) {
      decisionInput.push({
        type: 'text',
        text: `Nome file: ${fileName}\n\n${rawText.slice(0, 12000)}`,
      });
    } else if (base64Data && format === 'PDF') {
      decisionInput.push({
        type: 'document',
        data: base64Data,
        mime_type: mimeType,
      });
      decisionInput.push({
        type: 'text',
        text: `Nome file: ${fileName}`,
      });
    } else if (base64Data) {
      decisionInput.push({
        type: 'image',
        data: base64Data,
        mime_type: mimeType,
      });
      decisionInput.push({
        type: 'text',
        text: `Nome file: ${fileName}`,
      });
    }

    const decisionResponse = await ai.decisions.create({
      api_version: 'v1beta',
      model: 'gemini-decision-2',
      input: decisionInput,
      questions: {
        is_readable: {
          type: 'noul',
          instructions:
            'Il documento o l’immagine è chiaramente leggibile, non vuoto, non corrotto, non troppo sfocato o tagliato e consente di distinguere testo e numeri?',
        },
        has_scan_or_ocr_issues: {
          type: 'noul',
          instructions:
            'Il documento presenta difetti di scansione o OCR (es. testo sfocato, ombre, rotazione, pieghe, timbri sopra i numeri, caratteri ambigui o tagliati)?',
        },
        has_tables: {
          type: 'noul',
          instructions:
            'Il documento contiene una o più tabelle, elenchi strutturati di importi o voci, prospetti consumi, quadri riepilogativi o colonne di dati?',
        },
        has_missing_or_anomalous_data: {
          type: 'noul',
          instructions:
            'Nel documento risultano dati mancanti, campi obbligatori vuoti, firme assenti, date incoerenti, totali discordanti o codici incompleti o anomali?',
        },
        has_urgent_deadline_or_critical_clause: {
          type: 'noul',
          instructions:
            'Il documento contiene una scadenza di pagamento, rinnovo o disdetta urgente o rilevante, penali, clausole vincolanti, rinnovi automatici o condizioni critiche da evidenziare?',
        },
        document_category: {
          type: 'choice',
          instructions:
            'Classifica il documento domestico o amministrativo nella categoria più appropriata.',
          criteria: {
            contratto_locazione:
              'Contratto di affitto, locazione, comodato, proroga o subentro immobiliare',
            bolletta_utenza:
              'Bolletta o fattura di luce, gas, acqua, internet, telefono, rifiuti (TARI) o condominio',
            manutenzione:
              'Rapporto di intervento, revisione caldaia, bollino blu, certificazione impianti o preventivo lavori',
            polizza_assicurazione:
              'Polizza assicurativa casa, auto, vita, RC, rinnovo o quietanza assicurativa',
            documento_identita:
              'Carta d’identità, passaporto, patente, tessera sanitaria, codice fiscale o atto anagrafico',
            fiscale_tributi:
              'F24, dichiarazione dei redditi, IMU, TARI comunale, avviso Agenzia delle Entrate o ricevuta fiscale',
            altro:
              'Qualsiasi altro documento domestico, nota o allegato non rientrante nelle categorie precedenti',
          },
        },
      },
    });

    const answers = decisionResponse.answers ?? {};
    const readable = getNoulScore(answers.is_readable);
    if (readable !== null) {
      stage1Ran = true;
      isReadableScore = readable;
    }

    const scanIssuesScore = getNoulScore(answers.has_scan_or_ocr_issues);
    const tablesScore = getNoulScore(answers.has_tables);
    const missingScore = getNoulScore(answers.has_missing_or_anomalous_data);
    const urgentScore = getNoulScore(answers.has_urgent_deadline_or_critical_clause);
    const categoryKey = getChoiceValue(answers.document_category);

    hasScanOrOcrIssues = scanIssuesScore !== null && scanIssuesScore >= 0.5;
    hasTables = tablesScore !== null && tablesScore >= 0.5;
    hasMissingOrAnomalousData = missingScore !== null && missingScore >= 0.5;
    hasUrgentDeadlineOrCriticalClause = urgentScore !== null && urgentScore >= 0.5;
    if (categoryKey) {
      detectedCategory = CATEGORY_LABELS[categoryKey] ?? categoryKey;
    }

    if (stage1Ran && isReadableScore < 0.45) {
      stage1Issues.push({
        kind: 'readability',
        severity: 'error',
        message: 'Il file risulta illeggibile, vuoto o troppo sfocato.',
      });
    } else if (hasScanOrOcrIssues) {
      stage1Issues.push({
        kind: 'readability',
        severity: 'warning',
        message: 'Rilevati possibili difetti di scansione o nitidezza: verifica numeri e date chiave.',
      });
    }

    if (hasMissingOrAnomalousData) {
      stage1Issues.push({
        kind: 'missing_data',
        severity: 'warning',
        message: 'Possibili dati mancanti, campi incompleti o anomalie rilevate nel documento.',
      });
    }

    if (hasUrgentDeadlineOrCriticalClause) {
      stage1Issues.push({
        kind: 'clause',
        severity: 'info',
        message: 'Presente una scadenza rilevante o una clausola che richiede attenzione.',
      });
    }
  } catch {
    stage1Ran = false;
  }

  const scanReport: DocumentScanReport = {
    scanner: stage1Ran ? 'gemini-decision-2' : 'fallback',
    scannedAt: new Date().toISOString(),
    isReadable: stage1Ran ? isReadableScore >= 0.45 : true,
    readabilityScore: stage1Ran ? Math.round(isReadableScore * 100) / 100 : 1,
    hasScanOrOcrIssues,
    hasTables,
    hasMissingOrAnomalousData,
    hasUrgentDeadlineOrCriticalClause,
    ...(detectedCategory ? { detectedCategory } : {}),
    issues: stage1Issues,
  };

  if (stage1Ran && isReadableScore < 0.45 && format !== 'TXT') {
    return {
      cleanTitle,
      format,
      sizeLabel,
      category: detectedCategory || defaultCategory,
      summary: 'Impossibile leggere il contenuto del file.',
      expiryDate: null,
      extractedText: '',
      pageCount: 0,
      readStatus: 'unreadable',
      readErrorMessage:
        'Il file risulta illeggibile, vuoto o troppo sfocato. Carica una scansione più nitida o un PDF leggibile.',
      scanReport,
    };
  }

  // --- Stage 2: Multimodal full extraction + Markdown tables + page markers ---
  const prompt = buildStage2Prompt(fileName, scanReport, isText, rawText);
  const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [
    { text: prompt },
  ];
  if (!isText && base64Data) {
    parts.push({ inlineData: { data: base64Data, mimeType } });
  }

  let rawModelText = '';
  let lastError: unknown = null;

  for (const modelName of EXTRACTION_MODEL_CHAIN) {
    try {
      const result = await ai.models.generateContent({
        model: modelName,
        contents: [{ role: 'user', parts }],
        config: {
          responseMimeType: 'application/json',
          temperature: 0.1,
        },
      });
      rawModelText = (result.text ?? '').trim();
      lastError = null;
      if (rawModelText) break;
    } catch (err) {
      lastError = err;
      const msg = err instanceof Error ? err.message : String(err);
      if (!RETRYABLE_ERROR_RE.test(msg)) {
        throw err;
      }
    }
  }

  if (!rawModelText) {
    throw lastError ?? new Error('Nessuna risposta dal modello di estrazione.');
  }

  const parsed = parseJsonObject(rawModelText);
  if (!parsed) {
    throw new Error('Risposta di estrazione non interpretabile.');
  }

  const stage2Issues = normalizeIssues(parsed.issues);
  const mergedIssues = mergeIssues(stage1Issues, stage2Issues);
  const finalScanReport: DocumentScanReport = {
    ...scanReport,
    issues: mergedIssues,
  };

  let extractedText = typeof parsed.extractedText === 'string' ? parsed.extractedText.trim() : '';
  if (format === 'TXT' && rawText) {
    extractedText = rawText.trim();
  }

  const hasWarningOrError = mergedIssues.some(
    (issue) => issue.severity === 'warning' || issue.severity === 'error'
  );

  let readStatus: AnalyzedFileMetadata['readStatus'];
  let readErrorMessage: string | undefined;

  if (format === 'TXT') {
    readStatus = 'ok';
  } else if (extractedText.length < 15) {
    readStatus = 'unreadable';
    readErrorMessage =
      'Non è stato possibile estrarre testo leggibile dal file. Verifica che il documento non sia vuoto, protetto da password o troppo sfocato.';
    finalScanReport.isReadable = false;
    finalScanReport.readabilityScore = Math.min(finalScanReport.readabilityScore, 0.35);
  } else if (hasWarningOrError || scanReport.hasScanOrOcrIssues) {
    readStatus = 'warning';
  } else {
    readStatus = 'ok';
  }

  const rawExpiryLabel = typeof parsed.expiryLabel === 'string' ? parsed.expiryLabel.trim() : '';
  const expiryLabel =
    rawExpiryLabel && rawExpiryLabel.toLowerCase() !== 'null' ? rawExpiryLabel : undefined;
  const rawClause =
    typeof parsed.highlightedClause === 'string' ? parsed.highlightedClause.trim() : '';
  const highlightedClause =
    rawClause && rawClause.toLowerCase() !== 'null' ? rawClause : undefined;
  const parsedPageCount =
    typeof parsed.pageCount === 'number' && Number.isFinite(parsed.pageCount)
      ? Math.max(0, Math.round(parsed.pageCount))
      : extractedText
        ? 1
        : 0;

  return {
    cleanTitle: String(parsed.title ?? '').trim() || cleanTitle,
    format,
    sizeLabel,
    category: String(parsed.category ?? '').trim() || detectedCategory || defaultCategory,
    summary:
      String(parsed.summary ?? '').trim() ||
      (isText && rawText
        ? rawText.replace(/\s+/g, ' ').trim().slice(0, 220)
        : `Documento ${format} (${sizeLabel}) caricato dal dispositivo locale.`),
    expiryDate:
      normalizeExpiryDate(parsed.expiryDate) ??
      (format === 'TXT' ? extractFallbackExpiryDate(`${fileName}\n${rawText ?? ''}`) : null),
    ...(expiryLabel ? { expiryLabel } : {}),
    ...(highlightedClause ? { highlightedClause } : {}),
    extractedText,
    pageCount: readStatus === 'unreadable' ? 0 : Math.max(1, parsedPageCount),
    readStatus,
    ...(readErrorMessage ? { readErrorMessage } : {}),
    scanReport: finalScanReport,
  };
}

/**
 * Runs the 2-stage Document AI pipeline (gemini-decision-2 pre-screening +
 * multimodal full extraction with page markers and Markdown tables).
 * Tries `/api/analyze-document` first, then falls back to `VITE_GEMINI_API_KEY` locally.
 * Never silently reports `readStatus: 'ok'` when a PDF or image could not be read.
 */
export async function analyzeUploadedFile(file: File): Promise<AnalyzedFileMetadata> {
  const format = detectFormat(file);
  const cleanTitle = cleanFileTitle(file.name);
  const sizeLabel = formatFileSize(file.size);
  const defaultCategory = defaultCategoryForFormat(format);
  const originalMimeType = resolveMimeType(file, format);

  let rawText: string | undefined;
  if (format === 'TXT') {
    try {
      rawText = await file.text();
    } catch {
      rawText = '';
    }
  }

  const fallbackExpiryDate = extractFallbackExpiryDate(`${file.name}\n${rawText ?? ''}`);

  const buildTxtFallback = (summaryOverride?: string): AnalyzedFileMetadata => ({
    cleanTitle,
    format,
    sizeLabel,
    category: defaultCategory,
    summary:
      summaryOverride ||
      (rawText && rawText.trim()
        ? rawText.replace(/\s+/g, ' ').trim().slice(0, 220)
        : `Nota di testo (${sizeLabel}) caricata dal dispositivo locale.`),
    expiryDate: fallbackExpiryDate,
    extractedText: rawText ?? '',
    pageCount: 1,
    readStatus: 'ok',
  });

  const buildUnreadableFallback = (message: string): AnalyzedFileMetadata => ({
    cleanTitle,
    format,
    sizeLabel,
    category: defaultCategory,
    summary: 'Contenuto del documento non estratto automaticamente.',
    expiryDate: fallbackExpiryDate,
    extractedText: '',
    pageCount: 0,
    readStatus: 'unreadable',
    readErrorMessage: message,
  });

  // For TXT files exceeding remote payload limit, keep local text immediately with readStatus 'ok'
  if (format === 'TXT' && file.size > MAX_REMOTE_PAYLOAD_BYTES) {
    return buildTxtFallback();
  }

  // Client-side compression for large images (> 1.4 MB) before checking remote payload limit
  let payloadBlob: Blob = file;
  let effectiveMimeType = originalMimeType;
  if (format !== 'TXT' && format !== 'PDF') {
    const compressed = await compressImageIfNeeded(file, format, originalMimeType);
    payloadBlob = compressed.blob;
    effectiveMimeType = compressed.mimeType;
  }

  // Remote payload limit check (3.5 MB after compression)
  if (format !== 'TXT' && payloadBlob.size > MAX_REMOTE_PAYLOAD_BYTES) {
    return {
      cleanTitle,
      format,
      sizeLabel,
      category: defaultCategory,
      summary: `Il file (${sizeLabel}) supera il limite di analisi automatica di 3,5 MB.`,
      expiryDate: fallbackExpiryDate,
      extractedText: '',
      pageCount: 0,
      readStatus: 'too_large',
      readErrorMessage:
        'Il file supera il limite di 3,5 MB per l’analisi automatica. Comprimi il documento oppure dividi il PDF in file più piccoli e riprova.',
    };
  }

  let base64Data: string | undefined;
  if (format !== 'TXT') {
    try {
      base64Data = await blobToBase64(payloadBlob);
    } catch {
      return buildUnreadableFallback(
        'Non è stato possibile leggere i dati del file dal dispositivo. Riprova a selezionarlo.'
      );
    }
  }

  // 1. Try Vercel Serverless Function /api/analyze-document first (production-safe)
  try {
    const controller = new AbortController();
    const abortTimer = window.setTimeout(() => controller.abort(), ANALYSIS_TIMEOUT_MS);
    try {
      const res = await fetch('/api/analyze-document', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        signal: controller.signal,
        body: JSON.stringify({
          fileName: file.name,
          format,
          mimeType: effectiveMimeType,
          rawText: format === 'TXT' ? rawText?.slice(0, 24000) : undefined,
          base64Data,
        }),
      });

      if (res.ok) {
        const parsed = (await res.json()) as ServerAnalyzeResponse;
        return mapServerResponse(parsed, {
          cleanTitle,
          format,
          sizeLabel,
          defaultCategory,
          rawText,
          fallbackExpiryDate,
        });
      }
    } finally {
      window.clearTimeout(abortTimer);
    }
  } catch {
    // Fall through to direct browser pipeline when running `vite dev` without serverless route
  }

  // 2. Local fallback using VITE_GEMINI_API_KEY (exact same 2-stage pipeline)
  const localApiKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() ?? '';
  if (!localApiKey) {
    if (format === 'TXT') {
      return buildTxtFallback();
    }
    return buildUnreadableFallback(
      'Il servizio di lettura automatica non è al momento raggiungibile. Il file è stato salvato, ma non è stato possibile estrarne il testo: riprova tra poco.'
    );
  }

  try {
    return await withTimeout(
      runLocalTwoStagePipeline({
        apiKey: localApiKey,
        fileName: file.name,
        cleanTitle,
        format,
        mimeType: effectiveMimeType,
        sizeLabel,
        defaultCategory,
        rawText,
        base64Data,
      }),
      ANALYSIS_TIMEOUT_MS
    );
  } catch (err) {
    if (format === 'TXT') {
      return buildTxtFallback();
    }
    const isTimeout = err instanceof Error && err.message === 'TIMEOUT';
    return buildUnreadableFallback(
      isTimeout
        ? 'L’analisi del documento ha impiegato troppo tempo. Riprova con un file più leggero o dividi il PDF in meno pagine.'
        : 'Non è stato possibile estrarre automaticamente il contenuto del documento. Verifica che il file sia nitido e leggibile, poi riprova.'
    );
  }
}
