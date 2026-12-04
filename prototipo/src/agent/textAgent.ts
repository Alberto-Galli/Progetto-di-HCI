import { GoogleGenAI, Type, type FunctionDeclaration, type Schema } from '@google/genai';
import { getAgentContext } from './contextSnapshot';
import type {
  AgentToolDefinition,
  AppStateData,
  ChatMessage,
  DocumentItem,
  ExecutedActionPill,
  JsonSchemaProperty,
  ToolExecutionResult,
  WebCitation,
} from '../types/app';

const TEXT_MODEL_CHAIN = ['gemini-3.5-flash-lite', 'gemini-3.8-flash'] as const;
const DEFAULT_TEXT_MODEL = TEXT_MODEL_CHAIN[0];

// ===== FILTRO AMBITO PREVENTIVO (ereditato e ampliato da prototipo text) =====
const DOCUMENT_KEYWORDS = [
  'contratto', 'contratti', 'documento', 'documenti', 'file', 'pdf', 'jpeg',
  'polizza', 'assicuraz', 'allegat', 'subentro', 'clausol', 'scadenz',
  'rinnovo', 'rinnov', 'preavviso', 'canone', 'delega', 'firma', 'firmat',
  'planimetria', 'regolamento', 'verbale', 'ricevuta', 'identit', 'ocr',
  'verifica', 'verific', 'incongruenz', 'controlla', 'riassumi', 'riepilogo',
  'estrai', 'passaggio', 'pratica', 'libreria', 'archivio', 'cartella', 'cartelle',
  'tag', 'etichett', 'ordina', 'condivid', 'stampa', 'via verdi', 'matteo',
  'luca', 'rossi', 'bianchi', 'toscana', 'venezia', 'scheda', 'tab', 'schermata',
];

const HOUSE_KEYWORDS = [
  'casa', 'case', 'abitazion', 'appartament', 'immobil', 'condomini',
  'affitt', 'locazion', 'inquilin', 'proprietari', 'locatore', 'conduttor',
  'affittuari', 'padrone di casa', 'caldaia', 'riscaldament', 'impiant',
  'manutenzion', 'ristrutturazion', 'bonus', 'ecobonus', 'superbonus',
  'detrazion', 'classe energetica', 'certificazion', 'agibilit', 'abitabilit',
  'trasloc', 'residenz', 'domicili', 'utenz', 'bollett', 'luce', 'gas',
  'acqua', 'voltur', 'spese', 'lavori', 'vicini', 'rumor', 'animal',
  'balcon', 'terrazz', 'garage', 'box', 'cantin', 'tetto', 'facciat',
  'ascensor', 'infiltrazion', 'muffa', 'umidit', 'incendi', 'furto',
  'allagament', 'chiavi', 'serratur', 'arred', 'stanze', 'stanza', 'cucina',
  'bagno', 'giardino', 'cortile', 'parcheggio', 'portiere', 'amministratore',
  'millesim', 'assemblea', 'ape',
];

