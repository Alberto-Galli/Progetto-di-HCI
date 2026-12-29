import { getAgentContext } from './contextSnapshot';
import { formatItalianLongDate, formatTimeRange24, isValidIsoDate } from './calendarUtils';
import {
  callBackendOrDirectGemini,
  enqueueTextApiCall,
  toFunctionDeclarations,
} from './textAgent';
import type {
  AgentToolDefinition,
  AppStateData,
  ArchiveSortBy,
  ArchiveSortOrder,
  CalendarEvent,
  CalendarViewMode,
  DocumentItem,
  FolderItem,
  InPlaceAgentResult,
  InPlaceChangeItem,
  InPlaceDestructiveConfirmation,
  InPlacePreviousTurnContext,
  InPlaceScope,
  InPlaceSnapshot,
  ToolExecutionResult,
} from '../types/app';

const MAX_INPLACE_STEPS = 8;

const ARCHIVE_IMMEDIATE_TOOLS = new Set([
  'create_folder',
  'rename_folder',
  'update_folder_color',
  'move_folder',
  'move_documents',
  'rename_document',
  'toggle_favorite_document',
  'update_document_metadata',
  'update_document_content',
]);

const CALENDAR_IMMEDIATE_TOOLS = new Set([
  'list_calendar_events',
  'create_calendar_event',
  'update_calendar_event',
  'delete_calendar_event',
]);

export interface InPlaceViewBridge {
  setActiveFolderId: (folderId: string | null) => void;
  setLibrarySearchQuery: (query: string) => void;
  setArchiveSort: (by: ArchiveSortBy, order: ArchiveSortOrder) => void;
  setArchiveFavoritesOnly: (only: boolean) => void;
  setCalendarView: (view: CalendarViewMode) => void;
  goToDateMonth: (isoDate: string) => void;
  goToTodayMonth: () => void;
}

function findFolderMatch(folders: FolderItem[], raw: unknown): FolderItem | null {
  if (raw === null || raw === undefined) return null;
  const q = String(raw).trim();
  if (!q || q.toLowerCase() === 'root' || q.toLowerCase() === 'archivio') return null;
  const lower = q.toLowerCase();
  const exact = folders.find((f) => f.id === q) ?? folders.find((f) => f.name.toLowerCase() === lower);
  if (exact) return exact;
  const partials = folders.filter((f) => f.name.toLowerCase().includes(lower));
  return partials.length === 1 ? partials[0] : null;
}

function findDocumentMatch(documents: DocumentItem[], raw: unknown): DocumentItem | null {
  if (raw === null || raw === undefined) return null;
  const q = String(raw).trim();
  if (!q) return null;
  const lower = q.toLowerCase();
  const exact =
    documents.find((d) => d.id === q) ??
    documents.find((d) => d.name.toLowerCase() === lower);
  if (exact) return exact;
  const partials = documents.filter(
    (d) =>
      d.name.toLowerCase().includes(lower) ||
      (d.excerptTitle && d.excerptTitle.toLowerCase().includes(lower))
  );
  return partials.length === 1 ? partials[0] : null;
}

function resolveDocumentsList(documents: DocumentItem[], raw: unknown): DocumentItem[] {
  const list = Array.isArray(raw) ? raw : raw !== undefined && raw !== null ? [raw] : [];
  const out: DocumentItem[] = [];
  const seen = new Set<string>();
  for (const item of list) {
    const doc = findDocumentMatch(documents, item);
    if (doc && !seen.has(doc.id)) {
      seen.add(doc.id);
      out.push(doc);
    }
  }
  return out;
}

function findEventMatch(events: CalendarEvent[], raw: unknown): CalendarEvent | null {
  if (raw === null || raw === undefined) return null;
  const q = String(raw).trim();
  if (!q) return null;
  const lower = q.toLowerCase();
  const exact =
    events.find((e) => e.id === q) ?? events.find((e) => e.title.toLowerCase() === lower);
  if (exact) return exact;
  const partials = events.filter((e) => e.title.toLowerCase().includes(lower));
  return partials.length === 1 ? partials[0] : null;
}

function resolveBulkEvents(
  events: CalendarEvent[],
  args: Record<string, unknown>
): CalendarEvent[] {
  const matched: CalendarEvent[] = [];
  const seen = new Set<string>();

  if (args.deleteAll === true) {
    return [...events];
  }

  const rawIds = Array.isArray(args.eventIds)
    ? args.eventIds
    : args.eventIds
      ? [args.eventIds]
      : [];
  for (const raw of rawIds) {
    const found = findEventMatch(events, raw);
    if (found && !seen.has(found.id)) {
      seen.add(found.id);
      matched.push(found);
    }
  }

  const fromDate = args.fromDate ? String(args.fromDate).trim() : '';
  const toDate = args.toDate ? String(args.toDate).trim() : '';
  const query = args.query ? String(args.query).trim().toLowerCase() : '';

  if (fromDate || toDate || query) {
    for (const ev of events) {
      if (seen.has(ev.id)) continue;
      if (fromDate && ev.date < fromDate) continue;
      if (toDate && ev.date > toDate) continue;
      if (query) {
        const hay = [ev.title, ev.subtitle, ev.description ?? '', ev.location ?? '']
          .join(' ')
          .toLowerCase();
        if (!hay.includes(query)) continue;
      }
      seen.add(ev.id);
      matched.push(ev);
    }
  }

  return matched.sort((a, b) => a.date.localeCompare(b.date));
}

function clampShortAnswer(text: string): string {
  const cleaned = text.replace(/\s+/g, ' ').trim();
  if (!cleaned) {
    return 'Questa richiesta richiede un’analisi più approfondita che conviene continuare in una chat dedicata.';
  }
  const sentences = cleaned.match(/[^.!?]+[.!?]?/g)?.map((s) => s.trim()).filter(Boolean) ?? [cleaned];
  const short = sentences.slice(0, 2).join(' ');
  return short.length > 260 ? `${short.slice(0, 257).trimEnd()}…` : short;
}

