import { formatShortMonthYear, getTodayIso, getWeekDays } from './calendarUtils';
import type { AgentContextSnapshot, AppStateData, ChatFlowId } from '../types/app';

const SCREEN_TITLES: Record<string, string> = {
  '/': 'Dashboard · Homepage',
  '/archive': 'Archivio documenti',
  '/library': 'Archivio documenti',
  '/calendar': 'Calendario',
  '/calendar/new': 'Calendario · Nuovo evento',
  '/calendario': 'Calendario',
  '/carica': 'Caricamento documenti e OCR',
  '/chat/capire-contratto': 'Chat · Capire il contratto',
  '/chat/trovare-informazione': 'Chat · Trovare un’informazione',
  '/chat/verificare-documenti': 'Chat · Verificare i documenti',
  '/chat/cronologia': 'Cronologia chat',
  '/voce': 'Chat vocale',
  '/voce-live': 'House · Modalità vocale espansa',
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
      isFavorite: selectedDoc.isFavorite,
      expiryDate: selectedDoc.expiryDate ?? selectedDoc.expirationDate ?? null,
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
  if (state.shareDocumentIds && state.shareDocumentIds.length > 0) {
    activeModal.shareModal = {
      documentIds: state.shareDocumentIds,
    };
  }

  const route = state.currentRoute;
  const baseModalField = Object.keys(activeModal).length > 0 ? { activeModal } : {};

  if (route === '/') {
    return {
      section: 'Homepage Housedoc con pulsanti rapidi e barra dei comandi di House',
      quickActions: ['Calendario', 'Archivio documenti', 'Upload documenti'],
      promptBarFeatures: [
        'Allegati multipli da Archivio o PC',
        'Dettatura vocale Speech-to-Text',
        'Modalità vocale live espansa / Invio nuova chat testuale',
      ],
      ...baseModalField,
    };
  }

  if (route === '/voce-live') {
    return {
      section: 'Modalità vocale live espansa (House in ascolto)',
      agentStatus: state.agentStatus,
      ...baseModalField,
    };
  }

  if (route === '/archive' || route.startsWith('/archive/') || route === '/library') {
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
      })),
      ...baseModalField,
    };
  }

  if (route === '/calendar' || route.startsWith('/calendar/') || route === '/calendario') {
    const todayIso = getTodayIso();
    const weekDays = getWeekDays(state.calendarCursorDate);
    const weekStart = weekDays[0]?.iso ?? state.calendarCursorDate;
    const weekEnd = weekDays[6]?.iso ?? state.calendarCursorDate;
    const monthPrefix = `${state.calendarYear}-${String(state.calendarMonth + 1).padStart(2, '0')}`;
    const visibleEvents =
      state.calendarView === 'week'
        ? state.events.filter((e) => e.date >= weekStart && e.date <= weekEnd)
        : state.events.filter((e) => e.date.startsWith(monthPrefix));

    const upcomingAgenda = state.events
      .filter((e) => e.date >= todayIso)
      .slice(0, 10)
      .map((e) => ({
        id: e.id,
        date: e.date,
        isAllDay: e.isAllDay,
        time: e.isAllDay ? 'Tutto il giorno' : (e.time ?? null),
        title: e.title,
        location: e.location ?? null,
      }));

    return {
      section:
        state.calendarView === 'week'
          ? 'Calendario settimanale (Lun–Dom) e agenda "In programma"'
          : 'Calendario mensile (Lun–Dom) e agenda "In programma"',
      viewMode: state.calendarView,
      periodLabel: formatShortMonthYear(state.calendarYear, state.calendarMonth),
      ...(state.calendarView === 'week' ? { weekRange: `${weekStart} .. ${weekEnd}` } : {}),
      selectedDay: state.selectedCalendarDay,
      visibleEvents: visibleEvents.map((e) => ({
        id: e.id,
        date: e.date,
        isAllDay: e.isAllDay,
        startTime: e.startTime ?? null,
        endTime: e.endTime ?? null,
        time: e.time ?? null,
        title: e.title,
        location: e.location ?? null,
        color: e.color,
      })),
      agendaInProgramma: upcomingAgenda,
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

  if (route.startsWith('/document/')) {
    const docId = decodeURIComponent(route.slice('/document/'.length));
    const doc = state.documents.find((d) => d.id === docId);
    return {
      section: 'Lettore documento a schermo intero',
      document: doc
        ? {
            id: doc.id,
            name: doc.name,
            category: doc.category,
            property: doc.property,
            expirationDate: doc.expirationDate ?? null,
            summary: truncate(doc.summary ?? doc.excerptBody ?? '', 260),
          }
        : null,
      ...baseModalField,
    };
  }

  if (route === '/chat/cronologia') {
    return {
      section: 'Cronologia chat',
      ...baseModalField,
    };
  }

  if (route === '/chat/demo') {
    return {
      section: 'Conversazione AI demo (Bolletta Luce)',
      ...baseModalField,
    };
  }

  if (route.startsWith('/chat/doc/')) {
    const docId = decodeURIComponent(route.slice('/chat/doc/'.length));
    const thread = state.documentChatThreads[docId] ?? [];
    const currentSources = state.documentChatSources[docId] ?? [];
    const activeDoc = state.documents.find((d) => d.id === docId);
    return {
      section: `Conversazione AI sul documento ${activeDoc?.name ?? docId}`,
      attachedSources: currentSources.map((s) => ({
        id: s.docId ?? s.id,
        name: s.name,
        isInArchive: s.isInArchive,
        isActive: s.isActive,
      })),
      recentMessages: thread.slice(-4).map((m) => ({
        role: m.role,
        text: truncate(m.content, 180),
      })),
      ...baseModalField,
    };
  }

  if (route.startsWith('/chat/')) {
    const flowId = route.replace('/chat/', '') as ChatFlowId;
    const thread = state.chatThreads[flowId] ?? [];
    const currentSources = state.chatSources[flowId] ?? [];

    return {
      section: `Conversazione AI (${flowId})`,
      attachedSources: currentSources.map((s) => ({
        id: s.docId ?? s.id,
        name: s.name,
        isInArchive: s.isInArchive,
        isActive: s.isActive,
      })),
      recentMessages: thread.slice(-4).map((m) => ({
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
  const visibleDocuments = state.documents.filter((doc) => {
    if (!normalizedQuery) {
      return doc.folderId === state.activeFolderId;
    }
    return (
      doc.name.toLowerCase().includes(normalizedQuery) ||
      doc.property.toLowerCase().includes(normalizedQuery) ||
      (doc.category ?? '').toLowerCase().includes(normalizedQuery) ||
      doc.format.toLowerCase().includes(normalizedQuery) ||
      doc.excerptTitle.toLowerCase().includes(normalizedQuery)
    );
  });

  const baseTitle = SCREEN_TITLES[state.currentRoute] ?? activeTab?.title ?? 'HomeDoc';
  const screenTitle = selectedDoc
    ? `${baseTitle} · Dettaglio documento (${selectedDoc.name})`
    : state.isEventModalOpen
      ? `${baseTitle} · ${state.editingEventId ? 'Modale modifica evento' : 'Modale nuovo evento'}`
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
      archiveSortBy: state.archiveSortBy,
      archiveSortOrder: state.archiveSortOrder,
      calendarYear: state.calendarYear,
      calendarMonth: state.calendarMonth + 1,
      calendarMonthLabel: formatShortMonthYear(state.calendarYear, state.calendarMonth),
      calendarView: state.calendarView,
      calendarCursorDate: state.calendarCursorDate,
      selectedCalendarDay: state.selectedCalendarDay,
    },
    openModals: {
      selectedDocumentId: state.selectedDocumentId,
      selectedDocumentName: selectedDoc?.name ?? null,
      selectedDocumentIsFavorite: selectedDoc ? selectedDoc.isFavorite : null,
      isEventModalOpen: state.isEventModalOpen,
      eventModalType: state.eventModalType,
      isFilePickerOpen: state.isFilePickerOpen,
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
      lastQuestion: '',
    },
    visibleItems: {
      documents: state.documents.map((d) => ({
        id: d.id,
        name: d.name,
        folderId: d.folderId,
        isFavorite: d.isFavorite,
        status: d.status,
        archivedAt: d.archivedAt,
        expirationDate: d.expirationDate ?? d.expiryDate ?? null,
        category: d.category ?? d.property,
        ...(d.expiryDate ? { expiryDate: d.expiryDate } : {}),
        summary: d.summary || truncate(d.excerptBody, 220),
        ...(d.isUserUploaded ? { isUserUploaded: true } : {}),
      })),
      folders: state.folders.map((f) => ({
        id: f.id,
        name: f.name,
        parentId: f.parentId,
        color: f.color,
        itemCount:
          state.folders.filter((sub) => sub.parentId === f.id).length +
          state.documents.filter((doc) => doc.folderId === f.id).length,
      })),
      events: state.events.map((e) => ({
        id: e.id,
        title: e.title,
        date: e.date,
        time: e.isAllDay ? 'Tutto il giorno' : e.time,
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