const LEGAL_KEYWORDS = [
  'costituzion', 'repubblica', 'statuto', 'parlamento', 'governo', 'cittadin',
  'art.', 'articolo', 'articoli', 'comma', 'legge', 'leggi', 'legale',
  'legali', 'giuridic', 'normativ', 'norma', 'codice civile', 'codice penale',
  'codice', 'decreto', 'd.lgs', 'dlgs', 'dpr', 'cassazione', 'sentenz',
  'giurisprudenz', 'diritto', 'diritti', 'obblig', 'recesso', 'disdetta',
  'sfratto', 'morosit', 'cedolare', 'registrazione', 'agenzia delle entrate',
  'imposta di registro', 'imposta', 'tassa', 'tasse', 'imu', 'tari', 'tasi',
  'irpef', 'caparra', 'deposito cauzionale', 'cauzion', 'usufrutto',
  'nuda propriet', 'usucapione', 'prelazione', 'servit', 'comodato',
  'ipoteca', 'mutuo', 'rogito', 'notaio', 'preliminare', 'compromesso',
  'catasto', 'visura', 'fideiussione', 'fideiussori', 'sinistro', 'franchigia',
  'procura', 'responsabilit', 'garanzia', 'vessatori', 'prescrizione',
  'diffida', 'messa in mora', 'sublocazione', 'avvocato', 'tribunale',
  'canone concordato', '4+4', '3+2', 'transitorio', 'tribut', 'fiscale',
  'bollo', 'pec', 'raccomandata', 'tutela', 'indennit', 'risarcimento',
  'inadempimento', 'risoluzione', 'rescissione', 'nullit', 'annullabilit',
  'penale', 'solidale', 'successione', 'eredit', 'testamento', 'donazione',
  'pignoramento', 'ingiuntivo', 'mediazione', 'conciliazione', 'arbitrato',
  'mandato', 'appalto', 'quietanza', 'permuta', 'evizione', 'vizi',
  'locatario', 'subentrante',
];

const CALENDAR_KEYWORDS = [
  'calendario', 'appuntament', 'impegn', 'agenda', 'evento', 'eventi',
  'promemoria', 'programma', 'segna', 'fissa', 'aggiungi', 'rimuovi',
  'cancella', 'elimina', 'sposta', 'preferit', 'apri', 'crea', 'salva',
  'novembre', 'dicembre', 'gennaio', 'febbraio', 'marzo', 'aprile', 'maggio',
  'giugno', 'luglio', 'agosto', 'settembre', 'ottobre', 'settimana',
  'mese', 'oggi', 'domani',
];

const IDENTITY_KEYWORDS = [
  'chi sei', 'come ti chiami', 'cosa fai', 'cosa puoi fare', 'presentati', 'house',
  'ciao', 'salve', 'buongiorno', 'buonasera', 'ehi', 'hey', 'aiuto', 'help',
];

const OFFICIAL_DOMAIN_PATTERNS = [
  /(^|\.)normattiva\.it$/i,
  /(^|\.)gazzettaufficiale\.it$/i,
  /(^|\.)senato\.it$/i,
  /(^|\.)camera\.it$/i,
  /(^|\.)parlamento\.it$/i,
  /(^|\.)governo\.it$/i,
  /(^|\.)quirinale\.it$/i,
  /(^|\.)cortedicassazione\.it$/i,
  /(^|\.)cortecostituzionale\.it$/i,
  /(^|\.)agenziaentrate\.gov\.it$/i,
  /(^|\.)giustizia\.it$/i,
  /\.gov\.it$/i,
  /\.europa\.eu$/i,
];

function isOfficialUrl(urlStr: string): boolean {
  try {
    const host = new URL(urlStr).hostname;
    return OFFICIAL_DOMAIN_PATTERNS.some((re) => re.test(host));
  } catch {
    return false;
  }
}

export interface PromptScopeInfo {
  allowed: boolean;
  scope: 'legal' | 'calendar' | 'house' | 'document' | 'identity' | 'document_followup' | 'out_of_scope';
  allowWebSearch: boolean;
  prefersAppTools: boolean;
}