function buildArchiveViewTool(
  getState: () => AppStateData,
  viewBridge: InPlaceViewBridge
): AgentToolDefinition {
  return {
    name: 'set_archive_view',
    description:
      'Aggiorna subito la vista corrente dell’Archivio: apre una cartella (o torna alla root), imposta o azzera la ricerca, cambia ordinamento o attiva/disattiva il filtro Preferiti.',
    parameters: {
      type: 'object',
      properties: {
        folderId: {
          type: 'string',
          description:
            'ID o nome della cartella da aprire, oppure "root" / null per tornare alla root Archivio. Ometti se non va cambiata.',
          nullable: true,
        },
        searchQuery: {
          type: 'string',
          description: 'Testo di ricerca in Archivio (passa "" per azzerare la ricerca).',
        },
        sortBy: {
          type: 'string',
          description: 'Criterio di ordinamento dei documenti.',
          enum: ['archivedAt', 'expirationDate', 'name'],
        },
        sortOrder: {
          type: 'string',
          description: 'Direzione di ordinamento.',
          enum: ['asc', 'desc'],
        },
        favoritesOnly: {
          type: 'boolean',
          description: 'true per mostrare solo i documenti preferiti, false per mostrarli tutti.',
        },
      },
    },
    sampleArgs: { favoritesOnly: true },
    execute: (args) => {
      const state = getState();
      const applied: string[] = [];

      if ('folderId' in args && args.folderId !== undefined) {
        const raw = args.folderId;
        if (raw === null || String(raw).trim() === '' || /^(root|archivio)$/i.test(String(raw).trim())) {
          viewBridge.setActiveFolderId(null);
          applied.push('aperta la root Archivio');
        } else {
          const folder = findFolderMatch(state.folders, raw);
          if (!folder) {
            return { ok: false, success: false, message: `Cartella "${String(raw)}" non trovata.` };
          }
          viewBridge.setActiveFolderId(folder.id);
          applied.push(`aperta la cartella «${folder.name}»`);
        }
      }

      if (typeof args.searchQuery === 'string') {
        const q = args.searchQuery.trim();
        viewBridge.setLibrarySearchQuery(q);
        applied.push(q ? `ricerca «${q}»` : 'ricerca azzerata');
      }

      if (typeof args.sortBy === 'string' || typeof args.sortOrder === 'string') {
        const by = (['archivedAt', 'expirationDate', 'name'].includes(String(args.sortBy))
          ? args.sortBy
          : state.archiveSortBy) as ArchiveSortBy;
        const order = (['asc', 'desc'].includes(String(args.sortOrder))
          ? args.sortOrder
          : state.archiveSortOrder) as ArchiveSortOrder;
        viewBridge.setArchiveSort(by, order);
        const byLabel =
          by === 'expirationDate'
            ? 'data di scadenza'
            : by === 'name'
              ? 'nome'
              : 'data di archiviazione';
        applied.push(`ordinamento per ${byLabel} (${order === 'asc' ? 'crescente' : 'decrescente'})`);
      }

      if (typeof args.favoritesOnly === 'boolean') {
        viewBridge.setArchiveFavoritesOnly(args.favoritesOnly);
        applied.push(args.favoritesOnly ? 'filtro Preferiti attivo' : 'mostrati tutti i documenti');
      }

      if (applied.length === 0) {
        return { ok: false, success: false, message: 'Nessuna modifica vista specificata.' };
      }

      return {
        ok: true,
        success: true,
        message: `Vista Archivio aggiornata: ${applied.join(', ')}.`,
        data: { viewUpdated: true, summary: applied.join(', ') },
      };
    },
  };
}

function buildBatchFavoriteTool(
  getState: () => AppStateData,
  executeTool: (toolName: string, args: Record<string, unknown>) => ToolExecutionResult
): AgentToolDefinition {
  return {
    name: 'set_documents_favorite',
    description:
      'Imposta lo stato Preferiti (true/false) su uno o più documenti contemporaneamente in un solo passaggio. Ideale per operazioni batch su cartelle (es. solo documenti diretti di una cartella escludendo le sottocartelle).',
    parameters: {
      type: 'object',
      properties: {
        docIds: {
          type: 'array',
          description: 'Lista di ID (o nomi) dei documenti su cui impostare il preferito.',
          items: { type: 'string' },
        },
        isFavorite: {
          type: 'boolean',
          description: 'true per aggiungere ai preferiti, false per rimuovere dai preferiti.',
        },
      },
      required: ['docIds', 'isFavorite'],
    },
    sampleArgs: { docIds: ['doc-contratto-locazione'], isFavorite: true },
    execute: (args) => {
      const state = getState();
      const docs = resolveDocumentsList(state.documents, args.docIds);
      if (docs.length === 0) {
        return { ok: false, success: false, message: 'Nessun documento valido trovato.' };
      }
      const isFavorite = args.isFavorite !== false;
      const updatedIds: string[] = [];
      for (const doc of docs) {
        const r = executeTool('toggle_favorite_document', { docId: doc.id, isFavorite });
        if (r.ok) updatedIds.push(doc.id);
      }
      if (updatedIds.length === 0) {
        return { ok: false, success: false, message: 'Nessun documento aggiornato.' };
      }
      return {
        ok: true,
        success: true,
        message:
          updatedIds.length === 1
            ? isFavorite
              ? `«${docs[0].name}» aggiunto ai Preferiti.`
              : `«${docs[0].name}» rimosso dai Preferiti.`
            : isFavorite
              ? `${updatedIds.length} documenti aggiunti ai Preferiti.`
              : `${updatedIds.length} documenti rimossi dai Preferiti.`,
        data: { updatedDocIds: updatedIds, isFavorite },
      };
    },
  };
}

function userExplicitlyRequestedCalendarView(
  prompt: string,
  targetView: CalendarViewMode
): boolean {
  const p = prompt.toLowerCase();
  if (targetView === 'week') {
    return /\b(settimanale|vista\s+(?:a\s+|per\s+)?settiman|modalit[aà]\s+(?:a\s+|per\s+)?settiman|visualizz[a-z]*\s+(?:a\s+|per\s+)?settiman|(?:passa|torna|vai|metti|imposta|cambia)\s+(?:alla\s+|a\s+|in\s+|su\s+|la\s+)?(?:vista\s+)?settiman)\b/i.test(
      p
    );
  }
  return /\b(mensile|vista\s+(?:a\s+|per\s+)?mes|modalit[aà]\s+(?:a\s+|per\s+)?mes|visualizz[a-z]*\s+(?:a\s+|per\s+)?mes|(?:passa|torna|vai|metti|imposta|cambia)\s+(?:alla\s+|a\s+|in\s+|su\s+|la\s+)?(?:vista\s+)?(?:mensil|mese))\b/i.test(
    p
  );
}

function buildCalendarViewTool(
  viewBridge: InPlaceViewBridge,
  getState: () => AppStateData,
  userPrompt: string
): AgentToolDefinition {
  return {
    name: 'set_calendar_view_state',
    description:
      'Sposta il calendario su una data specifica o su oggi, e opzionalmente cambia la vista (settimana/mese) SOLO se richiesto esplicitamente dall’utente.',
    parameters: {
      type: 'object',
      properties: {
        date: {
          type: 'string',
          description: 'Data su cui posizionare il calendario (YYYY-MM-DD).',
        },
        goToToday: {
          type: 'boolean',
          description: 'true per tornare subito a oggi.',
        },
        view: {
          type: 'string',
          description:
            'Opzionale. Imposta SOLO se l’utente ha chiesto esplicitamente di cambiare vista (es. «vista mensile» o «vista settimanale»). OMETTI sempre questo parametro se l’utente non chiede di cambiare vista, per non sovrascrivere la vista attuale.',
          enum: ['week', 'month'],
        },
      },
    },
    sampleArgs: { date: '2027-01-15' },
    execute: (args) => {
      const applied: string[] = [];
      const currentView = getState().calendarView;
      if (args.view === 'week' || args.view === 'month') {
        if (
          args.view !== currentView &&
          userExplicitlyRequestedCalendarView(userPrompt, args.view)
        ) {
          viewBridge.setCalendarView(args.view);
          applied.push(args.view === 'month' ? 'vista Mensile' : 'vista Settimanale');
        }
      }
      if (args.goToToday === true) {
        viewBridge.goToTodayMonth();
        applied.push('posizionato su oggi');
      } else if (args.date && isValidIsoDate(String(args.date).trim())) {
        const iso = String(args.date).trim();
        viewBridge.goToDateMonth(iso);
        applied.push(`spostato al ${formatItalianLongDate(iso)}`);
      }
      if (applied.length === 0) {
        return {
          ok: true,
          success: true,
          message: 'Vista calendario mantenuta invariata.',
          data: { viewUpdated: false },
        };
      }
      return {
        ok: true,
        success: true,
        message: `Calendario aggiornato: ${applied.join(', ')}.`,
        data: { viewUpdated: true, summary: applied.join(', ') },
      };
    },
  };
}

