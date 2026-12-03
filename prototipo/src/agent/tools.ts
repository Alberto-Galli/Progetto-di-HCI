import { getAgentContext } from './contextSnapshot';
import type {
  AgentStatus,
  AgentToolDefinition,
  AppStateData,
  AppTab,
  ArchiveSortBy,
  ArchiveSortOrder,
  CalendarEvent,
  CalendarEventType,
  CalendarViewMode,
  ChatFlowId,
  DocumentFormat,
  FolderItem,
  NewEventInput,
  PendingUploadFile,
  TagItem,
} from '../types/app';

export interface AgentToolActionBridge {
  navigateTo: (path: string, tabTitle?: string, icon?: AppTab['icon']) => void;
  switchTab: (tabId: string) => void;
  openNewTab: (initialRoute?: string) => AppTab;
  closeTab: (tabId?: string) => void;
  setLibrarySearchQuery: (query: string) => void;
  setActiveFolderId: (folderId: string | null) => void;
  openDocumentModal: (docId: string) => void;
  closeDocumentModal: () => void;
  toggleFavoriteDocument: (docId: string) => void;
  createFolder: (name: string, parentId: string | null, color?: string) => FolderItem;
  moveFolder: (folderId: string, targetParentId: string | null) => boolean;
  moveDocument: (docId: string, targetFolderId: string | null) => void;
  createTag: (name: string, color: string) => TagItem;
  toggleTagOnDocument: (docId: string, tagId: string) => void;
  setArchiveSort: (sortBy: ArchiveSortBy, order: ArchiveSortOrder) => void;
  openShareModal: (docIds: string[]) => void;
  triggerPrintDocument: (docId: string) => void;
  createDocumentNote: (name: string, content: string) => { id: string; name: string };
  sendChatMessage: (flowId: ChatFlowId, text: string, attachmentName?: string) => void;
  toggleSourceDocument: (flowId: ChatFlowId, docId: string) => void;
  uploadCorrectedSubentroDocument: () => void;
  setCalendarView: (view: CalendarViewMode) => void;
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
  goToTodayMonth: () => void;
  openEventModal: (type?: CalendarEventType, prefillDate?: string) => void;
  closeEventModal: () => void;
  addCalendarEvent: (input: NewEventInput) => CalendarEvent;
  deleteCalendarEvent: (eventId: string) => void;
  selectFileForUpload: (file: PendingUploadFile) => void;
  startUploadWithOcr: () => void;
  uploadWithoutOcr: () => void;
  confirmOcrIssue: (issueId: string) => void;
  saveOcrManualCorrection: (issueId: string, correctedText: string) => void;
  setOcrConfirmedCheckbox: (checked: boolean) => void;
  completeOcrUpload: () => void;
  askVoiceQuestion: (question: string) => void;
  toggleSpeakVoiceAnswer: () => void;
  setAgentStatus: (status: AgentStatus) => void;
}

const VALID_ROUTES = [
  '/',
  '/library',
  '/calendario',
  '/carica',
  '/chat/capire-contratto',
  '/chat/trovare-informazione',
  '/chat/verificare-documenti',
  '/voce',
];

const VALID_FLOWS: ChatFlowId[] = [
  'capire-contratto',
  'trovare-informazione',
  'verificare-documenti',
];

const VALID_AGENT_STATUSES: AgentStatus[] = [
  'idle',
  'listening',
  'thinking',
  'acting',
  'speaking',
];

/**
 * Centralized Client Tool Registry for an AI voice assistant.
 * Every tool exposes LLM-friendly metadata (name, description, JSON schema parameters)
 * and a pure execute(args) method returning { ok, message, data? }.
 */