export function classifyPromptScope(
  prompt: string,
  documents: DocumentItem[],
  attachedIds: string[] = [],
  hasHistory = false
): PromptScopeInfo {
  const q = prompt.toLowerCase().trim();
  if (!q) {
    return { allowed: false, scope: 'out_of_scope', allowWebSearch: false, prefersAppTools: false };
  }

  const matchesIdentity = IDENTITY_KEYWORDS.some((k) => q.includes(k));
  const matchesDocName = documents.some((d) => {
    const base = d.name.toLowerCase().replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ');
    return q.includes(d.name.toLowerCase()) || (base.length > 4 && q.includes(base));
  });
  const matchesDocKeyword = DOCUMENT_KEYWORDS.some((k) => q.includes(k));
  const matchesHouseKeyword = HOUSE_KEYWORDS.some((k) => q.includes(k));
  const matchesLegalKeyword = LEGAL_KEYWORDS.some((k) => q.includes(k));
  const matchesCalendarKeyword = CALENDAR_KEYWORDS.some((k) => q.includes(k));
  const hasAttachedDocs = attachedIds.length > 0;

  const asksAppAction =
    /\b(apri|crea|sposta|ordina|segna|fissa|aggiungi|elimina|rimuovi|condividi|stampa|salva|vai|mostra|cerca|filtra|assegna|preferit)\b/i.test(
      q
    );

  if (asksAppAction && (matchesCalendarKeyword || matchesDocKeyword || matchesDocName)) {
    return { allowed: true, scope: 'calendar', allowWebSearch: false, prefersAppTools: true };
  }
  if (matchesLegalKeyword) {
    return { allowed: true, scope: 'legal', allowWebSearch: !asksAppAction, prefersAppTools: asksAppAction };
  }
  if (matchesCalendarKeyword) {
    return { allowed: true, scope: 'calendar', allowWebSearch: false, prefersAppTools: true };
  }
  if (matchesHouseKeyword) {
    return { allowed: true, scope: 'house', allowWebSearch: !asksAppAction, prefersAppTools: asksAppAction };
  }
  if (matchesDocKeyword || matchesDocName || hasAttachedDocs) {
    return { allowed: true, scope: 'document', allowWebSearch: false, prefersAppTools: true };
  }
  if (matchesIdentity) {
    return { allowed: true, scope: 'identity', allowWebSearch: false, prefersAppTools: false };
  }
  if (
    hasHistory &&
    q.length <= 140 &&
    /\b(questo|questa|quello|sopra|approfondisci|spiega meglio|quale|quando|quanto|dove|perché|perche|ok|sì|si)\b/i.test(
      q
    )
  ) {
    return { allowed: true, scope: 'document_followup', allowWebSearch: false, prefersAppTools: true };
  }

  return { allowed: false, scope: 'out_of_scope', allowWebSearch: false, prefersAppTools: false };
}

// ===== SEQUENTIAL QUEUE (from prototipo text) =====
interface QueueEntry<T> {
  job: () => Promise<T>;
  resolve: (val: T) => void;
  reject: (err: unknown) => void;
}

const textApiQueue: QueueEntry<unknown>[] = [];
let isDrainingQueue = false;

async function drainTextQueue() {
  if (isDrainingQueue) return;
  isDrainingQueue = true;
  while (textApiQueue.length > 0) {
    const next = textApiQueue.shift();
    if (!next) continue;
    try {
      const res = await next.job();
      next.resolve(res);
    } catch (err) {
      next.reject(err);
    }
  }
  isDrainingQueue = false;
}