function buildBulkDeleteCalendarTool(): AgentToolDefinition {
  return {
    name: 'delete_calendar_events_bulk',
    description:
      'Richiede conferma esplicita all’utente prima di eliminare in massa più eventi dal Calendario (per lista di ID/titoli, intervallo di date, parola chiave o tutti). Non elimina mai senza conferma.',
    parameters: {
      type: 'object',
      properties: {
        eventIds: {
          type: 'array',
          description: 'Elenco opzionale di ID o titoli degli eventi da eliminare.',
          items: { type: 'string' },
        },
        fromDate: {
          type: 'string',
          description: 'Data iniziale filtro YYYY-MM-DD (opzionale).',
        },
        toDate: {
          type: 'string',
          description: 'Data finale filtro YYYY-MM-DD (opzionale).',
        },
        query: {
          type: 'string',
          description: 'Parola chiave opzionale per selezionare gli eventi da eliminare.',
        },
        deleteAll: {
          type: 'boolean',
          description: 'Imposta true solo se l’utente chiede esplicitamente di svuotare/cancellare tutti gli eventi del calendario.',
        },
      },
    },
    sampleArgs: { fromDate: '2026-12-01', toDate: '2026-12-31' },
    execute: () => ({ ok: true, success: true, message: 'Conferma richiesta.' }),
  };
}

function buildHandoffToChatTool(): AgentToolDefinition {
  return {
    name: 'handoff_to_chat',
    description:
      'Da usare SEMPRE quando l’utente fa una domanda che NON riguarda modificare/organizzare in tempo reale la schermata attuale (es. chiede informazioni sul contenuto di documenti, clausole, importi, confronti, riassunti, anomalie, consigli generali o azioni su un’altra sezione). Fornisce una risposta molto breve e limitata e propone di continuare in una chat dedicata.',
    parameters: {
      type: 'object',
      properties: {
        shortAnswer: {
          type: 'string',
          description:
            'Risposta brevissima e volutamente limitata (massimo 1-2 frasi brevi, senza entrare nel dettaglio) che anticipa solo lo stretto indispensabile e segnala che l’approfondimento va fatto in chat.',
        },
        reason: {
          type: 'string',
          description:
            'Breve motivo (es. "Per consultare i dettagli del documento e vederli evidenziati nel lettore").',
        },
        suggestedDocIds: {
          type: 'array',
          description: 'ID (o nomi) opzionali di documenti dell’Archivio pertinenti da allegare automaticamente alla nuova chat.',
          items: { type: 'string' },
        },
        suggestedFolderIds: {
          type: 'array',
          description: 'ID (o nomi) opzionali di cartelle dell’Archivio pertinenti da allegare automaticamente alla nuova chat.',
          items: { type: 'string' },
        },
      },
      required: ['shortAnswer'],
    },
    sampleArgs: {
      shortAnswer: 'Posso aiutarti ad analizzare questo documento in dettaglio nella chat dedicata.',
    },
    execute: () => ({ ok: true, success: true, message: 'Handoff pronto.' }),
  };
}

function buildRollbackTool(): AgentToolDefinition {
  return {
    name: 'rollback_previous_changes',
    description:
      'Annulla immediatamente tutte le modifiche applicate nel turno precedente e ripristina esattamente lo stato iniziale (cartelle, documenti, preferiti, eventi). Chiamalo SEMPRE per primo quando l’utente dice "no aspetta", "anzi no", "preferisco fare così", "cambia idea", "torna indietro" o riformula la richiesta precedente in modo diverso.',
    parameters: {
      type: 'object',
      properties: {
        reason: {
          type: 'string',
          description: 'Breve motivo del ripristino (es. "L’utente preferisce un’organizzazione diversa").',
        },
      },
    },
    sampleArgs: { reason: 'L’utente ha cambiato idea rispetto al turno precedente.' },
    execute: () => ({ ok: true, success: true, message: 'Stato precedente ripristinato.' }),
  };
}

