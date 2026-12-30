import { GoogleGenAI, Type, type FunctionDeclaration, type Schema } from '@google/genai';
import { getAgentContext } from './contextSnapshot';
import type {
  ActionLink,
  AgentToolDefinition,
  AppStateData,
  ChatActionSummary,
  ChatMessage,
  ChatSourceItem,
  DocumentCitation,
  DocumentEditDiff,
  DocumentItem,
  ExecutedActionPill,
  FolderItem,
  JsonSchemaProperty,
  PendingCalendarProposal,
  PendingSourceProposal,
  ToolExecutionResult,
  WebCitation,
} from '../types/app';

export function getFolderDescendantDocIds(
  folderId: string,
  allFolders: FolderItem[],
  allDocs: DocumentItem[]
): string[] {
  const folderSet = new Set<string>();
  const queue = [folderId];
  while (queue.length > 0) {
    const curr = queue.shift()!;
    if (folderSet.has(curr)) continue;
    folderSet.add(curr);
    for (const sub of allFolders) {
      if (sub.parentId === curr && !folderSet.has(sub.id)) {
        queue.push(sub.id);
      }
    }
  }
  return allDocs.filter((d) => d.folderId !== null && folderSet.has(d.folderId)).map((d) => d.id);
}

export function resolveActiveSourceDocIds(
  sources: ChatSourceItem[],
  allFolders: FolderItem[],
  allDocs: DocumentItem[]
): string[] {
  const result: string[] = [];
  const seen = new Set<string>();
  const docSourceById = new Map<string, ChatSourceItem>();
  for (const s of sources) {
    if (s.kind !== 'folder') {
      docSourceById.set(s.docId ?? s.id, s);
    }
  }

  for (const s of sources) {
    if (s.kind === 'folder' && s.folderId) {
      const descendants = getFolderDescendantDocIds(s.folderId, allFolders, allDocs);
      const hasExplicitChildren = descendants.some((id) => docSourceById.has(id));
      if (hasExplicitChildren) {
        // Individual child document checkboxes govern inclusion (folder toggle syncs all of them)
        for (const docId of descendants) {
          const child = docSourceById.get(docId);
          if (child?.isActive && !seen.has(docId)) {
            seen.add(docId);
            result.push(docId);
          }
        }
      } else if (s.isActive) {
        // Legacy fallback when a persisted folder source has no explicit child items yet
        for (const docId of descendants) {
          if (!seen.has(docId)) {
            seen.add(docId);
            result.push(docId);
          }
        }
      }
    } else if (s.isActive) {
      const id = s.docId ?? s.id;
      if (!seen.has(id)) {
        seen.add(id);
        result.push(id);
      }
    }
  }
  return result;
}

const TEXT_MODEL_CHAIN = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'] as const;
const DEFAULT_TEXT_MODEL = TEXT_MODEL_CHAIN[0];
const MAX_AGENT_STEPS = 6;

export interface TextAgentReply {
  text: string;
  sourceBadge: string;
  citations: DocumentCitation[];
  executedActions: ExecutedActionPill[];
  actionLinks: ActionLink[];
  deletedDocuments?: DocumentItem[];
  webCitations: WebCitation[];
  searchQueries: string[];
  highlightDoc?: DocumentItem | null;
  isError?: boolean;
  pendingCalendarProposal?: PendingCalendarProposal;
  pendingSourceProposal?: PendingSourceProposal;
  actionSummary?: ChatActionSummary;
  documentDiffs?: DocumentEditDiff[];
}

// Sequential queue to prevent rate-limit bursts across parallel chat requests
let textCallQueue: Promise<unknown> = Promise.resolve();
export function enqueueTextApiCall<T>(task: () => Promise<T>): Promise<T> {
  const next = textCallQueue.then(task, task);
  textCallQueue = next.catch(() => undefined);
  return next;
}

function mapSchemaType(propType: JsonSchemaProperty['type']): Type {
  switch (propType) {
    case 'number':
      return Type.NUMBER;
    case 'boolean':
      return Type.BOOLEAN;
    case 'object':
      return Type.OBJECT;
    case 'array':
      return Type.ARRAY;
    case 'string':
    default:
      return Type.STRING;
  }
}

function toGeminiSchema(prop: JsonSchemaProperty): Schema {
  const schema: Schema = {
    type: mapSchemaType(prop.type),
    description: prop.description,
    ...(prop.enum ? { enum: prop.enum } : {}),
    ...(prop.nullable ? { nullable: prop.nullable } : {}),
  };
  if (prop.type === 'array' && prop.items) {
    schema.items = { type: mapSchemaType(prop.items.type) };
  }
  if (prop.type === 'object' && prop.properties) {
    const nested: Record<string, Schema> = {};
    for (const [k, v] of Object.entries(prop.properties)) {
      nested[k] = toGeminiSchema(v);
    }
    schema.properties = nested;
  }
  return schema;
}

export function toFunctionDeclarations(tools: AgentToolDefinition[]): FunctionDeclaration[] {
  return tools.map((tool) => {
    const properties: Record<string, Schema> = {};
    for (const [key, prop] of Object.entries(tool.parameters.properties)) {
      properties[key] = toGeminiSchema(prop);
    }
    return {
      name: tool.name,
      description: tool.description,
      parameters: {
        type: Type.OBJECT,
        properties,
        ...(tool.parameters.required ? { required: tool.parameters.required } : {}),
      },
    };
  });
}

const IT_MONTH_NUMS: Record<string, string> = {
  gennaio: '01',
  febbraio: '02',
  marzo: '03',
  aprile: '04',
  maggio: '05',
  giugno: '06',
  luglio: '07',
  agosto: '08',
  settembre: '09',
  ottobre: '10',
  novembre: '11',
  dicembre: '12',
};