export function createAgentTools(
  getState: () => AppStateData,
  actions: AgentToolActionBridge
): AgentToolDefinition[] {
  return [
    {
      name: 'get_current_screen_info',
      description:
        'Restituisce lo snapshot dettagliato della schermata corrente, data/ora attuale e di tutti i contenuti visibili a schermo in questo momento.',
      parameters: {
        type: 'object',
        properties: {},
      },
      sampleArgs: {},
      execute: () => {
        const snapshot = getAgentContext(getState());
        return {
          ok: true,
          message: `Schermata corrente: ${snapshot.screenTitle} (${snapshot.currentRoute}).`,
          data: snapshot,
        };
      },
    },
    {
      name: 'get_calendar_events',
      description:
        'Legge gli eventi e le scadenze presenti nel Calendario filtrando per data esatta (YYYY-MM-DD) o intervallo (today, tomorrow, week, all). Di default restituisce gli eventi di oggi.',
      parameters: {
        type: 'object',
        properties: {
          date: {
            type: 'string',
            description: 'Data esatta opzionale in formato YYYY-MM-DD (ha priorità su range).',
          },
          range: {
            type: 'string',
            description: 'Intervallo temporale: today (default), tomorrow, week (prossimi 7 giorni), oppure all (tutti gli eventi).',
            enum: ['today', 'tomorrow', 'week', 'all'],
          },
        },
      },
      sampleArgs: { range: 'all' },
      execute: (args) => {
        const state = getState();
        const now = new Date();
        const toIso = (d: Date) =>
          `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;

        const todayIso = toIso(now);
        const tomorrowDate = new Date(now);
        tomorrowDate.setDate(now.getDate() + 1);
        const tomorrowIso = toIso(tomorrowDate);

        const weekEndDate = new Date(now);
        weekEndDate.setDate(now.getDate() + 7);
        const weekEndIso = toIso(weekEndDate);

        const explicitDate = args.date ? String(args.date).trim() : '';
        const range = explicitDate
          ? 'date'
          : ((args.range ? String(args.range) : 'today') as 'today' | 'tomorrow' | 'week' | 'all');

        let matched = state.events;
        if (explicitDate) {
          matched = state.events.filter((e) => e.date === explicitDate);
        } else if (range === 'today') {
          matched = state.events.filter((e) => e.date === todayIso);
        } else if (range === 'tomorrow') {
          matched = state.events.filter((e) => e.date === tomorrowIso);
        } else if (range === 'week') {
          matched = state.events.filter((e) => e.date >= todayIso && e.date <= weekEndIso);
        }

        const nextUpcoming = state.events.find((e) => e.date >= todayIso) ?? null;

        return {
          ok: true,
          message:
            matched.length > 0
              ? `Trovati ${matched.length} eventi per ${explicitDate || range}.`
              : `Nessun evento trovato per ${explicitDate || range}.`,
          data: {
            filter: explicitDate ? { date: explicitDate } : { range },
            todayIso,
            count: matched.length,
            events: matched.map((e) => ({
              id: e.id,
              date: e.date,
              time: e.time ?? 'Tutto il giorno',
              title: e.title,
              subtitle: e.subtitle,
              type: e.type,
            })),
            totalEventsInCalendar: state.events.length,
            nextUpcomingEvent: nextUpcoming
              ? {
                  date: nextUpcoming.date,
                  time: nextUpcoming.time ?? 'Tutto il giorno',
                  title: nextUpcoming.title,
                  type: nextUpcoming.type,
                }
              : null,
          },
        };
      },
    },
    {
      name: 'open_last_uploaded_document',
      description:
        'Apre nella modale di anteprima l’ultimo documento caricato dall’utente (via drag & drop o selettore file) e ne restituisce riassunto e metadati.',
      parameters: {
        type: 'object',
        properties: {},
      },
      sampleArgs: {},
      execute: () => {
        const state = getState();
        const doc = state.lastUploadedDocumentId
          ? state.documents.find((d) => d.id === state.lastUploadedDocumentId)
          : state.documents.find((d) => d.isUserUploaded);
        if (!doc) {
          return {
            ok: false,
            message: 'Non è stato ancora caricato alcun file locale in questa sessione.',
          };
        }
        actions.openDocumentModal(doc.id);
        return {
          ok: true,
          message: `Aperto l’ultimo documento caricato: "${doc.name}".`,
          data: {
            id: doc.id,
            name: doc.name,
            category: doc.category ?? doc.property,
            expiryDate: doc.expiryDate ?? null,
            summary: doc.summary || doc.excerptBody,
          },
        };
      },
    },
    {
      name: 'get_document_summary',
      description:
        'Legge titolo, categoria, eventuale data di scadenza, riassunto e testo estratto di un documento (passando documentId, nome parziale oppure "latest" per l’ultimo documento caricato).',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'string',
            description:
              'ID del documento, parte del nome file oppure "latest" per leggere l’ultimo documento caricato.',
          },
        },
      },
      sampleArgs: { documentId: 'latest' },
      execute: (args) => {
        const state = getState();
        const rawKey = String(args.documentId ?? 'latest').trim().toLowerCase();

        const doc =
          rawKey === '' || rawKey === 'latest'
            ? (state.lastUploadedDocumentId
                ? state.documents.find((d) => d.id === state.lastUploadedDocumentId)
                : state.documents[0])
            : state.documents.find(
                (d) =>
                  d.id.toLowerCase() === rawKey ||
                  d.name.toLowerCase().includes(rawKey) ||
                  d.excerptTitle.toLowerCase().includes(rawKey)
              );

        if (!doc) {
          return { ok: false, message: `Documento "${args.documentId}" non trovato.` };
        }

        return {
          ok: true,
          message: `Contenuto letto per "${doc.name}".`,
          data: {
            id: doc.id,
            name: doc.name,
            title: doc.excerptTitle,
            category: doc.category ?? doc.property,
            format: doc.format,
            size: doc.size,
            expiryDate: doc.expiryDate ?? null,
            summary: doc.summary || doc.excerptBody,
            excerpt: doc.extractedText || doc.excerptBody,
            highlightedClause: doc.highlightedClause ?? null,
          },
        };
      },
    },
    {
      name: 'navigate_to_page',
      description:
        'Naviga verso una delle schermate principali della web app e apre o attiva la relativa scheda in alto.',
      parameters: {
        type: 'object',
        properties: {
          path: {
            type: 'string',
            description: 'Rotta di destinazione.',
            enum: VALID_ROUTES,
          },
        },
        required: ['path'],
      },
      sampleArgs: { path: '/calendario' },
      execute: (args) => {
        const path = String(args.path ?? '');
        if (!VALID_ROUTES.includes(path)) {
          return {
            ok: false,
            message: `Rotta non valida: "${path}". Rotte consentite: ${VALID_ROUTES.join(', ')}.`,
          };
        }
        actions.navigateTo(path);
        return { ok: true, message: `Navigato alla schermata ${path}.`, data: { path } };
      },
    },
    {
      name: 'open_new_tab',
      description:
        'Apre una nuova scheda nella barra in alto (default: Home) e la seleziona subito come attiva.',
      parameters: {
        type: 'object',
        properties: {
          route: {
            type: 'string',
            description: 'Rotta opzionale da aprire nella nuova scheda (default "/").',
            enum: VALID_ROUTES,
          },
        },
      },
      sampleArgs: { route: '/' },
      execute: (args) => {
        const route = args.route ? String(args.route) : '/';
        if (!VALID_ROUTES.includes(route)) {
          return { ok: false, message: `Rotta non valida: "${route}".` };
        }
        const tab = actions.openNewTab(route);
        return {
          ok: true,
          message: `Nuova scheda "${tab.title}" aperta.`,
          data: { id: tab.id, title: tab.title, route: tab.route },
        };
      },
    },
    {
      name: 'switch_tab',
      description: 'Passa a un’altra scheda già aperta nella barra in alto tramite tabId o titolo.',
      parameters: {
        type: 'object',
        properties: {
          tabId: {
            type: 'string',
            description: 'ID della scheda o parte del titolo della scheda da attivare.',
          },
        },
        required: ['tabId'],
      },
      sampleArgs: { tabId: 'tab-home' },
      execute: (args) => {
        const key = String(args.tabId ?? '').trim().toLowerCase();
        const tab = getState().tabs.find(
          (t) => t.id.toLowerCase() === key || t.title.toLowerCase().includes(key)
        );
        if (!tab) {
          return { ok: false, message: `Scheda "${args.tabId}" non trovata.` };
        }
        actions.switchTab(tab.id);
        return {
          ok: true,
          message: `Attivata scheda "${tab.title}".`,
          data: { id: tab.id, title: tab.title, route: tab.route },
        };
      },
    },
    {
      name: 'close_tab',
      description:
        'Chiude una scheda aperta nella barra superiore dato il suo tabId (o la scheda attiva se omesso).',
      parameters: {
        type: 'object',
        properties: {
          tabId: {
            type: 'string',
            description: 'ID opzionale della scheda da chiudere; se omesso chiude la scheda attiva.',
          },
        },
      },
      sampleArgs: {},
      execute: (args) => {
        const state = getState();
        const rawId = args.tabId ? String(args.tabId).trim() : state.activeTabId;
        const target = state.tabs.find(
          (t) => t.id === rawId || t.title.toLowerCase().includes(rawId.toLowerCase())
        );
        if (!target) {
          return { ok: false, message: `Scheda "${rawId}" non trovata.` };
        }
        actions.closeTab(target.id);
        return { ok: true, message: `Scheda "${target.title}" chiusa.` };
      },
    },
    {
      name: 'search_documents',
      description:
        'Imposta una ricerca testuale nella Libreria documenti e naviga automaticamente a /library.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Parola chiave o nome file da cercare (stringa vuota per azzerare).',
          },
        },
        required: ['query'],
      },
      sampleArgs: { query: 'subentro' },
      execute: (args) => {
        const query = String(args.query ?? '');
        actions.setLibrarySearchQuery(query);
        actions.navigateTo('/library');
        const matches = getState().documents.filter(
          (d) =>
            !query.trim() ||
            d.name.toLowerCase().includes(query.toLowerCase()) ||
            d.tags.some((t) => t.toLowerCase().includes(query.toLowerCase()))
        );
        return {
          ok: true,
          message: query.trim()
            ? `Ricerca impostata su "${query}" (${matches.length} risultati).`
            : 'Filtro di ricerca azzerato.',
          data: { query, count: matches.length },
        };
      },
    },
    {
      name: 'filter_documents_by_folder',
      description:
        'Filtra i documenti nella Libreria per cartella (folderId) oppure rimuove il filtro passando stringa vuota.',
      parameters: {
        type: 'object',
        properties: {
          folderId: {
            type: 'string',
            description:
              'ID cartella ("folder-verdi", "folder-subentri", "folder-polizze") oppure "" per mostrare tutti.',
            nullable: true,
          },
        },
        required: ['folderId'],
      },
      sampleArgs: { folderId: 'folder-subentri' },
      execute: (args) => {
        const raw = args.folderId;
        const folderId = raw === null || raw === undefined || String(raw).trim() === '' ? null : String(raw);
        if (folderId && !getState().folders.some((f) => f.id === folderId)) {
          return { ok: false, message: `Cartella "${folderId}" non trovata.` };
        }
        actions.setActiveFolderId(folderId);
        actions.navigateTo('/library');
        return {
          ok: true,
          message: folderId ? `Filtro cartella applicato: ${folderId}.` : 'Filtro cartella rimosso.',
          data: { folderId },
        };
      },
    },
    {
      name: 'open_document',
      description:
        'Apre la modale di anteprima di un documento dato il suo documentId o una parte del nome file.',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'string',
            description: 'ID del documento (es. "doc-contratto-matteo") oppure nome parziale.',
          },
        },
        required: ['documentId'],
      },
      sampleArgs: { documentId: 'doc-contratto-matteo' },
      execute: (args) => {
        const key = String(args.documentId ?? '').trim().toLowerCase();
        const doc = getState().documents.find(
          (d) => d.id.toLowerCase() === key || d.name.toLowerCase().includes(key)
        );
        if (!doc) {
          return { ok: false, message: `Documento "${args.documentId}" non trovato.` };
        }
        actions.openDocumentModal(doc.id);
        return {
          ok: true,
          message: `Anteprima aperta per "${doc.name}".`,
          data: { id: doc.id, name: doc.name },
        };
      },
    },
    {
      name: 'close_document',
      description: 'Chiude la modale di anteprima documento attualmente aperta.',
      parameters: {
        type: 'object',
        properties: {},
      },
      sampleArgs: {},
      execute: () => {
        actions.closeDocumentModal();
        return { ok: true, message: 'Modale anteprima documento chiusa.' };
      },
    },
    {
      name: 'toggle_favorite_document',
      description: 'Aggiunge o rimuove un documento dai Preferiti.',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'string',
            description: 'ID del documento da aggiungere/rimuovere dai preferiti.',
          },
        },
        required: ['documentId'],
      },
      sampleArgs: { documentId: 'doc-subentro-matteo' },
      execute: (args) => {
        const docId = String(args.documentId ?? '');
        const doc = getState().documents.find((d) => d.id === docId);
        if (!doc) {
          return { ok: false, message: `Documento "${docId}" non trovato.` };
        }
        actions.toggleFavoriteDocument(doc.id);
        return {
          ok: true,
          message: doc.isFavorite
            ? `"${doc.name}" rimosso dai preferiti.`
            : `"${doc.name}" aggiunto ai preferiti.`,
          data: { id: doc.id, isFavorite: !doc.isFavorite },
        };
      },
    },
    {
      name: 'send_chat_message',
      description:
        'Invia una domanda testuale in uno dei percorsi di chat AI e apre automaticamente quella schermata.',
      parameters: {
        type: 'object',
        properties: {
          flowId: {
            type: 'string',
            description: 'Percorso chat di destinazione.',
            enum: VALID_FLOWS,
          },
          text: {
            type: 'string',
            description: 'Testo della domanda da inviare.',
          },
        },
        required: ['flowId', 'text'],
      },
      sampleArgs: {
        flowId: 'trovare-informazione',
        text: 'A quanto ammontano le spese condominiali ordinarie?',
      },
      execute: (args) => {
        const flowId = String(args.flowId ?? '') as ChatFlowId;
        const text = String(args.text ?? '').trim();
        if (!VALID_FLOWS.includes(flowId)) {
          return { ok: false, message: `Flow non valido: "${flowId}".` };
        }
        if (!text) {
          return { ok: false, message: 'Il testo del messaggio non può essere vuoto.' };
        }
        actions.navigateTo(`/chat/${flowId}`);
        actions.sendChatMessage(flowId, text);
        return {
          ok: true,
          message: `Messaggio inviato nel percorso "${flowId}".`,
          data: { flowId, text },
        };
      },
    },
    {
      name: 'toggle_source_document',
      description:
        'Attiva o disattiva un documento sorgente nella barra laterale Source di un percorso chat.',
      parameters: {
        type: 'object',
        properties: {
          flowId: {
            type: 'string',
            description: 'Percorso chat.',
            enum: VALID_FLOWS,
          },
          documentId: {
            type: 'string',
            description: 'ID del documento sorgente.',
          },
        },
        required: ['flowId', 'documentId'],
      },
      sampleArgs: { flowId: 'verificare-documenti', documentId: 'doc-allegati-luca' },
      execute: (args) => {
        const flowId = String(args.flowId ?? '') as ChatFlowId;
        const docId = String(args.documentId ?? '');
        if (!VALID_FLOWS.includes(flowId)) {
          return { ok: false, message: `Flow non valido: "${flowId}".` };
        }
        if (!getState().documents.some((d) => d.id === docId)) {
          return { ok: false, message: `Documento "${docId}" non trovato.` };
        }
        actions.toggleSourceDocument(flowId, docId);
        return {
          ok: true,
          message: `Sorgente "${docId}" aggiornata in "${flowId}".`,
          data: { flowId, docId },
        };
      },
    },
    {
      name: 'upload_corrected_subentro',
      description:
        'Carica il file corretto Allegati_Luca_Bianchi_CORRETTI.pdf nella chat Verificare i documenti ed esegue la riverifica.',
      parameters: {
        type: 'object',
        properties: {},
      },
      sampleArgs: {},
      execute: () => {
        actions.navigateTo('/chat/verificare-documenti');
        actions.uploadCorrectedSubentroDocument();
        return {
          ok: true,
          message: 'Documenti corretti di Luca Bianchi caricati e pratica riverificata senza incongruenze.',
        };
      },
    },
    {
      name: 'change_calendar_month',
      description: 'Naviga tra i mesi del Calendario (mese precedente, successivo oppure torna a Oggi).',
      parameters: {
        type: 'object',
        properties: {
          direction: {
            type: 'string',
            description: 'Direzione di navigazione del mese.',
            enum: ['previous', 'next', 'today'],
          },
        },
        required: ['direction'],
      },
      sampleArgs: { direction: 'next' },
      execute: (args) => {
        const dir = String(args.direction ?? '');
        actions.navigateTo('/calendario');
        if (dir === 'previous') {
          actions.goToPreviousMonth();
          return { ok: true, message: 'Passato al mese precedente.' };
        }
        if (dir === 'next') {
          actions.goToNextMonth();
          return { ok: true, message: 'Passato al mese successivo.' };
        }
        if (dir === 'today') {
          actions.goToTodayMonth();
          return { ok: true, message: 'Calendario centrato su Oggi.' };
        }
        return { ok: false, message: `Direzione non valida: "${dir}".` };
      },
    },
    {
      name: 'change_calendar_view',
      description: 'Cambia la vista del Calendario tra Settimana (week) e Mese (month).',
      parameters: {
        type: 'object',
        properties: {
          view: {
            type: 'string',
            description: 'Vista da attivare.',
            enum: ['week', 'month'],
          },
        },
        required: ['view'],
      },
      sampleArgs: { view: 'month' },
      execute: (args) => {
        const view = String(args.view ?? '') as CalendarViewMode;
        if (view !== 'week' && view !== 'month') {
          return { ok: false, message: `Vista non valida: "${view}". Usa "week" o "month".` };
        }
        actions.setCalendarView(view);
        actions.navigateTo('/calendario');
        return {
          ok: true,
          message: `Vista calendario impostata su ${view === 'week' ? 'Settimana' : 'Mese'}.`,
          data: { view },
        };
      },
    },
    {
      name: 'open_new_event_modal',
      description: 'Apre la modale Nuovo evento (Appuntamento o Scadenza) nel Calendario.',
      parameters: {
        type: 'object',
        properties: {
          type: {
            type: 'string',
            description: 'Tipo di evento da pre-selezionare.',
            enum: ['appuntamento', 'scadenza'],
          },
          date: {
            type: 'string',
            description: 'Data opzionale in formato YYYY-MM-DD.',
          },
        },
      },
      sampleArgs: { type: 'scadenza', date: '2026-11-27' },
      execute: (args) => {
        const type: CalendarEventType =
          args.type === 'scadenza' ? 'scadenza' : 'appuntamento';
        const date = args.date ? String(args.date) : undefined;
        actions.navigateTo('/calendario');
        actions.openEventModal(type, date);
        return {
          ok: true,
          message: `Modale nuovo evento aperta (${type}).`,
          data: { type, date },
        };
      },
    },
    {
      name: 'create_calendar_event',
      description:
        'Crea direttamente un nuovo appuntamento o una nuova scadenza nel Calendario senza passare dalla modale.',
      parameters: {
        type: 'object',
        properties: {
          title: { type: 'string', description: 'Titolo dell’evento.' },
          date: { type: 'string', description: 'Data in formato YYYY-MM-DD.' },
          type: {
            type: 'string',
            description: 'Tipo di evento.',
            enum: ['appuntamento', 'scadenza'],
          },
          description: { type: 'string', description: 'Descrizione opzionale dell’evento.' },
          isAllDay: { type: 'boolean', description: 'True se l’evento dura tutto il giorno.' },
          startTime: { type: 'string', description: 'Orario di inizio HH:MM (es. "09:00").' },
          endTime: { type: 'string', description: 'Orario di fine HH:MM (es. "10:00").' },
          time: { type: 'string', description: 'Orario testuale opzionale (es. "10:00 – 11:00").' },
          color: { type: 'string', description: 'Colore hex opzionale (es. "#0f6b52").' },
          location: { type: 'string', description: 'Luogo opzionale.' },
          linkedPractice: { type: 'string', description: 'Pratica collegata.' },
          reminder: { type: 'string', description: 'Promemoria (es. "1 giorno prima").' },
        },
        required: ['title', 'date'],
      },
      sampleArgs: {
        title: 'Incontro con l’inquilino',
        date: '2026-12-08',
        type: 'appuntamento',
        startTime: '10:00',
        endTime: '11:00',
        location: 'Casa in via Verdi',
        reminder: '1 giorno prima',
      },
      execute: (args) => {
        const title = String(args.title ?? '').trim();
        const date = String(args.date ?? '').trim();
        const type: CalendarEventType =
          args.type === 'scadenza' ? 'scadenza' : 'appuntamento';
        if (!title || !date) {
          return { ok: false, message: 'Titolo e data (YYYY-MM-DD) sono obbligatori.' };
        }
        const created = actions.addCalendarEvent({
          title,
          date,
          type,
          description: args.description ? String(args.description) : undefined,
          isAllDay: typeof args.isAllDay === 'boolean' ? args.isAllDay : undefined,
          startTime: args.startTime ? String(args.startTime) : undefined,
          endTime: args.endTime ? String(args.endTime) : undefined,
          time: args.time ? String(args.time) : undefined,
          color: args.color ? String(args.color) : undefined,
          location: args.location ? String(args.location) : undefined,
          linkedPractice: args.linkedPractice ? String(args.linkedPractice) : undefined,
          reminder: args.reminder ? String(args.reminder) : '1 giorno prima',
        });
        actions.navigateTo('/calendario');
        return {
          ok: true,
          message: `Evento "${created.title}" salvato per il ${created.date}.`,
          data: created,
        };
      },
    },
    {
      name: 'delete_calendar_event',
      description: 'Elimina un evento esistente dal Calendario dato il suo eventId.',
      parameters: {
        type: 'object',
        properties: {
          eventId: {
            type: 'string',
            description: 'ID dell’evento da eliminare (es. "ev-1").',
          },
        },
        required: ['eventId'],
      },
      sampleArgs: { eventId: 'ev-4' },
      execute: (args) => {
        const eventId = String(args.eventId ?? '');
        const existing = getState().events.find((e) => e.id === eventId);
        if (!existing) {
          return { ok: false, message: `Evento "${eventId}" non trovato.` };
        }
        actions.deleteCalendarEvent(eventId);
        return {
          ok: true,
          message: `Evento "${existing.title}" eliminato dal calendario.`,
          data: { eventId },
        };
      },
    },
    {
      name: 'select_upload_file',
      description:
        'Seleziona un file JPEG o PDF per il caricamento nella schermata /carica e passa alla scelta OCR.',
      parameters: {
        type: 'object',
        properties: {
          name: { type: 'string', description: 'Nome del file (es. "Contratto_affitto.pdf").' },
          format: { type: 'string', description: 'Formato del file.', enum: ['PDF', 'JPEG'] },
          size: { type: 'string', description: 'Dimensione leggibile (es. "1,2 MB").' },
        },
        required: ['name'],
      },
      sampleArgs: { name: 'Contratto_affitto.pdf', format: 'PDF', size: '1,2 MB' },
      execute: (args) => {
        const name = String(args.name ?? '').trim();
        if (!name) {
          return { ok: false, message: 'Il nome del file è obbligatorio.' };
        }
        const format: DocumentFormat =
          args.format === 'JPEG' || name.toLowerCase().endsWith('.jpeg') ? 'JPEG' : 'PDF';
        const size = args.size ? String(args.size) : '1,2 MB';
        actions.navigateTo('/carica');
        actions.selectFileForUpload({ name, format, size });
        return {
          ok: true,
          message: `File "${name}" selezionato. In attesa di scelta OCR.`,
          data: { name, format, size },
        };
      },
    },
    {
      name: 'choose_upload_ocr_mode',
      description:
        'Avvia la scansione OCR oppure carica senza OCR il documento attualmente selezionato in /carica.',
      parameters: {
        type: 'object',
        properties: {
          mode: {
            type: 'string',
            description: 'Modalità di caricamento.',
            enum: ['with_ocr', 'without_ocr'],
          },
        },
        required: ['mode'],
      },
      sampleArgs: { mode: 'with_ocr' },
      execute: (args) => {
        const mode = String(args.mode ?? '');
        actions.navigateTo('/carica');
        if (mode === 'with_ocr') {
          actions.startUploadWithOcr();
          return { ok: true, message: 'Scansione OCR avviata.' };
        }
        if (mode === 'without_ocr') {
          actions.uploadWithoutOcr();
          return { ok: true, message: 'Caricamento senza OCR avviato.' };
        }
        return { ok: false, message: `Modalità non valida: "${mode}".` };
      },
    },
    {
      name: 'confirm_ocr_issue',
      description: 'Conferma la parola proposta dall’OCR per un elemento incerto dato il suo issueId.',
      parameters: {
        type: 'object',
        properties: {
          issueId: {
            type: 'string',
            description: 'ID dell’elemento OCR (es. "ocr-1", "ocr-2").',
          },
        },
        required: ['issueId'],
      },
      sampleArgs: { issueId: 'ocr-1' },
      execute: (args) => {
        const issueId = String(args.issueId ?? '');
        const item = getState().ocrIssues.find((i) => i.id === issueId);
        if (!item) {
          return { ok: false, message: `Elemento OCR "${issueId}" non trovato.` };
        }
        actions.confirmOcrIssue(issueId);
        return {
          ok: true,
          message: `Elemento OCR "${issueId}" confermato come "${item.proposal ?? item.detectedText}".`,
        };
      },
    },
    {
      name: 'correct_ocr_issue',
      description: 'Salva una correzione manuale per un elemento OCR incerto o illeggibile.',
      parameters: {
        type: 'object',
        properties: {
          issueId: {
            type: 'string',
            description: 'ID dell’elemento OCR (es. "ocr-3").',
          },
          correctedText: {
            type: 'string',
            description: 'Testo corretto da sostituire.',
          },
        },
        required: ['issueId', 'correctedText'],
      },
      sampleArgs: { issueId: 'ocr-3', correctedText: 'della locazione' },
      execute: (args) => {
        const issueId = String(args.issueId ?? '');
        const correctedText = String(args.correctedText ?? '').trim();
        if (!getState().ocrIssues.some((i) => i.id === issueId)) {
          return { ok: false, message: `Elemento OCR "${issueId}" non trovato.` };
        }
        if (!correctedText) {
          return { ok: false, message: 'Il testo corretto non può essere vuoto.' };
        }
        actions.saveOcrManualCorrection(issueId, correctedText);
        return {
          ok: true,
          message: `Elemento OCR "${issueId}" corretto in "${correctedText}".`,
          data: { issueId, correctedText },
        };
      },
    },
    {
      name: 'complete_ocr_upload',
      description:
        'Spunta la conferma OCR e completa il caricamento del documento in libreria (richiede che tutti gli elementi OCR siano verificati).',
      parameters: {
        type: 'object',
        properties: {},
      },
      sampleArgs: {},
      execute: () => {
        const pendingCount = getState().ocrIssues.filter((i) => i.status === 'pending').length;
        if (pendingCount > 0) {
          return {
            ok: false,
            message: `Impossibile completare: restano ${pendingCount} elementi OCR da verificare.`,
          };
        }
        actions.setOcrConfirmedCheckbox(true);
        actions.completeOcrUpload();
        return { ok: true, message: 'Documento OCR verificato e salvato nella libreria.' };
      },
    },
    {
      name: 'ask_voice_assistant',
      description: 'Invia una domanda trascritta nella schermata Chat vocale (/voce) e mostra la risposta.',
      parameters: {
        type: 'object',
        properties: {
          question: {
            type: 'string',
            description: 'Domanda vocale dell’utente.',
          },
        },
        required: ['question'],
      },
      sampleArgs: {
        question:
          "Nella polizza dell'assicurazione della casa in via Verdi, quali danni sono coperti?",
      },
      execute: (args) => {
        const question = String(args.question ?? '').trim();
        actions.navigateTo('/voce');
        actions.askVoiceQuestion(question);
        return {
          ok: true,
          message: 'Risposta vocale generata nella schermata /voce.',
          data: { question },
        };
      },
    },
    {
      name: 'toggle_voice_playback',
      description: 'Avvia o mette in pausa la lettura vocale della risposta nella schermata /voce.',
      parameters: {
        type: 'object',
        properties: {},
      },
      sampleArgs: {},
      execute: () => {
        actions.navigateTo('/voce');
        actions.toggleSpeakVoiceAnswer();
        return { ok: true, message: 'Stato riproduzione audio risposta aggiornato.' };
      },
    },
    {
      name: 'set_agent_status',
      description: 'Aggiorna lo stato visivo globale dell’assistente vocale AI.',
      parameters: {
        type: 'object',
        properties: {
          status: {
            type: 'string',
            description: 'Nuovo stato dell’agente.',
            enum: VALID_AGENT_STATUSES,
          },
        },
        required: ['status'],
      },
      sampleArgs: { status: 'listening' },
      execute: (args) => {
        const status = String(args.status ?? '') as AgentStatus;
        if (!VALID_AGENT_STATUSES.includes(status)) {
          return { ok: false, message: `Stato agente non valido: "${status}".` };
        }
        actions.setAgentStatus(status);
        return { ok: true, message: `Stato agente aggiornato a "${status}".`, data: { status } };
      },
    },
    {
      name: 'create_folder',
      description:
        'Crea una nuova cartella nell’Archivio (nella root o dentro una cartella padre) e naviga in /library.',
      parameters: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Nome della nuova cartella (es. "Bollette 2026").',
          },
          parentId: {
            type: 'string',
            description: 'ID o nome opzionale della cartella padre (omesso o null per root).',
            nullable: true,
          },
          color: {
            type: 'string',
            description: 'Colore hex opzionale (es. "#0f6b52").',
          },
        },
        required: ['name'],
      },
      sampleArgs: { name: 'Bollette 2026', parentId: null, color: '#0f6b52' },
      execute: (args) => {
        const name = String(args.name ?? '').trim();
        if (!name) {
          return { ok: false, message: 'Il nome della cartella è obbligatorio.' };
        }
        const state = getState();
        let parentId: string | null = null;
        if (args.parentId !== undefined && args.parentId !== null && String(args.parentId).trim() !== '') {
          const raw = String(args.parentId).trim().toLowerCase();
          const parent = state.folders.find(
            (f) => f.id.toLowerCase() === raw || f.name.toLowerCase().includes(raw)
          );
          if (!parent) {
            return { ok: false, message: `Cartella padre "${args.parentId}" non trovata.` };
          }
          parentId = parent.id;
        } else {
          parentId = state.activeFolderId;
        }
        const color = args.color ? String(args.color) : undefined;
        const created = actions.createFolder(name, parentId, color);
        actions.navigateTo('/library');
        return {
          ok: true,
          message: `Cartella "${created.name}" creata nell’Archivio.`,
          data: created,
        };
      },
    },
    {
      name: 'move_archive_item',
      description:
        'Sposta un documento o una cartella dentro un’altra cartella di destinazione (o nella root dell’Archivio pasando targetFolderId null/vuoto).',
      parameters: {
        type: 'object',
        properties: {
          itemType: {
            type: 'string',
            description: 'Tipo di elemento da spostare.',
            enum: ['document', 'folder'],
          },
          itemId: {
            type: 'string',
            description: 'ID o parte del nome del documento o della cartella da spostare.',
          },
          targetFolderId: {
            type: 'string',
            description: 'ID o nome della cartella di destinazione, oppure null/"" per la root.',
            nullable: true,
          },
        },
        required: ['itemType', 'itemId'],
      },
      sampleArgs: {
        itemType: 'document',
        itemId: 'doc-contratto-matteo',
        targetFolderId: 'folder-verdi-contratti',
      },
      execute: (args) => {
        const state = getState();
        const itemType = String(args.itemType ?? '') as 'document' | 'folder';
        const rawItem = String(args.itemId ?? '').trim().toLowerCase();

        let targetFolderId: string | null = null;
        if (
          args.targetFolderId !== undefined &&
          args.targetFolderId !== null &&
          String(args.targetFolderId).trim() !== '' &&
          String(args.targetFolderId).trim().toLowerCase() !== 'root' &&
          String(args.targetFolderId).trim().toLowerCase() !== 'archivio'
        ) {
          const rawTarget = String(args.targetFolderId).trim().toLowerCase();
          const target = state.folders.find(
            (f) => f.id.toLowerCase() === rawTarget || f.name.toLowerCase().includes(rawTarget)
          );
          if (!target) {
            return {
              ok: false,
              message: `Cartella di destinazione "${args.targetFolderId}" non trovata.`,
            };
          }
          targetFolderId = target.id;
        }

        if (itemType === 'document') {
          const doc = state.documents.find(
            (d) => d.id.toLowerCase() === rawItem || d.name.toLowerCase().includes(rawItem)
          );
          if (!doc) {
            return { ok: false, message: `Documento "${args.itemId}" non trovato.` };
          }
          actions.moveDocument(doc.id, targetFolderId);
          actions.navigateTo('/library');
          return {
            ok: true,
            message: `Documento "${doc.name}" spostato.`,
            data: { docId: doc.id, targetFolderId },
          };
        }

        if (itemType === 'folder') {
          const folder = state.folders.find(
            (f) => f.id.toLowerCase() === rawItem || f.name.toLowerCase().includes(rawItem)
          );
          if (!folder) {
            return { ok: false, message: `Cartella "${args.itemId}" non trovata.` };
          }
          const moved = actions.moveFolder(folder.id, targetFolderId);
          if (!moved) {
            return {
              ok: false,
              message: 'Impossibile spostare una cartella dentro sé stessa o una sua sottocartella.',
            };
          }
          actions.navigateTo('/library');
          return {
            ok: true,
            message: `Cartella "${folder.name}" spostata.`,
            data: { folderId: folder.id, targetFolderId },
          };
        }

        return { ok: false, message: `itemType non valido: "${itemType}".` };
      },
    },
    {
      name: 'create_tag',
      description: 'Crea un nuovo tag colorato personalizzato per organizzare i documenti in Archivio.',
      parameters: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Nome del tag (es. "Condominio", "Urgente").',
          },
          color: {
            type: 'string',
            description: 'Colore hex opzionale (es. "#dc2626").',
          },
        },
        required: ['name'],
      },
      sampleArgs: { name: 'Condominio', color: '#0284c7' },
      execute: (args) => {
        const name = String(args.name ?? '').trim();
        if (!name) {
          return { ok: false, message: 'Il nome del tag è obbligatorio.' };
        }
        const color = args.color ? String(args.color) : '#0f6b52';
        const created = actions.createTag(name, color);
        return {
          ok: true,
          message: `Tag "${created.name}" creato.`,
          data: created,
        };
      },
    },
    {
      name: 'assign_tags_to_document',
      description:
        'Assegna (o attiva/disattiva) uno o più tag a un documento dell’Archivio tramite ID o nome del tag (se un tag non esiste, viene creato automaticamente).',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'string',
            description: 'ID o nome parziale del documento.',
          },
          tagIds: {
            type: 'string',
            description:
              'Lista separata da virgole di ID o nomi di tag da assegnare (es. "Urgente, Fiscale").',
          },
        },
        required: ['documentId', 'tagIds'],
      },
      sampleArgs: { documentId: 'doc-contratto-matteo', tagIds: 'Urgente, Casa' },
      execute: (args) => {
        const state = getState();
        const rawDoc = String(args.documentId ?? '').trim().toLowerCase();
        const doc = state.documents.find(
          (d) => d.id.toLowerCase() === rawDoc || d.name.toLowerCase().includes(rawDoc)
        );
        if (!doc) {
          return { ok: false, message: `Documento "${args.documentId}" non trovato.` };
        }

        const rawTags = Array.isArray(args.tagIds)
          ? args.tagIds.map((x) => String(x))
          : String(args.tagIds ?? '')
              .split(',')
              .map((s) => s.trim())
              .filter(Boolean);

        if (rawTags.length === 0) {
          return { ok: false, message: 'Specifica almeno un tag da assegnare.' };
        }

        const assignedNames: string[] = [];
        for (const token of rawTags) {
          const lower = token.toLowerCase();
          let tag = getState().tags.find(
            (t) => t.id.toLowerCase() === lower || t.name.toLowerCase() === lower
          );
          if (!tag) {
            tag = actions.createTag(token, '#0f6b52');
          }
          if (!doc.tagIds.includes(tag.id)) {
            actions.toggleTagOnDocument(doc.id, tag.id);
          }
          assignedNames.push(tag.name);
        }

        return {
          ok: true,
          message: `Tag assegnati a "${doc.name}": ${assignedNames.join(', ')}.`,
          data: { docId: doc.id, assignedTags: assignedNames },
        };
      },
    },
    {
      name: 'sort_archive',
      description:
        'Ordina i documenti nell’Archivio per data di archiviazione (archivedAt), data di scadenza (expirationDate) o nome (name) in ordine crescente o decrescente.',
      parameters: {
        type: 'object',
        properties: {
          sortBy: {
            type: 'string',
            description: 'Criterio di ordinamento.',
            enum: ['archivedAt', 'expirationDate', 'name'],
          },
          order: {
            type: 'string',
            description: 'Direzione dell’ordinamento (asc o desc).',
            enum: ['asc', 'desc'],
          },
        },
        required: ['sortBy'],
      },
      sampleArgs: { sortBy: 'expirationDate', order: 'asc' },
      execute: (args) => {
        const sortBy = String(args.sortBy ?? '') as ArchiveSortBy;
        if (!['archivedAt', 'expirationDate', 'name'].includes(sortBy)) {
          return { ok: false, message: `Criterio di ordinamento non valido: "${sortBy}".` };
        }
        const order = args.order
          ? (String(args.order) as ArchiveSortOrder)
          : sortBy === 'name' || sortBy === 'expirationDate'
            ? 'asc'
            : 'desc';
        actions.setArchiveSort(sortBy, order);
        actions.navigateTo('/library');
        return {
          ok: true,
          message: `Archivio ordinato per ${sortBy} (${order}).`,
          data: { sortBy, order },
        };
      },
    },
    {
      name: 'share_document',
      description: 'Apre la modale di condivisione per un documento dell’Archivio.',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'string',
            description: 'ID o nome parziale del documento da condividere.',
          },
        },
        required: ['documentId'],
      },
      sampleArgs: { documentId: 'doc-contratto-matteo' },
      execute: (args) => {
        const raw = String(args.documentId ?? '').trim().toLowerCase();
        const doc = getState().documents.find(
          (d) => d.id.toLowerCase() === raw || d.name.toLowerCase().includes(raw)
        );
        if (!doc) {
          return { ok: false, message: `Documento "${args.documentId}" non trovato.` };
        }
        actions.openShareModal([doc.id]);
        return {
          ok: true,
          message: `Modale di condivisione aperta per "${doc.name}".`,
          data: { docId: doc.id, name: doc.name },
        };
      },
    },
    {
      name: 'print_document',
      description: 'Avvia la stampa di un documento dell’Archivio tramite finestra di stampa del browser.',
      parameters: {
        type: 'object',
        properties: {
          documentId: {
            type: 'string',
            description: 'ID o nome parziale del documento da stampare.',
          },
        },
        required: ['documentId'],
      },
      sampleArgs: { documentId: 'doc-contratto-matteo' },
      execute: (args) => {
        const raw = String(args.documentId ?? '').trim().toLowerCase();
        const doc = getState().documents.find(
          (d) => d.id.toLowerCase() === raw || d.name.toLowerCase().includes(raw)
        );
        if (!doc) {
          return { ok: false, message: `Documento "${args.documentId}" non trovato.` };
        }
        actions.triggerPrintDocument(doc.id);
        return {
          ok: true,
          message: `Stampa avviata per "${doc.name}".`,
          data: { docId: doc.id, name: doc.name },
        };
      },
    },
    {
      name: 'create_document_note',
      description:
        'Salva un nuovo riepilogo o nota testuale generata dall’assistente come documento .txt direttamente nell’Archivio.',
      parameters: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Nome del file nota (es. "Riepilogo_contratto.txt").',
          },
          content: {
            type: 'string',
            description: 'Testo completo della nota o del riepilogo da salvare.',
          },
        },
        required: ['name', 'content'],
      },
      sampleArgs: {
        name: 'Riepilogo_contratto.txt',
        content: 'Contratto di locazione 4+4: preavviso 6 mesi, spese condominiali ordinarie 120 EUR/mese.',
      },
      execute: (args) => {
        const name = String(args.name ?? '').trim() || `Nota_House_${Date.now()}.txt`;
        const content = String(args.content ?? '').trim();
        if (!content) {
          return { ok: false, message: 'Il contenuto della nota non può essere vuoto.' };
        }
        const created = actions.createDocumentNote(name, content);
        return {
          ok: true,
          message: `Documento "${created.name}" salvato nell’Archivio.`,
          data: { id: created.id, name: created.name },
        };
      },
    },
  ];
}