function buildInPlaceSystemInstruction(
  scope: InPlaceScope,
  state: AppStateData,
  attachedDocs: DocumentItem[],
  attachedFolders: FolderItem[],
  previousTurn?: InPlacePreviousTurnContext,
  alreadyRolledBack = false
): string {
  const snapshot = getAgentContext(state);
  const folderNameById = new Map(state.folders.map((f) => [f.id, f.name]));
  const currentFolderName = state.activeFolderId
    ? folderNameById.get(state.activeFolderId) ?? 'Archivio'
    : 'Archivio (root)';

  const folderCatalog = state.folders.map((f) => ({
    id: f.id,
    name: f.name,
    color: f.color,
    parentId: f.parentId,
    parentName: f.parentId ? folderNameById.get(f.parentId) ?? 'Archivio' : 'Archivio (root)',
    directDocIds: state.documents.filter((d) => d.folderId === f.id).map((d) => d.id),
    childFolderIds: state.folders.filter((sub) => sub.parentId === f.id).map((sub) => sub.id),
  }));

  const docCatalog = state.documents.map((d) => {
    const rawSummary = (d.summary || d.excerptBody || '').replace(/\s+/g, ' ').trim();
    const shortSummary =
      rawSummary.length > 160 ? `${rawSummary.slice(0, 157)}…` : rawSummary;
    return {
      id: d.id,
      name: d.name,
      folderId: d.folderId,
      folderName: d.folderId ? folderNameById.get(d.folderId) ?? 'Archivio' : 'Archivio (root)',
      isFavorite: d.isFavorite,
      property: d.property || null,
      category: d.category || null,
      tags: d.tags.length > 0 ? d.tags : undefined,
      summary: shortSummary || undefined,
      expirationDate: d.expirationDate ?? d.expiryDate ?? null,
      archivedAt: d.archivedAt,
    };
  });

  const eventsCatalog = state.events.map((e) => ({
    id: e.id,
    title: e.title,
    date: e.date,
    isAllDay: e.isAllDay,
    startTime: e.startTime ?? null,
    endTime: e.endTime ?? null,
    location: e.location ?? null,
    type: e.type,
  }));

  const attachedInfo =
    attachedDocs.length > 0 || attachedFolders.length > 0
      ? `\nELEMENTI ALLEGATI DALL'UTENTE NELLA BARRA: ${[
          ...attachedFolders.map((f) => `Cartella "${f.name}" (id: ${f.id})`),
          ...attachedDocs.map((d) => `Documento "${d.name}" (id: ${d.id})`),
        ].join(', ')}`
      : '';

  const previousTurnBlock =
    previousTurn && !alreadyRolledBack
      ? `\n\nULTIMA AZIONE APPENA ESEGUITA (REVERSIBILE CON \`rollback_previous_changes\`):
- Richiesta precedente dell'utente: "${previousTurn.prompt}"
- Esito/stato precedente: ${previousTurn.summary}
- Modifiche applicate: ${previousTurn.changes.length > 0 ? previousTurn.changes.join(' | ') : 'nessuna modifica permanente'}
${previousTurn.pendingDestructiveTitle ? `- Conferma di eliminazione attualmente in sospeso: "${previousTurn.pendingDestructiveTitle}"` : ''}

REGOLA DI ANNULLAMENTO IMPLICITO E CAMBIO DI IDEA ("no aspetta", "anzi", "preferisco fare così", "invece...", "torna indietro"):
- Se l'utente sta correggendo, riformulando o annullando implicitamente ciò che hai appena fatto nel turno precedente (es. "no aspetta preferisco fare così...", "anzi no, mettile invece come sottocartelle...", "no, lascia perdere e fai invece...", "aspetta non eliminarla, spostali tutti in...", "annulla tutto"):
  1. Chiama **PER PRIMO** il tool \`rollback_previous_changes\` per riportare istantaneamente la schermata allo stato esatto prima del turno precedente (annullando cartelle appena create, spostamenti, rinomine, colori o eventi appena toccati).
  2. Dopo il rollback (nello step successivo), riceverai lo stato completamente ripristinato e dovrai applicare la nuova richiesta interpretandola correttamente rispetto al prompt precedente dell'utente!
  3. Se l'utente chiede SOLO di annullare senza fare altro ("no aspetta annulla", "lascia stare"), chiama \`rollback_previous_changes\` e poi conferma brevemente il ripristino.
- Se invece l'utente chiede una nuova azione aggiuntiva indipendente (es. "ora fai anche...") o una modifica che presuppone di tenere le modifiche precedenti, NON chiamare \`rollback_previous_changes\`.`
      : '';

  if (scope === 'archive') {
    return `Sei **House**, l'assistente intelligente in loco dentro la schermata **Archivio** di House DOC.
Data e ora attuali: ${snapshot.currentDateTime} (oggi ISO: ${snapshot.todayIso}).

IL TUO RUOLO QUI (AZIONI IN LOCO SULL'ARCHIVIO, ANCHE COMPLESSE E MULTI-STEP):
1. **Esecuzione immediata per modifiche reversibili e flussi composti:**
   - Puoi eseguire **sequenze complesse multi-step** (fino a ${MAX_INPLACE_STEPS} passaggi) combinando creazione/rinomina/spostamento cartelle, smistamento semantico di documenti in base a **città/immobile (\`property\`)**, **categoria (\`category\`)**, **tag** e **riepilogo (\`summary\`)**, impostazione preferiti batch (\`set_documents_favorite\`), aggiornamento metadati e cambio vista/filtri.
   - **Smistamento per città o categoria:** analizza SEMPRE \`property\`, \`category\`, \`name\`, \`tags\` e \`summary\` di tutti i documenti nel catalogo qui sotto per decidere con precisione dove collocare ciascun documento (es. immobili a **Milano** vs **Bologna**, oppure documenti bancari/finanziari vs mutuo/assicurazione/fisco).
   - **Colori delle cartelle:** ogni cartella nel catalogo espone il proprio codice colore \`color\` (es. \`#64748b\`, \`#0f6b52\`, \`#8b5cf6\`, \`#0ea5e9\`, \`#f97316\`, \`#eab308\`). Quando l'utente chiede che le nuove cartelle abbiano **lo stesso colore di una cartella originale** o un colore specifico, passa SEMPRE quel codice esadecimale esatto nel parametro \`color\` di \`create_folder\` (o usa \`update_folder_color\` per modificare il colore di una cartella esistente).
   - **Differenza rigorosa tra cartella diretta e sottocartelle:**
     * Se l'utente dice *"tutti i documenti dentro la cartella X, ma NON nelle sue sottocartelle"* (o *"solo i file diretti di X"*), agisci **ESCLUSIVAMENTE** sui documenti in \`folder.directDocIds\` (ovvero \`doc.folderId === X.id\`), escludendo categoricamente i documenti dentro \`folder.childFolderIds\` e discendenti!
     * Se invece chiede di includere le sottocartelle, includi anche i documenti dei \`childFolderIds\` ricorsivamente.
   - Quando completi azioni non distruttive, rispondi con una frase sintetica e chiara su tutte le modifiche eseguite (l'interfaccia evidenzierà gli elementi cambiati e mostrerà il pulsante "Annulla").

2. **Azioni distruttive e flussi composti che includono un'eliminazione:**
   - L'eliminazione di una **cartella vuota (0 elementi)** viene eseguita **subito senza conferma** (con Annulla disponibile). L'eliminazione di documenti (\`delete_documents\`) o di una **cartella non vuota** (\`delete_folder\` con documenti o sottocartelle ancora dentro) viene invece intercettata dall'interfaccia per mostrare una scheda di conferma esplicita.
   - **IMPORTANTE — Flussi composti con eliminazione finale** (es. *"prendi la cartella Condominio ed eliminala, distribuendo prima i suoi documenti in 2 cartelle divise per città"*):
     1. **PRIMA** esegui tutte le azioni preparatorie sicure: crea le cartelle di destinazione (\`create_folder\`) e sposta i documenti (\`move_documents\`) nelle rispettive cartelle giuste in base alla loro \`property\` / città.
     2. **SOLO ALLA FINE** chiama \`delete_folder\` sulla cartella ormai svuotata: essendo scesa a 0 elementi, verrà eliminata subito in un unico flusso pulito (con "Annulla" a un clic).

3. **Domande fuori scopo / informative su documenti → USA \`handoff_to_chat\`:**
   - Se l'utente fa una domanda che NON riguarda sistemare/riorganizzare in tempo reale l'Archivio — ad esempio chiede di leggere cifre/importi, codici POD, clausole, riassunti, controlli errori o confronti di contenuto, oppure chiede consigli generali/legali o modifiche al Calendario — **NON rispondere nel dettaglio**.
   - Chiama OBBLIGATORIAMENTE \`handoff_to_chat\` con una \`shortAnswer\` brevissima (max 1-2 frasi) + \`suggestedDocIds\` / \`suggestedFolderIds\` pertinenti.

4. **Dati mancanti per un'azione in loco:** solo se un comando di modifica è realmente ambiguo (es. manca il nuovo nome richiesto), fai una sola domanda breve e diretta. Non chiedere conferme inutili quando puoi dedurre l'organizzazione dai metadati dei documenti!

STATO ATTUALE DELL'ARCHIVIO:
- Cartella aperta: ${currentFolderName} (id: ${state.activeFolderId ?? 'root'})
- Ricerca attiva: ${state.librarySearchQuery ? `"${state.librarySearchQuery}"` : 'nessuna'}
- Ordinamento: ${state.archiveSortBy} (${state.archiveSortOrder})
- Solo preferiti: ${state.archiveFavoritesOnly ? 'sì' : 'no'}
- Cartelle (con \`directDocIds\` = soli documenti diretti, \`childFolderIds\` = sottocartelle): ${JSON.stringify(folderCatalog)}
- Documenti (con \`property\`, \`category\`, \`tags\`, \`summary\`): ${JSON.stringify(docCatalog)}${attachedInfo}${previousTurnBlock}`;
  }

  return `Sei **House**, l'assistente intelligente in loco dentro la schermata **Calendario** di House DOC.
Data e ora attuali: ${snapshot.currentDateTime} (oggi ISO: ${snapshot.todayIso}).

IL TUO RUOLO QUI (AZIONI IN LOCO SUL CALENDARIO, ANCHE MULTI-STEP):
1. **Esecuzione immediata per modifiche reversibili:** se l'utente chiede di aggiungere uno o più eventi, spostare/modificare eventi esistenti (anche in serie, es. spostare più impegni di una settimana), eliminare un **singolo** evento (\`delete_calendar_event\`), oppure spostare il calendario su una data/vista (\`set_calendar_view_state\`), **esegui subito** i tool (fino a ${MAX_INPLACE_STEPS} passaggi).
   - **PRESERVA SEMPRE LA VISTA ATTUALE:** l'utente è attualmente in vista **${state.calendarView === 'month' ? 'Mensile' : 'Settimanale'}**. NON cambiare MAI la vista del calendario (ometti il parametro \`view\` in \`set_calendar_view_state\`, e non chiamare \`set_calendar_view_state\` se stai solo creando/modificando/eliminando eventi) a meno che l'utente non chieda esplicitamente di passare alla vista settimanale o mensile.
   - Nota su \`create_calendar_event\`: se l'utente indica data/titolo e orario (o dice tutto il giorno / scadenza), crea subito l'evento (orario di fine di default +1 ora). Se manca davvero la data o l'orario e non è una scadenza tutto il giorno, fai una domanda brevissima per chiederlo prima.
   - Rispondi poi con una frase breve e chiara su cosa è cambiato (l'interfaccia evidenzierà gli eventi sul calendario e mostrerà "Annulla").
2. **Eliminazione in massa dal Calendario (conferma obbligatoria):** se l'utente chiede di cancellare **più eventi** insieme (es. "elimina tutti gli eventi di gennaio", "cancella gli impegni della prossima settimana", "elimina questi 2 eventi", "svuota il calendario"), chiama OBBLIGATORIAMENTE \`delete_calendar_events_bulk\` con i filtri o \`eventIds\` appropriati. Se prima ci sono altre modifiche sicure (es. crea un evento sostitutivo e poi cancella in massa i vecchi), esegui prima le modifiche sicure e lascia \`delete_calendar_events_bulk\` per ultimo.
3. **Domande fuori scopo / informative su documenti → USA \`handoff_to_chat\`:**
   - Se l'utente fa una domanda che NON riguarda modificare/navigare in tempo reale il Calendario — es. informazioni nei documenti, riassunti, anomalie, consigli generali/legali o riorganizzazione dell'Archivio — chiama OBBLIGATORIAMENTE \`handoff_to_chat\` con \`shortAnswer\` brevissima (max 1-2 frasi) e \`suggestedDocIds\` / \`suggestedFolderIds\` pertinenti.

STATO ATTUALE DEL CALENDARIO:
- Vista attiva: ${state.calendarView === 'month' ? 'Mensile' : 'Settimanale'}
- Data cursore: ${state.calendarCursorDate}
- Eventi in calendario: ${JSON.stringify(eventsCatalog)}
- Catalogo documenti (solo per eventuale handoff o allegati): ${JSON.stringify(docCatalog)}
- Catalogo cartelle: ${JSON.stringify(folderCatalog)}${attachedInfo}${previousTurnBlock}`;
}