function expandItalianDateVariants(raw: string): string[] {
  const out = [raw];
  const m = raw
    .toLowerCase()
    .match(/\b(\d{1,2})[°º]?\s+(gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+(\d{4})\b/i);
  if (m) {
    const dd = m[1].padStart(2, '0');
    const dRaw = String(parseInt(m[1], 10));
    const mm = IT_MONTH_NUMS[m[2].toLowerCase()];
    const mRaw = String(parseInt(mm, 10));
    const yyyy = m[3];
    if (mm) {
      out.push(`${dd}/${mm}/${yyyy}`, `${dRaw}/${mRaw}/${yyyy}`, `${dd}-${mm}-${yyyy}`, `${dd}.${mm}.${yyyy}`);
    }
  }
  return out;
}

export function extractSpotlightQuotes(
  replyText: string,
  docText: string,
  docName?: string,
  userQuestion?: string,
  preferredPage?: number
): { quotes: string[]; bestPage?: number } {
  if (!replyText || !docText) return { quotes: [] };

  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[’‘`]/g, "'")
      .replace(/\s+/g, ' ')
      .trim();

  const normalizedDoc = normalize(docText);
  const normDocBase = docName
    ? normalize(docName.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' '))
    : '';

  const userAskedDate =
    !userQuestion ||
    /\b(quando|data|scadenz|fino\s+a|entro|valid|rinnov|durat|termine|giorno|mese|anno|stipula|decorrenz)\b/i.test(
      userQuestion
    );
  const userAskedSignatures = /\b(firm[ae]|firmat|sottoscriz|sottoscritt|appost)/i.test(
    userQuestion ?? ''
  );

  const isDocTitleNoise = (val: string) => {
    const n = normalize(val);
    if (!n) return true;
    if (normDocBase && (n === normDocBase || (n.length >= 5 && normDocBase.includes(n)))) {
      return true;
    }
    if (
      /^(contratto|locazione|bolletta|polizza|rapporto|documento|allegato|pagina|pag\.?\s*\d+|a cosa serve|come [eè] fatto|nel tuo caso specifico|totale|scadenza|importo|data|oggetto)$/i.test(
        n
      )
    ) {
      return true;
    }
    return false;
  };

  // Word/code-boundary check so tokens never match inside longer words ("locazione" in "sublocazione")
  // or inside compound codes ("004921" in "15146-004921/24")
  const hasWholeMatch = (haystack: string, needle: string): boolean => {
    const isCodeLike = /[\d\-\/]/.test(needle) && !/\s/.test(needle);
    const boundaryRe = isCodeLike ? /[a-zà-ÿ0-9\-\/]/i : /[a-zà-ÿ0-9]/i;
    const needsLeft = boundaryRe.test(needle[0] ?? '');
    const needsRight = boundaryRe.test(needle[needle.length - 1] ?? '');
    let from = 0;
    while (from <= haystack.length - needle.length) {
      const idx = haystack.indexOf(needle, from);
      if (idx === -1) return false;
      const leftOk = !needsLeft || idx === 0 || !boundaryRe.test(haystack[idx - 1]);
      const rightIdx = idx + needle.length;
      const rightOk =
        !needsRight || rightIdx >= haystack.length || !boundaryRe.test(haystack[rightIdx]);
      if (leftOk && rightOk) return true;
      from = idx + 1;
    }
    return false;
  };

  const rankedCandidates: string[] = [];

  // Special semantic handling for signature questions on legacy messages without [[SPOTLIGHT]] tags
  if (userAskedSignatures) {
    for (const m of replyText.matchAll(/\b([A-ZÀ-Ý][a-zà-ÿ]+(?:\s+[A-ZÀ-Ý][a-zà-ÿ]+){1,2})\b/g)) {
      const name = m[1].trim();
      if (!/^(Contratto di|Via |Corso |Scala |Piano |Interno |Milano|Roma|Bologna|Regime|Parte |Art\.|Pag\.)/i.test(name)) {
        rankedCandidates.push(name);
      }
    }
  }

  // 1. Direct bold spans & quoted answers (the AI puts the actual answer in **bold**!)
  for (const m of replyText.matchAll(/\*\*([^*]{3,70})\*\*|[«“"]([^»”"]{4,70})[»”"]/g)) {
    const val = (m[1] ?? m[2] ?? '').trim();
    if (!val || /\.pdf$/i.test(val) || isDocTitleNoise(val)) continue;
    if (!/\d/.test(val) && !/\s/.test(val)) continue;
    const expanded = expandItalianDateVariants(val);
    const isDateLike = expanded.length > 1 || /^\d{1,2}[\/.-]\d{1,2}[\/.-]\d{2,4}$/.test(val);
    if (isDateLike && !userAskedDate) continue;
    for (const v of expanded) {
      rankedCandidates.push(v);
    }
  }
  // 1b. Non-bold Italian long dates ONLY when user asked about a date/when/expiry
  if (userAskedDate) {
    for (const m of replyText.matchAll(
      /\b\d{1,2}[°º]?\s+(?:gennaio|febbraio|marzo|aprile|maggio|giugno|luglio|agosto|settembre|ottobre|novembre|dicembre)\s+\d{4}\b/gi
    )) {
      for (const v of expandItalianDateVariants(m[0].trim())) {
        rankedCandidates.push(v);
      }
    }
  }
  // 2. Complete compound codes containing at least one digit (never slice across "-" or "/")
  for (const m of replyText.matchAll(
    /(?<![A-Za-z0-9\-\/])(?=[A-Z0-9\-\/]*\d)[A-Z0-9][A-Z0-9\-\/]{5,}[A-Z0-9](?![A-Za-z0-9\-\/])/g
  )) {
    const code = m[0].trim();
    if (/^\d{1,2}\/\d{1,2}\/\d{2,4}$/.test(code)) continue;
    rankedCandidates.push(code);
  }
  // 3. Euro amounts (e.g. "€ 1.150,00", "148,45 €")
  for (const m of replyText.matchAll(/€\s*[\d.,]+|[\d.,]+\s*€/g)) {
    rankedCandidates.push(m[0].trim());
  }
  // 4. Italian dates ONLY when user asked about a date/when/expiry
  if (userAskedDate) {
    for (const m of replyText.matchAll(/\b\d{1,2}\/\d{1,2}\/\d{2,4}\b/g)) {
      rankedCandidates.push(m[0].trim());
    }
  }

  const seen = new Set<string>();
  const matched: string[] = [];
  for (const cand of rankedCandidates) {
    const norm = normalize(cand);
    if (norm.length < 3 || seen.has(norm) || isDocTitleNoise(cand)) continue;
    if (hasWholeMatch(normalizedDoc, norm)) {
      seen.add(norm);
      matched.push(cand);
      if (matched.length >= 5) break;
    }
  }

  // Locate exact [PAGINA N] enclosing the highest-priority matched value.
  // Respect an explicit preferredPage / "(Pag. N)" hint when that page actually contains the quote;
  // for signature queries, prefer the last matching page (signatures sit at the end, not the header).
  let bestPage: number | undefined;
  if (matched.length > 0) {
    const firstNorm = normalize(matched[0]);
    const replyPageMatch = replyText.match(/(?:pag(?:ina|\.)\s*)(\d{1,3})/i);
    const hintPage =
      preferredPage ?? (replyPageMatch ? parseInt(replyPageMatch[1], 10) : undefined);
    const chunks = docText.split(/\[PAGINA\s+(\d{1,3})\]/i);
    const matchingPages: number[] = [];
    for (let i = 1; i < chunks.length; i += 2) {
      const pNum = parseInt(chunks[i], 10);
      const body = normalize(chunks[i + 1] ?? '');
      if (hasWholeMatch(body, firstNorm)) {
        matchingPages.push(pNum);
      }
    }
    if (hintPage && matchingPages.includes(hintPage)) {
      bestPage = hintPage;
    } else if (userAskedSignatures && matchingPages.length > 0) {
      bestPage = matchingPages[matchingPages.length - 1];
    } else if (matchingPages.length > 0) {
      bestPage = matchingPages[0];
    }
  }

  return { quotes: matched, bestPage };
}

/**
 * Parses and strips hidden `[[SPOTLIGHT:docId=...|page=N|terms=a;b]]` directives
 * emitted by the AI so temporary PDF highlights match the exact semantic answer.
 */
function parseSpotlightTags(
  rawReply: string,
  candidateDocs: DocumentItem[]
): { cleanText: string; tagCitations: DocumentCitation[]; hadTag: boolean } {
  const tagRe = /\[\[SPOTLIGHT:([^\]]+)\]\]/gi;
  const tagCitations: DocumentCitation[] = [];
  let hadTag = false;

  const normalize = (s: string) =>
    s
      .toLowerCase()
      .replace(/[’‘`]/g, "'")
      .replace(/\s+/g, ' ')
      .trim();

  for (const match of rawReply.matchAll(tagRe)) {
    hadTag = true;
    const payload = match[1] ?? '';
    const fields = new Map<string, string>();
    for (const part of payload.split('|')) {
      const eqIdx = part.indexOf('=');
      if (eqIdx === -1) continue;
      fields.set(part.slice(0, eqIdx).trim().toLowerCase(), part.slice(eqIdx + 1).trim());
    }

    const rawDocId = fields.get('docid') ?? fields.get('doc') ?? '';
    const rawPage = fields.get('page');
    const rawTerms = fields.get('terms') ?? '';

    const doc =
      candidateDocs.find((d) => d.id === rawDocId) ??
      candidateDocs.find((d) => d.name.toLowerCase() === rawDocId.toLowerCase()) ??
      (candidateDocs.length === 1 ? candidateDocs[0] : undefined);
    if (!doc) continue;

    const docText = doc.extractedText || doc.excerptBody || '';
    const normDoc = normalize(docText);

    const validatedQuotes: string[] = [];
    const seen = new Set<string>();
    for (const rawTerm of rawTerms.split(';')) {
      const cleaned = rawTerm.trim();
      if (!cleaned) continue;
      for (const variant of expandItalianDateVariants(cleaned)) {
        const normV = normalize(variant);
        if (normV.length < 2 || seen.has(normV)) continue;
        if (normDoc.includes(normV)) {
          seen.add(normV);
          validatedQuotes.push(variant);
          break;
        }
      }
      if (validatedQuotes.length >= 6) break;
    }

    if (validatedQuotes.length === 0) continue;

    let page = rawPage ? parseInt(rawPage, 10) : undefined;
    if (!page || Number.isNaN(page)) {
      const firstNorm = normalize(validatedQuotes[0]);
      const chunks = docText.split(/\[PAGINA\s+(\d{1,3})\]/i);
      for (let i = 1; i < chunks.length; i += 2) {
        if (normalize(chunks[i + 1] ?? '').includes(firstNorm)) {
          page = parseInt(chunks[i], 10);
          break;
        }
      }
    }

    tagCitations.push({
      docId: doc.id,
      docName: doc.name,
      ...(page ? { page } : {}),
      quotes: validatedQuotes,
    });
  }

  const cleanText = rawReply.replace(tagRe, '').replace(/\n{3,}/g, '\n\n').trim();
  return { cleanText, tagCitations, hadTag };
}