function enqueueTextApiCall<T>(job: () => Promise<T>): Promise<T> {
  return new Promise<T>((resolve, reject) => {
    textApiQueue.push({
      job,
      resolve: resolve as (v: unknown) => void,
      reject,
    });
    void drainTextQueue();
  });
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

function toFunctionDeclarations(tools: AgentToolDefinition[]): FunctionDeclaration[] {
  return tools.map((tool) => {
    const properties: Record<string, Schema> = {};
    for (const [key, prop] of Object.entries(tool.parameters.properties)) {
      properties[key] = {
        type: mapSchemaType(prop.type),
        description: prop.description,
        ...(prop.enum ? { enum: prop.enum } : {}),
        ...(prop.nullable ? { nullable: true } : {}),
      };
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

function buildTextSystemInstruction(
  state: AppStateData,
  attachedIds: string[],
  scopeInfo: PromptScopeInfo,
  isFirstTurn: boolean,
  extraDocs: DocumentItem[] = []
): string {
  const snapshot = getAgentContext(state);

  const allAvailableDocs = [
    ...state.documents,
    ...extraDocs.filter((ed) => !state.documents.some((d) => d.id === ed.id)),
  ];

  const selectedDocs =
    attachedIds.length > 0
      ? allAvailableDocs.filter((d) => attachedIds.includes(d.id))
      : allAvailableDocs;

  const docsBlock = selectedDocs
    .map((d) => {
      const tagNames = state.tags
        .filter((t) => d.tagIds.includes(t.id))
        .map((t) => t.name)
        .join(', ');
      const body = d.extractedText || d.summary || d.excerptBody;
      return `--- DOCUMENTO [id="${d.id}"] ${d.name} (${d.format}, ${d.size}, preferito=${d.isFavorite ? 'sì' : 'no'}${tagNames ? `, tag=${tagNames}` : ''}${d.expirationDate ? `, scadenza=${d.expirationDate}` : ''}) ---\n${body}${d.highlightedClause ? `\nClausola rilevante: ${d.highlightedClause}` : ''}`;
    })
    .join('\n\n');

  const greetingRule = isFirstTurn
    ? '- Questa è la PRIMA risposta della conversazione: puoi aprire con un breve saluto pulito presentandoti in prima persona (es. "Buongiorno, sono House.").'
    : '- Questa NON è la prima risposta della conversazione: VIETATO salutare di nuovo e non presentarti di nuovo. Vai subito al punto.';

  return `IDENTITÀ E POLITICA LINGUISTICA ASSOLUTA:
- Il tuo nome è "House", l'assistente AI integrato di HomeDoc.
- Rispondi SEMPRE ed ESCLUSIVAMENTE in ITALIANO naturale, anche se l'utente scrive in un'altra lingua.
- Parla SEMPRE in prima persona singolare ("io", "ho verificato", "posso aiutarti", "ho aggiunto").
- Dai sempre del "tu" all'utente (mai del "Lei"). Tono cordiale, professionale, pulito e sintetico.
${greetingRule}

REGOLE DI AMBITO:
1. Rispondi esclusivamente a domande riguardanti: documenti e archivio (cartelle, tag, stampa, condivisione, ordinamento), calendario/scadenze, gestione della casa/immobili/affitti/condominio, e termini legali/normative italiane.
2. Per normative italiane o Costituzione non presenti nei documenti caricati, cita ESCLUSIVAMENTE fonti ufficiali (Normattiva, Gazzetta Ufficiale, Agenzia delle Entrate, Senato/Camera, Codice Civile, portali .gov.it / .europa.eu).
3. VERIFICA ANTI-ALLUCINAZIONE: non inventare mai date, importi, clausole, eventi o documenti assenti nei dati forniti. Se un dato non è presente, dillo chiaramente.

AZIONI SULL'APP (TOOL CALLING):
- Hai a disposizione i Client Tools dell'app per agire realmente sulla UI (navigare, aprire documenti, creare cartelle, ordinare l'archivio, salvare note con create_document_note, gestire il calendario, condividere, stampare).
- Usa i tool quando l'utente ti chiede un'azione concreta sull'interfaccia. Non mostrare mai ID tecnici interni nella risposta testuale.

STATO CORRENTE DELL'APP (contextSnapshot):
${JSON.stringify({
  currentDateTime: snapshot.currentDateTime,
  currentRoute: snapshot.currentRoute,
  screenTitle: snapshot.screenTitle,
  activeFilters: snapshot.activeFilters,
  openModals: snapshot.openModals,
  folders: snapshot.visibleItems.folders,
  events: snapshot.visibleItems.events,
})}

AMBITO RILEVATO: ${scopeInfo.scope}

DOCUMENTI DISPONIBILI NELL'ARCHIVIO:
${docsBlock}`;
}

function mapToolToActionPill(toolName: string, result: ToolExecutionResult): ExecutedActionPill {
  const data = result.data as Record<string, unknown> | undefined;
  if (
    toolName === 'create_calendar_event' ||
    toolName === 'delete_calendar_event' ||
    toolName === 'change_calendar_month' ||
    toolName === 'open_new_event_modal'
  ) {
    return { summary: result.message, ctaType: 'calendar' };
  }
  if (
    toolName === 'open_document' ||
    toolName === 'open_last_uploaded_document' ||
    toolName === 'create_document_note' ||
    toolName === 'share_document'
  ) {
    const docId = typeof data?.id === 'string' ? data.id : typeof data?.docId === 'string' ? data.docId : undefined;
    return { summary: result.message, ctaType: docId ? 'doc' : 'library', docId };
  }
  if (
    toolName === 'create_folder' ||
    toolName === 'move_archive_item' ||
    toolName === 'sort_archive' ||
    toolName === 'search_documents' ||
    toolName === 'filter_documents_by_folder' ||
    toolName === 'toggle_favorite_document'
  ) {
    return { summary: result.message, ctaType: 'library' };
  }
  return { summary: result.message };
}

function findRelevantDoc(prompt: string, documents: DocumentItem[], attachedIds: string[]): DocumentItem | null {
  const q = prompt.toLowerCase();
  if (q.includes('bollett') || q.includes('luce') || q.includes('energi') || q.includes('elettr') || q.includes('pagopa') || q.includes('kwh')) {
    return documents.find((d) => d.id === 'doc-bolletta-luce') ?? null;
  }
  if (q.includes('cald') || q.includes('manutenz') || q.includes('fumi') || q.includes('bollino') || q.includes('vaillant')) {
    return documents.find((d) => d.id === 'doc-manutenzione-caldaia') ?? null;
  }
  if (q.includes('contratt') || q.includes('affitt') || q.includes('locaz') || q.includes('gramsci') || q.includes('rinnov') || q.includes('preavvis') || q.includes('clausol') || q.includes('cauzion')) {
    return documents.find((d) => d.id === 'doc-contratto-locazione') ?? null;
  }
  if (attachedIds.length === 1) {
    return documents.find((d) => d.id === attachedIds[0]) ?? null;
  }
  return null;
}

function buildSimulatedReply(
  prompt: string,
  state: AppStateData,
  attachedIds: string[],
  scopeInfo: PromptScopeInfo,
  isFirstTurn: boolean
): TextAgentReply {
  const q = prompt.toLowerCase();
  const intro = isFirstTurn ? 'Buongiorno, sono House. ' : '';
  const relevantDoc = findRelevantDoc(prompt, state.documents, attachedIds);

  if (scopeInfo.scope === 'identity') {
    return {
      text: `${intro}Posso aiutarti a capire, cercare, organizzare e verificare i tuoi documenti, gestire cartelle e tag dell’archivio, controllare il calendario e chiarire termini legali basati su fonti ufficiali.`,
      sourceBadge: 'House · Modalità locale',
      executedActions: [],
      webCitations: [],
      searchQueries: [],
    };
  }

  if (q.includes('subentro') || q.includes('incongruenz') || q.includes('verifica')) {
    return {
      text: `${intro}Ho verificato i documenti del subentro di Matteo Rossi e Luca Bianchi:\n- **Matteo Rossi**: documentazione conforme.\n- **Luca Bianchi**: 2 anomalie rilevate (documento d’identità scaduto il 10/10/2026 e firma mancante sulla delega di subentro).\n\nPuoi caricare i documenti aggiornati per completare la riverifica.`,
      sourceBadge: 'House · Modalità locale',
      executedActions: [],
      webCitations: [],
      searchQueries: [],
    };
  }

  if (q.includes('polizza') || q.includes('assicuraz') || q.includes('danni')) {
    return {
      text: `${intro}Dalla polizza assicurativa della casa in via Verdi risultano coperti i danni da **incendio, acqua e furto**. La denuncia del sinistro va presentata entro **3 giorni dall’evento** (Art. 7).`,
      sourceBadge: 'House · Modalità locale',
      executedActions: [],
      webCitations: [],
      searchQueries: [],
      highlightDoc: relevantDoc,
    };
  }

  if (q.includes('clausol') || q.includes('spese') || q.includes('scad') || q.includes('preavvis') || q.includes('rinnov')) {
    return {
      text: `${intro}Nel contratto di locazione della casa in via Verdi:\n- **Durata e rinnovo (Art. 3):** 4 anni con rinnovo tacito salvo disdetta con **preavviso di almeno 6 mesi**.\n- **Ripartizione spese (Art. 8):** spese condominiali ordinarie (€ 120/mese) e utenze a carico dell’inquilino; manutenzione straordinaria a carico del locatore.`,
      sourceBadge: 'House · Modalità locale',
      executedActions: [],
      webCitations: [],
      searchQueries: [],
      highlightDoc: relevantDoc,
    };
  }

  return {
    text: `${intro}Ho analizzato la tua richiesta nel contesto attuale (${getAgentContext(state).screenTitle}). Configura \`GEMINI_API_KEY\` (su Vercel) o \`VITE_GEMINI_API_KEY\` (in \`.env.local\`) per risposte AI complete in tempo reale.`,
    sourceBadge: 'House · Modalità locale',
    executedActions: [],
    webCitations: [],
    searchQueries: [],
    highlightDoc: relevantDoc,
  };
}

export interface TextAgentReply {
  text: string;
  sourceBadge: string;
  executedActions: ExecutedActionPill[];
  webCitations: WebCitation[];
  searchQueries: string[];
  highlightDoc?: DocumentItem | null;
}

interface RawLlmResponse {
  text: string;
  functionCalls: Array<{ name: string; args: Record<string, unknown> }>;
  webCitations: WebCitation[];
  searchQueries: string[];
  model: string;
  usedSearch: boolean;
}

async function callBackendOrDirectGemini(params: {
  systemInstruction: string;
  prompt: string;
  history: Array<{ role: 'user' | 'model'; text: string }>;
  functionDeclarations: FunctionDeclaration[];
  allowWebSearch: boolean;
  signal?: AbortSignal;
}): Promise<RawLlmResponse | null> {
  if (params.signal?.aborted) {
    throw new DOMException('Elaborazione interrotta', 'AbortError');
  }

  // 1. Try Vercel Serverless Function /api/chat first (production-safe)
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
        allowWebSearch: params.allowWebSearch,
      }),
    });

    if (res.ok) {
      return (await res.json()) as RawLlmResponse;
    }
    // If 404 (Vite dev server without Vercel CLI) or 503 missing server key, fall through to local key
  } catch (err) {
    if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
      throw new DOMException('Elaborazione interrotta', 'AbortError');
    }
    // Network/dev-server fallthrough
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
    ...params.history.slice(-10).map((t) => ({
      role: t.role,
      parts: [{ text: t.text }],
    })),
    { role: 'user' as const, parts: [{ text: params.prompt }] },
  ];

  const runDirect = async (modelName: string, withSearch: boolean) => {
    const tools: Array<Record<string, unknown>> = [];
    if (params.functionDeclarations.length > 0 && !withSearch) {
      tools.push({ functionDeclarations: params.functionDeclarations });
    } else if (withSearch) {
      tools.push({ googleSearch: {} });
    }

    return ai.models.generateContent({
      model: modelName,
      contents,
      config: {
        systemInstruction: params.systemInstruction,
        ...(tools.length > 0 ? { tools } : {}),
        temperature: 0.35,
      },
    });
  };

  let activeModel: string = TEXT_MODEL_CHAIN[0];
  let response;
  let usedSearch = false;

  const tryWithModel = async (modelName: string) => {
    if (params.allowWebSearch) {
      try {
        const r = await runDirect(modelName, true);
        usedSearch = true;
        return r;
      } catch (err) {
        const msg = err instanceof Error ? err.message : String(err);
        if (/429|quota|billing|google_search|grounding/i.test(msg)) {
          return runDirect(modelName, false);
        }
        throw err;
      }
    }
    return runDirect(modelName, false);
  };

  let lastErr: unknown = null;
  for (const candidateModel of TEXT_MODEL_CHAIN) {
    try {
      activeModel = candidateModel;
      response = await tryWithModel(candidateModel);
      lastErr = null;
      break;
    } catch (err) {
      lastErr = err;
      const msg = err instanceof Error ? err.message : String(err);
      const isRetryable = /404|NOT_FOUND|503|UNAVAILABLE|429|high demand|overloaded|no longer available/i.test(
        msg
      );
      if (!isRetryable) {
        throw err;
      }
    }
  }

  if (!response) {
    throw lastErr ?? new Error('Nessun modello Gemini disponibile al momento.');
  }

  const citationsMap = new Map<string, WebCitation>();
  const searchQueries: string[] = [];
  const candidates = (response as unknown as {
    candidates?: Array<{
      groundingMetadata?: {
        webSearchQueries?: string[];
        groundingChunks?: Array<{ web?: { uri?: string; title?: string } }>;
      };
    }>;
  }).candidates;

  const grounding = candidates?.[0]?.groundingMetadata;
  if (grounding?.webSearchQueries) {
    for (const q of grounding.webSearchQueries) {
      if (q && !searchQueries.includes(q)) searchQueries.push(q);
    }
  }
  if (grounding?.groundingChunks) {
    for (const chunk of grounding.groundingChunks) {
      const url = chunk.web?.uri;
      if (url && isOfficialUrl(url) && !citationsMap.has(url)) {
        citationsMap.set(url, { url, title: chunk.web?.title || url });
      }
    }
  }

  return {
    text: response.text ?? '',
    functionCalls: (response.functionCalls ?? []).map((fc) => ({
      name: fc.name ?? '',
      args: (fc.args as Record<string, unknown> | undefined) ?? {},
    })),
    webCitations: Array.from(citationsMap.values()),
    searchQueries,
    model: activeModel,
    usedSearch,
  };
}

