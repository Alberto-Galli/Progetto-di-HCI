import { MONTH_NAMES_IT } from '../data/mockData';
import type { AgentContextSnapshot, AppStateData, ChatFlowId } from '../types/app';

const SCREEN_TITLES: Record<string, string> = {
  '/': 'Dashboard · Homepage',
  '/library': 'Libreria documenti',
  '/calendario': 'Calendario',
  '/carica': 'Caricamento documenti e OCR',
  '/chat/capire-contratto': 'Chat · Capire il contratto',
  '/chat/trovare-informazione': 'Chat · Trovare un’informazione',
  '/chat/verificare-documenti': 'Chat · Verificare i documenti',
  '/voce': 'Chat vocale',
};

function formatItalianDateTime(now: Date): string {
  return new Intl.DateTimeFormat('it-IT', {
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    year: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
  }).format(now);
}

function toLocalIsoDate(now: Date): string {
  const y = now.getFullYear();
  const m = String(now.getMonth() + 1).padStart(2, '0');
  const d = String(now.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function truncate(text: string, maxLen = 160): string {
  const clean = text.replace(/\s+/g, ' ').trim();
  return clean.length > maxLen ? `${clean.slice(0, maxLen - 1)}…` : clean;
}

function buildVisibleContent(
  state: AppStateData,
  visibleDocuments: AppStateData['documents']
): Record<string, unknown> {
  const activeModal: Record<string, unknown> = {};
  const selectedDoc = state.documents.find((d) => d.id === state.selectedDocumentId);
  if (selectedDoc) {
    activeModal.documentPreview = {
      id: selectedDoc.id,
      name: selectedDoc.name,
      category: selectedDoc.category ?? selectedDoc.property,
      expiryDate: selectedDoc.expiryDate ?? null,
      excerptTitle: selectedDoc.excerptTitle,
      summary: selectedDoc.summary ?? truncate(selectedDoc.excerptBody, 180),
      highlightedClause: selectedDoc.highlightedClause ?? null,
      hasRealFilePreview: Boolean(selectedDoc.fileUrl),
    };
  }
  if (state.isEventModalOpen) {
    activeModal.newEventModal = {
      type: state.eventModalType,
      prefillDate: state.selectedCalendarDay,
    };
  }
  if (state.isFilePickerOpen) {
    activeModal.filePicker = true;
  }
  if (state.isTagManagerOpen) {
    activeModal.tagManager = true;
  }
  if (state.shareDocumentIds && state.shareDocumentIds.length > 0) {
    activeModal.shareModal = {
      documentIds: state.shareDocumentIds,
    };
  }

  const route = state.currentRoute;
  const baseModalField = Object.keys(activeModal).length > 0 ? { activeModal } : {};

  if (route === '/') {
    return {
      section: 'Homepage con 4 percorsi rapidi e anteprima calendario',
      quickPaths: [
        'Capire il contratto',
        'Trovare un’informazione',
        'Verificare i documenti',
        'Caricare nuovi documenti',
      ],
      calendarPreviewEvents: state.events.slice(0, 2).map((e) => ({
        date: e.date,
        time: e.time ?? null,
        title: e.title,
        subtitle: e.subtitle,
        type: e.type,
      })),
      ...baseModalField,
    };
  }

  if (route === '/library') {
    const activeFolder = state.folders.find((f) => f.id === state.activeFolderId);
    const breadcrumb: string[] = ['Archivio'];
    const trail: string[] = [];
    let cursor = state.activeFolderId;
    while (cursor) {
      const f = state.folders.find((item) => item.id === cursor);
      if (!f) break;
      trail.unshift(f.name);
      cursor = f.parentId;
    }
    breadcrumb.push(...trail);

    const visibleFolders = state.folders
      .filter((f) => f.parentId === state.activeFolderId)
      .map((f) => ({ id: f.id, name: f.name }));

    return {
      section: 'Archivio documenti',
      breadcrumbPath: breadcrumb,
      searchQuery: state.librarySearchQuery || null,
      activeFolder: activeFolder ? activeFolder.name : null,
      activeTagFilters: state.tags
        .filter((t) => state.activeTagFilterIds.includes(t.id))
        .map((t) => t.name),
      sortBy: state.archiveSortBy,
      sortOrder: state.archiveSortOrder,
      visibleFolders,
      visibleDocumentsCount: visibleDocuments.length,
      visibleDocuments: visibleDocuments.map((d) => ({
        id: d.id,
        name: d.name,
        property: d.property,
        isFavorite: d.isFavorite,
        archivedAt: d.archivedAt,
        expirationDate: d.expirationDate ?? null,
        tagNames: state.tags.filter((t) => d.tagIds.includes(t.id)).map((t) => t.name),
      })),
      ...baseModalField,
    };
  }

  if (route === '/calendario') {
    const monthPrefix = `${state.calendarYear}-${String(state.calendarMonth + 1).padStart(2, '0')}`;
    const eventsInDisplayedMonth = state.events.filter((e) => e.date.startsWith(monthPrefix));
    return {
      section: 'Calendario mensile e agenda "In programma"',
      displayedMonth: `${MONTH_NAMES_IT[state.calendarMonth]} ${state.calendarYear}`,
      selectedDay: state.selectedCalendarDay,
      eventsInDisplayedMonth: eventsInDisplayedMonth.map((e) => ({
        id: e.id,
        date: e.date,
        time: e.time ?? null,
        title: e.title,
        subtitle: e.subtitle,
        type: e.type,
      })),
      agendaInProgramma: state.events.map((e) => ({
        id: e.id,
        date: e.date,
        time: e.time ?? null,
        title: e.title,
        type: e.type,
      })),
      ...baseModalField,
    };
  }

  if (route === '/carica') {
    return {
      section: 'Flusso caricamento documenti e verifica OCR',
      step: state.uploadStep,
      pendingFile: state.pendingUploadFile?.name ?? null,
      usedOcr: state.uploadUsedOcr,
      ocrIssues:
        state.uploadStep === 'ocr-review' || state.uploadStep === 'ocr-manual'
          ? state.ocrIssues.map((i) => ({
              id: i.id,
              pageLabel: i.pageLabel,
              detectedText: i.detectedText,
              proposal: i.proposal,
              status: i.status,
            }))
          : undefined,
      ...baseModalField,
    };
  }

  if (route.startsWith('/chat/')) {
    const flowId = route.replace('/chat/', '') as ChatFlowId;
    const thread = state.chatThreads[flowId] ?? [];
    const sourceIds = state.sourceDocIds[flowId] ?? [];
    const activeSources = state.documents
      .filter((d) => sourceIds.includes(d.id))
      .map((d) => d.name);

    return {
      section: `Conversazione AI (${flowId})`,
      activeSources,
      recentMessages: thread.slice(-3).map((m) => ({
        role: m.role,
        text: truncate(m.content, 180),
      })),
      ...baseModalField,
    };
  }

  if (route === '/voce') {
    return {
      section: 'Interfaccia Chat vocale',
      voiceMode: state.voiceMode,
      lastQuestion: state.voiceExchange.question,
      lastAnswer: truncate(state.voiceExchange.answer, 180),
      summaryPoints: state.voiceExchange.summary.map((s) => s.label),
      ...baseModalField,
    };
  }

  return { section: route, ...baseModalField };
}

/**
 * Produces a compact, JSON-serializable snapshot of the current app state
 * intended to be injected into an AI voice assistant's prompt / context window.
 */
export function getAgentContext(state: AppStateData): AgentContextSnapshot {
  const now = new Date();
  const activeTab = state.tabs.find((t) => t.id === state.activeTabId);
  const activeFolder = state.folders.find((f) => f.id === state.activeFolderId);
  const selectedDoc = state.documents.find((d) => d.id === state.selectedDocumentId);

  const breadcrumbPath: string[] = ['Archivio'];
  const folderTrail: string[] = [];
  let cursor = state.activeFolderId;
  while (cursor) {
    const f = state.folders.find((item) => item.id === cursor);
    if (!f) break;
    folderTrail.unshift(f.name);
    cursor = f.parentId;
  }
  breadcrumbPath.push(...folderTrail);

  const normalizedQuery = state.librarySearchQuery.trim().toLowerCase();
  const isGlobalFilter = Boolean(normalizedQuery) || state.activeTagFilterIds.length > 0;
  const visibleDocuments = state.documents.filter((doc) => {
    const matchesFolder = isGlobalFilter ? true : doc.folderId === state.activeFolderId;
    const matchesTags =
      state.activeTagFilterIds.length === 0 ||
      state.activeTagFilterIds.every((tid) => doc.tagIds.includes(tid));
    const docTagNames = state.tags
      .filter((t) => doc.tagIds.includes(t.id))
      .map((t) => t.name.toLowerCase());
    const matchesQuery =
      !normalizedQuery ||
      doc.name.toLowerCase().includes(normalizedQuery) ||
      doc.property.toLowerCase().includes(normalizedQuery) ||
      docTagNames.some((n) => n.includes(normalizedQuery)) ||
      doc.tags.some((t) => t.toLowerCase().includes(normalizedQuery));
    return matchesFolder && matchesTags && matchesQuery;
  });

  const baseTitle = SCREEN_TITLES[state.currentRoute] ?? activeTab?.title ?? 'HomeDoc';
  const screenTitle = selectedDoc
    ? `${baseTitle} · Dettaglio documento (${selectedDoc.name})`
    : state.isEventModalOpen
      ? `${baseTitle} · Modale nuovo evento`
      : baseTitle;

  const lastUploaded = state.lastUploadedDocumentId
    ? state.documents.find((d) => d.id === state.lastUploadedDocumentId) ?? null
    : null;

  return {
    currentDateTime: formatItalianDateTime(now),
    todayIso: toLocalIsoDate(now),
    currentRoute: state.currentRoute,
    screenTitle,
    activeTabTitle: activeTab?.title ?? 'Home',
    agentStatus: state.agentStatus,
    openTabs: state.tabs.map((t) => ({
      id: t.id,
      title: t.title,
      route: t.route,
      isActive: t.id === state.activeTabId,
    })),
    activeFilters: {
      librarySearchQuery: state.librarySearchQuery,
      activeFolderId: state.activeFolderId,
      activeFolderName: activeFolder?.name ?? null,
      breadcrumbPath,
      activeTagFilterIds: state.activeTagFilterIds,
      archiveSortBy: state.archiveSortBy,
      archiveSortOrder: state.archiveSortOrder,
      calendarYear: state.calendarYear,
      calendarMonth: state.calendarMonth + 1,
      calendarMonthLabel: `${MONTH_NAMES_IT[state.calendarMonth]} ${state.calendarYear}`,
      selectedCalendarDay: state.selectedCalendarDay,
    },
    openModals: {
      selectedDocumentId: state.selectedDocumentId,
      selectedDocumentName: selectedDoc?.name ?? null,
      isEventModalOpen: state.isEventModalOpen,
      eventModalType: state.eventModalType,
      isFilePickerOpen: state.isFilePickerOpen,
      isTagManagerOpen: state.isTagManagerOpen,
      shareDocumentIds: state.shareDocumentIds,
    },
    visibleContent: buildVisibleContent(state, visibleDocuments),
    uploadState: {
      step: state.uploadStep,
      pendingFileName: state.pendingUploadFile?.name ?? null,
      usedOcr: state.uploadUsedOcr,
      pendingOcrIssues: state.ocrIssues.filter((i) => i.status === 'pending').length,
      ocrConfirmedCheckbox: state.ocrConfirmedCheckbox,
    },
    voiceState: {
      mode: state.voiceMode,
      lastQuestion: state.voiceExchange.question,
    },
    visibleItems: {
      documents: visibleDocuments.map((d) => ({
        id: d.id,
        name: d.name,
        folderId: d.folderId,
        isFavorite: d.isFavorite,
        status: d.status,
        archivedAt: d.archivedAt,
        expirationDate: d.expirationDate ?? null,
        tagNames: state.tags.filter((t) => d.tagIds.includes(t.id)).map((t) => t.name),
        ...(d.category ? { category: d.category } : {}),
        ...(d.expiryDate ? { expiryDate: d.expiryDate } : {}),
        ...(d.summary ? { summary: truncate(d.summary, 140) } : {}),
        ...(d.isUserUploaded ? { isUserUploaded: true } : {}),
      })),
      folders: state.folders.map((f) => ({
        id: f.id,
        name: f.name,
        parentId: f.parentId,
        itemCount:
          state.folders.filter((sub) => sub.parentId === f.id).length +
          state.documents.filter((doc) => doc.folderId === f.id).length,
      })),
      availableTags: state.tags.map((t) => ({
        id: t.id,
        name: t.name,
        color: t.color,
      })),
      events: state.events.map((e) => ({
        id: e.id,
        title: e.title,
        date: e.date,
        time: e.time,
        subtitle: e.subtitle,
        type: e.type,
      })),
      ocrIssues: state.ocrIssues.map((i) => ({
        id: i.id,
        pageLabel: i.pageLabel,
        detectedText: i.detectedText,
        status: i.status,
      })),
    },
    lastUploadedDocument: lastUploaded
      ? {
          id: lastUploaded.id,
          name: lastUploaded.name,
          category: lastUploaded.category ?? lastUploaded.property,
          expiryDate: lastUploaded.expiryDate ?? null,
          summary: truncate(lastUploaded.summary || lastUploaded.excerptBody, 220),
        }
      : null,
  };
}
