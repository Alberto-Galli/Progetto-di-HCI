import { GoogleGenAI, type Decisions } from '@google/genai';

type DocumentFormat = 'PDF' | 'JPEG' | 'PNG' | 'WEBP' | 'TXT';

interface DocumentScanIssue {
  kind: 'readability' | 'missing_data' | 'inconsistency' | 'deadline' | 'clause';
  severity: 'info' | 'warning' | 'error';
  message: string;
  page?: number;
}

interface DocumentScanReport {
  scanner: 'gemini-decision-2' | 'fallback';
  scannedAt: string;
  isReadable: boolean;
  readabilityScore: number;
  hasScanOrOcrIssues: boolean;
  hasTables: boolean;
  hasMissingOrAnomalousData: boolean;
  hasUrgentDeadlineOrCriticalClause: boolean;
  detectedCategory?: string;
  issues: DocumentScanIssue[];
}

interface AnalyzeDocumentRequestBody {
  fileName?: string;
  format?: DocumentFormat;
  mimeType?: string;
  rawText?: string;
  preExtractedText?: string;
  pageCount?: number;
  base64Data?: string;
  pageImages?: Array<{ pageNumber: number; data: string; mimeType: string }>;
}

interface AnalyzeDocumentResponseBody {
  title: string;
  category: string;
  summary: string;
  expiryDate: string | null;
  expiryLabel: string | null;
  highlightedClause?: string;
  extractedText: string;
  pageCount: number;
  readStatus: 'ok' | 'warning' | 'unreadable';
  readErrorMessage?: string;
  scanReport: DocumentScanReport;
}