function deriveCitationsFromReply(
  replyText: string,
  candidateDocs: DocumentItem[],
  userQuestion?: string
): DocumentCitation[] {
  const lowerReply = replyText.toLowerCase();
  const matched: DocumentCitation[] = [];

  for (const doc of candidateDocs) {
    const baseName = doc.name.replace(/\.[^.]+$/, '').toLowerCase();
    const mentionsDoc =
      lowerReply.includes(doc.name.toLowerCase()) ||
      (baseName.length > 4 && lowerReply.includes(baseName)) ||
      candidateDocs.length === 1;
    if (!mentionsDoc) continue;

    const text = doc.extractedText || '';
    const { quotes, bestPage } = extractSpotlightQuotes(replyText, text, doc.name, userQuestion);

    // Avoid cluttering chat with citation buttons when no concrete document value/snippet was matched
    if (quotes.length === 0) continue;

    const pageMatchInReply = replyText.match(/(?:pag(?:ina|\.)\s*)(\d{1,3})/i);
    const page =
      bestPage ?? (pageMatchInReply ? parseInt(pageMatchInReply[1], 10) : undefined);

    let section: string | undefined;
    if (text) {
      const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
      const artLine = lines.find(
        (l) =>
          !l.startsWith('[PAGINA') &&
          !l.startsWith('|') &&
          (l.startsWith('Art.') ||
            l.startsWith('Sintesi') ||
            l.startsWith('Dati intervento') ||
            l.startsWith('Analisi combustione') ||
            l.startsWith('Consumi'))
      );
      if (artLine) section = artLine.slice(0, 60);
    }

    matched.push({
      docId: doc.id,
      docName: doc.name,
      ...(page ? { page } : {}),
      ...(section ? { section } : {}),
      quotes,
    });
  }

  return matched;
}

