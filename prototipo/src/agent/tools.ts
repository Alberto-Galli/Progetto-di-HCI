import { getAgentContext } from './contextSnapshot';
import {
  formatItalianLongDate,
  formatRecurrenceLabel,
  formatTimeRange24,
  getDefaultEndTime,
  isValidIsoDate,
  isValidTime24,
  timeToMinutes,
} from './calendarUtils';
import type {
  ActionLink,
  AgentToolDefinition,
  AppStateData,
  CalendarAttachment,
  CalendarEvent,
  CalendarRecurrenceFrequency,
  CalendarRecurrenceRule,
  DocumentEditDiff,
  DocumentItem,
  FolderItem,
  NewEventInput,
  PendingCalendarProposal,
  PendingSourceProposal,
  ToolExecutionResult,
} from '../types/app';

export interface AgentToolActionBridge {
  createFolder: (name: string, parentId: string | null, color?: string) => FolderItem;
  renameFolder: (folderId: string, newName: string) => void;
  updateFolderColor: (folderId: string, color: string) => void;
  moveFolder: (folderId: string, targetParentId: string | null) => boolean;
  deleteFolder: (folderId: string) => void;
  moveDocuments: (docIds: string[], targetFolderId: string | null) => DocumentItem[];
  renameDocument: (docId: string, newTitle: string) => DocumentItem | null;
  updateDocumentMetadata: (
    docId: string,
    updates: {
      expirationDate?: string | null;
      category?: string;
      iconType?: 'contract' | 'identity' | 'generic';
      updatedAt?: string;
    }
  ) => DocumentItem | null;
  updateDocumentOverview: (docId: string, newOverview: string) => DocumentItem | null;
  updateDocumentContent: (
    docId: string,
    updates: Partial<
      Pick<
        DocumentItem,
        | 'name'
        | 'category'
        | 'expirationDate'
        | 'expirationLabel'
        | 'property'
        | 'summary'
        | 'extractedText'
        | 'highlightedClause'
      >
    >
  ) => DocumentItem | null;
  setDocumentFavorite: (docId: string, isFavorite: boolean) => DocumentItem | null;
  deleteDocuments: (docIds: string[]) => void;
  addCalendarEvent: (input: NewEventInput) => CalendarEvent;
  updateCalendarEvent: (eventId: string, updates: NewEventInput) => void;
  deleteCalendarEvent: (eventId: string) => void;
  addSourcesToChat: (docIds: string[]) => DocumentItem[];
  addFolderSourcesToChat: (folderIds: string[]) => FolderItem[];
  persistNow: () => void;
}

function okResult(
  message: string,
  data?: unknown,
  actionLink?: ActionLink
): ToolExecutionResult {
  return {
    ok: true,
    success: true,
    message,
    ...(data !== undefined ? { data } : {}),
    ...(actionLink ? { actionLink } : {}),
  };
}

function failResult(message: string): ToolExecutionResult {
  return {
    ok: false,
    success: false,
    message,
  };
}