const EXTRACTION_MODEL_CHAIN = [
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

function cleanFileTitle(fileName: string): string {
  return fileName.replace(/\.[^/.]+$/, '').replace(/[_-]+/g, ' ').trim() || fileName;
}

function defaultCategoryForFormat(format: DocumentFormat): string {
  if (format === 'PDF') return 'Documento PDF';
  if (format === 'TXT') return 'Nota di testo';
  return 'Immagine';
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
    // Prefer more specific Stage 2 issues of the same kind when available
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

  const hintsBlock = stage1Hints.length > 0 ? `\nINDICAZIONI PRE-ANALISI:\n- ${stage1Hints.join('\n- ')}\n` : '';
  if (isText && rawText) {
    return `Sei un esperto di analisi documentale italiana (contratti, bollette, rimborsi, manutenzioni, polizze, atti).
Il testo completo del documento è GIÀ stato estratto localmente dal browser con marcatori [PAGINA N] e tabelle Markdown.
NON ritrascrivere il testo completo: restituisci ESCLUSIVAMENTE un JSON valido (senza markdown esterno) con questa struttura:
{
  "title": "titolo breve e chiaro in italiano",
  "category": "categoria specifica in italiano",
  "summary": "riassunto chiaro di 2-3 frasi in italiano con parti coinvolte, oggetto, importi principali e scadenze rilevanti",
  "expiryDate": "YYYY-MM-DD oppure null se non presente",
  "expiryLabel": "etichetta specifica in italiano oppure null",
  "highlightedClause": "singola clausola chiave, importo totale o scadenza critica riportata fedelmente, oppure null",
  "issues": [
    {
      "kind": "readability | missing_data | inconsistency | deadline | clause",
      "severity": "info | warning | error",
      "message": "descrizione sintetica e utile in italiano",
      "page": 1
    }
  ]
}
Regole: lascia "issues": [] se non ci sono problemi reali; non inventare numeri o date. Nome file: ${fileName}.
${hintsBlock}
TESTO ESTRATTO DAL BROWSER:
${rawText.slice(0, 28000)}`;
  }

  const textBlock = `\nNome file: ${fileName}\n`;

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
    // Fall through to substring extraction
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

/**
 * Vercel Serverless Endpoint for the 2-stage Document AI pipeline:
 * Stage 1: gemini-decision-2 (fast quality/triage/category screening)
 * Stage 2: multimodal full extraction with [PAGINA N] markers & Markdown tables.
 */
export default async function handler(
  req: { method?: string; body?: AnalyzeDocumentRequestBody },
  res: {
    status: (code: number) => { json: (body: unknown) => void };
    setHeader?: (name: string, value: string) => void;
  }
) {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed. Use POST.' });
    return;
  }

  const apiKey = (process.env.GEMINI_API_KEY || process.env.VITE_GEMINI_API_KEY || '').trim();
  if (!apiKey) {
    res.status(503).json({
      error: 'Servizio di analisi documentale temporaneamente non disponibile.',
      code: 'MISSING_API_KEY',
    });
    return;
  }

  const body = req.body ?? {};
  const fileName = String(body.fileName ?? 'documento').trim() || 'documento';
  const format: DocumentFormat =
    body.format === 'PDF' ||
    body.format === 'PNG' ||
    body.format === 'JPEG' ||
    body.format === 'WEBP' ||
    body.format === 'TXT'
      ? body.format
      : 'PDF';

  const mimeType =
    String(body.mimeType ?? '').trim() ||
    (format === 'PDF'
      ? 'application/pdf'
      : format === 'PNG'
        ? 'image/png'
        : format === 'WEBP'
          ? 'image/webp'
          : format === 'TXT'
            ? 'text/plain'
            : 'image/jpeg');

  const rawText = typeof body.rawText === 'string' ? body.rawText : undefined;
  const preExtractedText =
    typeof body.preExtractedText === 'string' && body.preExtractedText.trim()
      ? body.preExtractedText.trim()
      : format === 'TXT' && rawText && rawText.trim()
        ? rawText.trim()
        : undefined;
  const localPageCount =
    typeof body.pageCount === 'number' && Number.isFinite(body.pageCount) && body.pageCount > 0
      ? Math.round(body.pageCount)
      : undefined;
  const base64Data = typeof body.base64Data === 'string' ? body.base64Data.trim() : undefined;
  const pageImages = Array.isArray(body.pageImages)
    ? body.pageImages.filter(
        (img): img is { pageNumber: number; data: string; mimeType: string } =>
          Boolean(img && typeof img.data === 'string' && img.data.trim())
      )
    : [];

  const hasLocalText = Boolean(preExtractedText && preExtractedText.length > 0);
  const isText = hasLocalText;
  if (!hasLocalText && !base64Data && pageImages.length === 0) {
    res.status(400).json({ error: 'Nessun contenuto del documento fornito.' });
    return;
  }

  const fallbackTitle = cleanFileTitle(fileName);
  const fallbackCategory = defaultCategoryForFormat(format);
  const ai = new GoogleGenAI({ apiKey });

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
    if (hasLocalText && preExtractedText) {
      decisionInput.push({
        type: 'text',
        text: `Nome file: ${fileName}\nPagine: ${localPageCount ?? 1}\n\n${preExtractedText.slice(0, 12000)}`,
      });
    } else if (pageImages.length > 0) {
      for (const pg of pageImages.slice(0, 3)) {
        decisionInput.push({
          type: 'image',
          data: pg.data,
          mime_type: pg.mimeType || 'image/jpeg',
        });
      }
      decisionInput.push({
        type: 'text',
        text: `Nome file: ${fileName}`,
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
    // Graceful fallback when decisions API is unavailable on the API key or temporarily failing
    stage1Ran = false;
  }

  const scanReport: DocumentScanReport = {
    scanner: stage1Ran ? 'gemini-decision-2' : 'fallback',
    scannedAt: new Date().toISOString(),
    isReadable: hasLocalText ? true : stage1Ran ? isReadableScore >= 0.45 : true,
    readabilityScore: stage1Ran ? Math.round(isReadableScore * 100) / 100 : 1,
    hasScanOrOcrIssues,
    hasTables,
    hasMissingOrAnomalousData,
    hasUrgentDeadlineOrCriticalClause,
    ...(detectedCategory ? { detectedCategory } : {}),
    issues: stage1Issues,
  };

  if (stage1Ran && isReadableScore < 0.45 && !hasLocalText) {
    const responsePayload: AnalyzeDocumentResponseBody = {
      title: fallbackTitle,
      category: detectedCategory || fallbackCategory,
      summary: 'Impossibile leggere il contenuto del file.',
      expiryDate: null,
      expiryLabel: null,
      extractedText: '',
      pageCount: 0,
      readStatus: 'unreadable',
      readErrorMessage:
        'Il file risulta illeggibile, vuoto o troppo sfocato. Carica una scansione più nitida o un PDF leggibile.',
      scanReport,
    };
    res.status(200).json(responsePayload);
    return;
  }

  // --- Stage 2: Multimodal full extraction + Markdown tables + page markers ---
  try {
    const prompt = buildStage2Prompt(fileName, scanReport, isText, preExtractedText ?? rawText);
    const parts: Array<{ text: string } | { inlineData: { data: string; mimeType: string } }> = [
      { text: prompt },
    ];
    if (!isText) {
      if (pageImages.length > 0) {
        for (const pg of pageImages) {
          parts.push({
            inlineData: { data: pg.data, mimeType: pg.mimeType || 'image/jpeg' },
          });
        }
      } else if (base64Data) {
        parts.push({ inlineData: { data: base64Data, mimeType } });
      }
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
      throw new Error('Formato di risposta non valido durante l’estrazione.');
    }

    const title = String(parsed.title ?? '').trim() || fallbackTitle;
    const category =
      String(parsed.category ?? '').trim() || detectedCategory || fallbackCategory;
    const summary =
      String(parsed.summary ?? '').trim() ||
      (isText && rawText
        ? rawText.replace(/\s+/g, ' ').trim().slice(0, 220)
        : `Documento ${format} analizzato.`);
    const expiryDate = normalizeExpiryDate(parsed.expiryDate);
    const rawExpiryLabel = typeof parsed.expiryLabel === 'string' ? parsed.expiryLabel.trim() : '';
    const expiryLabel =
      rawExpiryLabel && rawExpiryLabel.toLowerCase() !== 'null' ? rawExpiryLabel : null;
    const rawClause =
      typeof parsed.highlightedClause === 'string' ? parsed.highlightedClause.trim() : '';
    const highlightedClause =
      rawClause && rawClause.toLowerCase() !== 'null' ? rawClause : undefined;

    let extractedText = hasLocalText
      ? preExtractedText!
      : typeof parsed.extractedText === 'string'
        ? parsed.extractedText.trim()
        : '';

    const parsedPageCount =
      localPageCount ??
      (typeof parsed.pageCount === 'number' && Number.isFinite(parsed.pageCount)
        ? Math.max(0, Math.round(parsed.pageCount))
        : extractedText
          ? 1
          : 0);

    const stage2Issues = normalizeIssues(parsed.issues);
    const mergedIssues = mergeIssues(stage1Issues, stage2Issues);

    const hasWarningOrError = mergedIssues.some(
      (issue) => issue.severity === 'warning' || issue.severity === 'error'
    );

    const finalScanReport: DocumentScanReport = {
      ...scanReport,
      issues: mergedIssues,
    };

    let readStatus: 'ok' | 'warning' | 'unreadable';
    let readErrorMessage: string | undefined;

    if (!isText && extractedText.length < 15) {
      readStatus = 'unreadable';
      readErrorMessage =
        'Non è stato possibile estrarre testo leggibile dal file. Verifica che il documento non sia vuoto, protetto da password o troppo sfocato.';
      finalScanReport.isReadable = false;
      finalScanReport.readabilityScore = Math.min(finalScanReport.readabilityScore, 0.35);
      if (!finalScanReport.issues.some((i) => i.kind === 'readability' && i.severity === 'error')) {
        finalScanReport.issues = [
          {
            kind: 'readability',
            severity: 'error',
            message: 'Testo estratto assente o insufficiente per l’analisi.',
          },
          ...finalScanReport.issues,
        ];
      }
    } else if (hasWarningOrError || scanReport.hasScanOrOcrIssues) {
      readStatus = 'warning';
    } else {
      readStatus = 'ok';
    }

    const responsePayload: AnalyzeDocumentResponseBody = {
      title,
      category,
      summary,
      expiryDate,
      expiryLabel,
      ...(highlightedClause ? { highlightedClause } : {}),
      extractedText,
      pageCount: readStatus === 'unreadable' ? 0 : Math.max(1, parsedPageCount),
      readStatus,
      ...(readErrorMessage ? { readErrorMessage } : {}),
      scanReport: finalScanReport,
    };

    res.status(200).json(responsePayload);
  } catch {
    res.status(500).json({
      error: 'Errore durante l’analisi del documento. Riprova tra qualche istante.',
    });
  }
}