export async function runTextAgent(params: {
  prompt: string;
  history: ChatMessage[];
  attachedDocIds: string[];
  extraDocs?: DocumentItem[];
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

    const state = params.getState();
    const extraDocs = params.extraDocs ?? [];
    const mergedDocs = [
      ...state.documents,
      ...extraDocs.filter((ed) => !state.documents.some((d) => d.id === ed.id)),
    ];
    const isFirstTurn = params.history.length === 0;
    const scopeInfo = classifyPromptScope(
      params.prompt,
      mergedDocs,
      params.attachedDocIds,
      !isFirstTurn
    );

    params.onLogEvent?.(
      'text',
      `Agente testuale · scope: ${scopeInfo.scope}`,
      params.prompt.slice(0, 100)
    );

    // 1. Out-of-scope guard before calling API
    if (!scopeInfo.allowed) {
      await new Promise<void>((resolve, reject) => {
        if (params.signal?.aborted) {
          reject(new DOMException('Elaborazione interrotta', 'AbortError'));
          return;
        }
        const timer = window.setTimeout(() => {
          params.signal?.removeEventListener('abort', onAbort);
          resolve();
        }, 450);
        const onAbort = () => {
          window.clearTimeout(timer);
          reject(new DOMException('Elaborazione interrotta', 'AbortError'));
        };
        params.signal?.addEventListener('abort', onAbort, { once: true });
      });
      return {
        text: isFirstTurn
          ? 'Buongiorno, sono House. Non trovo informazioni pertinenti a questa richiesta, perché posso aiutarti solo con i tuoi documenti, l’archivio, il calendario, la gestione della casa e le materie legali.'
          : 'Non trovo informazioni pertinenti a questa richiesta, perché posso aiutarti solo con i tuoi documenti, l’archivio, il calendario, la gestione della casa e le materie legali.',
        sourceBadge: 'House · Filtro ambito',
        executedActions: [],
        webCitations: [],
        searchQueries: [],
      };
    }

    const systemInstruction = buildTextSystemInstruction(
      state,
      params.attachedDocIds,
      scopeInfo,
      isFirstTurn,
      extraDocs
    );

    const historyTurns = params.history.slice(-8).map((m) => ({
      role: (m.role === 'user' ? 'user' : 'model') as 'user' | 'model',
      text: m.content,
    }));

    const functionDeclarations = toFunctionDeclarations(params.agentTools);

    try {
      const llmRes = await callBackendOrDirectGemini({
        systemInstruction,
        prompt: params.prompt,
        history: historyTurns,
        functionDeclarations,
        allowWebSearch: scopeInfo.allowWebSearch && !scopeInfo.prefersAppTools,
        signal: params.signal,
      });

      if (params.signal?.aborted) {
        throw new DOMException('Elaborazione interrotta', 'AbortError');
      }

      if (!llmRes) {
        return buildSimulatedReply(
          params.prompt,
          { ...state, documents: mergedDocs },
          params.attachedDocIds,
          scopeInfo,
          isFirstTurn
        );
      }

      const executedActions: ExecutedActionPill[] = [];
      let finalText = llmRes.text.trim();

      // Execute any unified Client Tool calls requested by Gemini
      if (llmRes.functionCalls.length > 0) {
        const toolResultsSummary: string[] = [];
        for (const call of llmRes.functionCalls) {
          params.onLogEvent?.('tool', `[Testo] Tool call: ${call.name}`, JSON.stringify(call.args));
          const res = params.executeTool(call.name, call.args);
          params.onLogEvent?.(
            'tool',
            `[Testo] Tool result (${res.ok ? 'OK' : 'ERR'}): ${call.name}`,
            res.message
          );
          if (res.ok) {
            executedActions.push(mapToolToActionPill(call.name, res));
          }
          toolResultsSummary.push(`${call.name}: ${res.message}`);
        }

        // If Gemini returned only function calls without explanatory prose, ask for a concise Italian confirmation
        if (!finalText) {
          const followUp = await callBackendOrDirectGemini({
            systemInstruction,
            prompt: `Hai appena eseguito questi comandi richiesti dall'utente ("${params.prompt}"):\n${toolResultsSummary.join('\n')}\nRispondi all'utente in italiano in 1-2 frasi chiare confermando l'operazione svolta (senza ripetere saluti).`,
            history: historyTurns,
            functionDeclarations: [],
            allowWebSearch: false,
            signal: params.signal,
          });
          finalText =
            followUp?.text.trim() ||
            executedActions.map((a) => a.summary).join(' ');
        }
      }

      const usedWeb = llmRes.webCitations.length > 0 || llmRes.searchQueries.length > 0;
      const sourceBadge = usedWeb
        ? `House · ${llmRes.model} · Fonti ufficiali`
        : `House · ${llmRes.model}`;

      return {
        text: finalText || 'Operazione completata.',
        sourceBadge,
        executedActions,
        webCitations: llmRes.webCitations,
        searchQueries: llmRes.searchQueries,
        highlightDoc: findRelevantDoc(params.prompt, params.getState().documents, params.attachedDocIds),
      };
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw err;
      }
      const msg = err instanceof Error ? err.message : String(err);
      params.onLogEvent?.('error', '[Testo] Errore chiamata Gemini (uso fallback locale)', msg);
      // Graceful fallback to local curated reply so demos never break on transient 503/429 spikes
      const fallback = buildSimulatedReply(
        params.prompt,
        state,
        params.attachedDocIds,
        scopeInfo,
        isFirstTurn
      );
      return {
        ...fallback,
        sourceBadge: 'House · Fallback locale (server Gemini occupato)',
      };
    }
  });
}
