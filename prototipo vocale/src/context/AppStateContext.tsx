import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useMemo,
  useRef,
} from 'react';
import { useLocation, useNavigate } from 'react-router-dom';
import {
  INITIAL_CALENDAR_EVENTS,
  INITIAL_CHAT_THREADS,
  INITIAL_DOCUMENTS,
  INITIAL_FOLDERS,
  INITIAL_OCR_ISSUES,
  INITIAL_SOURCE_DOC_IDS,
  INITIAL_TAGS,
  INITIAL_VOICE_EXCHANGE,
} from '../data/mockData';
import { getAgentContext } from '../agent/contextSnapshot';
import { createAgentTools } from '../agent/tools';
import { analyzeUploadedFile, isSupportedUploadFile } from '../agent/documentAnalyzer';
import { printDocumentItem } from '../agent/printDocument';
import type {
  AgentContextSnapshot,
  AgentStatus,
  AgentToolDefinition,
  AppStateData,
  AppTab,
  ArchiveSortBy,
  ArchiveSortOrder,
  CalendarEvent,
  CalendarEventType,
  ChatFlowId,
  ChatMessage,
  DocumentItem,
  FolderItem,
  LiveConnectionState,
  LiveEventKind,
  LiveEventLogEntry,
  NewEventInput,
  OcrIssueItem,
  PendingUploadFile,
  TagItem,
  ToastItem,
  ToastTone,
  ToolExecutionResult,
  ToolLogEntry,
  UploadStep,
  VoiceExchange,
  VoiceMode,
  WakeWordState,
} from '../types/app';

export interface AppStateContextValue extends AppStateData {
  // Navigation & Chrome Tabs
  navigateTo: (
    route: string,
    tabTitle?: string,
    icon?: AppTab['icon'],
    params?: Record<string, unknown>
  ) => void;
  switchTab: (tabId: string) => void;
  closeTab: (tabId?: string) => void;
  openNewTab: (initialRoute?: string) => AppTab;
  reorderTabs: (fromTabId: string, toTabId: string) => void;

  // Library, Folders, Tags, Sorting, Share & Print
  setLibrarySearchQuery: (query: string) => void;
  setActiveFolderId: (folderId: string | null) => void;
  openDocumentModal: (docId: string) => void;
  closeDocumentModal: () => void;
  toggleFavoriteDocument: (docId: string) => void;
  createFolder: (name: string, parentId: string | null, color?: string) => FolderItem;
  renameFolder: (folderId: string, newName: string) => void;
  deleteFolder: (folderId: string) => void;
  moveFolder: (folderId: string, targetParentId: string | null) => boolean;
  moveDocument: (docId: string, targetFolderId: string | null) => void;
  createTag: (name: string, color: string) => TagItem;
  updateTag: (tagId: string, updates: Partial<Pick<TagItem, 'name' | 'color'>>) => void;
  deleteTag: (tagId: string) => void;
  toggleTagOnDocument: (docId: string, tagId: string) => void;
  setArchiveSortBy: (by: ArchiveSortBy) => void;
  toggleArchiveSortOrder: () => void;
  setArchiveSort: (by: ArchiveSortBy, order: ArchiveSortOrder) => void;
  toggleSelectDocument: (docId: string) => void;
  clearSelectedDocuments: () => void;
  toggleTagFilter: (tagId: string) => void;
  clearTagFilters: () => void;
  openShareModal: (docIds: string[]) => void;
  closeShareModal: () => void;
  openTagManager: () => void;
  closeTagManager: () => void;
  triggerPrintDocument: (docId: string) => void;
  getFolderBreadcrumb: (folderId: string | null) => FolderItem[];

  // Chat & Document Analysis Flows
  sendChatMessage: (flowId: ChatFlowId, text: string, attachmentName?: string) => void;
  toggleSourceDocument: (flowId: ChatFlowId, docId: string) => void;
  uploadCorrectedSubentroDocument: () => void;

  // Calendar & Event Modal
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
  goToTodayMonth: () => void;
  goToDateMonth: (isoDate: string) => void;
  selectCalendarDay: (isoDate: string | null) => void;
  openEventModal: (type?: CalendarEventType, prefillDate?: string) => void;
  closeEventModal: () => void;
  setEventModalType: (type: CalendarEventType) => void;
  addCalendarEvent: (input: NewEventInput) => CalendarEvent;
  deleteCalendarEvent: (eventId: string) => void;

  // Upload & OCR Flow
  openFilePickerModal: () => void;
  closeFilePickerModal: () => void;
  selectFileForUpload: (file: PendingUploadFile) => void;
  addUploadedDocument: (
    file: File,
    options?: { openPreview?: boolean }
  ) => Promise<DocumentItem | null>;
  startUploadWithOcr: () => void;
  uploadWithoutOcr: () => void;
  confirmOcrIssue: (issueId: string) => void;
  openOcrManualCorrection: (issueId: string) => void;
  saveOcrManualCorrection: (issueId: string, correctedText: string) => void;
  returnToOcrIssueList: () => void;
  setOcrConfirmedCheckbox: (checked: boolean) => void;
  completeOcrUpload: () => void;
  resetUploadFlow: () => void;

  // Voice Assistant
  setVoiceMode: (mode: VoiceMode) => void;
  askVoiceQuestion: (question: string) => void;
  toggleSpeakVoiceAnswer: () => void;

  // Global Toast Notifications
  showToast: (message: string, tone?: ToastTone) => void;
  dismissToast: (toastId: string) => void;

  // Agentic Layer & Debug Panel
  setAgentStatus: (status: AgentStatus) => void;
  toggleDebugDrawer: () => void;
  setDebugDrawerOpen: (open: boolean) => void;
  clearToolHistory: () => void;
  setLiveConnectionState: (state: LiveConnectionState) => void;
  setLiveError: (error: string | null) => void;
  setWakeWordState: (state: WakeWordState) => void;
  setMicGated: (gated: boolean) => void;
  addLiveEvent: (kind: LiveEventKind, summary: string, detail?: string) => void;
  clearLiveEvents: () => void;
  agentTools: AgentToolDefinition[];
  executeAgentTool: (toolName: string, args?: Record<string, unknown>) => ToolExecutionResult;
  getAgentContextSnapshot: () => AgentContextSnapshot;
}

const AppStateContext = createContext<AppStateContextValue | null>(null);

const ROUTE_META: Record<string, { title: string; icon: AppTab['icon'] }> = {
  '/': { title: 'Home', icon: 'home' },
  '/library': { title: 'Library', icon: 'library' },
  '/calendario': { title: 'Calendario', icon: 'calendar' },
  '/carica': { title: 'Caricare documenti', icon: 'upload' },
  '/chat/capire-contratto': { title: 'Capire il contratto', icon: 'chat' },
  '/chat/trovare-informazione': { title: 'Trovare un’informazione', icon: 'chat' },
  '/chat/verificare-documenti': { title: 'Verificare i documenti', icon: 'chat' },
  '/voce': { title: 'Chat vocale', icon: 'voice' },
};