function resolveFolderColorInput(raw: unknown): string | undefined {
  if (raw === null || raw === undefined) return undefined;
  const s = String(raw).trim();
  if (!s) return undefined;
  if (/^#[0-9a-f]{3,8}$/i.test(s)) return s;
  const lower = s.toLowerCase();
  const named: Record<string, string> = {
    verde: '#0f6b52',
    'verde scuro': '#0f6b52',
    'verde acqua': '#28b28d',
    menta: '#28b28d',
    giallo: '#eab308',
    arancione: '#f97316',
    rosso: '#ef4444',
    rosa: '#ec4899',
    viola: '#8b5cf6',
    blu: '#0ea5e9',
    azzurro: '#0ea5e9',
    grigio: '#64748b',
    ardesia: '#64748b',
  };
  return named[lower];
}

function findFolderByIdOrName(folders: FolderItem[], raw: unknown): FolderItem | null {
  if (raw === null || raw === undefined) return null;
  const query = String(raw).trim();
  if (!query || query.toLowerCase() === 'root' || query.toLowerCase() === 'archivio') {
    return null;
  }
  const lower = query.toLowerCase();
  const exact =
    folders.find((f) => f.id === query) ??
    folders.find((f) => f.name.toLowerCase() === lower);
  if (exact) return exact;
  const partials = folders.filter((f) => f.name.toLowerCase().includes(lower));
  return partials.length === 1 ? partials[0] : null;
}

function findAmbiguousFolders(folders: FolderItem[], raw: unknown): FolderItem[] {
  if (raw === null || raw === undefined) return [];
  const query = String(raw).trim().toLowerCase();
  if (!query || query === 'root' || query === 'archivio') return [];
  if (folders.some((f) => f.id === String(raw).trim() || f.name.toLowerCase() === query)) {
    return [];
  }
  const partials = folders.filter((f) => f.name.toLowerCase().includes(query));
  return partials.length > 1 ? partials : [];
}

function findDocumentByIdOrName(documents: DocumentItem[], raw: unknown): DocumentItem | null {
  if (raw === null || raw === undefined) return null;
  const query = String(raw).trim();
  if (!query) return null;
  const lower = query.toLowerCase();
  const exact =
    documents.find((d) => d.id === query) ??
    documents.find((d) => d.name.toLowerCase() === lower);
  if (exact) return exact;
  const partials = documents.filter(
    (d) => d.name.toLowerCase().includes(lower) || d.excerptTitle.toLowerCase().includes(lower)
  );
  return partials.length === 1 ? partials[0] : null;
}

function findEventByIdOrTitle(events: CalendarEvent[], raw: unknown): CalendarEvent | null {
  if (raw === null || raw === undefined) return null;
  const query = String(raw).trim();
  if (!query) return null;
  const lower = query.toLowerCase();
  const exact =
    events.find((e) => e.id === query) ??
    events.find((e) => e.title.toLowerCase() === lower);
  if (exact) return exact;
  const partials = events.filter((e) => e.title.toLowerCase().includes(lower));
  return partials.length === 1 ? partials[0] : null;
}

function resolveDocIdsArray(documents: DocumentItem[], raw: unknown): DocumentItem[] {
  const arr = Array.isArray(raw) ? raw : raw !== undefined && raw !== null ? [raw] : [];
  const found: DocumentItem[] = [];
  const seen = new Set<string>();
  for (const item of arr) {
    const doc = findDocumentByIdOrName(documents, item);
    if (doc && !seen.has(doc.id)) {
      seen.add(doc.id);
      found.push(doc);
    }
  }
  return found;
}

/**
 * Human-parity silent Client Tool Registry for House (Text & Voice agents).
 * Tools mutate AppStateContext silently without forcing navigation away from chat,
 * persisting state immediately to localStorage and returning structured actionLinks
 * for the "Mostra" new-tab button.
 */
export function createAgentTools(
  getState: () => AppStateData,
  actions: AgentToolActionBridge
): AgentToolDefinition[] {
  return [
    // =========================================================================
    // UTILITY
    // =========================================================================
    {
      name: 'get_current_screen_info',
      description:
        'Restituisce lo snapshot completo dello stato attuale dell’app (data/ora, cartelle, documenti, eventi calendario, sources allegate alla chat).',
      parameters: {
        type: 'object',
        properties: {},
      },
      sampleArgs: {},
      execute: () => {
        const snapshot = getAgentContext(getState());
        return okResult(`Contesto aggiornato (${snapshot.currentDateTime}).`, snapshot);
      },
    },

    // =========================================================================
    // ARCHIVIO — CARTELLE
    // =========================================================================
    {
      name: 'create_folder',
      description:
        'Crea una nuova cartella nell’Archivio (nella root Archivio se parentFolderId è omesso o null, oppure dentro una cartella esistente).',
      parameters: {
        type: 'object',
        properties: {
          name: {
            type: 'string',
            description: 'Nome della nuova cartella da creare.',
          },
          parentFolderId: {
            type: 'string',
            description:
              'ID (o nome) della cartella padre opzionale. Omettere o passare null per creare nella root Archivio.',
            nullable: true,
          },
          color: {
            type: 'string',
            description: 'Colore esadecimale opzionale della cartella (es. #0f6b52).',
          },
        },
        required: ['name'],
      },
      sampleArgs: { name: 'Utenze 2027', parentFolderId: null },
      execute: (args) => {
        const name = String(args.name ?? '').trim();
        if (!name) return failResult('Specifica il nome della cartella da creare.');
        const state = getState();
        const rawParent = args.parentFolderId ?? args.parentId ?? null;
        let parentId: string | null = null;
        if (rawParent !== null && rawParent !== undefined && String(rawParent).trim() !== '') {
          const parentFolder = findFolderByIdOrName(state.folders, rawParent);
          if (!parentFolder && String(rawParent).toLowerCase() !== 'archivio' && String(rawParent).toLowerCase() !== 'root') {
            return failResult(`Cartella padre "${String(rawParent)}" non trovata.`);
          }
          parentId = parentFolder?.id ?? null;
        }
        const color = resolveFolderColorInput(args.color);
        const created = actions.createFolder(name, parentId, color);
        actions.persistNow();
        const parentName = parentId
          ? state.folders.find((f) => f.id === parentId)?.name ?? 'Archivio'
          : 'Archivio';
        return okResult(
          `Cartella "${created.name}" creata dentro ${parentName}.`,
          { id: created.id, name: created.name, parentFolderId: created.parentId, color: created.color },
          {
            label: 'Mostra in Archivio',
            type: 'archive',
            folderId: created.id,
          }
        );
      },
    },
    {
      name: 'update_folder_color',
      description: 'Cambia il colore di una cartella esistente nell’Archivio.',
      parameters: {
        type: 'object',
        properties: {
          folderId: {
            type: 'string',
            description: 'ID (o nome) della cartella di cui cambiare il colore.',
          },
          color: {
            type: 'string',
            description: 'Nuovo colore esadecimale (es. #64748b, #0f6b52, #8b5cf6, #0ea5e9, #f97316, #eab308).',
          },
        },
        required: ['folderId', 'color'],
      },
      sampleArgs: { folderId: 'folder-condominio', color: '#0ea5e9' },
      execute: (args) => {
        const state = getState();
        const folder = findFolderByIdOrName(state.folders, args.folderId);
        if (!folder) return failResult(`Cartella "${String(args.folderId ?? '')}" non trovata.`);
        const resolvedColor = resolveFolderColorInput(args.color);
        if (!resolvedColor) {
          return failResult(`Colore "${String(args.color ?? '')}" non valido. Usa un codice esadecimale come #64748b.`);
        }
        actions.updateFolderColor(folder.id, resolvedColor);
        actions.persistNow();
        return okResult(
          `Colore della cartella "${folder.name}" aggiornato.`,
          { id: folder.id, name: folder.name, color: resolvedColor },
          {
            label: 'Mostra in Archivio',
            type: 'archive',
            folderId: folder.id,
          }
        );
      },
    },
    {
      name: 'rename_folder',
      description: 'Rinomina una cartella esistente nell’Archivio.',
      parameters: {
        type: 'object',
        properties: {
          folderId: {
            type: 'string',
            description: 'ID (o nome attuale) della cartella da rinominare.',
          },
          newName: {
            type: 'string',
            description: 'Nuovo nome da assegnare alla cartella.',
          },
        },
        required: ['folderId', 'newName'],
      },
      sampleArgs: { folderId: 'folder-bollette', newName: 'Bollette e Utenze' },
      execute: (args) => {
        const state = getState();
        const ambiguous = findAmbiguousFolders(state.folders, args.folderId);
        if (ambiguous.length > 0) {
          return failResult(
            `Corrispondenza ambigua per "${String(args.folderId)}": ${ambiguous.map((f) => f.name).join(', ')}. Chiedi all’utente quale cartella intende.`
          );
        }
        const folder = findFolderByIdOrName(state.folders, args.folderId);
        const newName = String(args.newName ?? '').trim();
        if (!folder) return failResult(`Cartella "${String(args.folderId ?? '')}" non trovata.`);
        if (!newName) return failResult('Specifica il nuovo nome della cartella.');
        actions.renameFolder(folder.id, newName);
        actions.persistNow();
        return okResult(
          `Cartella "${folder.name}" rinominata in "${newName}".`,
          { id: folder.id, oldName: folder.name, newName },
          {
            label: 'Mostra in Archivio',
            type: 'archive',
            folderId: folder.id,
          }
        );
      },
    },
    {
      name: 'move_folder',
      description:
        'Sposta una cartella dentro un’altra cartella o nella root Archivio (targetParentFolderId = null), prevenendo cicli.',
      parameters: {
        type: 'object',
        properties: {
          folderId: {
            type: 'string',
            description: 'ID (o nome) della cartella da spostare.',
          },
          targetParentFolderId: {
            type: 'string',
            description:
              'ID (o nome) della cartella di destinazione, oppure null / "root" per spostarla nella root Archivio.',
            nullable: true,
          },
        },
        required: ['folderId'],
      },
      sampleArgs: { folderId: 'folder-bollette', targetParentFolderId: null },
      execute: (args) => {
        const state = getState();
        const folder = findFolderByIdOrName(state.folders, args.folderId);
        if (!folder) return failResult(`Cartella "${String(args.folderId ?? '')}" non trovata.`);
        const rawTarget = args.targetParentFolderId ?? args.targetParentId ?? null;
        let targetId: string | null = null;
        if (rawTarget !== null && rawTarget !== undefined && String(rawTarget).trim() !== '') {
          const dest = findFolderByIdOrName(state.folders, rawTarget);
          if (!dest && String(rawTarget).toLowerCase() !== 'archivio' && String(rawTarget).toLowerCase() !== 'root') {
            return failResult(`Cartella di destinazione "${String(rawTarget)}" non trovata.`);
          }
          targetId = dest?.id ?? null;
        }
        const ok = actions.moveFolder(folder.id, targetId);
        if (!ok) {
          return failResult('Impossibile spostare la cartella dentro sé stessa o una sua sottocartella.');
        }
        actions.persistNow();
        const destName = targetId
          ? state.folders.find((f) => f.id === targetId)?.name ?? 'Archivio'
          : 'Archivio';
        return okResult(
          `Cartella "${folder.name}" spostata in ${destName}.`,
          { id: folder.id, targetParentFolderId: targetId },
          {
            label: 'Mostra in Archivio',
            type: 'archive',
            folderId: folder.id,
          }
        );
      },
    },
    {
      name: 'delete_folder',
      description:
        'Elimina ricorsivamente una cartella e tutto il suo contenuto. NON eliminare mai al primo turno: richiede conferma esplicita dell’utente con confirmed=true dopo avergli elencato documenti e sottocartelle contenuti.',
      parameters: {
        type: 'object',
        properties: {
          folderId: {
            type: 'string',
            description: 'ID (o nome) della cartella da eliminare.',
          },
          confirmed: {
            type: 'boolean',
            description:
              'Imposta true SOLO dopo che l’utente ha confermato esplicitamente di voler eliminare la cartella e tutto il suo contenuto in un turno successivo. Se false o omesso, il tool NON elimina ma restituisce il riepilogo del contenuto.',
          },
        },
        required: ['folderId', 'confirmed'],
      },
      sampleArgs: { folderId: 'folder-bollette', confirmed: false },
      execute: (args) => {
        const state = getState();
        const ambiguous = findAmbiguousFolders(state.folders, args.folderId);
        if (ambiguous.length > 0) {
          return failResult(
            `Corrispondenza ambigua per "${String(args.folderId)}": ${ambiguous.map((f) => f.name).join(', ')}. Chiedi all’utente quale cartella intende.`
          );
        }
        const folder = findFolderByIdOrName(state.folders, args.folderId);
        if (!folder) return failResult(`Cartella "${String(args.folderId ?? '')}" non trovata.`);

        // Recursively inspect all nested subfolders and documents inside this folder
        const targetFolderIds = new Set<string>([folder.id]);
        const queue: string[] = [folder.id];
        while (queue.length > 0) {
          const currId = queue.shift()!;
          for (const f of state.folders) {
            if (f.parentId === currId && !targetFolderIds.has(f.id)) {
              targetFolderIds.add(f.id);
              queue.push(f.id);
            }
          }
        }
        const nestedSubfolders = state.folders.filter(
          (f) => f.id !== folder.id && targetFolderIds.has(f.id)
        );
        const nestedDocs = state.documents.filter(
          (d) => d.folderId !== null && targetFolderIds.has(d.folderId)
        );

        const isEmptyFolder = nestedSubfolders.length === 0 && nestedDocs.length === 0;
        if (args.confirmed !== true && !isEmptyFolder) {
          return {
            ok: false,
            success: false,
            message: `Conferma esplicita obbligatoria prima di eliminare la cartella "${folder.name}". Contiene ${nestedSubfolders.length} sottocartelle (${nestedSubfolders.map((f) => f.name).join(', ') || 'nessuna'}) e ${nestedDocs.length} documenti (${nestedDocs.map((d) => d.name).join(', ') || 'nessuno'}). Spiega chiaramente all’utente cosa verrebbe eliminato ricorsivamente e chiedi se è veramente sicuro prima di chiamare delete_folder con confirmed: true.`,
            data: {
              requiresConfirmation: true,
              folderId: folder.id,
              folderName: folder.name,
              subfolderCount: nestedSubfolders.length,
              subfolderNames: nestedSubfolders.map((f) => f.name),
              documentCount: nestedDocs.length,
              documentNames: nestedDocs.map((d) => d.name),
            },
          };
        }

        actions.deleteFolder(folder.id);
        actions.persistNow();
        return okResult(
          `Cartella "${folder.name}" eliminata dall’Archivio insieme a ${nestedSubfolders.length} sottocartelle e ${nestedDocs.length} documenti.`,
          {
            id: folder.id,
            name: folder.name,
            deletedSubfoldersCount: nestedSubfolders.length,
            deletedDocumentsCount: nestedDocs.length,
          },
          {
            label: 'Mostra in Archivio',
            type: 'archive',
            folderId: null,
          }
        );
      },
    },

    // =========================================================================
    // ARCHIVIO — DOCUMENTI
    // =========================================================================
    {
      name: 'search_documents',
      description:
        'Cerca documenti in tutto l’Archivio per titolo, contenuto estratto, categoria, tipo o metadati.',
      parameters: {
        type: 'object',
        properties: {
          query: {
            type: 'string',
            description: 'Parola chiave o frase da cercare nei documenti (lascia vuoto per elencare tutti i documenti).',
          },
        },
        required: ['query'],
      },
      sampleArgs: { query: 'bolletta' },
      execute: (args) => {
        const state = getState();
        const query = String(args.query ?? '').trim().toLowerCase();
        const matched = !query
          ? state.documents
          : state.documents.filter((d) => {
              const haystack = [
                d.name,
                d.category ?? '',
                d.property,
                d.excerptTitle,
                d.summary ?? '',
                d.excerptBody,
                d.extractedText ?? '',
                d.expirationDate ?? '',
                ...(d.tags ?? []),
              ]
                .join(' ')
                .toLowerCase();
              return haystack.includes(query);
            });

        if (matched.length === 0) {
          return failResult(`Nessun documento trovato per "${query}".`);
        }

        const restrictedIds = Array.isArray(args._restrictToActiveSourceIds)
          ? new Set((args._restrictToActiveSourceIds as unknown[]).map(String))
          : null;

        return okResult(
          `Trovati ${matched.length} documenti corrispondenti a "${query || 'tutti'}".`,
          {
            count: matched.length,
            documents: matched.map((d) => {
              const inActiveSources = restrictedIds ? restrictedIds.has(d.id) : true;
              return {
                id: d.id,
                name: d.name,
                folderId: d.folderId,
                folderName: d.folderId
                  ? state.folders.find((f) => f.id === d.folderId)?.name ?? 'Archivio'
                  : 'Archivio',
                category: d.category ?? d.property,
                property: d.property,
                iconType: d.iconType ?? 'generic',
                isFavorite: d.isFavorite,
                inActiveSources,
                ...(inActiveSources
                  ? {
                      expirationDate: d.expirationDate ?? d.expiryDate ?? null,
                      overview: d.summary || d.excerptBody,
                    }
                  : {
                      note: 'Non presente nelle Fonti attive: chiedi conferma con add_chat_sources prima di leggerne il contenuto.',
                    }),
              };
            }),
          }
        );
      },
    },
    {
      name: 'read_document_details',
      description:
        'Legge il contenuto completo, i metadati, la scadenza, lo stato preferito e l’attuale AI Overview di un documento.',
      parameters: {
        type: 'object',
        properties: {
          docId: {
            type: 'string',
            description: 'ID (o nome parziale) del documento da leggere.',
          },
        },
        required: ['docId'],
      },
      sampleArgs: { docId: 'doc-bolletta-luce' },
      execute: (args) => {
        const state = getState();
        const doc = findDocumentByIdOrName(state.documents, args.docId ?? args.documentId);
        if (!doc) return failResult(`Documento "${String(args.docId ?? '')}" non trovato.`);

        const restrictedIds = Array.isArray(args._restrictToActiveSourceIds)
          ? new Set((args._restrictToActiveSourceIds as unknown[]).map(String))
          : null;

        if (restrictedIds && !restrictedIds.has(doc.id)) {
          const pendingSourceProposal: PendingSourceProposal = {
            id: `src-prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            docIds: [doc.id],
            docNames: [doc.name],
            originalPrompt: String(args._originalPrompt ?? ''),
            reason: `Per consultare «${doc.name}» devo aggiungerlo alle Fonti della chat.`,
            status: 'pending',
          };
          return okResult(
            `«${doc.name}» non è ancora nelle Fonti attive della chat. Ho preparato una richiesta di conferma per aggiungerlo alle Fonti: chiedi all’utente di confermare prima di rispondere con il contenuto.`,
            { requiresSourceConfirmation: true, pendingSourceProposal }
          );
        }

        // In non-restricted contexts (e.g. Voice), keep automatic attachment
        if (!restrictedIds) {
          actions.addSourcesToChat([doc.id]);
        }
        const folderName = doc.folderId
          ? state.folders.find((f) => f.id === doc.folderId)?.name ?? 'Archivio'
          : 'Archivio';
        return okResult(`Dettagli letti per "${doc.name}".`, {
          id: doc.id,
          name: doc.name,
          format: doc.format,
          size: doc.size,
          folderId: doc.folderId,
          folderName,
          category: doc.category ?? doc.property,
          iconType: doc.iconType ?? 'generic',
          updatedAt: doc.updatedAt,
          archivedAt: doc.archivedAt,
          expirationDate: doc.expirationDate ?? doc.expiryDate ?? null,
          isFavorite: doc.isFavorite,
          currentOverview: doc.summary || doc.excerptBody,
          highlightedClause: doc.highlightedClause ?? null,
          extractedText: doc.extractedText || doc.excerptBody,
        });
      },
    },
    {
      name: 'move_documents',
      description:
        'Sposta uno o più documenti in un’altra cartella dell’Archivio (o nella root Archivio se targetFolderId è null).',
      parameters: {
        type: 'object',
        properties: {
          docIds: {
            type: 'array',
            description: 'Lista di ID (o nomi) dei documenti da spostare.',
            items: { type: 'string' },
          },
          targetFolderId: {
            type: 'string',
            description: 'ID (o nome) della cartella di destinazione, oppure null / "root" per la root Archivio.',
            nullable: true,
          },
        },
        required: ['docIds'],
      },
      sampleArgs: { docIds: ['doc-bolletta-luce'], targetFolderId: 'folder-affitto' },
      execute: (args) => {
        const state = getState();
        const docs = resolveDocIdsArray(state.documents, args.docIds);
        if (docs.length === 0) return failResult('Nessun documento valido trovato da spostare.');
        const rawTarget = args.targetFolderId ?? null;
        let targetId: string | null = null;
        if (rawTarget !== null && rawTarget !== undefined && String(rawTarget).trim() !== '') {
          const dest = findFolderByIdOrName(state.folders, rawTarget);
          if (!dest && String(rawTarget).toLowerCase() !== 'archivio' && String(rawTarget).toLowerCase() !== 'root') {
            return failResult(`Cartella di destinazione "${String(rawTarget)}" non trovata.`);
          }
          targetId = dest?.id ?? null;
        }
        actions.moveDocuments(
          docs.map((d) => d.id),
          targetId
        );
        actions.persistNow();
        const destName = targetId
          ? state.folders.find((f) => f.id === targetId)?.name ?? 'Archivio'
          : 'Archivio';
        return okResult(
          docs.length === 1
            ? `Documento "${docs[0].name}" spostato in ${destName}.`
            : `${docs.length} documenti spostati in ${destName}.`,
          { movedDocIds: docs.map((d) => d.id), targetFolderId: targetId },
          {
            label: 'Mostra in Archivio',
            type: 'archive',
            folderId: targetId,
          }
        );
      },
    },
    {
      name: 'rename_document',
      description: 'Rinomina un documento nell’Archivio.',
      parameters: {
        type: 'object',
        properties: {
          docId: {
            type: 'string',
            description: 'ID (o nome attuale) del documento da rinominare.',
          },
          newTitle: {
            type: 'string',
            description: 'Nuovo titolo/nome del documento.',
          },
        },
        required: ['docId', 'newTitle'],
      },
      sampleArgs: { docId: 'doc-bolletta-luce', newTitle: 'Bolletta Luce Dicembre 2026.pdf' },
      execute: (args) => {
        const state = getState();
        const doc = findDocumentByIdOrName(state.documents, args.docId);
        const newTitle = String(args.newTitle ?? '').trim();
        if (!doc) return failResult(`Documento "${String(args.docId ?? '')}" non trovato.`);
        if (!newTitle) return failResult('Specifica il nuovo titolo del documento.');
        const oldName = doc.name;
        actions.renameDocument(doc.id, newTitle);
        actions.persistNow();
        const documentDiff: DocumentEditDiff = {
          docId: doc.id,
          docName: newTitle,
          changes: [{ field: 'name', label: 'Titolo', before: oldName, after: newTitle }],
          previousSnapshot: { name: oldName },
        };
        return okResult(
          `Documento "${oldName}" rinominato in "${newTitle}".`,
          { id: doc.id, oldName, newTitle, documentDiff },
          {
            label: 'Mostra documento',
            type: 'document',
            docId: doc.id,
          }
        );
      },
    },
    {
      name: 'update_document_metadata',
      description:
        'Aggiorna i metadati di un documento (scadenza YYYY-MM-DD, categoria, tipo icona contract|identity|generic, data emissione).',
      parameters: {
        type: 'object',
        properties: {
          docId: {
            type: 'string',
            description: 'ID (o nome) del documento da aggiornare.',
          },
          expirationDate: {
            type: 'string',
            description: 'Nuova data di scadenza in formato YYYY-MM-DD (oppure null per rimuoverla).',
            nullable: true,
          },
          category: {
            type: 'string',
            description: 'Nuova categoria/etichetta immobile del documento.',
          },
          iconType: {
            type: 'string',
            description: 'Tipo icona visuale del documento.',
            enum: ['contract', 'identity', 'generic'],
          },
          issueDate: {
            type: 'string',
            description: 'Data di emissione o aggiornamento leggibile (es. "05 dic 2026").',
          },
        },
        required: ['docId'],
      },
      sampleArgs: { docId: 'doc-bolletta-luce', expirationDate: '2026-12-28', category: 'Utenze Luce' },
      execute: (args) => {
        const state = getState();
        const doc = findDocumentByIdOrName(state.documents, args.docId);
        if (!doc) return failResult(`Documento "${String(args.docId ?? '')}" non trovato.`);
        const nested =
          args.updates && typeof args.updates === 'object'
            ? (args.updates as Record<string, unknown>)
            : args;

        const updates: {
          expirationDate?: string | null;
          category?: string;
          iconType?: 'contract' | 'identity' | 'generic';
          updatedAt?: string;
        } = {};

        if ('expirationDate' in nested) {
          updates.expirationDate =
            nested.expirationDate === null || String(nested.expirationDate).trim() === ''
              ? null
              : String(nested.expirationDate).trim();
        }
        if (nested.category) updates.category = String(nested.category).trim();
        if (
          nested.iconType === 'contract' ||
          nested.iconType === 'identity' ||
          nested.iconType === 'generic'
        ) {
          updates.iconType = nested.iconType;
        }
        if (nested.issueDate || nested.updatedAt) {
          updates.updatedAt = String(nested.issueDate ?? nested.updatedAt).trim();
        }

        const changes: DocumentEditDiff['changes'] = [];
        const previousSnapshot: Partial<DocumentItem> = {};
        if ('expirationDate' in updates && updates.expirationDate !== doc.expirationDate) {
          previousSnapshot.expirationDate = doc.expirationDate;
          changes.push({
            field: 'expirationDate',
            label: 'Data scadenza',
            before: doc.expirationDate ? formatItalianLongDate(doc.expirationDate) : 'Nessuna',
            after: updates.expirationDate ? formatItalianLongDate(updates.expirationDate) : 'Nessuna',
          });
        }
        if (updates.category && updates.category !== doc.category) {
          previousSnapshot.category = doc.category;
          changes.push({
            field: 'category',
            label: 'Categoria',
            before: doc.category || doc.property || '—',
            after: updates.category,
          });
        }
        if (updates.updatedAt && updates.updatedAt !== doc.updatedAt) {
          previousSnapshot.updatedAt = doc.updatedAt;
          changes.push({
            field: 'updatedAt',
            label: 'Data emissione',
            before: doc.updatedAt || '—',
            after: updates.updatedAt,
          });
        }

        actions.updateDocumentMetadata(doc.id, updates);
        actions.persistNow();
        const documentDiff: DocumentEditDiff | undefined =
          changes.length > 0
            ? {
                docId: doc.id,
                docName: doc.name,
                changes,
                previousSnapshot,
              }
            : undefined;
        return okResult(
          `Metadati aggiornati per "${doc.name}".`,
          { id: doc.id, updates, ...(documentDiff ? { documentDiff } : {}) },
          {
            label: 'Mostra documento',
            type: 'document',
            docId: doc.id,
          }
        );
      },
    },
    {
      name: 'toggle_favorite_document',
      description: 'Aggiunge o rimuove la stella Preferiti da un documento.',
      parameters: {
        type: 'object',
        properties: {
          docId: {
            type: 'string',
            description: 'ID (o nome) del documento.',
          },
          isFavorite: {
            type: 'boolean',
            description: 'true per aggiungere ai preferiti, false per rimuovere. Se omesso inverte lo stato attuale.',
          },
        },
        required: ['docId'],
      },
      sampleArgs: { docId: 'doc-contratto-locazione', isFavorite: true },
      execute: (args) => {
        const state = getState();
        const doc = findDocumentByIdOrName(state.documents, args.docId);
        if (!doc) return failResult(`Documento "${String(args.docId ?? '')}" non trovato.`);
        const nextFav =
          typeof args.isFavorite === 'boolean' ? args.isFavorite : !doc.isFavorite;
        actions.setDocumentFavorite(doc.id, nextFav);
        actions.persistNow();
        return okResult(
          nextFav
            ? `"${doc.name}" aggiunto ai Preferiti.`
            : `"${doc.name}" rimosso dai Preferiti.`,
          { id: doc.id, isFavorite: nextFav },
          {
            label: 'Mostra documento',
            type: 'document',
            docId: doc.id,
          }
        );
      },
    },
    {
      name: 'delete_documents',
      description: 'Elimina uno o più documenti dall’Archivio (con Undo disponibile).',
      parameters: {
        type: 'object',
        properties: {
          docIds: {
            type: 'array',
            description: 'Lista di ID (o nomi) dei documenti da eliminare.',
            items: { type: 'string' },
          },
        },
        required: ['docIds'],
      },
      sampleArgs: { docIds: ['doc-bolletta-luce'] },
      execute: (args) => {
        const state = getState();
        const docs = resolveDocIdsArray(state.documents, args.docIds);
        if (docs.length === 0) return failResult('Nessun documento valido trovato da eliminare.');
        // Deep snapshot (without non-serializable File references) for 2-turn chat recovery
        const snapshots: DocumentItem[] = docs.map((d) => {
          const { rawFile: _ignored, ...rest } = d;
          return { ...rest, tagIds: [...rest.tagIds], tags: [...rest.tags] };
        });
        actions.deleteDocuments(docs.map((d) => d.id));
        actions.persistNow();
        return {
          ...okResult(
            docs.length === 1
              ? `Documento "${docs[0].name}" eliminato dall’Archivio.`
              : `${docs.length} documenti eliminati dall’Archivio.`,
            { deletedDocIds: docs.map((d) => d.id) },
            {
              label: 'Mostra in Archivio',
              type: 'archive',
              folderId: null,
            }
          ),
          deletedDocuments: snapshots,
        };
      },
    },
    {
      name: 'update_document_overview',
      description:
        'Riscrive o aggiorna l’AI Overview (riassunto/panoramica) di un documento su richiesta dell’utente e la salva immediatamente.',
      parameters: {
        type: 'object',
        properties: {
          docId: {
            type: 'string',
            description: 'ID (o nome) del documento di cui aggiornare l’AI Overview.',
          },
          newOverview: {
            type: 'string',
            description: 'Il nuovo testo completo dell’AI Overview da salvare sul documento.',
          },
        },
        required: ['docId', 'newOverview'],
      },
      sampleArgs: {
        docId: 'doc-bolletta-luce',
        newOverview: 'Fattura Elettra Energia € 118,45 in scadenza il 21/12/2026 (PagoPA 3010 0000 0123 4567 89).',
      },
      execute: (args) => {
        const state = getState();
        const doc = findDocumentByIdOrName(state.documents, args.docId);
        const newOverview = String(args.newOverview ?? '').trim();
        if (!doc) return failResult(`Documento "${String(args.docId ?? '')}" non trovato.`);
        if (!newOverview) return failResult('Il nuovo testo dell’AI Overview non può essere vuoto.');
        const prevOverview = doc.summary || doc.excerptBody || '';
        actions.updateDocumentOverview(doc.id, newOverview);
        actions.persistNow();
        const documentDiff: DocumentEditDiff = {
          docId: doc.id,
          docName: doc.name,
          changes: [
            {
              field: 'summary',
              label: 'Riepilogo AI',
              before: prevOverview,
              after: newOverview,
            },
          ],
          previousSnapshot: { summary: doc.summary, excerptBody: doc.excerptBody },
        };
        return okResult(
          `Riepilogo AI aggiornato per "${doc.name}".`,
          { id: doc.id, name: doc.name, newOverview, documentDiff },
          {
            label: 'Mostra documento',
            type: 'document',
            docId: doc.id,
          }
        );
      },
    },
    {
      name: 'update_document_content',
      description:
        'Aggiorna uno o più campi di un documento (titolo, categoria, etichetta e data di scadenza, immobile, riepilogo AI, passaggio evidenziato o testo estratto) e restituisce un diff visivo per la verifica in chat.',
      parameters: {
        type: 'object',
        properties: {
          docId: {
            type: 'string',
            description: 'ID (o nome) del documento da modificare.',
          },
          name: { type: 'string', description: 'Nuovo titolo opzionale.' },
          category: { type: 'string', description: 'Nuova categoria opzionale.' },
          property: { type: 'string', description: 'Nuovo indirizzo/immobile opzionale.' },
          expirationLabel: { type: 'string', description: 'Tipo di scadenza leggibile (es. "Scadenza pagamento").' },
          expirationDate: { type: 'string', description: 'Data di scadenza YYYY-MM-DD (o null).', nullable: true },
          summary: { type: 'string', description: 'Nuovo Riepilogo AI opzionale.' },
          highlightedClause: { type: 'string', description: 'Passaggio chiave evidenziato opzionale.' },
          extractedText: { type: 'string', description: 'Nuovo testo completo opzionale.' },
        },
        required: ['docId'],
      },
      sampleArgs: {
        docId: 'doc-bolletta-luce',
        expirationLabel: 'Scadenza pagamento bolletta',
      },
      execute: (args) => {
        const state = getState();
        const doc = findDocumentByIdOrName(state.documents, args.docId);
        if (!doc) return failResult(`Documento "${String(args.docId ?? '')}" non trovato.`);

        const updates: Partial<
          Pick<
            DocumentItem,
            | 'name'
            | 'category'
            | 'expirationDate'
            | 'expirationLabel'
            | 'property'
            | 'summary'
            | 'extractedText'
            | 'highlightedClause'
          >
        > = {};
        const changes: DocumentEditDiff['changes'] = [];
        const previousSnapshot: Partial<DocumentItem> = {};

        const track = (
          field: keyof typeof updates,
          label: string,
          rawVal: unknown,
          formatter?: (v: string | null | undefined) => string
        ) => {
          if (!(field in args) || rawVal === undefined) return;
          const nextVal =
            field === 'expirationDate' && (rawVal === null || String(rawVal).trim() === '')
              ? null
              : String(rawVal).trim();
          const prevVal = doc[field] ?? null;
          if (nextVal === prevVal) return;
          (updates as Record<string, unknown>)[field] = nextVal;
          (previousSnapshot as Record<string, unknown>)[field] = doc[field];
          changes.push({
            field,
            label,
            before: formatter ? formatter(prevVal as string | null) : String(prevVal || '—'),
            after: formatter ? formatter(nextVal as string | null) : String(nextVal || '—'),
          });
        };

        track('name', 'Titolo', args.name);
        track('category', 'Categoria', args.category);
        track('property', 'Immobile', args.property);
        track('expirationLabel', 'Tipo scadenza', args.expirationLabel);
        track('expirationDate', 'Data scadenza', args.expirationDate, (v) =>
          v ? formatItalianLongDate(v) : 'Nessuna'
        );
        track('summary', 'Riepilogo AI', args.summary);
        track('highlightedClause', 'Passaggio evidenziato', args.highlightedClause);
        track('extractedText', 'Testo documento', args.extractedText);

        if (changes.length === 0) {
          return failResult('Nessuna modifica rilevata rispetto alla versione attuale del documento.');
        }

        actions.updateDocumentContent(doc.id, updates);
        actions.persistNow();
        const documentDiff: DocumentEditDiff = {
          docId: doc.id,
          docName: updates.name || doc.name,
          changes,
          previousSnapshot,
        };
        return okResult(
          `Aggiornato "${documentDiff.docName}" (${changes.map((c) => c.label).join(', ')}).`,
          { id: doc.id, documentDiff },
          {
            label: 'Mostra documento',
            type: 'document',
            docId: doc.id,
          }
        );
      },
    },

    {
      name: 'add_chat_sources',
      description:
        'Richiede di aggiungere uno o più documenti e/o intere cartelle dell’Archivio al pannello laterale Fonti della chat attiva. Usalo SEMPRE quando l’utente chiede informazioni su documenti o cartelle dell’Archivio che non sono ancora nelle Fonti attive (o quando chiede esplicitamente di aggiungerli alle Fonti).',
      parameters: {
        type: 'object',
        properties: {
          docIds: {
            type: 'array',
            description: 'Lista opzionale di ID (o nomi) dei documenti dell’Archivio da aggiungere alle Fonti.',
            items: { type: 'string' },
          },
          folderIds: {
            type: 'array',
            description: 'Lista opzionale di ID (o nomi) di intere cartelle dell’Archivio da aggiungere alle Fonti.',
            items: { type: 'string' },
          },
          reason: {
            type: 'string',
            description: 'Breve spiegazione per l’utente sul perché servono queste fonti.',
          },
        },
      },
      sampleArgs: { docIds: ['doc-bolletta-luce'] },
      execute: (args) => {
        const state = getState();
        const docs = resolveDocIdsArray(state.documents, args.docIds);
        const rawFolders = Array.isArray(args.folderIds)
          ? args.folderIds
          : args.folderIds
            ? [args.folderIds]
            : [];
        const foldersResolved: FolderItem[] = [];
        for (const rf of rawFolders) {
          const found = findFolderByIdOrName(state.folders, rf);
          if (found && !foldersResolved.some((x) => x.id === found.id)) {
            foldersResolved.push(found);
          }
        }

        if (docs.length === 0 && foldersResolved.length === 0) {
          return failResult('Nessun documento o cartella validi trovati in Archivio da aggiungere alle Fonti.');
        }

        // Helper: collect all descendant doc IDs inside a folder
        const getFolderDocIds = (folderId: string): string[] => {
          const folderSet = new Set<string>();
          const q = [folderId];
          while (q.length > 0) {
            const curr = q.shift()!;
            if (folderSet.has(curr)) continue;
            folderSet.add(curr);
            for (const sub of state.folders) {
              if (sub.parentId === curr && !folderSet.has(sub.id)) q.push(sub.id);
            }
          }
          return state.documents
            .filter((d) => d.folderId !== null && folderSet.has(d.folderId))
            .map((d) => d.id);
        };

        // If only individual docs were passed and they cover ALL documents of a single non-empty folder,
        // automatically promote them to that folder (which also adds every individual document cleanly!)
        let effectiveDocs = [...docs];
        const effectiveFolders = [...foldersResolved];
        if (effectiveDocs.length >= 2) {
          const docIdSet = new Set(effectiveDocs.map((d) => d.id));
          for (const folder of state.folders) {
            if (effectiveFolders.some((f) => f.id === folder.id)) continue;
            const fDocIds = getFolderDocIds(folder.id);
            if (fDocIds.length >= 2 && fDocIds.every((id) => docIdSet.has(id))) {
              effectiveFolders.push(folder);
              for (const id of fDocIds) docIdSet.delete(id);
            }
          }
          effectiveDocs = effectiveDocs.filter((d) => docIdSet.has(d.id));
        }

        // Remove any individual docs already covered by an included folder (never duplicate folder + its children)
        const coveredByFolders = new Set<string>();
        for (const f of effectiveFolders) {
          for (const id of getFolderDocIds(f.id)) coveredByFolders.add(id);
        }
        effectiveDocs = effectiveDocs.filter((d) => !coveredByFolders.has(d.id));

        if (args._proposeOnly === true) {
          const activeIds = Array.isArray(args._restrictToActiveSourceIds)
            ? new Set((args._restrictToActiveSourceIds as unknown[]).map(String))
            : null;
          const activeFolderIds = Array.isArray(args._activeFolderSourceIds)
            ? new Set((args._activeFolderSourceIds as unknown[]).map(String))
            : null;

          const missingDocs = activeIds
            ? effectiveDocs.filter((d) => !activeIds.has(d.id))
            : effectiveDocs;
          const missingFolders = effectiveFolders.filter((f) => {
            if (activeFolderIds && activeFolderIds.has(f.id)) return false;
            // If ALL documents inside this folder are already active in Fonti, don't ask a redundant second confirmation!
            const fDocIds = getFolderDocIds(f.id);
            if (activeIds && fDocIds.length > 0 && fDocIds.every((id) => activeIds.has(id))) {
              return false;
            }
            return true;
          });

          if (missingDocs.length === 0 && missingFolders.length === 0) {
            return okResult(
              'Tutte le fonti richieste sono già attive nella chat.',
              {
                addedDocIds: [],
                alreadyPresentNames: [
                  ...effectiveFolders.map((f) => f.name),
                  ...effectiveDocs.map((d) => d.name),
                ],
              }
            );
          }

          const pendingSourceProposal: PendingSourceProposal = {
            id: `src-prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            docIds: missingDocs.map((d) => d.id),
            docNames: missingDocs.map((d) => d.name),
            ...(missingFolders.length > 0
              ? {
                  folderIds: missingFolders.map((f) => f.id),
                  folderNames: missingFolders.map((f) => f.name),
                }
              : {}),
            originalPrompt: String(args._originalPrompt ?? ''),
            reason: args.reason ? String(args.reason).trim() : undefined,
            status: 'pending',
          };

          const labelList = [
            ...missingFolders.map((f) => `cartella "${f.name}"`),
            ...missingDocs.map((d) => `"${d.name}"`),
          ].join(', ');

          return okResult(
            `Richiesta di conferma pronta per aggiungere alle Fonti: ${labelList}. In attesa di conferma dell’utente.`,
            { pendingSourceProposal }
          );
        }

        const newlyAddedDocs =
          effectiveDocs.length > 0 ? actions.addSourcesToChat(effectiveDocs.map((d) => d.id)) : [];
        const newlyAddedFolders =
          effectiveFolders.length > 0
            ? actions.addFolderSourcesToChat(effectiveFolders.map((f) => f.id))
            : [];

        if (newlyAddedDocs.length === 0 && newlyAddedFolders.length === 0) {
          return okResult(
            'Tutti gli elementi indicati sono già presenti nelle Fonti della chat.',
            { addedDocIds: [], addedFolderIds: [] }
          );
        }

        const addedLabels = [
          ...newlyAddedFolders.map((f) => `cartella "${f.name}"`),
          ...newlyAddedDocs.map((d) => `"${d.name}"`),
        ];
        return okResult(
          `Aggiunto alle Fonti della chat: ${addedLabels.join(', ')}.`,
          {
            addedDocIds: newlyAddedDocs.map((d) => d.id),
            addedFolderIds: newlyAddedFolders.map((f) => f.id),
          }
        );
      },
    },

    // =========================================================================
    // CALENDARIO
    // =========================================================================
    {
      name: 'list_calendar_events',
      description:
        'Legge e filtra gli eventi in programma nel Calendario per intervallo di date (fromDate, toDate in YYYY-MM-DD) o parola chiave (query).',
      parameters: {
        type: 'object',
        properties: {
          fromDate: {
            type: 'string',
            description: 'Data di inizio filtro (YYYY-MM-DD), opzionale.',
          },
          toDate: {
            type: 'string',
            description: 'Data di fine filtro (YYYY-MM-DD), opzionale.',
          },
          query: {
            type: 'string',
            description: 'Parola chiave opzionale per filtrare titolo, luogo o descrizione.',
          },
        },
      },
      sampleArgs: {},
      execute: (args) => {
        const state = getState();
        const fromDate = args.fromDate ? String(args.fromDate).trim() : '';
        const toDate = args.toDate ? String(args.toDate).trim() : '';
        const query = args.query ? String(args.query).trim().toLowerCase() : '';

        const matched = state.events.filter((ev) => {
          if (fromDate && ev.date < fromDate) return false;
          if (toDate && ev.date > toDate) return false;
          if (query) {
            const hay = [ev.title, ev.subtitle, ev.description ?? '', ev.location ?? '']
              .join(' ')
              .toLowerCase();
            if (!hay.includes(query)) return false;
          }
          return true;
        });

        if (matched.length === 0) {
          return failResult('Nessun evento trovato nel Calendario con i criteri indicati.');
        }
        return okResult(
          `Trovati ${matched.length} eventi in calendario.`,
          {
            count: matched.length,
            events: matched.map((e) => ({
              id: e.id,
              title: e.title,
              date: e.date,
              dateLabel: formatItalianLongDate(e.date),
              isAllDay: e.isAllDay,
              startTime: e.startTime ?? null,
              endTime: e.endTime ?? null,
              time: e.time ?? 'Tutto il giorno',
              location: e.location ?? null,
              description: e.description ?? null,
              type: e.type,
              color: e.color,
              recurrence: e.recurrence ?? null,
            })),
          }
        );
      },
    },
    {
      name: 'create_calendar_event',
      description:
        'Crea un nuovo evento o scadenza nel Calendario senza uscire dalla chat. Richiede obbligatoriamente titolo, data (YYYY-MM-DD) e orario (startTime HH:MM) oppure conferma esplicita isAllDay=true.',
      parameters: {
        type: 'object',
        properties: {
          title: {
            type: 'string',
            description: 'Titolo breve e chiaro dell’evento (max 40 caratteri).',
          },
          date: {
            type: 'string',
            description: 'Data dell’evento in formato YYYY-MM-DD.',
          },
          startTime: {
            type: 'string',
            description: 'Orario di inizio in formato 24h HH:MM (es. "10:30"). Obbligatorio a meno che isAllDay sia true.',
          },
          endTime: {
            type: 'string',
            description:
              'Orario di fine opzionale in formato 24h HH:MM (es. "11:30"). Se non specificato dall’utente, viene impostato di default a 1 ora dopo l’orario di inizio.',
          },
          isAllDay: {
            type: 'boolean',
            description: 'Imposta true SOLO se l’utente ha confermato esplicitamente un evento tutto il giorno o una scadenza senza orario.',
          },
          description: {
            type: 'string',
            description: 'Note o descrizione opzionale dell’evento.',
          },
          location: {
            type: 'string',
            description: 'Luogo opzionale dell’evento.',
          },
          color: {
            type: 'string',
            description: 'Colore esadecimale opzionale (es. #0f6b52).',
          },
          linkedDocIds: {
            type: 'array',
            description: 'ID (o nomi) opzionali di documenti dell’Archivio da allegare all’evento.',
            items: { type: 'string' },
          },
          recurrence: {
            type: 'object',
            description: 'Regola opzionale per eventi periodici (es. { frequency: "monthly", count: 12 }).',
            properties: {
              frequency: {
                type: 'string',
                description: 'Frequenza di ripetizione.',
                enum: ['none', 'weekly', 'monthly', 'yearly'],
              },
              until: {
                type: 'string',
                description: 'Data finale opzionale YYYY-MM-DD.',
              },
              count: {
                type: 'number',
                description: 'Numero massimo opzionale di occorrenze (2-36).',
              },
            },
          },
        },
        required: ['title', 'date'],
      },
      sampleArgs: {
        title: 'Controllo caldaia annuale',
        date: '2027-10-31',
        startTime: '10:00',
        endTime: '11:00',
      },
      execute: (args) => {
        const title = String(args.title ?? '').trim();
        const date = String(args.date ?? '').trim();
        if (!title) {
          return failResult('Manca il titolo dell’evento. Chiedi all’utente il titolo prima di crearlo.');
        }
        if (!isValidIsoDate(date)) {
          return failResult('Manca una data valida (YYYY-MM-DD esistente nel calendario). Chiedi all’utente la data prima di creare l’evento.');
        }

        const startTime = args.startTime ? String(args.startTime).trim() : undefined;
        const explicitAllDay = args.isAllDay === true;
        if (!startTime && !explicitAllDay) {
          return failResult(
            'Manca l’orario dell’evento (startTime in HH:MM, oppure conferma che sia tutto il giorno). Chiedi all’utente a che ora fissarlo.'
          );
        }
        if (startTime && !isValidTime24(startTime)) {
          return failResult(`L’orario di inizio "${startTime}" non è valido (usa formato HH:MM, 00:00–23:59).`);
        }

        const isAllDay = explicitAllDay && !startTime;
        const rawEndTime = args.endTime ? String(args.endTime).trim() : undefined;
        if (rawEndTime && !isValidTime24(rawEndTime)) {
          return failResult(`L’orario di fine "${rawEndTime}" non è valido (usa formato HH:MM, 00:00–23:59).`);
        }
        const endTime =
          !isAllDay && startTime ? rawEndTime || getDefaultEndTime(startTime) : undefined;
        if (!isAllDay && startTime && endTime && timeToMinutes(endTime) <= timeToMinutes(startTime)) {
          return failResult(
            `L’orario di fine (${endTime}) deve essere successivo all’orario di inizio (${startTime}).`
          );
        }

        const rawRec =
          args.recurrence && typeof args.recurrence === 'object'
            ? (args.recurrence as Record<string, unknown>)
            : null;
        const freq = rawRec?.frequency as CalendarRecurrenceFrequency | undefined;
        const recurrence: CalendarRecurrenceRule | undefined =
          freq && ['weekly', 'monthly', 'yearly'].includes(freq)
            ? {
                frequency: freq,
                ...(rawRec?.until && isValidIsoDate(String(rawRec.until))
                  ? { until: String(rawRec.until) }
                  : {}),
                ...(typeof rawRec?.count === 'number' && rawRec.count >= 2
                  ? { count: Math.min(36, Math.round(rawRec.count)) }
                  : {}),
              }
            : undefined;

        const state = getState();
        const linkedDocs = resolveDocIdsArray(state.documents, args.linkedDocIds);
        const attachments: CalendarAttachment[] = linkedDocs.map((d) => ({
          id: `att-${d.id}`,
          name: d.name,
          documentId: d.id,
          size: d.size,
        }));

        const eventInput: NewEventInput = {
          title,
          date,
          isAllDay,
          startTime: isAllDay ? undefined : startTime,
          endTime: isAllDay ? undefined : endTime,
          time: isAllDay ? undefined : formatTimeRange24(startTime, endTime, false),
          description: args.description ? String(args.description).trim() : undefined,
          location: args.location ? String(args.location).trim() : undefined,
          color: args.color ? String(args.color).trim() : undefined,
          attachments,
          type: isAllDay ? 'scadenza' : 'appuntamento',
          ...(recurrence ? { recurrence } : {}),
        };

        const dateLabel = formatItalianLongDate(date);
        const timeLabel = isAllDay ? 'Tutto il giorno' : formatTimeRange24(startTime, endTime, false);
        const recLabel = recurrence ? ` · ${formatRecurrenceLabel(recurrence)}` : '';

        if (args._proposeOnly === true) {
          const pendingCalendarProposal: PendingCalendarProposal = {
            id: `cal-prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            mode: 'create',
            eventInput,
            status: 'pending',
          };
          return okResult(
            `Proposta pronta: "${title}" il ${dateLabel} (${timeLabel}${recLabel}). In attesa della tua conferma.`,
            { pendingCalendarProposal }
          );
        }

        const created = actions.addCalendarEvent(eventInput);
        actions.persistNow();

        return okResult(
          `Evento "${created.title}" salvato nel Calendario per il ${dateLabel}${created.time ? ` (${created.time})` : ''}${recLabel}.`,
          { id: created.id, title: created.title, date: created.date, time: created.time ?? 'Tutto il giorno' },
          {
            label: 'Mostra nel Calendario',
            type: 'calendar',
            eventId: created.id,
            date: created.date,
          }
        );
      },
    },
    {
      name: 'update_calendar_event',
      description: 'Modifica qualsiasi campo di un evento esistente nel Calendario.',
      parameters: {
        type: 'object',
        properties: {
          eventId: {
            type: 'string',
            description: 'ID (o titolo) dell’evento da modificare.',
          },
          title: {
            type: 'string',
            description: 'Nuovo titolo opzionale.',
          },
          date: {
            type: 'string',
            description: 'Nuova data opzionale (YYYY-MM-DD).',
          },
          startTime: {
            type: 'string',
            description: 'Nuovo orario di inizio opzionale (HH:MM).',
          },
          endTime: {
            type: 'string',
            description: 'Nuovo orario di fine opzionale (HH:MM).',
          },
          description: {
            type: 'string',
            description: 'Nuova descrizione opzionale.',
          },
          location: {
            type: 'string',
            description: 'Nuovo luogo opzionale.',
          },
          color: {
            type: 'string',
            description: 'Nuovo colore esadecimale opzionale.',
          },
        },
        required: ['eventId'],
      },
      sampleArgs: { eventId: 'ev-1', startTime: '11:00', endTime: '12:00' },
      execute: (args) => {
        const state = getState();
        const existing = findEventByIdOrTitle(state.events, args.eventId);
        if (!existing) return failResult(`Evento "${String(args.eventId ?? '')}" non trovato.`);
        const nested =
          args.updates && typeof args.updates === 'object'
            ? (args.updates as Record<string, unknown>)
            : args;

        const nextTitle = nested.title ? String(nested.title).trim() : existing.title;
        const nextDate = nested.date ? String(nested.date).trim() : existing.date;
        if (!isValidIsoDate(nextDate)) {
          return failResult(`La data "${nextDate}" non è valida (usa una data YYYY-MM-DD esistente nel calendario).`);
        }
        const explicitStart =
          'startTime' in nested && nested.startTime ? String(nested.startTime).trim() : undefined;
        if (explicitStart && !isValidTime24(explicitStart)) {
          return failResult(`L’orario di inizio "${explicitStart}" non è valido (usa formato HH:MM, 00:00–23:59).`);
        }
        const explicitEnd =
          'endTime' in nested && nested.endTime ? String(nested.endTime).trim() : undefined;
        if (explicitEnd && !isValidTime24(explicitEnd)) {
          return failResult(`L’orario di fine "${explicitEnd}" non è valido (usa formato HH:MM, 00:00–23:59).`);
        }
        const nextStart =
          'startTime' in nested ? explicitStart : existing.startTime;
        const rawNextEnd =
          'endTime' in nested ? explicitEnd : existing.endTime;
        const nextEnd =
          nextStart && !rawNextEnd ? getDefaultEndTime(nextStart) : rawNextEnd;

        if (nextStart && nextEnd && timeToMinutes(nextEnd) <= timeToMinutes(nextStart)) {
          return failResult(
            `L’orario di fine (${nextEnd}) deve essere successivo all’orario di inizio (${nextStart}).`
          );
        }

        const eventInput: NewEventInput = {
          title: nextTitle,
          date: nextDate,
          isAllDay: !nextStart,
          startTime: nextStart,
          endTime: nextEnd,
          time: !nextStart ? undefined : formatTimeRange24(nextStart, nextEnd, false),
          description:
            'description' in nested
              ? nested.description
                ? String(nested.description).trim()
                : undefined
              : existing.description,
          location:
            'location' in nested
              ? nested.location
                ? String(nested.location).trim()
                : undefined
              : existing.location,
          color: nested.color ? String(nested.color).trim() : existing.color,
          attachments: existing.attachments,
          reminder: existing.reminder,
          type: !nextStart ? 'scadenza' : 'appuntamento',
          recurrence: existing.recurrence,
        };

        const dateLabel = formatItalianLongDate(nextDate);
        const timeLabel = !nextStart ? 'Tutto il giorno' : formatTimeRange24(nextStart, nextEnd, false);

        if (args._proposeOnly === true) {
          const pendingCalendarProposal: PendingCalendarProposal = {
            id: `cal-prop-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            mode: 'update',
            targetEventId: existing.id,
            eventInput,
            status: 'pending',
          };
          return okResult(
            `Modifica pronta per "${nextTitle}" il ${dateLabel} (${timeLabel}). In attesa della tua conferma.`,
            { pendingCalendarProposal }
          );
        }

        actions.updateCalendarEvent(existing.id, eventInput);
        actions.persistNow();

        return okResult(
          `Evento "${nextTitle}" aggiornato per il ${dateLabel}.`,
          { id: existing.id, title: nextTitle, date: nextDate },
          {
            label: 'Mostra nel Calendario',
            type: 'calendar',
            eventId: existing.id,
            date: nextDate,
          }
        );
      },
    },
    {
      name: 'delete_calendar_event',
      description: 'Elimina un evento dal Calendario (con Undo disponibile).',
      parameters: {
        type: 'object',
        properties: {
          eventId: {
            type: 'string',
            description: 'ID (o titolo) dell’evento da eliminare.',
          },
        },
        required: ['eventId'],
      },
      sampleArgs: { eventId: 'ev-1' },
      execute: (args) => {
        const state = getState();
        const existing = findEventByIdOrTitle(state.events, args.eventId);
        if (!existing) return failResult(`Evento "${String(args.eventId ?? '')}" non trovato.`);
        actions.deleteCalendarEvent(existing.id);
        actions.persistNow();
        return okResult(
          `Evento "${existing.title}" (${formatItalianLongDate(existing.date)}) eliminato dal Calendario.`,
          { id: existing.id, title: existing.title },
          {
            label: 'Mostra nel Calendario',
            type: 'calendar',
          }
        );
      },
    },
  ];
}