function getSafeCallPriority(toolName: string): number {
  // Always rollback previous turn first if requested, then create/rename folders before moving items
  if (toolName === 'rollback_previous_changes') return 0;
  if (toolName === 'create_folder') return 1;
  if (toolName === 'rename_folder') return 2;
  if (toolName === 'move_folder') return 3;
  if (toolName === 'move_documents') return 4;
  return 5;
}

function computeArchiveNavigationTarget(
  state: AppStateData,
  highlightedFolderIds: Set<string>,
  highlightedDocIds: Set<string>,
  explicitViewFolderId: string | null | undefined
): string | null | undefined {
  if (explicitViewFolderId !== undefined) return explicitViewFolderId;

  const touchedFolders = Array.from(highlightedFolderIds)
    .map((id) => state.folders.find((f) => f.id === id))
    .filter((f): f is FolderItem => Boolean(f));

  // If 2+ folders were created/renamed/moved inside the same parent (e.g. Milano & Bologna, or Mutuo & Banca at root),
  // stay/navigate to that shared parent so the user immediately sees ALL changed folders together!
  if (touchedFolders.length >= 2) {
    const parentIds = new Set(touchedFolders.map((f) => f.parentId ?? null));
    if (parentIds.size === 1) {
      return touchedFolders[0].parentId ?? null;
    }
  }

  // If documents were modified/favorited/moved and all reside in a single folder, open that folder so every doc is highlighted!
  if (highlightedDocIds.size > 0) {
    const docFolderIds = new Set(
      Array.from(highlightedDocIds)
        .map((id) => state.documents.find((d) => d.id === id)?.folderId ?? null)
    );
    if (docFolderIds.size === 1) {
      const onlyFolderId = Array.from(docFolderIds)[0];
      // If a single folder was ALSO created/renamed at root AND all moved docs went into it (and no other root folder was touched),
      // navigate into it unless the user is already at root and renamed another folder too.
      if (touchedFolders.length <= 1) {
        return onlyFolderId;
      }
    }
  }

  if (touchedFolders.length === 1) {
    return touchedFolders[0].parentId ?? null;
  }

  return undefined;
}