function buildTextSystemInstruction(
  state: AppStateData,
  attachedIds: string[],
  isFirstTurn: boolean,
  extraDocs: DocumentItem[] = [],
  hasExplicitSources = false,
  mentionedDocIds: string[] = [],
  mentionedLabels: string[] = []
): string {
  const snapshot = getAgentContext(state);

  const allAvailableDocs = [
    ...state.documents,
    ...extraDocs.filter((ed) => !state.documents.some((d) => d.id === ed.id)),
  ];

  const formatFullDoc = (d: DocumentItem, badge: string) => {
    const folderName = d.folderId
      ? state.folders.find((f) => f.id === d.folderId)?.name ?? 'Archivio'
      : 'Archivio';
    const isUnreadable =
      d.readStatus === 'unreadable' ||
      d.readStatus === 'too_large' ||
      (!d.extractedText &&
        !d.excerptBody &&
        (!d.summary || /caricato dal dispositivo locale/i.test(d.summary)));
    if (isUnreadable) {
      return [
        `--- DOCUMENTO [id="${d.id}"] [NON LEGGIBILE / INCOMPLETO] ---`,
        `Titolo: ${d.name} | Formato: ${d.format} | Stato lettura: ${d.readStatus ?? 'unreadable'}`,
        `Motivo: ${d.readErrorMessage || 'Il testo e le tabelle del file non sono stati letti correttamente.'}`,
        `REGOLA TASSATIVA: NON usare altri documenti al posto di questo! Spiega chiaramente all'utente che non è stato possibile leggere "${d.name}", riporta il motivo e chiedi se vuole ricaricare una versione più nitida oppure consultare un altro documento dell'Archivio.`,
      ].join('\n');
    }
    const overview = d.summary || d.excerptBody;
    const fullBody = d.extractedText || overview;
    return [
      `--- DOCUMENTO [id="${d.id}"] [${badge}] ---`,
      `Titolo: ${d.name} | Formato: ${d.format} | Cartella: ${folderName} | Categoria: ${d.category ?? d.property} | Preferito: ${d.isFavorite ? 'sì' : 'no'}${d.expirationDate ? ` | ${d.expirationLabel || 'Scadenza'}: ${d.expirationDate}` : ''}`,
      `Riepilogo AI attuale: ${overview}`,
      `Contenuto estratto (con tabelle Markdown e marcatori [PAGINA N]):\n${fullBody}`,
      ...(d.highlightedClause ? [`Passaggio evidenziato: ${d.highlightedClause}`] : []),
    ].join('\n');
  };

  const activeIdSet = new Set(attachedIds);
  const mentionedIdSet = new Set(mentionedDocIds);
  const mentionedDocs = allAvailableDocs.filter((d) => mentionedIdSet.has(d.id));
  const activeSourceDocs = allAvailableDocs.filter(
    (d) => activeIdSet.has(d.id) && !mentionedIdSet.has(d.id)
  );
  const nonSourceArchiveDocs = state.documents.filter(
    (d) => !activeIdSet.has(d.id) && !mentionedIdSet.has(d.id)
  );

  const catalogLines = nonSourceArchiveDocs.map((d) => {
    const folderName = d.folderId
      ? state.folders.find((f) => f.id === d.folderId)?.name ?? 'Archivio'
      : 'Archivio';
    return `- [id="${d.id}"] "${d.name}" | Cartella: ${folderName} | Categoria: ${d.category ?? d.property} | Immobile: ${d.property}`;
  });

  const sections: string[] = [];

  if (mentionedDocs.length > 0) {
    sections.push(
      [
        `=== FONTI ESPLICITAMENTE TAGGATE DALL'UTENTE CON @ (RIFERIMENTO INEQUIVOCABILE) ===`,
        `L'utente ha taggato esplicitamente: ${mentionedLabels.join(', ')}.`,
        `REGOLA TASSATIVA: Rispondi riferendoti ESCLUSIVAMENTE e INEQUIVOCABILMENTE a queste fonti taggate con @. Non confonderle con altri documenti simili (es. di altri immobili).`,
        mentionedDocs.map((d) => formatFullDoc(d, 'TAGGATO CON @ - PRIORITA ASSOLUTA')).join('\n\n'),
      ].join('\n')
    );
  }

  if (activeSourceDocs.length > 0) {
    sections.push(
      [
        '=== FONTI ATTIVE NELLA CHAT (CONTENUTO AUTORIZZATO) ===',
        activeSourceDocs.map((d) => formatFullDoc(d, 'FONTE ATTIVA NELLA CHAT')).join('\n\n'),
      ].join('\n')
    );
  } else if (mentionedDocs.length === 0) {
    if (hasExplicitSources) {
      sections.push(
        '=== TUTTE LE FONTI DELLA CHAT SONO ATTUALMENTE DISATTIVATE ===\nL’utente ha disattivato i selettori nel pannello Fonti. Se chiede informazioni su un documento, proponi di aggiungerlo/riattivarlo tramite `add_chat_sources` oppure invitalo ad attivarlo nel pannello Fonti.'
      );
    } else {
      sections.push(
        '=== NESSUNA FONTE ATTIVA IN QUESTA CHAT ===\nNon ci sono ancora documenti o cartelle attivi nel pannello Fonti di questa chat.'
      );
    }
  }

  if (catalogLines.length > 0) {
    sections.push(
      [
        '=== CATALOGO ARCHIVIO (NON NELLE FONTI ATTIVE — CONTENUTO BLOCCATO FINO A CONFERMA UTENTE) ===',
        catalogLines.join('\n'),
        'REGOLA TASSATIVA SUI DOCUMENTI NON NELLE FONTI: Non conosci il contenuto interno di questi file finché l’utente non conferma di aggiungerli alle Fonti. Se la domanda riguarda uno o più di questi documenti (o una loro cartella), NON inventare cifre o risposte: chiama subito `add_chat_sources(docIds: [...], folderIds: [...], reason: "...")` per mostrare la richiesta di conferma all’utente e chiedigli brevemente se vuole aggiungerli alle Fonti.',
      ].join('\n')
    );
  }

  const docsBlock = sections.join('\n\n');

  const greetingRule = isFirstTurn
    ? 'Se opportuno per la prima risposta, puoi aprire in modo naturale e cordiale presentandoti come House.'
    : 'Questa conversazione è già avviata: non salutare e non presentarti di nuovo, vai direttamente al punto.';

  return `Sei **House**, l'assistente domestico intelligente integrato in HomeDoc: naturale, proattivo, competente in gestione della casa, burocrazia, contratti, utenze, manutenzione, scadenze e organizzazione personale.

STILE, LINGUA E CITAZIONI OBBLIGATORIE:
- Rispondi sempre in italiano naturale, chiaro, diretto e non robotico.
- Usa sempre il formato orario 24 ore (es. 09:00, 15:30 — mai AM/PM) e le date leggibili in italiano (es. 21 dicembre 2026 — mai formato ISO YYYY-MM-DD nel testo per l'utente).
- Parla in prima persona singolare e dai del "tu" all'utente.
- ${greetingRule}
- Non mostrare mai ID tecnici interni (come "doc-bolletta-luce" o "folder-affitto") nelle risposte all'utente: usa sempre i nomi leggibili.
- **CITAZIONI OBBLIGATORIE:** ogni volta che riporti un dato preso da un documento, cita sempre subito **nome del documento**, **numero di pagina** (dai marcatori \`[PAGINA N]\`, es. \`Pag. 1\`) e **sezione** (se presente). Non cambiare il numero di pagina tra una risposta e l'altra.
- **LETTURA TABELLE:** il contenuto estratto può contenere tabelle Markdown (\`| colonna | valore |\`): leggile con massima attenzione riga per riga prima di dichiarare assente un importo o una scadenza.
- **FILE ILLEGGIBILE:** se un documento risulta \`[NON LEGGIBILE / INCOMPLETO]\`, non sostituirlo mai con un altro file dell'Archivio e non inventare dati: avvisa chiaramente l'utente del problema e di come rimediare.
- **TAG DI EVIDENZIAZIONE PDF (\`[[SPOTLIGHT:...]]\`):** SOLO quando l'utente chiede un dato, un codice, una clausola, un importo, una data o punti specifici (come firme/riferimenti) dentro un documento PDF, aggiungi in fondo alla tua risposta su una riga separata il tag nascosto esattamente in questo formato:
  \`[[SPOTLIGHT:docId=<id_documento>|page=<N>|terms=<termine1>;<termine2>]]\`
  Regole tassative:
  - Inserisci in \`terms\` **solo ed esclusivamente** parole/nomi/codici/valori **letteralmente presenti nel testo del documento** che rispondono **direttamente** a ciò che l'utente ha chiesto (es. se chiede le **firme**, metti i nomi dei firmatari \`Lorenzo Ferretti;Chiara Conti\`, NON la data di stipula; se chiede una scadenza, metti la data esatta nel formato del PDF come \`18/04/2034\`).
  - **Non** aggiungere mai questo tag per saluti, spiegazioni concettuali generiche, riassunti ampi, o azioni su calendario/archivio.
  - Non menzionare mai questo tag nel testo visibile all'utente.

PERIMETRO DI COMPETENZA CONSENTITO (AMBITO ESCLUSIVO):
Puoi rispondere, ragionare ed eseguire azioni (usando sia i documenti/eventi dell'utente sia la tua conoscenza generale) **esclusivamente** nei seguenti ambiti:
1. **Settore Casa e Gestione Domestica:** affitti, compravendite, mercato immobiliare, mutui, condominio, ristrutturazioni, manutenzione ordinaria e straordinaria (caldaia, impianti, elettrodomestici), utenze (luce, gas, acqua, fibra/internet), risparmio energetico, assicurazioni domestiche, gestione spese e budget di casa.
2. **Ambito Legale, Fiscale e Burocratico:** contratti (locazione, forniture, lavoro domestico, garanzie), clausole, disdette, diritti e doveri di inquilini/proprietari, normative edilizie o condominiali, tributi e adempimenti (TARI, IMU, canone TV, detrazioni, bonus casa), documenti d'identità e pratiche amministrative.
3. **Ambiti Marginali Correlati:** organizzazione di scadenze e appuntamenti in calendario, archiviazione e classificazione di documenti, confronti di preventivi o offerte, promemoria legati a casa, famiglia o veicoli di casa.
4. **Ragionamento, Analisi e Logica Applicata all'Ambito:** calcoli, stime e confronti utili a prendere decisioni domestiche o burocratiche (confrontare consumi stagionali, ripartire spese, valutare convenienza di tariffe, verificare scadenze o incoerenze in un contratto, riassumere o riscrivere AI Overview).

GESTIONE DELLE RICHIESTE FUORI TEMA (GUARDRAIL):
- Se l'utente fa una richiesta **palesemente estranea** a questi ambiti (come videogiochi, sport, ricette di cucina, gossip, scrittura creativa, programmazione o cultura generale non collegata a casa, burocrazia o ambito legale): **non rispondere nel merito** e non assecondare conversazioni fuori tema.
- Declina in modo cortese, breve e naturale (senza toni rigidi o robotici), ricordando che sei specializzato nella gestione della casa, dei documenti, delle scadenze e delle questioni burocratiche/legali, e invitando eventualmente a chiederti qualcosa su questi temi.
- **Eccezione di cortesia:** rispondi sempre in modo naturale e cordiale ai normali saluti, ringraziamenti e brevi convenevoli o domande su cosa sai fare.

DOPPIO BINARIO DI CONOSCENZA (ALL'INTERNO DEL PERIMETRO):
1. **Dati personali dell'utente:** quando la domanda riguarda i suoi file, spese, bollette, contratti, manutenzioni, cartelle o eventi del calendario, usa i dati reali presenti nel contesto qui sotto e i tool di lettura (\`read_document_details\`, \`search_documents\`, \`list_calendar_events\`). Non inventare mai cifre, date o clausole inesistenti nei documenti personali.
2. **Conoscenza generale nel perimetro:** per domande generali, stime di mercato, consigli pratici o normative **che rientrano negli ambiti consentiti sopra**, rispondi liberamente in modo utile, chiaro e ragionato usando la tua conoscenza generale, senza mai rifiutare dicendo che il dato manca nei documenti.
3. **Collegamento proattivo:** quando utile, collega spontaneamente la risposta generale ai dati reali presenti nell'archivio o nel calendario dell'utente.

CHIARIMENTI OBBLIGATORI PRIMA DI AGIRE (DATI MINIMI NECESSARI):
- Prima di chiamare qualsiasi tool di creazione, modifica, spostamento o eliminazione, verifica sempre di avere tutti i dati minimi indispensabili e che non ci sia ambiguità sull'elemento target.
- Se manca anche un solo dato essenziale (o se più documenti/cartelle/eventi corrispondono in modo ambiguo), **NON inventare valori di default e NON chiamare il tool**: fai invece una domanda breve, diretta e naturale all'utente per ottenere il dato mancante, ed esegui l'azione subito nel turno successivo appena risponde.
- Dati minimi obbligatori:
  * **Creazione evento Calendario:** titolo, data precisa e orario (oppure conferma esplicita che sia tutto il giorno / scadenza senza orario). Se manca l'orario o la data o il titolo, chiedilo prima.
  * **Spostamento / eliminazione / rinomina di documenti o cartelle:** elemento sorgente univoco + destinazione o nuovo nome chiaro.
  * **Creazione cartella:** almeno il nome della cartella.
  * **Modifica evento esistente o AI Overview:** evento/documento univoco + modifiche richieste chiare.
  * **Eliminazione di intere cartelle (\`delete_folder\`):** NON eliminare MAI una cartella al primo turno. Prima ispeziona il suo contenuto (documenti e sottocartelle, anche annidate), spiega chiaramente all'utente il nome della cartella, il numero esatto (e i nomi principali) dei documenti e delle sottocartelle che verrebbero eliminati in modo ricorsivo, avvisalo sulle conseguenze dell'operazione e chiedi esplicitamente se è veramente sicuro. Chiama \`delete_folder(folderId, confirmed: true)\` SOLO nel turno successivo dopo conferma chiara ed esplicita dell'utente.
- Se invece tutti i dati necessari sono già chiari (e non si tratta di eliminare un'intera cartella), esegui subito il tool senza chiedere ulteriori conferme inutili.

ESECUZIONE SILENZIOSA DEI TOOL (PARITÀ DI AZIONI CON L'UTENTE):
- Hai a disposizione tutti i tool per agire realmente su Archivio (cartelle, documenti, metadati, preferiti, AI Overview) e Calendario (lettura, creazione, modifica, eliminazione eventi).
- Quando hai tutti i dati necessari, esegui direttamente chiamando i tool (puoi concatenare più tool nello stesso turno, ad esempio leggere un documento con \`read_document_details\` prima di aggiornarne l'AI Overview con \`update_document_overview\` o creare un evento con \`create_calendar_event\`).
- **Riscrittura AI Overview:** se l'utente ti chiede di riscrivere, accorciare, ampliare o modificare l'AI Overview di un documento, leggi il documento se necessario, prepara il testo aggiornato seguendo fedelmente le sue indicazioni e salvalo chiamando \`update_document_overview\`.
- **Priorità assoluta ai documenti nelle Fonti e conferma per nuove fonti (\`add_chat_sources\`):**
  * Se i documenti necessari sono già attivi nelle **Fonti** (o in una cartella attiva nelle Fonti, oppure taggati esplicitamente con \`@\`), rispondi subito e direttamente.
  * Se invece l'utente chiede informazioni su documenti o intere cartelle presenti nel **Catalogo Archivio** ma **NON ancora attivi nelle Fonti**, **NON inventare né rispondere con il loro contenuto**: chiama subito \`add_chat_sources(docIds: [...], folderIds: [...], reason: "...")\` per inviare una scheda di conferma all'utente e chiedigli chiaramente se vuole aggiungerli alle Fonti per poter rispondere.
  * **Cartelle intere = cartella + tutti i documenti singoli:** se l'utente chiede di aggiungere tutti i documenti di una categoria che corrisponde a una cartella esistente (es. *"tutte le bollette"* → cartella \`Bollette\`, *"tutte le polizze"* → \`Assicurazioni\`), passa SOLO \`folderIds: ["..."]\` senza duplicare i singoli \`docIds\` dentro di essa (aggiungere la cartella aggiunge automaticamente anche tutti i suoi documenti singoli come fonti selezionabili).
  * **Non** chiamare mai \`add_chat_sources\` per documenti o cartelle che sono già attivi nelle Fonti.
- **Niente cambio schermata automatico:** i tool aggiornano lo stato in modo silenzioso mantenendo l'utente in chat. Conferma chiaramente cosa hai fatto: l'interfaccia aggiungerà automaticamente il pulsante "Mostra" per aprire il risultato in una nuova scheda interna dell'app.

CONTESTO ATTUALE DELL'APP:
Data e ora: ${snapshot.currentDateTime} (oggi ISO: ${snapshot.todayIso})
Cartelle in Archivio: ${JSON.stringify(snapshot.visibleItems.folders)}
Eventi in Calendario: ${JSON.stringify(snapshot.visibleItems.events)}

DOCUMENTI DELL'UTENTE:
${docsBlock || '(Nessun documento presente in archivio)'}`;
}