function generateAssistantReply(
  flowId: ChatFlowId,
  query: string
): Omit<ChatMessage, 'id' | 'timestamp'> {
  const lower = query.toLowerCase();

  if (
    lower.includes('polizza') ||
    lower.includes('assicuraz') ||
    lower.includes('danni') ||
    lower.includes('sinistr')
  ) {
    return {
      role: 'assistant',
      content:
        'Nella **Polizza assicurativa di Via Verdi** sono coperti **incendi, danni da acqua e furto**. In caso di sinistro, la denuncia va presentata entro **3 giorni dall’evento** (Art. 7 – Denuncia del sinistro).',
      highlightDocId: 'doc-polizza-verdi',
      highlightTitle: 'Art. 7 – Denuncia del sinistro e garanzie',
      highlightExcerpt:
        'La copertura assicurativa comprende incendi, danni da acqua condotta e furto con scasso. Denuncia scritta entro 3 giorni dall’evento.',
    };
  }

  if (lower.includes('spese') || lower.includes('condomin') || lower.includes('manutenz')) {
    return {
      role: 'assistant',
      content:
        'Secondo gli **articoli 8 e 11** del contratto di affitto, le **spese condominiali ordinarie** ammontano a **120 € mensili** (salvo conguaglio) e sono a carico del conduttore insieme alle utenze e alla manutenzione ordinaria. Le spese straordinarie restano a carico del locatore.',
      highlightDocId: 'doc-contratto-matteo',
      highlightTitle: 'Art. 8 e 11 – Ripartizione delle spese',
      highlightExcerpt:
        'Spese condominiali ordinarie a carico della conduttrice: 120 € mensili salvo conguaglio annuale. Manutenzione straordinaria a carico del locatore.',
    };
  }

  if (
    lower.includes('scad') ||
    lower.includes('preavvis') ||
    lower.includes('rinnov') ||
    lower.includes('durat')
  ) {
    return {
      role: 'assistant',
      content:
        'Il contratto di Via Verdi ha una durata di **4 anni** con prossima scadenza il **31 dicembre 2027** e rinnovo automatico di altri 4 anni. Per disdetta o recesso anticipato è richiesto un **preavviso scritto di almeno 6 mesi** (Art. 3).',
      highlightDocId: 'doc-contratto-matteo',
      highlightTitle: 'Art. 3 – Durata, scadenza e rinnovo',
      highlightExcerpt:
        'Durata 4+4 anni, prossima scadenza 31 dicembre 2027, preavviso scritto di almeno 6 mesi.',
    };
  }

  if (
    lower.includes('subentr') ||
    lower.includes('luca') ||
    lower.includes('matteo') ||
    lower.includes('verific')
  ) {
    return {
      role: 'assistant',
      content:
        'Ho riesaminato i fascicoli del subentro: **Matteo Rossi** ha tutta la documentazione conforme, mentre per **Luca Bianchi** è necessario sostituire il documento d’identità scaduto (10/10/2026) e far firmare la delega.',
      highlightDocId: 'doc-allegati-luca',
      highlightTitle: 'Anomalie rilevate – Allegati Luca Bianchi',
      highlightExcerpt:
        'Documento identificativo scaduto il 10/10/2026 e campo firma delegante mancante.',
    };
  }

  if (flowId === 'verificare-documenti') {
    return {
      role: 'assistant',
      content:
        'Ho controllato i documenti selezionati nella barra laterale **Source**. Tutti i dati anagrafici principali coincidono; se vuoi, puoi caricare i documenti aggiornati per ripetere il controllo automatico.',
    };
  }

  return {
    role: 'assistant',
    content:
      'Ho consultato i documenti presenti nella tua libreria. Posso approfondire clausole specifiche del contratto di **Via Verdi**, verificare la **polizza assicurativa** o ricontrollare gli allegati della **pratica di subentro**.',
  };
}

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();

  // Tabs (Google Chrome model)
  const [tabs, setTabs] = useState<AppTab[]>([
    { id: 'tab-home', title: 'Home', route: '/', icon: 'home' },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('tab-home');

  // Documents, Folders, Tags & Archive Controls
  const [documents, setDocuments] = useState<DocumentItem[]>(INITIAL_DOCUMENTS);
  const [folders, setFolders] = useState<FolderItem[]>(INITIAL_FOLDERS);
  const [tags, setTags] = useState<TagItem[]>(INITIAL_TAGS);
  const [librarySearchQuery, setLibrarySearchQuery] = useState<string>('');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [activeTagFilterIds, setActiveTagFilterIds] = useState<string[]>([]);
  const [archiveSortBy, setArchiveSortByState] = useState<ArchiveSortBy>('archivedAt');
  const [archiveSortOrder, setArchiveSortOrderState] = useState<ArchiveSortOrder>('desc');
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<string[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null);
  const [shareDocumentIds, setShareDocumentIds] = useState<string[] | null>(null);
  const [isTagManagerOpen, setIsTagManagerOpen] = useState<boolean>(false);

  // Chat
  const [chatThreads, setChatThreads] = useState<Record<ChatFlowId, ChatMessage[]>>(
    INITIAL_CHAT_THREADS
  );
  const [sourceDocIds, setSourceDocIds] = useState<Record<ChatFlowId, string[]>>(
    INITIAL_SOURCE_DOC_IDS
  );
  const [isChatProcessing, setIsChatProcessing] = useState<boolean>(false);

  // Calendar (Novembre 2026 default)
  const [calendarYear, setCalendarYear] = useState<number>(2026);
  const [calendarMonth, setCalendarMonth] = useState<number>(10);
  const [events, setEvents] = useState<CalendarEvent[]>(INITIAL_CALENDAR_EVENTS);
  const [isEventModalOpen, setIsEventModalOpen] = useState<boolean>(false);
  const [eventModalType, setEventModalType] = useState<CalendarEventType>('appuntamento');
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<string | null>('2026-11-14');

  // Upload & OCR
  const [uploadStep, setUploadStep] = useState<UploadStep>('select');
  const [pendingUploadFile, setPendingUploadFile] = useState<PendingUploadFile | null>(null);
  const [uploadUsedOcr, setUploadUsedOcr] = useState<boolean>(false);
  const [ocrIssues, setOcrIssues] = useState<OcrIssueItem[]>(INITIAL_OCR_ISSUES);
  const [activeOcrIssueId, setActiveOcrIssueId] = useState<string | null>(null);
  const [ocrConfirmedCheckbox, setOcrConfirmedCheckbox] = useState<boolean>(false);
  const [isFilePickerOpen, setIsFilePickerOpen] = useState<boolean>(false);

  // Voice
  const [voiceMode, setVoiceMode] = useState<VoiceMode>('listening');
  const [voiceExchange, setVoiceExchange] = useState<VoiceExchange>(INITIAL_VOICE_EXCHANGE);

  // Agentic Status & Debug Drawer
  const [agentStatus, setAgentStatus] = useState<AgentStatus>('idle');
  const [toolHistory, setToolHistory] = useState<ToolLogEntry[]>([]);
  const [isDebugDrawerOpen, setIsDebugDrawerOpen] = useState<boolean>(false);
  const [liveConnectionState, setLiveConnectionState] =
    useState<LiveConnectionState>('disconnected');
  const [liveError, setLiveError] = useState<string | null>(null);
  const [liveEvents, setLiveEvents] = useState<LiveEventLogEntry[]>([]);
  const [wakeWordState, setWakeWordState] = useState<WakeWordState>('off');
  const [isMicGated, setMicGated] = useState<boolean>(false);
  const [toasts, setToasts] = useState<ToastItem[]>([]);
  const [isAnalyzingUpload, setIsAnalyzingUpload] = useState<boolean>(false);
  const [lastUploadedDocumentId, setLastUploadedDocumentId] = useState<string | null>(null);

  const dismissToast = useCallback((toastId: string) => {
    setToasts((prev) => prev.filter((t) => t.id !== toastId));
  }, []);

  const showToast = useCallback((message: string, tone: ToastTone = 'success') => {
    const id = `toast-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev.slice(-2), { id, message, tone }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 3000);
  }, []);

  // --- Navigation & Chrome Tab Actions ---
  const navigateTo = useCallback(
    (
      route: string,
      customTitle?: string,
      customIcon?: AppTab['icon'],
      params?: Record<string, unknown>
    ) => {
      const meta = ROUTE_META[route] ?? { title: 'Scheda', icon: 'home' as const };
      const title = customTitle ?? meta.title;
      const icon = customIcon ?? meta.icon;

      setTabs((prev) => {
        if (prev.length === 0) {
          const fresh: AppTab = {
            id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
            title,
            route,
            icon,
            ...(params ? { params } : {}),
          };
          setActiveTabId(fresh.id);
          return [fresh];
        }
        return prev.map((t) =>
          t.id === activeTabId
            ? { ...t, title, route, icon, ...(params ? { params } : { params: undefined }) }
            : t
        );
      });
      navigate(route);
    },
    [activeTabId, navigate]
  );

  const switchTab = useCallback(
    (tabId: string) => {
      const target = tabs.find((t) => t.id === tabId);
      if (!target) return;
      setActiveTabId(target.id);
      navigate(target.route);
    },
    [navigate, tabs]
  );

  const openNewTab = useCallback(
    (initialRoute = '/'): AppTab => {
      const meta = ROUTE_META[initialRoute] ?? { title: 'Home', icon: 'home' as const };
      const newTab: AppTab = {
        id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: meta.title,
        route: initialRoute,
        icon: meta.icon,
      };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      navigate(initialRoute);
      return newTab;
    },
    [navigate]
  );

  const closeTab = useCallback(
    (targetTabId?: string) => {
      const idToClose = targetTabId ?? activeTabId;
      setTabs((prev) => {
        const idx = prev.findIndex((t) => t.id === idToClose);
        if (idx === -1) return prev;

        // If closing the last remaining tab, always open a fresh clean Home tab
        if (prev.length <= 1) {
          const freshHome: AppTab = {
            id: `tab-home-${Date.now()}`,
            title: 'Home',
            route: '/',
            icon: 'home',
          };
          setActiveTabId(freshHome.id);
          navigate('/');
          return [freshHome];
        }

        const nextTabs = prev.filter((t) => t.id !== idToClose);
        if (activeTabId === idToClose) {
          // Chrome rule: activate right-adjacent tab if it exists, otherwise left-adjacent
          const nextActive = nextTabs[idx] ?? nextTabs[idx - 1] ?? nextTabs[0];
          setActiveTabId(nextActive.id);
          navigate(nextActive.route);
        }
        return nextTabs;
      });
    },
    [activeTabId, navigate]
  );

  const reorderTabs = useCallback((fromTabId: string, toTabId: string) => {
    if (fromTabId === toTabId) return;
    setTabs((prev) => {
      const fromIndex = prev.findIndex((t) => t.id === fromTabId);
      const toIndex = prev.findIndex((t) => t.id === toTabId);
      if (fromIndex === -1 || toIndex === -1) return prev;
      const updated = [...prev];
      const [moved] = updated.splice(fromIndex, 1);
      updated.splice(toIndex, 0, moved);
      return updated;
    });
  }, []);

  // --- Library Actions ---
  const setActiveFolderIdWithFeedback = useCallback(
    (folderId: string | null) => {
      setActiveFolderId(folderId);
      if (folderId) {
        const folder = folders.find((f) => f.id === folderId);
        showToast(`Filtro applicato: ${folder?.name ?? folderId}`, 'info');
      } else {
        showToast('Filtro cartella rimosso', 'info');
      }
    },
    [folders, showToast]
  );

  const openDocumentModal = useCallback((docId: string) => setSelectedDocumentId(docId), []);
  const closeDocumentModal = useCallback(() => setSelectedDocumentId(null), []);
  const toggleFavoriteDocument = useCallback(
    (docId: string) => {
      const target = documents.find((d) => d.id === docId);
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, isFavorite: !d.isFavorite } : d))
      );
      if (target) {
        showToast(
          target.isFavorite
            ? `Rimosso dai preferiti: ${target.name}`
            : `Aggiunto ai preferiti: ${target.name}`,
          'success'
        );
      }
    },
    [documents, showToast]
  );

  // --- Folder CRUD & Hierarchy ---
  const createFolder = useCallback(
    (name: string, parentId: string | null, color = '#0f6b52'): FolderItem => {
      const todayIso = new Date().toISOString().slice(0, 10);
      const created: FolderItem = {
        id: `folder-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: name.trim() || 'Nuova cartella',
        parentId,
        color,
        createdAt: todayIso,
      };
      setFolders((prev) => [...prev, created]);
      showToast(`Cartella creata: ${created.name}`, 'success');
      return created;
    },
    [showToast]
  );

  const renameFolder = useCallback(
    (folderId: string, newName: string) => {
      const cleaned = newName.trim();
      if (!cleaned) return;
      setFolders((prev) =>
        prev.map((f) => (f.id === folderId ? { ...f, name: cleaned } : f))
      );
      showToast(`Cartella rinominata in "${cleaned}"`, 'success');
    },
    [showToast]
  );

  const deleteFolder = useCallback(
    (folderId: string) => {
      const target = folders.find((f) => f.id === folderId);
      if (!target) return;
      const fallbackParent = target.parentId ?? null;
      setFolders((prev) =>
        prev
          .filter((f) => f.id !== folderId)
          .map((f) => (f.parentId === folderId ? { ...f, parentId: fallbackParent } : f))
      );
      setDocuments((prev) =>
        prev.map((d) => (d.folderId === folderId ? { ...d, folderId: fallbackParent } : d))
      );
      setActiveFolderId((curr) => (curr === folderId ? fallbackParent : curr));
      showToast(`Cartella "${target.name}" eliminata`, 'info');
    },
    [folders, showToast]
  );

  const moveFolder = useCallback(
    (folderId: string, targetParentId: string | null): boolean => {
      if (folderId === targetParentId) {
        showToast('Non puoi spostare una cartella dentro sé stessa', 'warning');
        return false;
      }
      let cursor = targetParentId;
      while (cursor) {
        if (cursor === folderId) {
          showToast('Non puoi spostare una cartella dentro una sua sottocartella', 'warning');
          return false;
        }
        const parent = folders.find((f) => f.id === cursor);
        cursor = parent?.parentId ?? null;
      }
      const moving = folders.find((f) => f.id === folderId);
      const dest = targetParentId ? folders.find((f) => f.id === targetParentId) : null;
      setFolders((prev) =>
        prev.map((f) => (f.id === folderId ? { ...f, parentId: targetParentId } : f))
      );
      if (moving) {
        showToast(
          `Cartella "${moving.name}" spostata in ${dest ? dest.name : 'Archivio'}`,
          'success'
        );
      }
      return true;
    },
    [folders, showToast]
  );

  const moveDocument = useCallback(
    (docId: string, targetFolderId: string | null) => {
      const doc = documents.find((d) => d.id === docId);
      const dest = targetFolderId ? folders.find((f) => f.id === targetFolderId) : null;
      setDocuments((prev) =>
        prev.map((d) => (d.id === docId ? { ...d, folderId: targetFolderId } : d))
      );
      if (doc) {
        showToast(
          `"${doc.name}" spostato in ${dest ? dest.name : 'Archivio'}`,
          'success'
        );
      }
    },
    [documents, folders, showToast]
  );

  // --- Tag CRUD & Assignment ---
  const createTag = useCallback(
    (name: string, color: string): TagItem => {
      const created: TagItem = {
        id: `tag-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: name.trim() || 'Nuovo tag',
        color,
      };
      setTags((prev) => [...prev, created]);
      showToast(`Tag creato: ${created.name}`, 'success');
      return created;
    },
    [showToast]
  );

  const updateTag = useCallback(
    (tagId: string, updates: Partial<Pick<TagItem, 'name' | 'color'>>) => {
      setTags((prev) => prev.map((t) => (t.id === tagId ? { ...t, ...updates } : t)));
      showToast('Tag aggiornato', 'success');
    },
    [showToast]
  );

  const deleteTag = useCallback(
    (tagId: string) => {
      const target = tags.find((t) => t.id === tagId);
      setTags((prev) => prev.filter((t) => t.id !== tagId));
      setDocuments((prev) =>
        prev.map((d) => ({ ...d, tagIds: d.tagIds.filter((id) => id !== tagId) }))
      );
      setActiveTagFilterIds((prev) => prev.filter((id) => id !== tagId));
      if (target) {
        showToast(`Tag "${target.name}" eliminato`, 'info');
      }
    },
    [showToast, tags]
  );

  const toggleTagOnDocument = useCallback(
    (docId: string, tagId: string) => {
      const doc = documents.find((d) => d.id === docId);
      const tag = tags.find((t) => t.id === tagId);
      if (!doc || !tag) return;
      const hasTag = doc.tagIds.includes(tagId);
      setDocuments((prev) =>
        prev.map((d) =>
          d.id === docId
            ? {
                ...d,
                tagIds: hasTag ? d.tagIds.filter((id) => id !== tagId) : [...d.tagIds, tagId],
              }
            : d
        )
      );
      showToast(
        hasTag ? `Tag "${tag.name}" rimosso` : `Tag "${tag.name}" assegnato`,
        'success'
      );
    },
    [documents, showToast, tags]
  );

  // --- Archive Sorting, Multi-Select, Tag Filters, Share & Print ---
  const setArchiveSortBy = useCallback(
    (by: ArchiveSortBy) => {
      setArchiveSortByState(by);
      const labels: Record<ArchiveSortBy, string> = {
        archivedAt: 'Data di archiviazione',
        expirationDate: 'Data di scadenza',
        name: 'Nome',
      };
      showToast(`Ordinamento: ${labels[by]}`, 'info');
    },
    [showToast]
  );

  const toggleArchiveSortOrder = useCallback(() => {
    setArchiveSortOrderState((prev) => {
      const next = prev === 'asc' ? 'desc' : 'asc';
      showToast(`Ordine: ${next === 'asc' ? 'Crescente' : 'Decrescente'}`, 'info');
      return next;
    });
  }, [showToast]);

  const setArchiveSort = useCallback(
    (by: ArchiveSortBy, order: ArchiveSortOrder) => {
      setArchiveSortByState(by);
      setArchiveSortOrderState(order);
      showToast(
        `Ordinamento aggiornato (${by}, ${order === 'asc' ? 'crescente' : 'decrescente'})`,
        'info'
      );
    },
    [showToast]
  );

  const toggleSelectDocument = useCallback((docId: string) => {
    setSelectedDocumentIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  }, []);

  const clearSelectedDocuments = useCallback(() => setSelectedDocumentIds([]), []);

  const toggleTagFilter = useCallback((tagId: string) => {
    setActiveTagFilterIds((prev) =>
      prev.includes(tagId) ? prev.filter((id) => id !== tagId) : [...prev, tagId]
    );
  }, []);

  const clearTagFilters = useCallback(() => setActiveTagFilterIds([]), []);

  const openShareModal = useCallback((docIds: string[]) => {
    if (docIds.length > 0) setShareDocumentIds(docIds);
  }, []);

  const closeShareModal = useCallback(() => setShareDocumentIds(null), []);
  const openTagManager = useCallback(() => setIsTagManagerOpen(true), []);
  const closeTagManager = useCallback(() => setIsTagManagerOpen(false), []);

  const triggerPrintDocument = useCallback(
    (docId: string) => {
      const doc = documents.find((d) => d.id === docId);
      if (!doc) return;
      const folder = doc.folderId ? folders.find((f) => f.id === doc.folderId) : null;
      const docTags = tags.filter((t) => doc.tagIds.includes(t.id));
      printDocumentItem(doc, folder?.name ?? 'Archivio', docTags);
      showToast(`Stampa avviata per "${doc.name}"`, 'info');
    },
    [documents, folders, showToast, tags]
  );

  const getFolderBreadcrumb = useCallback(
    (folderId: string | null): FolderItem[] => {
      const chain: FolderItem[] = [];
      let cursor = folderId;
      const visited = new Set<string>();
      while (cursor && !visited.has(cursor)) {
        visited.add(cursor);
        const found = folders.find((f) => f.id === cursor);
        if (!found) break;
        chain.unshift(found);
        cursor = found.parentId;
      }
      return chain;
    },
    [folders]
  );

  // --- Chat Actions ---
  const sendChatMessage = useCallback(
    (flowId: ChatFlowId, text: string, attachmentName?: string) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      const now = new Date().toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const userMsg: ChatMessage = {
        id: `msg-u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        attachment: attachmentName ? { name: attachmentName, size: '2MB' } : undefined,
        timestamp: now,
      };

      setChatThreads((prev) => ({
        ...prev,
        [flowId]: [...prev[flowId], userMsg],
      }));
      setIsChatProcessing(true);

      setTimeout(() => {
        const reply = generateAssistantReply(flowId, trimmed);
        const aiMsg: ChatMessage = {
          id: `msg-a-${Date.now()}`,
          ...reply,
          timestamp: new Date().toLocaleTimeString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
          }),
        };
        setChatThreads((prev) => ({
          ...prev,
          [flowId]: [...prev[flowId], aiMsg],
        }));
        setIsChatProcessing(false);
      }, 650);
    },
    []
  );

  const toggleSourceDocument = useCallback(
    (flowId: ChatFlowId, docId: string) => {
      const target = documents.find((d) => d.id === docId);
      const currentlyActive = sourceDocIds[flowId].includes(docId);
      setSourceDocIds((prev) => {
        const current = prev[flowId];
        const exists = current.includes(docId);
        return {
          ...prev,
          [flowId]: exists ? current.filter((id) => id !== docId) : [...current, docId],
        };
      });
      if (target) {
        showToast(
          currentlyActive
            ? `Sorgente disattivata: ${target.name}`
            : `Sorgente attivata: ${target.name}`,
          'info'
        );
      }
    },
    [documents, showToast, sourceDocIds]
  );

  const uploadCorrectedSubentroDocument = useCallback(() => {
    const correctedDocId = 'doc-allegati-luca-corretti';
    setDocuments((prev) => {
      if (prev.some((d) => d.id === correctedDocId)) return prev;
      return [
        {
          id: correctedDocId,
          name: 'Allegati_Luca_Bianchi_CORRETTI.pdf',
          format: 'PDF',
          size: '2 MB',
          folderId: 'folder-subentri',
          property: 'Casa in via Verdi',
          updatedAt: '14 Nov 2026',
          archivedAt: '2026-11-14',
          expirationDate: '2036-11-12',
          expiryDate: '2036-11-12',
          tagIds: ['tag-subentro'],
          isRecent: true,
          isFavorite: false,
          ocrApplied: true,
          excerptTitle: 'Allegati aggiornati – Luca Bianchi',
          excerptBody:
            'Documento identificativo aggiornato con scadenza 12/11/2036. Delega firmata dal delegante verificata e conforme.',
          status: 'resolved',
          tags: ['allegati', 'luca bianchi', 'corretti', 'subentro'],
        },
        ...prev,
      ];
    });

    setSourceDocIds((prev) => ({
      ...prev,
      'verificare-documenti': prev['verificare-documenti'].includes(correctedDocId)
        ? prev['verificare-documenti']
        : [...prev['verificare-documenti'], correctedDocId],
    }));

    const now = new Date().toLocaleTimeString('it-IT', {
      hour: '2-digit',
      minute: '2-digit',
    });

    const userMsg: ChatMessage = {
      id: `msg-u-corr-${Date.now()}`,
      role: 'user',
      attachment: { name: 'Allegati_Luca_Bianchi_CORRETTI.pdf', size: '2MB' },
      content:
        'Ho ricevuto i documenti corretti da Luca e li ho caricati. Puoi verificare nuovamente la pratica e controllare se ci sono ancora incongruenze?',
      timestamp: now,
    };

    const aiMsg: ChatMessage = {
      id: `msg-a-corr-${Date.now() + 1}`,
      role: 'assistant',
      content:
        'Ho completato la nuova verifica dei documenti.\n\n**Le 2 incongruenze precedenti risultano risolte:**\n- Il documento identificativo di Luca è stato aggiornato e riporta una scadenza al 12/11/2036.\n- La delega contiene ora la firma richiesta.\n\nHo inoltre verificato la corrispondenza dei dati anagrafici e degli identificativi tra i documenti e **non risultano ulteriori incongruenze.**',
      timestamp: now,
    };

    setChatThreads((prev) => ({
      ...prev,
      'verificare-documenti': [...prev['verificare-documenti'], userMsg, aiMsg],
    }));
  }, []);

  // --- Calendar Actions ---
  const goToPreviousMonth = useCallback(() => {
    setCalendarMonth((m) => {
      if (m === 0) {
        setCalendarYear((y) => y - 1);
        return 11;
      }
      return m - 1;
    });
  }, []);

  const goToNextMonth = useCallback(() => {
    setCalendarMonth((m) => {
      if (m === 11) {
        setCalendarYear((y) => y + 1);
        return 0;
      }
      return m + 1;
    });
  }, []);

  const goToTodayMonth = useCallback(() => {
    setCalendarYear(2026);
    setCalendarMonth(10);
    setSelectedCalendarDay('2026-11-14');
    showToast('Calendario centrato su Novembre 2026', 'info');
  }, [showToast]);

  const goToDateMonth = useCallback((isoDate: string) => {
    const parts = isoDate.split('-');
    if (parts.length === 3) {
      const y = parseInt(parts[0], 10);
      const m = parseInt(parts[1], 10) - 1;
      if (!Number.isNaN(y) && !Number.isNaN(m)) {
        setCalendarYear(y);
        setCalendarMonth(m);
      }
    }
    setSelectedCalendarDay(isoDate);
  }, []);

  const selectCalendarDay = useCallback((isoDate: string | null) => {
    setSelectedCalendarDay(isoDate);
  }, []);

  const openEventModal = useCallback(
    (type: CalendarEventType = 'appuntamento', prefillDate?: string) => {
      setEventModalType(type);
      if (prefillDate) setSelectedCalendarDay(prefillDate);
      setIsEventModalOpen(true);
    },
    []
  );

  const closeEventModal = useCallback(() => setIsEventModalOpen(false), []);

  const addCalendarEvent = useCallback((input: NewEventInput): CalendarEvent => {
    const subtitle =
      input.subtitle ||
      (input.type === 'appuntamento'
        ? [input.location, input.time].filter(Boolean).join(' · ') || 'Appuntamento'
        : input.linkedPractice || 'Scadenza');

    const created: CalendarEvent = {
      id: `ev-${Date.now()}`,
      title: input.title,
      shortTitle: input.title.length > 22 ? `${input.title.slice(0, 20)}…` : input.title,
      subtitle,
      date: input.date,
      time: input.time,
      location: input.location,
      linkedPractice: input.linkedPractice,
      reminder: input.reminder || '1 giorno prima',
      type: input.type,
    };

    setEvents((prev) => [...prev, created].sort((a, b) => a.date.localeCompare(b.date)));
    setIsEventModalOpen(false);
    showToast(`Evento salvato: ${created.title}`, 'success');
    return created;
  }, [showToast]);

  const deleteCalendarEvent = useCallback(
    (eventId: string) => {
      const target = events.find((e) => e.id === eventId);
      setEvents((prev) => prev.filter((e) => e.id !== eventId));
      if (target) {
        showToast(`Evento eliminato: ${target.title}`, 'info');
      }
    },
    [events, showToast]
  );

  // --- Upload & OCR Actions ---
  const openFilePickerModal = useCallback(() => setIsFilePickerOpen(true), []);
  const closeFilePickerModal = useCallback(() => setIsFilePickerOpen(false), []);

  const selectFileForUpload = useCallback((file: PendingUploadFile) => {
    setPendingUploadFile(file);
    setIsFilePickerOpen(false);
    setUploadStep('ocr-choice');
  }, []);

  const addUploadedDocument = useCallback(
    async (
      file: File,
      options?: { openPreview?: boolean }
    ): Promise<DocumentItem | null> => {
      if (!isSupportedUploadFile(file)) {
        showToast(
          `Formato non supportato (${file.name}). Usa PDF, immagini o TXT.`,
          'warning'
        );
        return null;
      }

      setIsAnalyzingUpload(true);
      showToast(`Analisi documento in corso: ${file.name}...`, 'info');

      const fileUrl = URL.createObjectURL(file);
      const analyzed = await analyzeUploadedFile(file);
      const todayFormatted = new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date());

      const newDoc: DocumentItem = {
        id: `doc-local-${Date.now()}`,
        name: file.name,
        format: analyzed.format,
        size: analyzed.sizeLabel,
        folderId: activeFolderId,
        property: analyzed.category,
        updatedAt: todayFormatted,
        archivedAt: new Date().toISOString().slice(0, 10),
        expirationDate: analyzed.expiryDate,
        tagIds: [],
        isRecent: true,
        isFavorite: false,
        ocrApplied: true,
        excerptTitle: analyzed.cleanTitle,
        excerptBody: analyzed.extractedText || analyzed.summary,
        highlightedClause: analyzed.expiryDate
          ? `Scadenza rilevata: ${analyzed.expiryDate}`
          : undefined,
        status: 'ok',
        tags: [
          'caricato',
          analyzed.format.toLowerCase(),
          analyzed.category.toLowerCase().split(' ')[0] || 'documento',
        ],
        fileUrl,
        mimeType: file.type || undefined,
        category: analyzed.category,
        expiryDate: analyzed.expiryDate,
        summary: analyzed.summary,
        extractedText: analyzed.extractedText,
        isUserUploaded: true,
      };

      setDocuments((prev) => [newDoc, ...prev]);
      setLastUploadedDocumentId(newDoc.id);
      setIsAnalyzingUpload(false);
      setIsFilePickerOpen(false);
      showToast(`Documento caricato: ${analyzed.cleanTitle}`, 'success');

      if (options?.openPreview) {
        setSelectedDocumentId(newDoc.id);
      }

      return newDoc;
    },
    [showToast]
  );

  const addUploadedDocToLibrary = useCallback(
    (file: PendingUploadFile, ocrApplied: boolean) => {
      const newDoc: DocumentItem = {
        id: `doc-upload-${Date.now()}`,
        name: file.name,
        format: file.format,
        size: file.size,
        folderId: activeFolderId ?? 'folder-verdi',
        property: 'Casa in via Verdi',
        updatedAt: '14 Nov 2026',
        archivedAt: new Date().toISOString().slice(0, 10),
        expirationDate: null,
        tagIds: [],
        isRecent: true,
        isFavorite: false,
        ocrApplied,
        excerptTitle: ocrApplied
          ? 'Testo estratto e verificato con OCR'
          : 'Documento originale caricato',
        excerptBody: ocrApplied
          ? 'Documento scansionato con OCR e verificato manualmente. Tutte le clausole sono ora ricercabili tramite assistente.'
          : 'File originale conservato nella libreria senza scansione OCR.',
        status: 'ok',
        tags: ['caricato', file.format.toLowerCase()],
      };
      setDocuments((prev) => [newDoc, ...prev]);
    },
    []
  );

  const startUploadWithOcr = useCallback(() => {
    setUploadUsedOcr(true);
    setOcrIssues(INITIAL_OCR_ISSUES);
    setOcrConfirmedCheckbox(false);
    setUploadStep('processing');
    setTimeout(() => setUploadStep('ocr-review'), 900);
  }, []);

  const uploadWithoutOcr = useCallback(() => {
    setUploadUsedOcr(false);
    setUploadStep('processing');
    setTimeout(() => {
      if (pendingUploadFile) addUploadedDocToLibrary(pendingUploadFile, false);
      setUploadStep('completed');
    }, 700);
  }, [pendingUploadFile, addUploadedDocToLibrary]);

  const confirmOcrIssue = useCallback(
    (issueId: string) => {
      setOcrIssues((prev) =>
        prev.map((item) =>
          item.id === issueId
            ? { ...item, correctedValue: item.proposal ?? item.correctedValue, status: 'confirmed' }
            : item
        )
      );
      showToast('Parola OCR confermata', 'success');
    },
    [showToast]
  );

  const openOcrManualCorrection = useCallback((issueId: string) => {
    setActiveOcrIssueId(issueId);
    setUploadStep('ocr-manual');
  }, []);

  const saveOcrManualCorrection = useCallback(
    (issueId: string, correctedText: string) => {
      const cleaned = correctedText.trim();
      setOcrIssues((prev) =>
        prev.map((item) =>
          item.id === issueId
            ? {
                ...item,
                correctedValue: cleaned || item.detectedText,
                status: 'corrected',
              }
            : item
        )
      );
      setActiveOcrIssueId(null);
      setUploadStep('ocr-review');
      showToast(`Correzione salvata: "${cleaned}"`, 'success');
    },
    [showToast]
  );

  const returnToOcrIssueList = useCallback(() => {
    setActiveOcrIssueId(null);
    setUploadStep('ocr-review');
  }, []);

  const completeOcrUpload = useCallback(() => {
    if (pendingUploadFile) addUploadedDocToLibrary(pendingUploadFile, true);
    setUploadStep('completed');
    showToast('Documento OCR salvato in libreria', 'success');
  }, [pendingUploadFile, addUploadedDocToLibrary, showToast]);

  const resetUploadFlow = useCallback(() => {
    setPendingUploadFile(null);
    setUploadUsedOcr(false);
    setOcrIssues(INITIAL_OCR_ISSUES);
    setActiveOcrIssueId(null);
    setOcrConfirmedCheckbox(false);
    setUploadStep('select');
  }, []);

  // --- Voice Actions ---
  const askVoiceQuestion = useCallback((question: string) => {
    const trimmed = question.trim();
    if (!trimmed) {
      setVoiceExchange(INITIAL_VOICE_EXCHANGE);
      setVoiceMode('responding');
      return;
    }
    const lower = trimmed.toLowerCase();
    if (lower.includes('contratto') || lower.includes('affitto') || lower.includes('scad')) {
      setVoiceExchange({
        question: trimmed,
        answer:
          'Il contratto della casa in via Verdi scade il 31 dicembre 2027 e prevede un preavviso di almeno 6 mesi per disdetta o rinnovo.',
        summary: [
          { id: 'vs-c1', label: 'Prossima scadenza: 31 dicembre 2027', docId: 'doc-contratto-matteo' },
          { id: 'vs-c2', label: 'Preavviso richiesto: almeno 6 mesi', docId: 'doc-contratto-matteo' },
          {
            id: 'vs-c3',
            label: 'Fonte: contratto, art. 3 – Durata e rinnovo',
            docId: 'doc-contratto-matteo',
          },
        ],
      });
    } else if (lower.includes('subentr') || lower.includes('luca')) {
      setVoiceExchange({
        question: trimmed,
        answer:
          'Per il subentro di Luca Bianchi risultano 2 problemi: il documento d’identità è scaduto il 10/10/2026 e manca la firma sulla delega.',
        summary: [
          { id: 'vs-s1', label: 'Matteo Rossi: nessuna incongruenza', docId: 'doc-subentro-matteo' },
          {
            id: 'vs-s2',
            label: 'Luca Bianchi: documento scaduto (10/10/2026)',
            docId: 'doc-allegati-luca',
          },
          { id: 'vs-s3', label: 'Luca Bianchi: delega senza firma', docId: 'doc-allegati-luca' },
        ],
      });
    } else {
      setVoiceExchange({ ...INITIAL_VOICE_EXCHANGE, question: trimmed });
    }
    setVoiceMode('responding');
  }, []);

  const toggleSpeakVoiceAnswer = useCallback(() => {
    setVoiceMode((prev) => (prev === 'speaking' ? 'responding' : 'speaking'));
  }, []);

  // --- Debug Drawer & Agentic Layer ---
  const toggleDebugDrawer = useCallback(() => setIsDebugDrawerOpen((v) => !v), []);
  const clearToolHistory = useCallback(() => setToolHistory([]), []);
  const clearLiveEvents = useCallback(() => setLiveEvents([]), []);

  const addLiveEvent = useCallback((kind: LiveEventKind, summary: string, detail?: string) => {
    const timestamp = new Date().toLocaleTimeString('it-IT', {
      hour: '2-digit',
      minute: '2-digit',
      second: '2-digit',
    });
    setLiveEvents((prev) => [
      {
        id: `live-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        timestamp,
        kind,
        summary,
        detail,
      },
      ...prev.slice(0, 79),
    ]);
  }, []);

  const stateData: AppStateData = useMemo(
    () => ({
      currentRoute: location.pathname,
      tabs,
      activeTabId,
      documents,
      folders,
      tags,
      librarySearchQuery,
      activeFolderId,
      activeTagFilterIds,
      archiveSortBy,
      archiveSortOrder,
      selectedDocumentIds,
      selectedDocumentId,
      shareDocumentIds,
      isTagManagerOpen,
      chatThreads,
      sourceDocIds,
      isChatProcessing,
      calendarYear,
      calendarMonth,
      events,
      isEventModalOpen,
      eventModalType,
      selectedCalendarDay,
      uploadStep,
      pendingUploadFile,
      uploadUsedOcr,
      ocrIssues,
      activeOcrIssueId,
      ocrConfirmedCheckbox,
      isFilePickerOpen,
      voiceMode,
      voiceExchange,
      agentStatus,
      toolHistory,
      isDebugDrawerOpen,
      liveConnectionState,
      liveError,
      liveEvents,
      wakeWordState,
      isMicGated,
      toasts,
      isAnalyzingUpload,
      lastUploadedDocumentId,
    }),
    [
      location.pathname,
      tabs,
      activeTabId,
      documents,
      folders,
      tags,
      librarySearchQuery,
      activeFolderId,
      activeTagFilterIds,
      archiveSortBy,
      archiveSortOrder,
      selectedDocumentIds,
      selectedDocumentId,
      shareDocumentIds,
      isTagManagerOpen,
      chatThreads,
      sourceDocIds,
      isChatProcessing,
      calendarYear,
      calendarMonth,
      events,
      isEventModalOpen,
      eventModalType,
      selectedCalendarDay,
      uploadStep,
      pendingUploadFile,
      uploadUsedOcr,
      ocrIssues,
      activeOcrIssueId,
      ocrConfirmedCheckbox,
      isFilePickerOpen,
      voiceMode,
      voiceExchange,
      agentStatus,
      toolHistory,
      isDebugDrawerOpen,
      liveConnectionState,
      liveError,
      liveEvents,
      wakeWordState,
      isMicGated,
      toasts,
      isAnalyzingUpload,
      lastUploadedDocumentId,
    ]
  );

  // Ref keeps latest state readable synchronously inside tool execute() calls
  const stateRef = useRef<AppStateData>(stateData);
  stateRef.current = stateData;

  const agentTools = useMemo(
    () =>
      createAgentTools(() => stateRef.current, {
        navigateTo,
        switchTab,
        openNewTab,
        closeTab,
        setLibrarySearchQuery,
        setActiveFolderId,
        openDocumentModal,
        closeDocumentModal,
        toggleFavoriteDocument,
        createFolder,
        moveFolder,
        moveDocument,
        createTag,
        toggleTagOnDocument,
        setArchiveSort,
        openShareModal,
        triggerPrintDocument,
        sendChatMessage,
        toggleSourceDocument,
        uploadCorrectedSubentroDocument,
        goToPreviousMonth,
        goToNextMonth,
        goToTodayMonth,
        openEventModal,
        closeEventModal,
        addCalendarEvent,
        deleteCalendarEvent,
        selectFileForUpload,
        startUploadWithOcr,
        uploadWithoutOcr,
        confirmOcrIssue,
        saveOcrManualCorrection,
        setOcrConfirmedCheckbox,
        completeOcrUpload,
        askVoiceQuestion,
        toggleSpeakVoiceAnswer,
        setAgentStatus,
      }),
    [
      navigateTo,
      switchTab,
      openNewTab,
      closeTab,
      openDocumentModal,
      closeDocumentModal,
      toggleFavoriteDocument,
      createFolder,
      moveFolder,
      moveDocument,
      createTag,
      toggleTagOnDocument,
      setArchiveSort,
      openShareModal,
      triggerPrintDocument,
      sendChatMessage,
      toggleSourceDocument,
      uploadCorrectedSubentroDocument,
      goToPreviousMonth,
      goToNextMonth,
      goToTodayMonth,
      openEventModal,
      closeEventModal,
      addCalendarEvent,
      deleteCalendarEvent,
      selectFileForUpload,
      startUploadWithOcr,
      uploadWithoutOcr,
      confirmOcrIssue,
      saveOcrManualCorrection,
      completeOcrUpload,
      askVoiceQuestion,
      toggleSpeakVoiceAnswer,
    ]
  );

  const executeAgentTool = useCallback(
    (toolName: string, args: Record<string, unknown> = {}): ToolExecutionResult => {
      const tool = agentTools.find((t) => t.name === toolName);
      const timestamp = new Date().toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
      });

      if (!tool) {
        const errorResult: ToolExecutionResult = {
          ok: false,
          message: `Tool "${toolName}" non registrato in src/agent/tools.ts.`,
        };
        setToolHistory((prev) => [
          {
            id: `log-${Date.now()}`,
            timestamp,
            toolName,
            args,
            result: errorResult,
          },
          ...prev.slice(0, 49),
        ]);
        return errorResult;
      }

      if (toolName !== 'set_agent_status') {
        setAgentStatus('acting');
      }

      const result = tool.execute(args);

      setToolHistory((prev) => [
        {
          id: `log-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          timestamp,
          toolName,
          args,
          result,
        },
        ...prev.slice(0, 49),
      ]);

      if (toolName !== 'set_agent_status') {
        setTimeout(() => {
          setAgentStatus((curr) => (curr === 'acting' ? 'idle' : curr));
        }, 800);
      }

      return result;
    },
    [agentTools]
  );

  const getAgentContextSnapshot = useCallback(
    () => getAgentContext(stateRef.current),
    []
  );

  const value = useMemo<AppStateContextValue>(
    () => ({
      ...stateData,
      navigateTo,
      switchTab,
      closeTab,
      openNewTab,
      reorderTabs,
      setLibrarySearchQuery,
      setActiveFolderId: setActiveFolderIdWithFeedback,
      openDocumentModal,
      closeDocumentModal,
      toggleFavoriteDocument,
      createFolder,
      renameFolder,
      deleteFolder,
      moveFolder,
      moveDocument,
      createTag,
      updateTag,
      deleteTag,
      toggleTagOnDocument,
      setArchiveSortBy,
      toggleArchiveSortOrder,
      setArchiveSort,
      toggleSelectDocument,
      clearSelectedDocuments,
      toggleTagFilter,
      clearTagFilters,
      openShareModal,
      closeShareModal,
      openTagManager,
      closeTagManager,
      triggerPrintDocument,
      getFolderBreadcrumb,
      sendChatMessage,
      toggleSourceDocument,
      uploadCorrectedSubentroDocument,
      goToPreviousMonth,
      goToNextMonth,
      goToTodayMonth,
      goToDateMonth,
      selectCalendarDay,
      openEventModal,
      closeEventModal,
      setEventModalType,
      addCalendarEvent,
      deleteCalendarEvent,
      openFilePickerModal,
      closeFilePickerModal,
      selectFileForUpload,
      addUploadedDocument,
      startUploadWithOcr,
      uploadWithoutOcr,
      confirmOcrIssue,
      openOcrManualCorrection,
      saveOcrManualCorrection,
      returnToOcrIssueList,
      setOcrConfirmedCheckbox,
      completeOcrUpload,
      resetUploadFlow,
      setVoiceMode,
      askVoiceQuestion,
      toggleSpeakVoiceAnswer,
      showToast,
      dismissToast,
      setAgentStatus,
      toggleDebugDrawer,
      setDebugDrawerOpen: setIsDebugDrawerOpen,
      clearToolHistory,
      setLiveConnectionState,
      setLiveError,
      setWakeWordState,
      setMicGated,
      addLiveEvent,
      clearLiveEvents,
      agentTools,
      executeAgentTool,
      getAgentContextSnapshot,
    }),
    [
      stateData,
      navigateTo,
      switchTab,
      closeTab,
      openNewTab,
      reorderTabs,
      setActiveFolderIdWithFeedback,
      openDocumentModal,
      closeDocumentModal,
      toggleFavoriteDocument,
      createFolder,
      renameFolder,
      deleteFolder,
      moveFolder,
      moveDocument,
      createTag,
      updateTag,
      deleteTag,
      toggleTagOnDocument,
      setArchiveSortBy,
      toggleArchiveSortOrder,
      setArchiveSort,
      toggleSelectDocument,
      clearSelectedDocuments,
      toggleTagFilter,
      clearTagFilters,
      openShareModal,
      closeShareModal,
      openTagManager,
      closeTagManager,
      triggerPrintDocument,
      getFolderBreadcrumb,
      sendChatMessage,
      toggleSourceDocument,
      uploadCorrectedSubentroDocument,
      goToPreviousMonth,
      goToNextMonth,
      goToTodayMonth,
      goToDateMonth,
      selectCalendarDay,
      openEventModal,
      closeEventModal,
      addCalendarEvent,
      deleteCalendarEvent,
      openFilePickerModal,
      closeFilePickerModal,
      selectFileForUpload,
      addUploadedDocument,
      startUploadWithOcr,
      uploadWithoutOcr,
      confirmOcrIssue,
      openOcrManualCorrection,
      saveOcrManualCorrection,
      returnToOcrIssueList,
      completeOcrUpload,
      resetUploadFlow,
      askVoiceQuestion,
      toggleSpeakVoiceAnswer,
      showToast,
      dismissToast,
      toggleDebugDrawer,
      clearToolHistory,
      addLiveEvent,
      clearLiveEvents,
      agentTools,
      executeAgentTool,
      getAgentContextSnapshot,
    ]
  );

  return <AppStateContext.Provider value={value}>{children}</AppStateContext.Provider>;
};

export function useAppState(): AppStateContextValue {
  const ctx = useContext(AppStateContext);
  if (!ctx) {
    throw new Error('useAppState must be used within an AppStateProvider');
  }
  return ctx;
}