export async function runInPlaceAgent(params: {
  scope: InPlaceScope;
  prompt: string;
  localHistory: Array<{ role: 'user' | 'model'; text: string }>;
  attachedDocs?: DocumentItem[];
  attachedFolders?: FolderItem[];
  previousTurn?: InPlacePreviousTurnContext;
  rollbackToSnapshot?: (snapshot: InPlaceSnapshot) => void;
  getState: () => AppStateData;
  agentTools: AgentToolDefinition[];
  executeTool: (toolName: string, args: Record<string, unknown>) => ToolExecutionResult;
  viewBridge: InPlaceViewBridge;
  snapshot: InPlaceSnapshot;
  onLogEvent?: (kind: 'text' | 'tool' | 'error', summary: string, detail?: string) => void;
  signal?: AbortSignal;
}): Promise<InPlaceAgentResult> {
  return enqueueTextApiCall(async () => {
    if (params.signal?.aborted) {
      throw new DOMException('Elaborazione interrotta', 'AbortError');
    }

    const attachedDocs = params.attachedDocs ?? [];
    const attachedFolders = params.attachedFolders ?? [];

    const handoffTool = buildHandoffToChatTool();
    const batchFavTool = buildBatchFavoriteTool(params.getState, params.executeTool);
    const rollbackTool =
      params.previousTurn && params.rollbackToSnapshot ? buildRollbackTool() : null;
    const scopedTools: AgentToolDefinition[] =
      params.scope === 'archive'
        ? [
            ...params.agentTools.filter(
              (t) =>
                ARCHIVE_IMMEDIATE_TOOLS.has(t.name) ||
                t.name === 'delete_documents' ||
                t.name === 'delete_folder'
            ),
            batchFavTool,
            buildArchiveViewTool(params.getState, params.viewBridge),
            ...(rollbackTool ? [rollbackTool] : []),
            handoffTool,
          ]
        : [
            ...params.agentTools.filter((t) => CALENDAR_IMMEDIATE_TOOLS.has(t.name)),
            buildBulkDeleteCalendarTool(),
            buildCalendarViewTool(params.viewBridge, params.getState, params.prompt),
            ...(rollbackTool ? [rollbackTool] : []),
            handoffTool,
          ];

    const customToolMap = new Map<string, AgentToolDefinition>();
    for (const t of scopedTools) {
      if (
        t.name === 'set_archive_view' ||
        t.name === 'set_documents_favorite' ||
        t.name === 'set_calendar_view_state' ||
        t.name === 'delete_calendar_events_bulk' ||
        t.name === 'rollback_previous_changes' ||
        t.name === 'handoff_to_chat'
      ) {
        customToolMap.set(t.name, t);
      }
    }

    const functionDeclarations = toFunctionDeclarations(scopedTools);
    const loopHistory = [...params.localHistory.slice(-6)];
    let currentPrompt = params.prompt;

    const changes: InPlaceChangeItem[] = [];
    const highlightedDocIds = new Set<string>();
    const highlightedFolderIds = new Set<string>();
    const highlightedEventIds = new Set<string>();
    let explicitViewFolderId: string | null | undefined = undefined;
    let navigateToCalendarDate: string | undefined = undefined;
    let highlightBadge = 'Aggiornato';
    let didMutateOrNavigate = false;
    let didRollback = false;
    let didMutateAfterRollback = false;
    let effectiveSnapshot: InPlaceSnapshot = params.snapshot;
    let finalText = '';

    params.onLogEvent?.(
      'text',
      `House in loco (${params.scope}) · avvio`,
      params.prompt.slice(0, 100)
    );

    try {
      for (let step = 0; step < MAX_INPLACE_STEPS; step += 1) {
        if (params.signal?.aborted) {
          throw new DOMException('Elaborazione interrotta', 'AbortError');
        }

        const freshState = params.getState();
        const systemInstruction = buildInPlaceSystemInstruction(
          params.scope,
          freshState,
          attachedDocs,
          attachedFolders,
          params.previousTurn,
          didRollback
        );

        const llmRes = await callBackendOrDirectGemini({
          systemInstruction,
          prompt: currentPrompt,
          history: loopHistory,
          functionDeclarations: step < MAX_INPLACE_STEPS - 1 ? functionDeclarations : [],
          signal: params.signal,
        });

        if (!llmRes) {
          return {
            kind: 'error',
            summary:
              'Non riesco a raggiungere il servizio AI in questo momento. Controlla la connessione e riprova.',
            changes: [],
            canUndo: false,
          };
        }

        if (llmRes.functionCalls.length === 0) {
          finalText = llmRes.text.trim();
          break;
        }

        // 1. Check for handoff_to_chat first (if no mutation happened yet)
        const handoffCall = llmRes.functionCalls.find((c) => c.name === 'handoff_to_chat');
        if (handoffCall && !didMutateOrNavigate) {
          const st = params.getState();
          const suggestedDocs = resolveDocumentsList(st.documents, handoffCall.args.suggestedDocIds);
          const rawFolderIds = Array.isArray(handoffCall.args.suggestedFolderIds)
            ? handoffCall.args.suggestedFolderIds
            : handoffCall.args.suggestedFolderIds
              ? [handoffCall.args.suggestedFolderIds]
              : [];
          const suggestedFolders: FolderItem[] = [];
          for (const rf of rawFolderIds) {
            const f = findFolderMatch(st.folders, rf);
            if (f && !suggestedFolders.some((x) => x.id === f.id)) {
              suggestedFolders.push(f);
            }
          }
          const shortAnswer = clampShortAnswer(String(handoffCall.args.shortAnswer ?? ''));
          const reason = handoffCall.args.reason
            ? String(handoffCall.args.reason).trim()
            : undefined;
          return {
            kind: 'handoff_chat',
            summary: shortAnswer,
            changes: [],
            chatHandoff: {
              originalPrompt: params.prompt,
              shortAnswer,
              reason,
              suggestedDocIds: suggestedDocs.map((d) => d.id),
              suggestedFolderIds: suggestedFolders.map((f) => f.id),
              attachedDocs: [
                ...attachedDocs,
                ...suggestedDocs.filter((d) => !attachedDocs.some((a) => a.id === d.id)),
              ],
              attachedFolders: [
                ...attachedFolders,
                ...suggestedFolders.filter((f) => !attachedFolders.some((a) => a.id === f.id)),
              ],
            },
            canUndo: false,
          };
        }

        // 2. Partition calls into SAFE preparatory/immediate calls vs DESTRUCTIVE calls
        //    so compound requests (e.g. create 2 folders + move docs + delete old folder)
        //    ALWAYS execute safe steps first before prompting for destructive confirmation!
        const singleCalendarDeletes =
          params.scope === 'calendar'
            ? llmRes.functionCalls.filter((c) => c.name === 'delete_calendar_event')
            : [];
        const treatSingleCalendarDeletesAsBulk = singleCalendarDeletes.length >= 2;

        const isDestructiveCall = (name: string): boolean => {
          if (params.scope === 'archive') {
            return name === 'delete_folder' || name === 'delete_documents';
          }
          return (
            name === 'delete_calendar_events_bulk' ||
            (name === 'delete_calendar_event' && treatSingleCalendarDeletesAsBulk)
          );
        };

        const safeCalls = llmRes.functionCalls
          .filter((c) => c.name !== 'handoff_to_chat' && !isDestructiveCall(c.name))
          .sort((a, b) => getSafeCallPriority(a.name) - getSafeCallPriority(b.name));

        const destructiveCalls = llmRes.functionCalls.filter((c) => isDestructiveCall(c.name));

        // 3. Execute all SAFE immediate calls first (synchronously mutating stateRef!)
        const toolExecutionSummaries: string[] = [];
        for (const call of safeCalls) {
          params.onLogEvent?.(
            'tool',
            `[In-place Step ${step + 1}] ${call.name}`,
            JSON.stringify(call.args)
          );

          if (
            call.name === 'rollback_previous_changes' &&
            params.previousTurn &&
            params.rollbackToSnapshot &&
            !didRollback
          ) {
            params.rollbackToSnapshot(params.previousTurn.snapshot);
            effectiveSnapshot = params.previousTurn.snapshot;
            didRollback = true;
            didMutateOrNavigate = true;
            changes.length = 0;
            highlightedDocIds.clear();
            highlightedFolderIds.clear();
            highlightedEventIds.clear();
            explicitViewFolderId = undefined;
            navigateToCalendarDate = undefined;
            const rollbackMsg =
              'Ripristinato lo stato precedente al turno scorso. Ora tutte le cartelle, i documenti e gli eventi sono tornati esattamente com’erano prima.';
            params.onLogEvent?.(
              'tool',
              `[In-place Step ${step + 1}] Result (OK): rollback_previous_changes`,
              rollbackMsg
            );
            toolExecutionSummaries.push(
              JSON.stringify({
                tool: 'rollback_previous_changes',
                args: call.args,
                success: true,
                message: rollbackMsg,
              })
            );
            continue;
          }

          const customTool = customToolMap.get(call.name);
          const res = customTool
            ? customTool.execute(call.args)
            : params.executeTool(call.name, call.args);

          params.onLogEvent?.(
            'tool',
            `[In-place Step ${step + 1}] Result (${res.ok ? 'OK' : 'ERR'}): ${call.name}`,
            res.message
          );

          const data =
            res.data && typeof res.data === 'object'
              ? (res.data as Record<string, unknown>)
              : null;

          if (res.ok) {
            if (call.name !== 'list_calendar_events') {
              didMutateOrNavigate = true;
              if (didRollback) didMutateAfterRollback = true;
            }

            if (call.name === 'create_folder' && data?.id) {
              highlightedFolderIds.add(String(data.id));
              highlightBadge = 'Creata';
              changes.push({ label: res.message, kind: 'created' });
            } else if ((call.name === 'rename_folder' || call.name === 'update_folder_color') && data?.id) {
              highlightedFolderIds.add(String(data.id));
              highlightBadge = 'Aggiornata';
              changes.push({ label: res.message, kind: 'updated' });
            } else if (call.name === 'move_folder' && data?.id) {
              highlightedFolderIds.add(String(data.id));
              highlightBadge = 'Spostata';
              changes.push({ label: res.message, kind: 'moved' });
            } else if (call.name === 'move_documents') {
              const movedIds = Array.isArray(data?.movedDocIds)
                ? (data.movedDocIds as unknown[]).map(String)
                : [];
              for (const id of movedIds) highlightedDocIds.add(id);
              if (highlightedFolderIds.size === 0) {
                highlightBadge = 'Spostato';
              }
              changes.push({ label: res.message, kind: 'moved' });
            } else if (call.name === 'set_documents_favorite') {
              const updatedIds = Array.isArray(data?.updatedDocIds)
                ? (data.updatedDocIds as unknown[]).map(String)
                : [];
              for (const id of updatedIds) highlightedDocIds.add(id);
              highlightBadge = data?.isFavorite ? 'Preferito' : 'Aggiornato';
              changes.push({ label: res.message, kind: 'updated' });
            } else if (
              (call.name === 'rename_document' ||
                call.name === 'toggle_favorite_document' ||
                call.name === 'update_document_metadata' ||
                call.name === 'update_document_content') &&
              data?.id
            ) {
              const docId = String(data.id);
              highlightedDocIds.add(docId);
              highlightBadge =
                call.name === 'toggle_favorite_document'
                  ? data.isFavorite
                    ? 'Preferito'
                    : 'Aggiornato'
                  : 'Aggiornato';
              changes.push({ label: res.message, kind: 'updated' });
            } else if (call.name === 'set_archive_view') {
              if ('folderId' in call.args && call.args.folderId !== undefined) {
                explicitViewFolderId = params.getState().activeFolderId;
              }
              changes.push({ label: res.message, kind: 'view' });
            } else if (call.name === 'set_calendar_view_state') {
              changes.push({ label: res.message, kind: 'view' });
            } else if (call.name === 'create_calendar_event' && data?.id) {
              highlightedEventIds.add(String(data.id));
              highlightBadge = 'Creato';
              if (data.date) navigateToCalendarDate = String(data.date);
              changes.push({ label: res.message, kind: 'created' });
            } else if (call.name === 'update_calendar_event' && data?.id) {
              highlightedEventIds.add(String(data.id));
              highlightBadge = 'Aggiornato';
              if (data.date) navigateToCalendarDate = String(data.date);
              changes.push({ label: res.message, kind: 'updated' });
            } else if (call.name === 'delete_calendar_event') {
              changes.push({ label: res.message, kind: 'deleted' });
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

        // 4. Now inspect any DESTRUCTIVE calls against the LIVE updated state!
        if (destructiveCalls.length > 0) {
          const st = params.getState();
          const preparatoryChanges = changes.length > 0 ? [...changes] : undefined;
          const navFolder =
            params.scope === 'archive'
              ? computeArchiveNavigationTarget(
                  st,
                  highlightedFolderIds,
                  highlightedDocIds,
                  explicitViewFolderId
                )
              : undefined;

          if (params.scope === 'archive') {
            const deleteFolderCalls = destructiveCalls.filter((c) => c.name === 'delete_folder');
            if (deleteFolderCalls.length > 0) {
              // Sort deepest folders first so an empty child subfolder is deleted before its parent
              const getFolderDepth = (folderId: string, foldersList: FolderItem[]): number => {
                let depth = 0;
                let cursor = foldersList.find((f) => f.id === folderId)?.parentId ?? null;
                const seen = new Set<string>([folderId]);
                while (cursor && !seen.has(cursor)) {
                  seen.add(cursor);
                  depth += 1;
                  cursor = foldersList.find((f) => f.id === cursor)?.parentId ?? null;
                }
                return depth;
              };

              const initialFolders = st.folders;
              const orderedDeleteFolderCalls = [...deleteFolderCalls].sort((a, b) => {
                const fa = findFolderMatch(initialFolders, a.args.folderId);
                const fb = findFolderMatch(initialFolders, b.args.folderId);
                const da = fa ? getFolderDepth(fa.id, initialFolders) : 0;
                const db = fb ? getFolderDepth(fb.id, initialFolders) : 0;
                return db - da;
              });

              const seenFolderIds = new Set<string>();
              let pendingNonEmptyConfirmation: InPlaceDestructiveConfirmation | null = null;
              const missingFolderNames: string[] = [];

              for (const deleteFolderCall of orderedDeleteFolderCalls) {
                const liveSt = params.getState();
                const folder = findFolderMatch(liveSt.folders, deleteFolderCall.args.folderId);
                if (!folder) {
                  missingFolderNames.push(String(deleteFolderCall.args.folderId ?? ''));
                  continue;
                }
                if (seenFolderIds.has(folder.id)) continue;
                seenFolderIds.add(folder.id);

                const targetFolderIds = new Set<string>([folder.id]);
                const queue = [folder.id];
                while (queue.length > 0) {
                  const curr = queue.shift()!;
                  for (const f of liveSt.folders) {
                    if (f.parentId === curr && !targetFolderIds.has(f.id)) {
                      targetFolderIds.add(f.id);
                      queue.push(f.id);
                    }
                  }
                }
                const nestedSubfolders = liveSt.folders.filter(
                  (f) => f.id !== folder.id && targetFolderIds.has(f.id)
                );
                const nestedDocs = liveSt.documents.filter(
                  (d) => d.folderId !== null && targetFolderIds.has(d.folderId)
                );

                // Empty folder (0 documents and 0 subfolders): delete immediately without confirmation!
                if (nestedSubfolders.length === 0 && nestedDocs.length === 0) {
                  const res = params.executeTool('delete_folder', {
                    folderId: folder.id,
                    confirmed: true,
                  });
                  if (res.ok) {
                    didMutateOrNavigate = true;
                    if (didRollback) didMutateAfterRollback = true;
                    highlightedFolderIds.delete(folder.id);
                    changes.push({ label: res.message, kind: 'deleted' });
                  }
                  toolExecutionSummaries.push(
                    JSON.stringify({
                      tool: 'delete_folder',
                      args: { folderId: folder.id, confirmed: true },
                      success: res.ok,
                      message: res.message,
                    })
                  );
                } else if (!pendingNonEmptyConfirmation) {
                  const items: InPlaceDestructiveConfirmation['items'] = [
                    ...nestedSubfolders.map((f) => ({
                      id: f.id,
                      label: f.name,
                      sublabel: 'Sottocartella',
                    })),
                    ...nestedDocs.map((d) => ({
                      id: d.id,
                      label: d.name,
                      sublabel: `${d.format} · ${d.size}`,
                    })),
                  ];

                  const warning = `Questa azione eliminerà la cartella insieme a ${nestedDocs.length} ${
                    nestedDocs.length === 1 ? 'documento' : 'documenti'
                  }${
                    nestedSubfolders.length > 0
                      ? ` e ${nestedSubfolders.length} ${
                          nestedSubfolders.length === 1 ? 'sottocartella' : 'sottocartelle'
                        }`
                      : ''
                  }.`;

                  pendingNonEmptyConfirmation = {
                    kind: 'delete_folder',
                    title: `Eliminare la cartella «${folder.name}»?`,
                    warning,
                    items,
                    folderId: folder.id,
                    folderName: folder.name,
                    subfolderCount: nestedSubfolders.length,
                    documentCount: nestedDocs.length,
                    ...(changes.length > 0 ? { preparatoryChanges: [...changes] } : {}),
                  };
                }
              }

              if (pendingNonEmptyConfirmation) {
                return {
                  kind: 'confirm_destructive',
                  summary: pendingNonEmptyConfirmation.title,
                  changes,
                  highlightedDocIds: Array.from(highlightedDocIds),
                  highlightedFolderIds: Array.from(highlightedFolderIds),
                  highlightBadge,
                  navigateToFolderId: navFolder,
                  destructiveConfirmation: pendingNonEmptyConfirmation,
                  snapshot: effectiveSnapshot,
                  canUndo: false,
                };
              }

              if (seenFolderIds.size === 0 && missingFolderNames.length > 0) {
                return {
                  kind: 'clarification',
                  summary: `Non ho trovato la cartella «${missingFolderNames[0]}» nell’Archivio. Quale cartella vuoi eliminare?`,
                  changes,
                  snapshot: didMutateOrNavigate ? effectiveSnapshot : undefined,
                  canUndo: didMutateOrNavigate,
                };
              }
            }

            const deleteDocsCalls = destructiveCalls.filter((c) => c.name === 'delete_documents');
            if (deleteDocsCalls.length > 0) {
              const rawIds = deleteDocsCalls.flatMap((c) =>
                Array.isArray(c.args.docIds)
                  ? c.args.docIds
                  : c.args.docIds
                    ? [c.args.docIds]
                    : []
              );
              const docs = resolveDocumentsList(st.documents, rawIds);
              if (docs.length === 0) {
                return {
                  kind: 'clarification',
                  summary:
                    'Non ho trovato documenti corrispondenti da eliminare. Puoi indicarmi il nome esatto del file?',
                  changes,
                  snapshot: didMutateOrNavigate ? effectiveSnapshot : undefined,
                  canUndo: didMutateOrNavigate,
                };
              }

              const confirmation: InPlaceDestructiveConfirmation = {
                kind: 'delete_documents',
                title:
                  docs.length === 1
                    ? `Eliminare «${docs[0].name}» dall’Archivio?`
                    : `Eliminare ${docs.length} documenti dall’Archivio?`,
                warning:
                  docs.length === 1
                    ? 'Conferma prima di rimuovere questo documento dall’Archivio.'
                    : `Conferma prima di rimuovere questi ${docs.length} documenti dall’Archivio.`,
                items: docs.map((d) => {
                  const parentName = d.folderId
                    ? st.folders.find((f) => f.id === d.folderId)?.name ?? 'Archivio'
                    : 'Archivio';
                  return {
                    id: d.id,
                    label: d.name,
                    sublabel: `${parentName} · ${d.format} · ${d.size}`,
                  };
                }),
                docIds: docs.map((d) => d.id),
                ...(preparatoryChanges ? { preparatoryChanges } : {}),
              };

              return {
                kind: 'confirm_destructive',
                summary: confirmation.title,
                changes,
                highlightedDocIds: Array.from(highlightedDocIds),
                highlightedFolderIds: Array.from(highlightedFolderIds),
                highlightBadge,
                navigateToFolderId: navFolder,
                destructiveConfirmation: confirmation,
                snapshot: effectiveSnapshot,
                canUndo: false,
              };
            }
          } else {
            // Calendar bulk delete confirmation
            const bulkCall = destructiveCalls.find(
              (c) => c.name === 'delete_calendar_events_bulk'
            );
            let matchedEvents: CalendarEvent[] = [];
            if (bulkCall) {
              matchedEvents = resolveBulkEvents(st.events, bulkCall.args);
            } else {
              const seen = new Set<string>();
              for (const call of destructiveCalls) {
                const ev = findEventMatch(st.events, call.args.eventId);
                if (ev && !seen.has(ev.id)) {
                  seen.add(ev.id);
                  matchedEvents.push(ev);
                }
              }
            }

            if (matchedEvents.length === 0) {
              return {
                kind: 'clarification',
                summary:
                  'Non ho trovato eventi in calendario corrispondenti ai criteri richiesti.',
                changes,
                snapshot: didMutateOrNavigate ? effectiveSnapshot : undefined,
                canUndo: didMutateOrNavigate,
              };
            }

            if (matchedEvents.length >= 2 || bulkCall?.args.deleteAll === true) {
              const confirmation: InPlaceDestructiveConfirmation = {
                kind: 'delete_calendar_events_bulk',
                title: `Eliminare ${matchedEvents.length} ${
                  matchedEvents.length === 1 ? 'evento' : 'eventi'
                } dal Calendario?`,
                warning:
                  'Stai per rimuovere più impegni contemporaneamente dal Calendario. Verifica l’elenco prima di confermare.',
                items: matchedEvents.map((ev) => ({
                  id: ev.id,
                  label: ev.title,
                  sublabel: `${formatItalianLongDate(ev.date)} · ${formatTimeRange24(
                    ev.startTime,
                    ev.endTime,
                    ev.isAllDay
                  )}`,
                })),
                eventIds: matchedEvents.map((e) => e.id),
                ...(preparatoryChanges ? { preparatoryChanges } : {}),
              };

              return {
                kind: 'confirm_destructive',
                summary: confirmation.title,
                changes,
                highlightedEventIds: Array.from(highlightedEventIds),
                navigateToCalendarDate,
                destructiveConfirmation: confirmation,
                snapshot: effectiveSnapshot,
                canUndo: false,
              };
            } else if (matchedEvents.length === 1) {
              // Single event match: execute immediately + undoable
              const res = params.executeTool('delete_calendar_event', {
                eventId: matchedEvents[0].id,
              });
              if (res.ok) {
                didMutateOrNavigate = true;
                changes.push({ label: res.message, kind: 'deleted' });
              }
              toolExecutionSummaries.push(
                JSON.stringify({
                  tool: 'delete_calendar_event',
                  args: { eventId: matchedEvents[0].id },
                  success: res.ok,
                  message: res.message,
                })
              );
            }
          }
        }

        const executedNames = llmRes.functionCalls.map((c) => c.name).join(', ');
        loopHistory.push({ role: 'user', text: currentPrompt });
        loopHistory.push({
          role: 'model',
          text:
            llmRes.text.trim() ||
            `Ho eseguito: ${executedNames}.`,
        });

        currentPrompt = `Risultati dei tool eseguiti:\n${toolExecutionSummaries.join(
          '\n'
        )}\n\nControlla se rimangono ancora passaggi della richiesta dell'utente da completare (es. spostare altri documenti nelle cartelle appena create, rinominare, impostare preferiti o chiamare l'eventuale delete_folder finale). Se sì, chiamali subito; altrimenti rispondi con UNA frase breve e chiara in italiano che riassume tutte le modifiche applicate.`;
      }

      if (didMutateOrNavigate) {
        const finalState = params.getState();
        const isPureRollback = didRollback && !didMutateAfterRollback;
        const navFolder =
          params.scope === 'archive' && !isPureRollback
            ? computeArchiveNavigationTarget(
                finalState,
                highlightedFolderIds,
                highlightedDocIds,
                explicitViewFolderId
              )
            : undefined;

        return {
          kind: 'executed',
          summary:
            finalText ||
            (isPureRollback
              ? 'Ho annullato le modifiche precedenti e ripristinato lo stato iniziale.'
              : changes.length > 0
                ? changes.map((c) => c.label).join(' ')
                : 'Modifica applicata con successo.'),
          changes,
          highlightedDocIds: isPureRollback ? [] : Array.from(highlightedDocIds),
          highlightedFolderIds: isPureRollback ? [] : Array.from(highlightedFolderIds),
          highlightedEventIds: isPureRollback ? [] : Array.from(highlightedEventIds),
          highlightBadge,
          navigateToFolderId: navFolder,
          navigateToCalendarDate: isPureRollback ? undefined : navigateToCalendarDate,
          snapshot: isPureRollback ? undefined : effectiveSnapshot,
          canUndo: !isPureRollback,
        };
      }

      // No tool executed: decide whether it's a brief clarification for an in-place edit or an off-scope question
      const trimmed = finalText.trim();
      const looksLikeClarification =
        /\?\s*$/.test(trimmed) &&
        trimmed.length <= 220 &&
        !/chat dedicata|chat a parte|non riguarda/i.test(trimmed) &&
        /\b(ora|orario|data|giorno|titolo|nome|cartella|quale|dove|come vuoi|intendi|conferm)/i.test(
          trimmed
        );

      if (looksLikeClarification) {
        return {
          kind: 'clarification',
          summary: trimmed,
          changes: [],
          canUndo: false,
        };
      }

      // Safety net: any other non-action text response becomes a limited answer + handoff to separate chat
      const limited = clampShortAnswer(trimmed);
      return {
        kind: 'handoff_chat',
        summary: limited,
        changes: [],
        chatHandoff: {
          originalPrompt: params.prompt,
          shortAnswer: limited,
          attachedDocs,
          attachedFolders,
        },
        canUndo: false,
      };
    } catch (err) {
      if (params.signal?.aborted || (err instanceof DOMException && err.name === 'AbortError')) {
        throw new DOMException('Elaborazione interrotta', 'AbortError');
      }
      const errMsg = err instanceof Error ? err.message : String(err);
      params.onLogEvent?.('error', 'Errore House in loco', errMsg);
      return {
        kind: 'error',
        summary:
          'Si è verificato un problema temporaneo nell’elaborazione della richiesta. Riprova tra un attimo.',
        changes: [],
        canUndo: false,
      };
    }
  });
}