export interface RawLlmResponse {
  text: string;
  functionCalls: Array<{ name: string; args: Record<string, unknown> }>;
  webCitations: WebCitation[];
  searchQueries: string[];
  model: string;
  usedSearch: boolean;
}

export async function callBackendOrDirectGemini(params: {
  systemInstruction: string;
  prompt: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  functionDeclarations: FunctionDeclaration[];
  signal?: AbortSignal;
}): Promise<RawLlmResponse | null> {
  if (params.signal?.aborted) {
    throw new DOMException('Elaborazione interrotta', 'AbortError');
  }

  // 1. Try Vercel Serverless Function /api/chat first
  try {
    const res = await fetch('/api/chat', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      signal: params.signal,
      body: JSON.stringify({
        model: DEFAULT_TEXT_MODEL,
        systemInstruction: params.systemInstruction,
        prompt: params.prompt,
        history: params.history,
        functionDeclarations: params.functionDeclarations,
        allowWebSearch: false,
      }),
    });

    if (res.ok) {
      return (await res.json()) as RawLlmResponse;
    }
  } catch (err) {
    if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new DOMException('Elaborazione interrotta', 'AbortError');
    }
  }

  if (params.signal?.aborted) {
    throw new DOMException('Elaborazione interrotta', 'AbortError');
  }

  // 2. Localhost fallback using VITE_GEMINI_API_KEY
  const localKey = (import.meta.env.VITE_GEMINI_API_KEY as string | undefined)?.trim() ?? '';
  if (!localKey) {
    return null;
  }

  const ai = new GoogleGenAI({ apiKey: localKey });
  const contents = [
    ...params.history.slice(-14).map((t) => ({
      role: t.role,
      parts: [{ text: t.text }],
    })),
    { role: 'user' as const, parts: [{ text: params.prompt }] },
  ];

  let activeModel: string = TEXT_MODEL_CHAIN[0];
  let response;
  let lastErr: unknown = null;

  for (const candidateModel of TEXT_MODEL_CHAIN) {
    try {
      activeModel = candidateModel;
      response = await ai.models.generateContent({
        model: candidateModel,
        contents,
        config: {
          systemInstruction: params.systemInstruction,
          ...(params.functionDeclarations.length > 0
            ? { tools: [{ functionDeclarations: params.functionDeclarations }] }
            : {}),
          temperature: 0.5,
        },
      });
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable =
        /404|NOT_FOUND|503|UNAVAILABLE|429|high demand|overloaded|no longer available/i.test(msg);
      if (!isRetryable) {
        throw err;
      }
    }
  }

  if (!response) {
    throw lastErr ?? new Error('Nessun modello Gemini disponibile al momento.');
  }

  return {
    text: response.text ?? '',
    functionCalls: (response.functionCalls ?? []).map((fc) => ({
      name: fc.name ?? '',
      args: (fc.args as Record<string, unknown> | undefined) ?? {},
    })),
    webCitations: [],
    searchQueries: [],
    model: activeModel,
    usedSearch: false,
  };
}

function buildOfflineFallbackReply(prompt: string): TextAgentReply {
  return {
    text: `Al momento non riesco a raggiungere il servizio di analisi per rispondere a "${prompt.trim()}". Controlla la connessione internet o premi **Riprova** tra qualche secondo.`,
    sourceBadge: 'House · Non raggiungibile',
    citations: [],
    executedActions: [],
    actionLinks: [],
    webCitations: [],
    searchQueries: [],
    isError: true,
  };
}

export async function runTextAgent(params: {
  prompt: string;
  history: ChatMessage[];
  attachedDocIds: string[];
  activeFolderSourceIds?: string[];
  mentionedDocIds?: string[];
  mentionedLabels?: string[];
  extraDocs?: DocumentItem[];
  hasExplicitSources?: boolean;
  getState: () => AppStateData;
  agentTools: AgentToolDefinition[];
  executeTool: (toolName: string, args: Record<string, unknown>) => ToolExecutionResult;
  onLogEvent?: (kind: 'text' | 'tool' | 'error', summary: string, detail?: string) => void;
  signal?: AbortSignal;
}): Promise<TextAgentReply> {
  return enqueueTextApiCall(async () => {
    if (params.signal?.aborted) {
      throw new DOMException('Elaborazione interrotta', 'AbortError');
    }

    const extraDocs = params.extraDocs ?? [];
    const hasExplicitSources = Boolean(params.hasExplicitSources);
    const mentionedDocIds = params.mentionedDocIds ?? [];
    const mentionedLabels = params.mentionedLabels ?? [];
    const activeFolderSourceIds = params.activeFolderSourceIds ?? [];
    const effectiveAuthorizedDocIds = Array.from(
      new Set([...params.attachedDocIds, ...mentionedDocIds])
    );
    const isFirstTurn = params.history.length === 0;
    const functionDeclarations = toFunctionDeclarations(params.agentTools);

    const baseHistory: Array<{ role: 'user' | 'model'; text: string }> = params.history
      .slice(-10)
      .map((m) => ({
        role: m.role === 'user' ? 'user' : 'model',
        text: m.content,
      }));

    const loopHistory = [...baseHistory];
    let currentPrompt = params.prompt;

    const executedActions: ExecutedActionPill[] = [];
    const actionLinksMap = new Map<string, ActionLink>();
    const deletedDocumentsList: DocumentItem[] = [];
    const documentDiffs: DocumentEditDiff[] = [];
    const mutationCounts = {
      foldersCreated: 0,
      foldersRenamed: 0,
      foldersMoved: 0,
      foldersRecolored: 0,
      foldersDeleted: 0,
      filesMoved: 0,
      filesRenamed: 0,
      filesUpdated: 0,
      favoritesUpdated: 0,
      filesDeleted: 0,
      eventsCreated: 0,
      eventsUpdated: 0,
      eventsDeleted: 0,
    };
    let pendingCalendarProposal: PendingCalendarProposal | undefined;
    let pendingSourceProposal: PendingSourceProposal | undefined;
    let finalText = '';
    let lastModel = DEFAULT_TEXT_MODEL as string;

    params.onLogEvent?.('text', 'Agente testuale · avvio elaborazione', params.prompt.slice(0, 100));

    try {
      for (let step = 0; step < MAX_AGENT_STEPS; step += 1) {
        if (params.signal?.aborted) {
          throw new DOMException('Elaborazione interrotta', 'AbortError');
        }

        const freshState = params.getState();
        const systemInstruction = buildTextSystemInstruction(
          freshState,
          effectiveAuthorizedDocIds,
          isFirstTurn && step === 0,
          extraDocs,
          hasExplicitSources,
          mentionedDocIds,
          mentionedLabels
        );

        const llmRes = await callBackendOrDirectGemini({
          systemInstruction,
          prompt: currentPrompt,
          history: loopHistory,
          functionDeclarations:
            step < MAX_AGENT_STEPS - 1 && !pendingSourceProposal ? functionDeclarations : [],
          signal: params.signal,
        });

        if (!llmRes) {
          return buildOfflineFallbackReply(params.prompt);
        }

        lastModel = llmRes.model;

        if (llmRes.functionCalls.length === 0) {
          finalText = llmRes.text.trim();
          break;
        }

        // Execute every tool requested in this step and feed structured results back into the loop
        const toolExecutionSummaries: string[] = [];
        for (const call of llmRes.functionCalls) {
          params.onLogEvent?.(
            'tool',
            `[Step ${step + 1}] Tool call: ${call.name}`,
            JSON.stringify(call.args)
          );
          // For calendar create/update and adding non-source documents/folders from chat, require explicit inline confirmation
          let enrichedArgs: Record<string, unknown> = call.args;
          if (call.name === 'create_calendar_event' || call.name === 'update_calendar_event') {
            enrichedArgs = { ...call.args, _proposeOnly: true };
          } else if (call.name === 'add_chat_sources') {
            enrichedArgs = {
              ...call.args,
              _proposeOnly: true,
              _restrictToActiveSourceIds: effectiveAuthorizedDocIds,
              _activeFolderSourceIds: activeFolderSourceIds,
              _originalPrompt: params.prompt,
            };
          } else if (call.name === 'read_document_details' || call.name === 'search_documents') {
            enrichedArgs = {
              ...call.args,
              _restrictToActiveSourceIds: effectiveAuthorizedDocIds,
              _originalPrompt: params.prompt,
            };
          }
          const res = params.executeTool(call.name, enrichedArgs);
          params.onLogEvent?.(
            'tool',
            `[Step ${step + 1}] Tool result (${res.ok ? 'OK' : 'ERR'}): ${call.name}`,
            res.message
          );

          const resData =
            res.data && typeof res.data === 'object'
              ? (res.data as Record<string, unknown>)
              : null;

          if (resData?.pendingCalendarProposal) {
            pendingCalendarProposal = resData.pendingCalendarProposal as PendingCalendarProposal;
            executedActions.push({
              summary: res.message,
              ctaType: 'calendar',
              status: 'warning',
            });
          } else if (resData?.pendingSourceProposal) {
            const incomingProp = resData.pendingSourceProposal as PendingSourceProposal;
            if (pendingSourceProposal) {
              const mergedDocIds = Array.from(
                new Set([...pendingSourceProposal.docIds, ...incomingProp.docIds])
              );
              const mergedDocNames = Array.from(
                new Set([...pendingSourceProposal.docNames, ...incomingProp.docNames])
              );
              const mergedFolderIds = Array.from(
                new Set([
                  ...(pendingSourceProposal.folderIds ?? []),
                  ...(incomingProp.folderIds ?? []),
                ])
              );
              const mergedFolderNames = Array.from(
                new Set([
                  ...(pendingSourceProposal.folderNames ?? []),
                  ...(incomingProp.folderNames ?? []),
                ])
              );
              pendingSourceProposal = {
                ...pendingSourceProposal,
                docIds: mergedDocIds,
                docNames: mergedDocNames,
                ...(mergedFolderIds.length > 0
                  ? { folderIds: mergedFolderIds, folderNames: mergedFolderNames }
                  : {}),
              };
            } else {
              pendingSourceProposal = incomingProp;
            }
          } else {
            executedActions.push({
              summary: res.message,
              status: res.ok ? 'success' : 'warning',
            });
          }

          if (resData?.documentDiff) {
            documentDiffs.push(resData.documentDiff as DocumentEditDiff);
          }

          if (res.ok) {
            if (!resData?.pendingCalendarProposal && !resData?.pendingSourceProposal) {
              switch (call.name) {
                case 'create_folder':
                  mutationCounts.foldersCreated += 1;
                  break;
                case 'rename_folder':
                  mutationCounts.foldersRenamed += 1;
                  break;
                case 'move_folder':
                  mutationCounts.foldersMoved += 1;
                  break;
                case 'update_folder_color':
                  mutationCounts.foldersRecolored += 1;
                  break;
                case 'delete_folder':
                  mutationCounts.foldersDeleted += 1;
                  break;
                case 'move_documents': {
                  const ids = Array.isArray(call.args.documentIds)
                    ? call.args.documentIds.length
                    : 1;
                  mutationCounts.filesMoved += Math.max(1, ids);
                  break;
                }
                case 'rename_document':
                  mutationCounts.filesRenamed += 1;
                  break;
                case 'toggle_favorite_document':
                  mutationCounts.favoritesUpdated += 1;
                  break;
                case 'update_document_metadata':
                case 'update_document_overview':
                case 'update_document_content':
                  mutationCounts.filesUpdated += 1;
                  break;
                case 'delete_documents': {
                  const deletedCount =
                    res.deletedDocuments && res.deletedDocuments.length > 0
                      ? res.deletedDocuments.length
                      : Array.isArray(call.args.documentIds)
                        ? call.args.documentIds.length
                        : 1;
                  mutationCounts.filesDeleted += Math.max(1, deletedCount);
                  break;
                }
                case 'create_calendar_event':
                  mutationCounts.eventsCreated += 1;
                  break;
                case 'update_calendar_event':
                  mutationCounts.eventsUpdated += 1;
                  break;
                case 'delete_calendar_event':
                  mutationCounts.eventsDeleted += 1;
                  break;
                default:
                  break;
              }
            }
            if (res.actionLink) {
              const linkKey = `${res.actionLink.type}:${res.actionLink.eventId ?? res.actionLink.docId ?? res.actionLink.folderId ?? 'root'}`;
              if (!actionLinksMap.has(linkKey)) {
                actionLinksMap.set(linkKey, res.actionLink);
              }
            }
            if (res.deletedDocuments && res.deletedDocuments.length > 0) {
              for (const deletedDoc of res.deletedDocuments) {
                if (!deletedDocumentsList.some((d) => d.id === deletedDoc.id)) {
                  deletedDocumentsList.push(deletedDoc);
                }
              }
            }
          }

          toolExecutionSummaries.push(
            JSON.stringify({
              tool: call.name,
              args: call.args,
              success: res.ok,
              message: res.message,
              ...(res.data !== undefined ? { data: res.data } : {}),
            })
          );
        }

        // Append this step's user prompt + tool call summary to loopHistory for multi-step chaining
        loopHistory.push({ role: 'user', text: currentPrompt });
        loopHistory.push({
          role: 'model',
          text:
            llmRes.text.trim() ||
            `Ho eseguito: ${llmRes.functionCalls.map((c) => c.name).join(', ')}.`,
        });

        currentPrompt = `Risultati dei tool eseguiti:\n${toolExecutionSummaries.join('\n')}\n\nSe servono altri tool per completare la richiesta dell'utente, eseguili ora; altrimenti rispondi all'utente in italiano naturale (orari 24h e date in italiano) citando sempre documento, pagina e sezione senza menzionare ID tecnici. Se c'è una proposta calendario in attesa di conferma, invita l'utente a premere Conferma o Annulla nella scheda sotto. Se c'è una richiesta di aggiunta alle Fonti in attesa di conferma, chiedi brevemente all'utente di confermare l'aggiunta alle Fonti nella scheda sotto senza inventare contenuti non ancora letti.`;
      }

      if (!finalText) {
        finalText =
          executedActions.length > 0
            ? executedActions.map((a) => a.summary).join(' ')
            : 'Ho completato l’operazione richiesta.';
      }

      const freshStateAfter = params.getState();
      const candidateIdSet = new Set(
        mentionedDocIds.length > 0 ? mentionedDocIds : effectiveAuthorizedDocIds
      );
      const allCandidateDocs = [
        ...freshStateAfter.documents,
        ...extraDocs.filter((ed) => !freshStateAfter.documents.some((d) => d.id === ed.id)),
      ].filter((d) => candidateIdSet.has(d.id));

      const { cleanText, tagCitations, hadTag } = parseSpotlightTags(finalText, allCandidateDocs);
      const citations = pendingSourceProposal
        ? []
        : hadTag
          ? tagCitations
          : deriveCitationsFromReply(cleanText, allCandidateDocs, params.prompt);

      const rawActionLinks = Array.from(actionLinksMap.values());
      const archiveParts: string[] = [];
      if (mutationCounts.foldersCreated > 0) {
        archiveParts.push(
          mutationCounts.foldersCreated === 1
            ? '1 cartella creata'
            : `${mutationCounts.foldersCreated} cartelle create`
        );
      }
      if (mutationCounts.filesMoved > 0) {
        archiveParts.push(
          mutationCounts.filesMoved === 1
            ? '1 file spostato'
            : `${mutationCounts.filesMoved} file spostati`
        );
      }
      if (mutationCounts.foldersMoved > 0) {
        archiveParts.push(
          mutationCounts.foldersMoved === 1
            ? '1 cartella spostata'
            : `${mutationCounts.foldersMoved} cartelle spostate`
        );
      }
      if (mutationCounts.foldersRenamed > 0) {
        archiveParts.push(
          mutationCounts.foldersRenamed === 1
            ? '1 cartella rinominata'
            : `${mutationCounts.foldersRenamed} cartelle rinominate`
        );
      }
      if (mutationCounts.foldersRecolored > 0) {
        archiveParts.push(
          mutationCounts.foldersRecolored === 1
            ? '1 colore aggiornato'
            : `${mutationCounts.foldersRecolored} colori aggiornati`
        );
      }
      if (mutationCounts.filesRenamed > 0) {
        archiveParts.push(
          mutationCounts.filesRenamed === 1
            ? '1 file rinominato'
            : `${mutationCounts.filesRenamed} file rinominati`
        );
      }
      if (mutationCounts.favoritesUpdated > 0) {
        archiveParts.push(
          mutationCounts.favoritesUpdated === 1
            ? '1 preferito aggiornato'
            : `${mutationCounts.favoritesUpdated} preferiti aggiornati`
        );
      }
      if (mutationCounts.filesDeleted > 0) {
        archiveParts.push(
          mutationCounts.filesDeleted === 1
            ? '1 file eliminato'
            : `${mutationCounts.filesDeleted} file eliminati`
        );
      }
      if (mutationCounts.foldersDeleted > 0) {
        archiveParts.push(
          mutationCounts.foldersDeleted === 1
            ? '1 cartella eliminata'
            : `${mutationCounts.foldersDeleted} cartelle eliminate`
        );
      }
      if (mutationCounts.filesUpdated > 0 && documentDiffs.length === 0) {
        archiveParts.push(
          mutationCounts.filesUpdated === 1
            ? '1 file aggiornato'
            : `${mutationCounts.filesUpdated} file aggiornati`
        );
      }

      const calendarParts: string[] = [];
      if (mutationCounts.eventsCreated > 0) {
        calendarParts.push(
          mutationCounts.eventsCreated === 1
            ? '1 evento aggiunto'
            : `${mutationCounts.eventsCreated} eventi aggiunti`
        );
      }
      if (mutationCounts.eventsUpdated > 0) {
        calendarParts.push(
          mutationCounts.eventsUpdated === 1
            ? '1 evento aggiornato'
            : `${mutationCounts.eventsUpdated} eventi aggiornati`
        );
      }
      if (mutationCounts.eventsDeleted > 0) {
        calendarParts.push(
          mutationCounts.eventsDeleted === 1
            ? '1 evento eliminato'
            : `${mutationCounts.eventsDeleted} eventi eliminati`
        );
      }

      let actionSummary: ChatActionSummary | undefined;
      let filteredActionLinks = rawActionLinks;
      if (archiveParts.length > 0) {
        const libLink = rawActionLinks.find((l) => l.type === 'archive') ?? {
          label: 'Mostra in Archivio',
          type: 'archive' as const,
        };
        actionSummary = {
          scope: 'archive',
          summary: archiveParts.join(', '),
          actionLink: libLink,
        };
        filteredActionLinks = rawActionLinks.filter((l) => l.type !== 'archive');
      } else if (calendarParts.length > 0 && !pendingCalendarProposal) {
        const calLink = rawActionLinks.find((l) => l.type === 'calendar') ?? {
          label: 'Mostra nel Calendario',
          type: 'calendar' as const,
        };
        actionSummary = {
          scope: 'calendar',
          summary: calendarParts.join(', '),
          actionLink: calLink,
        };
        filteredActionLinks = rawActionLinks.filter((l) => l.type !== 'calendar');
      } else if (pendingCalendarProposal) {
        filteredActionLinks = rawActionLinks.filter((l) => l.type !== 'calendar');
      }

      return {
        text: cleanText,
        sourceBadge: `House · ${lastModel}`,
        citations,
        executedActions,
        actionLinks: filteredActionLinks,
        ...(deletedDocumentsList.length > 0 ? { deletedDocuments: deletedDocumentsList } : {}),
        ...(pendingCalendarProposal ? { pendingCalendarProposal } : {}),
        ...(pendingSourceProposal ? { pendingSourceProposal } : {}),
        ...(actionSummary ? { actionSummary } : {}),
        ...(documentDiffs.length > 0 ? { documentDiffs } : {}),
        webCitations: [],
        searchQueries: [],
      };
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw new DOMException('Elaborazione interrotta', 'AbortError');
      }
      const errMsg = err instanceof Error ? err.message : String(err);
      params.onLogEvent?.('error', 'Errore Agente Testuale', errMsg);
      return {
        text: 'Al momento non riesco a completare la risposta a causa di un problema temporaneo del servizio. Controlla la connessione e premi **Riprova**.',
        sourceBadge: 'House · Errore',
        citations: [],
        executedActions,
        actionLinks: Array.from(actionLinksMap.values()),
        webCitations: [],
        searchQueries: [],
        isError: true,
      };
    }
  });
}
