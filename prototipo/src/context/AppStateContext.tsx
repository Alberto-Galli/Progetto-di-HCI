import React, {
  createContext,
  useContext,
  useState,
  useCallback,
  useEffect,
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
import { extractPdfClientSide } from '../agent/clientDocumentExtractor';
import {
  copyDocumentBlob,
  deleteDocumentBlob,
  loadDocumentBlob,
  saveDocumentBlob,
} from '../agent/pdfBlobStore';
import { printDocumentItem } from '../agent/printDocument';
import {
  getFolderDescendantDocIds,
  resolveActiveSourceDocIds,
  runTextAgent,
} from '../agent/textAgent';
import { runInPlaceAgent } from '../agent/inPlaceAgent';
import {
  addDaysIso,
  addMonthsIso,
  CALENDAR_COLOR_PALETTE,
  expandRecurringDates,
  formatItalianLongDate,
  formatTimeRange24,
  getDefaultEndTime,
  getTodayIso,
  parseIsoDate,
} from '../agent/calendarUtils';
import type {
  ActionLink,
  AgentContextSnapshot,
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
  ChatHistoryEntry,
  ChatMessage,
  ChatSourceItem,
  DeletedDocumentRecovery,
  DocumentItem,
  EventModalPrefill,
  FolderItem,
  InPlaceAgentResult,
  InPlaceChatHandoff,
  InPlaceDestructiveConfirmation,
  InPlacePreviousTurnContext,
  InPlaceScope,
  InPlaceSnapshot,
  LiveConnectionState,
  LiveEventKind,
  LiveEventLogEntry,
  NewEventInput,
  OcrIssueItem,
  PdfAnnotationsBundle,
  PdfHighlight,
  PdfStickyNote,
  PendingUploadFile,
  TagItem,
  ToastItem,
  ToastTone,
  ToolExecutionResult,
  ToolLogEntry,
  UndoActionPayload,
  UndoToastState,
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
  goBack: () => void;
  switchTab: (tabId: string) => void;
  closeTab: (tabId?: string) => void;
  openNewTab: (initialRoute?: string) => AppTab;
  openActionLinkInNewTab: (link: ActionLink) => void;
  openDocumentInNewTab: (docId: string) => void;
  reorderTabs: (fromTabId: string, toTabId: string) => void;

  // Library, Folders, Tags, Sorting, Share & Print
  setLibrarySearchQuery: (query: string) => void;
  setActiveFolderId: (folderId: string | null) => void;
  openDocumentModal: (docId: string) => void;
  closeDocumentModal: () => void;
  toggleFavoriteDocument: (docId: string) => void;
  setDocumentFavorite: (docId: string, isFavorite: boolean) => DocumentItem | null;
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
  moveDocuments: (docIds: string[], targetFolderId: string | null) => DocumentItem[];
  createFolder: (name: string, parentId: string | null, color?: string) => FolderItem;
  renameFolder: (folderId: string, newName: string) => void;
  updateFolderColor: (folderId: string, color: string) => void;
  deleteFolder: (folderId: string) => void;
  deleteDocuments: (docIds: string[]) => void;
  moveFolder: (folderId: string, targetParentId: string | null) => boolean;
  moveDocument: (
    docId: string,
    targetFolderId: string | null,
    options?: { silentToast?: boolean }
  ) => void;
  createTag: (name: string, color: string) => TagItem;
  updateTag: (tagId: string, updates: Partial<Pick<TagItem, 'name' | 'color'>>) => void;
  deleteTag: (tagId: string) => void;
  toggleTagOnDocument: (docId: string, tagId: string) => void;
  setArchiveSortBy: (by: ArchiveSortBy) => void;
  toggleArchiveSortOrder: () => void;
  setArchiveSort: (by: ArchiveSortBy, order: ArchiveSortOrder) => void;
  setArchiveFavoritesOnly: React.Dispatch<React.SetStateAction<boolean>>;
  highlightedArchiveDocIds: string[];
  highlightedArchiveFolderIds: string[];
  highlightedArchiveBadge: string;
  setHighlightedArchiveDocIds: (docIds: string[], badge?: string) => void;
  setHighlightedArchiveFolderIds: (folderIds: string[], badge?: string) => void;
  clearHighlightedArchiveDocs: () => void;
  clearHighlightedArchiveItems: () => void;
  highlightedCalendarEventIds: string[];
  setHighlightedCalendarEventIds: (eventIds: string[]) => void;
  clearHighlightedCalendarEvents: () => void;
  runInPlaceCommand: (
    scope: InPlaceScope,
    prompt: string,
    options?: {
      localHistory?: Array<{ role: 'user' | 'model'; text: string }>;
      attachedDocs?: DocumentItem[];
      attachedFolders?: FolderItem[];
      previousTurn?: InPlacePreviousTurnContext;
      signal?: AbortSignal;
    }
  ) => Promise<InPlaceAgentResult>;
  confirmInPlaceDestructive: (
    scope: InPlaceScope,
    confirmation: InPlaceDestructiveConfirmation,
    existingSnapshot?: InPlaceSnapshot
  ) => InPlaceAgentResult;
  restoreInPlaceSnapshot: (snapshot: InPlaceSnapshot) => void;
  openHandoffChatInNewTab: (handoff: InPlaceChatHandoff) => void;
  toggleSelectDocument: (docId: string) => void;
  clearSelectedDocuments: () => void;
  toggleTagFilter: (tagId: string) => void;
  clearTagFilters: () => void;
  openShareModal: (docIds: string[]) => void;
  closeShareModal: () => void;
  triggerPrintDocument: (docId: string) => void;
  getFolderBreadcrumb: (folderId: string | null) => FolderItem[];
  createDocumentNote: (name: string, content: string) => DocumentItem;

  // Chat & Document Analysis Flows
  isChatStreaming: boolean;
  stopChatGeneration: () => void;
  sendChatMessage: (
    flowId: ChatFlowId,
    text: string,
    attachmentName?: string,
    options?: {
      attachedDocs?: DocumentItem[];
      attachedFolders?: FolderItem[];
      mentionedSourceIds?: string[];
      resetThread?: boolean;
      silentUserMessage?: boolean;
    }
  ) => void;
  sendDocumentChatMessage: (
    docId: string,
    text: string,
    attachedDocs?: DocumentItem[],
    options?: {
      attachedFolders?: FolderItem[];
      mentionedSourceIds?: string[];
      silentUserMessage?: boolean;
    }
  ) => void;
  openDocumentChat: (docId: string, options?: { fresh?: boolean }) => void;
  clearChatThread: (flowId: ChatFlowId) => void;
  clearDocumentChat: (docId: string) => void;
  startNewChat: (flowId: ChatFlowId, docId?: string) => void;
  openChatFromHistory: (historyId: string) => void;
  renameChatHistoryEntry: (sessionId: string, newTitle: string) => void;
  renameActiveChatSession: (flowId: ChatFlowId, newTitle: string, docId?: string) => void;
  deleteChatHistoryEntry: (sessionId: string) => void;
  deleteChatHistoryEntries: (sessionIds: string[]) => void;
  archiveChatHistoryEntries: (sessionIds: string[], archived: boolean) => void;
  addPdfHighlight: (
    docId: string,
    highlight: Omit<PdfHighlight, 'id' | 'docId' | 'createdAt'>
  ) => PdfHighlight;
  deletePdfHighlight: (docId: string, highlightId: string) => void;
  addPdfStickyNote: (
    docId: string,
    note: Omit<PdfStickyNote, 'id' | 'docId' | 'createdAt' | 'updatedAt'>
  ) => PdfStickyNote;
  updatePdfStickyNote: (
    docId: string,
    noteId: string,
    updates: Partial<Pick<PdfStickyNote, 'text' | 'color' | 'x' | 'y'>>
  ) => void;
  deletePdfStickyNote: (docId: string, noteId: string) => void;
  editAndResendChatMessage: (
    messageId: string,
    newText: string,
    context: { flowId?: ChatFlowId; docId?: string }
  ) => void;
  deleteChatTurn: (
    messageId: string,
    context: { flowId?: ChatFlowId; docId?: string }
  ) => void;
  retryChatMessage: (
    messageId: string,
    context: { flowId?: ChatFlowId; docId?: string }
  ) => void;
  confirmCalendarProposal: (
    messageId: string,
    proposalId: string,
    context: { flowId?: ChatFlowId; docId?: string },
    overrideInput?: NewEventInput
  ) => unknown;
  cancelCalendarProposal: (
    messageId: string,
    proposalId: string,
    context: { flowId?: ChatFlowId; docId?: string }
  ) => void;
  confirmSourceProposal: (
    messageId: string,
    proposalId: string,
    context: { flowId?: ChatFlowId; docId?: string }
  ) => void;
  cancelSourceProposal: (
    messageId: string,
    proposalId: string,
    context: { flowId?: ChatFlowId; docId?: string }
  ) => void;
  hasChatUndoSnapshot: (messageId: string) => boolean;
  undoChatAction: (
    messageId: string,
    context: { flowId?: ChatFlowId; docId?: string }
  ) => void;
  revertDocumentDiff: (
    messageId: string,
    docId: string,
    context: { flowId?: ChatFlowId; docId?: string }
  ) => void;
  toggleChatSource: (flowId: ChatFlowId, sourceId: string, docId?: string) => void;
  setAllChatSourcesActive: (flowId: ChatFlowId, isActive: boolean, docId?: string) => void;
  removeChatSource: (flowId: ChatFlowId, sourceId: string, docId?: string) => void;
  addSourcesToChat: (
    docIds: string[],
    target?: { flowId?: ChatFlowId; docId?: string }
  ) => DocumentItem[];
  addFolderSourcesToChat: (
    folderIds: string[],
    target?: { flowId?: ChatFlowId; docId?: string }
  ) => FolderItem[];
  addTransientSourceToChat: (
    doc: DocumentItem,
    target?: { flowId?: ChatFlowId; docId?: string }
  ) => void;
  saveChatSourceToArchive: (
    source: ChatSourceItem,
    targetFolderId: string | null,
    context?: { flowId?: ChatFlowId; docId?: string; skipAiOverview?: boolean }
  ) => DocumentItem | null;
  recoverChatDeletedDocuments: (
    messageId: string,
    context: { flowId?: ChatFlowId; docId?: string }
  ) => boolean;
  prepareTransientPcAttachment: (file: File) => Promise<DocumentItem | null>;
  appendVoiceTurnToChat: (flowId: ChatFlowId, role: 'user' | 'assistant', content: string) => void;
  appendVoiceTurnToDocumentChat: (docId: string, role: 'user' | 'assistant', content: string) => void;
  openChatFromVoiceTranscript: (
    messages: ChatMessage[],
    continuation?: {
      flowId?: ChatFlowId;
      docId?: string;
      title?: string;
      returnRoute?: string;
    }
  ) => void;
  toggleSourceDocument: (flowId: ChatFlowId, docId: string) => void;
  uploadCorrectedSubentroDocument: () => void;

  // Calendar & Event Modal
  setCalendarView: (view: CalendarViewMode) => void;
  goToPreviousPeriod: () => void;
  goToNextPeriod: () => void;
  goToPreviousMonth: () => void;
  goToNextMonth: () => void;
  goToTodayMonth: () => void;
  goToDateMonth: (isoDate: string) => void;
  selectCalendarDay: (isoDate: string | null) => void;
  openEventModal: (
    type?: CalendarEventType,
    prefillDate?: string,
    extraPrefill?: Omit<EventModalPrefill, 'eventId'>,
    options?: { openInNewTab?: boolean; tabTitle?: string }
  ) => void;
  openEditEventModal: (eventId: string) => void;
  openViewEventModal: (eventId: string) => void;
  setEventModalMode: (mode: 'view' | 'edit' | 'create') => void;
  closeEventModal: () => void;
  setEventModalType: (type: CalendarEventType) => void;
  addCalendarEvent: (input: NewEventInput) => CalendarEvent;
  updateCalendarEvent: (eventId: string, updates: NewEventInput) => void;
  deleteCalendarEvent: (eventId: string) => void;

  // Upload & OCR Flow
  openFilePickerModal: () => void;
  closeFilePickerModal: () => void;
  selectFileForUpload: (file: PendingUploadFile) => void;
  addUploadedDocument: (
    file: File,
    options?: {
      openPreview?: boolean;
      folderId?: string | null;
      silentToast?: boolean;
      skipAiOverview?: boolean;
    }
  ) => Promise<DocumentItem | null>;
  generateDocumentAiOverview: (docId: string) => Promise<boolean>;
  reattachDocumentFile: (docId: string, file: File) => Promise<void>;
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

  artisticBackgroundEnabled: boolean;
  setArtisticBackgroundEnabled: (enabled: boolean) => void;
  toggleArtisticBackground: () => void;

  christmasModeEnabled: boolean;
  setChristmasModeEnabled: (enabled: boolean) => void;
  toggleChristmasMode: () => void;

  // Global Toast & Undo Notifications
  showToast: (
    message: string,
    tone?: ToastTone,
    options?: { groupKey?: string; durationMs?: number }
  ) => void;
  dismissToast: (toastId: string) => void;
  undoToast: UndoToastState | null;
  executeUndo: () => void;
  dismissUndoToast: () => void;
  pauseUndoToast: () => void;
  resumeUndoToast: () => void;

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
  '/archive': { title: 'Archivio', icon: 'library' },
  '/library': { title: 'Archivio', icon: 'library' },
  '/calendar': { title: 'Calendario', icon: 'calendar' },
  '/calendar/new': { title: 'Nuovo evento', icon: 'calendar' },
  '/calendario': { title: 'Calendario', icon: 'calendar' },
  '/carica': { title: 'Caricare documenti', icon: 'upload' },
  '/chat/demo': { title: 'Chat · Demo', icon: 'chat' },
  '/chat/capire-contratto': { title: 'Capire il contratto', icon: 'chat' },
  '/chat/trovare-informazione': { title: 'Trovare un’informazione', icon: 'chat' },
  '/chat/verificare-documenti': { title: 'Verificare i documenti', icon: 'chat' },
  '/chat/cronologia': { title: 'Cronologia chat', icon: 'history' },
  '/voce': { title: 'Chat vocale', icon: 'voice' },
  '/voce-live': { title: 'House · Voce', icon: 'voice' },
};

const SHARED_STATE_STORAGE_KEY = 'homedoc_shared_state_v3';
const CHAT_STATE_STORAGE_KEY = 'homedoc_chat_state_v1';
const PDF_ANNOTATIONS_STORAGE_KEY = 'homedoc_pdf_annotations_v1';

interface PersistedChatState {
  chatHistory: ChatHistoryEntry[];
  chatThreads: Record<ChatFlowId, ChatMessage[]>;
  chatSources: Record<ChatFlowId, ChatSourceItem[]>;
  documentChatThreads?: Record<string, ChatMessage[]>;
  documentChatSources?: Record<string, ChatSourceItem[]>;
  activeChatSessionId: Record<ChatFlowId, string>;
  customChatTitles?: Record<string, string>;
}

function loadPersistedPdfAnnotations(): Record<string, PdfAnnotationsBundle> {
  try {
    const raw = window.localStorage.getItem(PDF_ANNOTATIONS_STORAGE_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Record<string, PdfAnnotationsBundle>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

function savePersistedPdfAnnotations(annotations: Record<string, PdfAnnotationsBundle>): void {
  try {
    window.localStorage.setItem(PDF_ANNOTATIONS_STORAGE_KEY, JSON.stringify(annotations));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

function sanitizeSourcesForStorage(
  sources: ChatSourceItem[],
  stripExtractedText = false
): ChatSourceItem[] {
  return sources.map((s) => {
    if (!s.transientDoc) return s;
    const { rawFile: _ignored, fileUrl, extractedText, ...restDoc } = s.transientDoc;
    const safeUrl = fileUrl && !fileUrl.startsWith('blob:') ? fileUrl : undefined;
    return {
      ...s,
      transientDoc: {
        ...restDoc,
        ...(safeUrl ? { fileUrl: safeUrl } : {}),
        ...(stripExtractedText ? {} : { extractedText }),
      },
    };
  });
}

function loadPersistedChatState(): PersistedChatState | null {
  try {
    const raw = window.localStorage.getItem(CHAT_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedChatState>;
    if (!Array.isArray(parsed.chatHistory)) return null;
    return {
      chatHistory: parsed.chatHistory,
      chatThreads: parsed.chatThreads ?? INITIAL_CHAT_THREADS,
      chatSources: parsed.chatSources ?? {
        'capire-contratto': [],
        'trovare-informazione': [],
        'verificare-documenti': [],
      },
      documentChatThreads:
        parsed.documentChatThreads && typeof parsed.documentChatThreads === 'object'
          ? parsed.documentChatThreads
          : {},
      documentChatSources:
        parsed.documentChatSources && typeof parsed.documentChatSources === 'object'
          ? parsed.documentChatSources
          : {},
      activeChatSessionId: parsed.activeChatSessionId ?? {
        'capire-contratto': 'session-capire-contratto-init',
        'trovare-informazione': 'session-trovare-informazione-init',
        'verificare-documenti': 'session-verificare-documenti-init',
      },
      customChatTitles:
        parsed.customChatTitles && typeof parsed.customChatTitles === 'object'
          ? parsed.customChatTitles
          : {},
    };
  } catch {
    return null;
  }
}

function savePersistedChatState(state: PersistedChatState): boolean {
  const buildPayload = (historyLimit: number) => {
    const safeSources: Record<ChatFlowId, ChatSourceItem[]> = {
      'capire-contratto': sanitizeSourcesForStorage(state.chatSources['capire-contratto'] ?? []),
      'trovare-informazione': sanitizeSourcesForStorage(
        state.chatSources['trovare-informazione'] ?? []
      ),
      'verificare-documenti': sanitizeSourcesForStorage(
        state.chatSources['verificare-documenti'] ?? []
      ),
    };
    const safeDocSources: Record<string, ChatSourceItem[]> = {};
    for (const [k, list] of Object.entries(state.documentChatSources ?? {})) {
      safeDocSources[k] = sanitizeSourcesForStorage(list);
    }
    const safeDocThreads: Record<string, ChatMessage[]> = {};
    for (const [k, list] of Object.entries(state.documentChatThreads ?? {})) {
      safeDocThreads[k] = list.map((m) => ({ ...m, isStreaming: false }));
    }
    const safeHistory = state.chatHistory.slice(0, historyLimit).map((h) => ({
      ...h,
      messages: h.messages.map((m) => ({ ...m, isStreaming: false })),
      sources: sanitizeSourcesForStorage(h.sources ?? [], true),
    }));
    const safeThreads: Record<ChatFlowId, ChatMessage[]> = {
      'capire-contratto': (state.chatThreads['capire-contratto'] ?? []).map((m) => ({
        ...m,
        isStreaming: false,
      })),
      'trovare-informazione': (state.chatThreads['trovare-informazione'] ?? []).map((m) => ({
        ...m,
        isStreaming: false,
      })),
      'verificare-documenti': (state.chatThreads['verificare-documenti'] ?? []).map((m) => ({
        ...m,
        isStreaming: false,
      })),
    };
    return JSON.stringify({
      chatHistory: safeHistory,
      chatThreads: safeThreads,
      chatSources: safeSources,
      documentChatThreads: safeDocThreads,
      documentChatSources: safeDocSources,
      activeChatSessionId: state.activeChatSessionId,
      customChatTitles: state.customChatTitles ?? {},
    });
  };
  try {
    window.localStorage.setItem(CHAT_STATE_STORAGE_KEY, buildPayload(40));
    return true;
  } catch {
    try {
      window.localStorage.setItem(CHAT_STATE_STORAGE_KEY, buildPayload(12));
      return true;
    } catch {
      return false;
    }
  }
}

interface PersistedSharedState {
  documents: DocumentItem[];
  folders: FolderItem[];
  events: CalendarEvent[];
  tags?: TagItem[];
}

function serializeDocumentsForStorage(docs: DocumentItem[]): DocumentItem[] {
  return docs.map((d) => {
    const { rawFile: _ignoredRawFile, fileUrl, ...rest } = d;
    const safeUrl = fileUrl && !fileUrl.startsWith('blob:') ? fileUrl : undefined;
    return safeUrl ? { ...rest, fileUrl: safeUrl } : rest;
  });
}

function loadPersistedSharedState(): PersistedSharedState | null {
  try {
    const raw = window.localStorage.getItem(SHARED_STATE_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<PersistedSharedState>;
    if (
      !Array.isArray(parsed.documents) ||
      !Array.isArray(parsed.folders) ||
      !Array.isArray(parsed.events)
    ) {
      return null;
    }
    return {
      documents: parsed.documents,
      folders: parsed.folders,
      events: parsed.events,
      tags: Array.isArray(parsed.tags) ? parsed.tags : INITIAL_TAGS,
    };
  } catch {
    return null;
  }
}

const CALENDAR_NEGATION_OR_MOD_RE =
  /\b(non|no|annull\w*|cambi\w*|modific\w*|spost\w*|rinvi\w*|anticipa\w*|posticip\w*|titolo|nome|luogo|descrizion\w*|ricorrenz\w*|ripet\w*|togli\w*|rimuov\w*|elimin\w*|ma|per[oò]|invece|tranne|senza|divers\w*|altra|altro|nuov\w*|domani|dopodomani|oggi|luned[iì]|marted[iì]|mercoled[iì]|gioved[iì]|venerd[iì]|sabato|domenica|alle|ore|minuti|mezzo|mezza|dura\w*|fino)\b/i;

const CALENDAR_POSITIVE_CONFIRM_RE =
  /\b(conferm\w*|va\s+bene|vabene|va\s+benissimo|benissimo|ok|okay|okei|s[iì]|perfett\w*|aggiung\w*|salv\w*|crea(?:l[oa])?|fiss\w*|inserisc\w*|proced\w*|fallo|ottim\w*|d['’]?accordo|certo|certamente|esatto|giusto|apposto|a\s+posto)\b/i;

function isPureCalendarConfirmation(text: string): boolean {
  const cleaned = text
    .toLowerCase()
    .replace(/[!?.…,:;()"'«»]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!cleaned || cleaned.length > 72) return false;
  if (/\d/.test(cleaned)) return false;
  if (CALENDAR_NEGATION_OR_MOD_RE.test(cleaned)) return false;
  return CALENDAR_POSITIVE_CONFIRM_RE.test(cleaned);
}

function findLatestPendingCalendarProposal(
  messages: ChatMessage[]
): { messageId: string; proposal: NonNullable<ChatMessage['pendingCalendarProposal']> } | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.pendingCalendarProposal) {
      if (m.pendingCalendarProposal.status === 'pending' && !m.isStreaming) {
        return { messageId: m.id, proposal: m.pendingCalendarProposal };
      }
      // Latest proposal is already confirmed/cancelled/superseded/streaming -> do NOT auto-confirm an older one
      return null;
    }
  }
  return null;
}

function findLatestPendingSourceProposal(
  messages: ChatMessage[]
): { messageId: string; proposal: NonNullable<ChatMessage['pendingSourceProposal']> } | null {
  for (let i = messages.length - 1; i >= 0; i--) {
    const m = messages[i];
    if (m.pendingSourceProposal) {
      if (m.pendingSourceProposal.status === 'pending' && !m.isStreaming) {
        return { messageId: m.id, proposal: m.pendingSourceProposal };
      }
      return null;
    }
  }
  return null;
}

function expireAndPurgeDeletedSnapshots(
  messages: ChatMessage[],
  currentUserTurnCount: number
): ChatMessage[] {
  return messages.map((m) => {
    const rec = m.deletedDocRecovery;
    if (!rec || rec.recovered || rec.expired) return m;
    if (currentUserTurnCount >= rec.deletedAtUserTurnIndex + 2) {
      return {
        ...m,
        deletedDocRecovery: {
          ...rec,
          documents: [],
          expired: true,
        },
      };
    }
    return m;
  });
}

function savePersistedSharedState(state: PersistedSharedState): void {
  try {
    const payload: PersistedSharedState = {
      documents: serializeDocumentsForStorage(state.documents),
      folders: state.folders,
      events: state.events,
    };
    window.localStorage.setItem(SHARED_STATE_STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // Ignore storage quota or private-mode errors
  }
}

export const AppStateProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const navigate = useNavigate();
  const location = useLocation();
  const initialPersisted = useMemo(() => loadPersistedSharedState(), []);
  const initialPersistedChat = useMemo(() => loadPersistedChatState(), []);

  // Tabs (Google Chrome model)
  const [tabs, setTabs] = useState<AppTab[]>([
    { id: 'tab-home', title: 'Home', route: '/', icon: 'home' },
  ]);
  const [activeTabId, setActiveTabId] = useState<string>('tab-home');

  // Documents, Folders, Tags & Archive Controls (hydrated from localStorage for cross-tab sync)
  const [documents, setDocuments] = useState<DocumentItem[]>(
    () => initialPersisted?.documents ?? INITIAL_DOCUMENTS
  );
  const [folders, setFolders] = useState<FolderItem[]>(
    () => initialPersisted?.folders ?? INITIAL_FOLDERS
  );
  const [tags, setTags] = useState<TagItem[]>(() => initialPersisted?.tags ?? INITIAL_TAGS);
  const [librarySearchQuery, setLibrarySearchQuery] = useState<string>('');
  const [activeFolderId, setActiveFolderId] = useState<string | null>(null);
  const [activeTagFilterIds, setActiveTagFilterIds] = useState<string[]>([]);
  const [archiveSortBy, setArchiveSortByState] = useState<ArchiveSortBy>('archivedAt');
  const [archiveSortOrder, setArchiveSortOrderState] = useState<ArchiveSortOrder>('desc');
  const [archiveFavoritesOnly, setArchiveFavoritesOnly] = useState<boolean>(false);
  const [artisticBackgroundEnabled, setArtisticBackgroundEnabledState] = useState<boolean>(() => {
    try {
      const saved = window.localStorage.getItem('homedoc_artistic_bg_v1');
      if (saved === 'false') return false;
      return true;
    } catch {
      return true;
    }
  });

  const setArtisticBackgroundEnabled = useCallback((enabled: boolean) => {
    setArtisticBackgroundEnabledState(enabled);
    try {
      window.localStorage.setItem('homedoc_artistic_bg_v1', enabled ? 'true' : 'false');
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const toggleArtisticBackground = useCallback(() => {
    setArtisticBackgroundEnabledState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('homedoc_artistic_bg_v1', next ? 'true' : 'false');
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const [christmasModeEnabled, setChristmasModeEnabledState] = useState<boolean>(() => {
    try {
      return window.localStorage.getItem('homedoc_christmas_mode_v1') === 'true';
    } catch {
      return false;
    }
  });

  const setChristmasModeEnabled = useCallback((enabled: boolean) => {
    setChristmasModeEnabledState(enabled);
    try {
      window.localStorage.setItem('homedoc_christmas_mode_v1', enabled ? 'true' : 'false');
    } catch {
      // ignore storage quota errors
    }
  }, []);

  const toggleChristmasMode = useCallback(() => {
    setChristmasModeEnabledState((prev) => {
      const next = !prev;
      try {
        window.localStorage.setItem('homedoc_christmas_mode_v1', next ? 'true' : 'false');
      } catch {
        // ignore storage quota errors
      }
      return next;
    });
  }, []);

  const [highlightedArchiveDocIds, setHighlightedArchiveDocIdsState] = useState<string[]>([]);
  const [highlightedArchiveFolderIds, setHighlightedArchiveFolderIdsState] = useState<string[]>([]);
  const [highlightedArchiveBadge, setHighlightedArchiveBadgeState] = useState<string>('Nuovo');
  const [highlightedCalendarEventIds, setHighlightedCalendarEventIdsState] = useState<string[]>([]);
  const suppressToastsRef = useRef<boolean>(false);
  const [selectedDocumentIds, setSelectedDocumentIds] = useState<string[]>([]);
  const [selectedDocumentId, setSelectedDocumentId] = useState<string | null>(null);
  const [shareDocumentIds, setShareDocumentIds] = useState<string[] | null>(null);

  // Chat (hydrated from localStorage for persistence across reloads — Problema 9.4)
  const [chatThreads, setChatThreads] = useState<Record<ChatFlowId, ChatMessage[]>>(
    () => initialPersistedChat?.chatThreads ?? INITIAL_CHAT_THREADS
  );
  const [documentChatThreads, setDocumentChatThreads] = useState<Record<string, ChatMessage[]>>(
    () => initialPersistedChat?.documentChatThreads ?? {}
  );
  const [sourceDocIds, setSourceDocIds] = useState<Record<ChatFlowId, string[]>>(
    INITIAL_SOURCE_DOC_IDS
  );
  const [chatSources, setChatSources] = useState<Record<ChatFlowId, ChatSourceItem[]>>(
    () =>
      initialPersistedChat?.chatSources ?? {
        'capire-contratto': [],
        'trovare-informazione': [],
        'verificare-documenti': [],
      }
  );
  const [documentChatSources, setDocumentChatSources] = useState<Record<string, ChatSourceItem[]>>(
    () => initialPersistedChat?.documentChatSources ?? {}
  );
  const [activeChatSessionId, setActiveChatSessionId] = useState<Record<ChatFlowId, string>>(
    () =>
      initialPersistedChat?.activeChatSessionId ?? {
        'capire-contratto': 'session-capire-contratto-init',
        'trovare-informazione': 'session-trovare-informazione-init',
        'verificare-documenti': 'session-verificare-documenti-init',
      }
  );
  const [customChatTitles, setCustomChatTitles] = useState<Record<string, string>>(
    () => initialPersistedChat?.customChatTitles ?? {}
  );
  const [pdfAnnotations, setPdfAnnotations] = useState<Record<string, PdfAnnotationsBundle>>(
    () => loadPersistedPdfAnnotations()
  );
  const [chatHistory, setChatHistory] = useState<ChatHistoryEntry[]>(
    () => initialPersistedChat?.chatHistory ?? []
  );
  const [isChatProcessing, setIsChatProcessing] = useState<boolean>(false);
  const [isChatStreaming, setIsChatStreaming] = useState<boolean>(false);
  const chatAbortControllerRef = useRef<AbortController | null>(null);
  const chatStreamIntervalRef = useRef<number | null>(null);
  const activeStreamFinalizeRef = useRef<(() => void) | null>(null);
  const chatUndoSnapshotsRef = useRef<Map<string, InPlaceSnapshot>>(new Map());
  const captureInPlaceSnapshotRef = useRef<((scope: InPlaceScope) => InPlaceSnapshot) | null>(null);
  const restoreInPlaceSnapshotRef = useRef<
    ((snapshot: InPlaceSnapshot, options?: { silent?: boolean }) => void) | null
  >(null);
  const confirmCalendarProposalRef = useRef<
    | ((
      messageId: string,
      proposalId: string,
      context: { flowId?: ChatFlowId; docId?: string }
    ) => {
      eventId?: string;
      date: string;
      title: string;
      timeLabel: string;
      mode: 'create' | 'update';
      undoSnapshot?: InPlaceSnapshot;
    } | null)
    | null
  >(null);
  const confirmSourceProposalRef = useRef<
    | ((
      messageId: string,
      proposalId: string,
      context: { flowId?: ChatFlowId; docId?: string }
    ) => boolean)
    | null
  >(null);

  // Calendar (synchronized with today's real date)
  const initialTodayIso = useMemo(() => getTodayIso(), []);
  const initialTodayDate = useMemo(() => parseIsoDate(initialTodayIso), [initialTodayIso]);
  const [calendarYear, setCalendarYear] = useState<number>(() => initialTodayDate.getFullYear());
  const [calendarMonth, setCalendarMonth] = useState<number>(() => initialTodayDate.getMonth());
  const [calendarView, setCalendarView] = useState<CalendarViewMode>('week');
  const [calendarCursorDate, setCalendarCursorDate] = useState<string>(initialTodayIso);
  const [todayScrollTick, setTodayScrollTick] = useState<number>(0);
  const [events, setEvents] = useState<CalendarEvent[]>(
    () => initialPersisted?.events ?? INITIAL_CALENDAR_EVENTS
  );
  const [isEventModalOpen, setIsEventModalOpen] = useState<boolean>(false);
  const [eventModalMode, setEventModalMode] = useState<'view' | 'edit' | 'create'>('create');
  const [eventModalType, setEventModalType] = useState<CalendarEventType>('appuntamento');
  const [editingEventId, setEditingEventId] = useState<string | null>(null);
  const [eventModalPrefill, setEventModalPrefill] = useState<EventModalPrefill | null>(null);
  const [selectedCalendarDay, setSelectedCalendarDay] = useState<string | null>(initialTodayIso);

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
  const [undoToast, setUndoToast] = useState<UndoToastState | null>(null);
  const undoTimerRef = useRef<number | null>(null);
  const undoExitTimerRef = useRef<number | null>(null);
  const undoRemainingMsRef = useRef<number>(5000);
  const undoStartedAtRef = useRef<number>(0);
  const undoToastRef = useRef<UndoToastState | null>(null);
  undoToastRef.current = undoToast;
  const [isAnalyzingUpload, setIsAnalyzingUpload] = useState<boolean>(false);
  const [lastUploadedDocumentId, setLastUploadedDocumentId] = useState<string | null>(null);

  useEffect(() => {
    return () => {
      if (undoTimerRef.current !== null) window.clearTimeout(undoTimerRef.current);
      if (undoExitTimerRef.current !== null) window.clearTimeout(undoExitTimerRef.current);
    };
  }, []);

  const dismissUndoToast = useCallback((options?: { finalizeDeletion?: boolean }) => {
    const expiring = undoToastRef.current;
    if (undoTimerRef.current !== null) {
      window.clearTimeout(undoTimerRef.current);
      undoTimerRef.current = null;
    }
    undoRemainingMsRef.current = 0;
    if (options?.finalizeDeletion && expiring && !expiring.exiting) {
      const docsToPurge =
        expiring.payload.kind === 'documents' || expiring.payload.kind === 'folder'
          ? expiring.payload.documents.filter((d) => d.isUserUploaded)
          : [];
      for (const doc of docsToPurge) {
        void deleteDocumentBlob(doc.id);
      }
    }
    if (undoExitTimerRef.current !== null) return;
    setUndoToast((prev) => (prev ? { ...prev, exiting: true } : null));
    undoExitTimerRef.current = window.setTimeout(() => {
      undoExitTimerRef.current = null;
      setUndoToast(null);
    }, 175);
  }, []);

  const pauseUndoToast = useCallback(() => {
    if (undoTimerRef.current === null) return;
    window.clearTimeout(undoTimerRef.current);
    undoTimerRef.current = null;
    const elapsed = Date.now() - undoStartedAtRef.current;
    undoRemainingMsRef.current = Math.max(400, undoRemainingMsRef.current - elapsed);
  }, []);

  const resumeUndoToast = useCallback(() => {
    if (!undoToastRef.current || undoToastRef.current.exiting) return;
    if (undoTimerRef.current !== null) return;
    const remaining = Math.max(400, undoRemainingMsRef.current || 5000);
    undoStartedAtRef.current = Date.now();
    undoTimerRef.current = window.setTimeout(() => {
      undoTimerRef.current = null;
      dismissUndoToast({ finalizeDeletion: true });
    }, remaining);
  }, [dismissUndoToast]);

  const triggerUndoToast = useCallback(
    (message: string, payload: UndoActionPayload) => {
      if (suppressToastsRef.current) return;
      if (undoTimerRef.current !== null) {
        window.clearTimeout(undoTimerRef.current);
        undoTimerRef.current = null;
      }
      if (undoExitTimerRef.current !== null) {
        window.clearTimeout(undoExitTimerRef.current);
        undoExitTimerRef.current = null;
      }
      const next: UndoToastState = {
        id: `undo-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        message,
        durationMs: 5000,
        payload,
      };
      undoRemainingMsRef.current = 5000;
      undoStartedAtRef.current = Date.now();
      setUndoToast(next);
      undoTimerRef.current = window.setTimeout(() => {
        undoTimerRef.current = null;
        dismissUndoToast({ finalizeDeletion: true });
      }, 5000);
    },
    [dismissUndoToast]
  );

  const executeUndo = useCallback(() => {
    const current = undoToastRef.current;
    if (!current) return;
    dismissUndoToast();

    const { payload } = current;
    if (payload.kind === 'documents') {
      setDocuments((prev) => {
        const existingIds = new Set(prev.map((d) => d.id));
        const restored = payload.documents.filter((d) => !existingIds.has(d.id));
        return [...restored, ...prev];
      });
    } else if (payload.kind === 'folder') {
      setFolders((prev) => {
        const existingIds = new Set(prev.map((f) => f.id));
        const restoredFolders = payload.folders.filter((f) => !existingIds.has(f.id));
        return [...prev, ...restoredFolders];
      });
      setDocuments((prev) => {
        const existingIds = new Set(prev.map((d) => d.id));
        const restoredDocs = payload.documents.filter((d) => !existingIds.has(d.id));
        return [...restoredDocs, ...prev];
      });
      setActiveFolderId(payload.previousActiveFolderId);
    } else if (payload.kind === 'calendar-event') {
      setEvents((prev) => {
        if (prev.some((e) => e.id === payload.event.id)) return prev;
        return [...prev, payload.event].sort((a, b) => {
          const d = a.date.localeCompare(b.date);
          if (d !== 0) return d;
          if (a.isAllDay && !b.isAllDay) return -1;
          if (!a.isAllDay && b.isAllDay) return 1;
          return (a.startTime || '').localeCompare(b.startTime || '');
        });
      });
    } else if (payload.kind === 'chat-history') {
      const toRestore = payload.entries ?? (payload.entry ? [payload.entry] : []);
      if (toRestore.length > 0) {
        setChatHistory((prev) => {
          const existingIds = new Set(prev.map((h) => h.id));
          const missing = toRestore.filter((e) => !existingIds.has(e.id));
          if (missing.length === 0) return prev;
          return [...missing, ...prev].sort(
            (a, b) => (b.lastInteractedAt ?? 0) - (a.lastInteractedAt ?? 0)
          );
        });
      }
    } else if (payload.kind === 'document-edit') {
      setDocuments((prev) => {
        const next = prev.map((d) =>
          d.id === payload.docId ? { ...d, ...payload.previousSnapshot } : d
        );
        savePersistedSharedState({
          documents: next,
          folders: stateRef.current.folders,
          events: stateRef.current.events,
        });
        return next;
      });
    } else if (payload.kind === 'chat-sources') {
      if (payload.docId) {
        const targetDocId = payload.docId;
        setDocumentChatSources((prev) => {
          stateRef.current = {
            ...stateRef.current,
            documentChatSources: {
              ...stateRef.current.documentChatSources,
              [targetDocId]: payload.previousSources,
            },
          };
          return { ...prev, [targetDocId]: payload.previousSources };
        });
      } else {
        const targetFlowId = payload.flowId;
        setChatSources((prev) => {
          stateRef.current = {
            ...stateRef.current,
            chatSources: {
              ...stateRef.current.chatSources,
              [targetFlowId]: payload.previousSources,
            },
          };
          setSourceDocIds((prevIds) => ({
            ...prevIds,
            [targetFlowId]: resolveActiveSourceDocIds(
              payload.previousSources,
              stateRef.current.folders,
              stateRef.current.documents
            ),
          }));
          return { ...prev, [targetFlowId]: payload.previousSources };
        });
      }
    } else if (payload.kind === 'chat-turn') {
      if (payload.docId) {
        setDocumentChatThreads((prev) => ({ ...prev, [payload.docId!]: payload.messages }));
      } else if (payload.flowId) {
        setChatThreads((prev) => ({ ...prev, [payload.flowId!]: payload.messages }));
      }
    }
  }, [dismissUndoToast]);

  const toastTimersRef = useRef<Map<string, number>>(new Map());
  const toastExitTimersRef = useRef<Map<string, number>>(new Map());
  const toastsRef = useRef<ToastItem[]>([]);
  toastsRef.current = toasts;

  // Cleanup pending toast timers on unmount
  useEffect(() => {
    const activeTimers = toastTimersRef.current;
    const exitTimers = toastExitTimersRef.current;
    return () => {
      activeTimers.forEach((timerId) => window.clearTimeout(timerId));
      activeTimers.clear();
      exitTimers.forEach((timerId) => window.clearTimeout(timerId));
      exitTimers.clear();
    };
  }, []);

  const dismissToast = useCallback((toastId: string) => {
    const existingTimer = toastTimersRef.current.get(toastId);
    if (existingTimer !== undefined) {
      window.clearTimeout(existingTimer);
      toastTimersRef.current.delete(toastId);
    }

    // Prevent duplicate exit timers
    if (toastExitTimersRef.current.has(toastId)) return;

    setToasts((prev) =>
      prev.some((t) => t.id === toastId)
        ? prev.map((t) => (t.id === toastId ? { ...t, exiting: true } : t))
        : prev
    );

    const exitTimer = window.setTimeout(() => {
      toastExitTimersRef.current.delete(toastId);
      setToasts((prev) => prev.filter((t) => t.id !== toastId));
    }, 180);
    toastExitTimersRef.current.set(toastId, exitTimer);
  }, []);

  const showToast = useCallback(
    (
      message: string,
      tone: ToastTone = 'success',
      options?: { groupKey?: string; durationMs?: number }
    ) => {
      if (suppressToastsRef.current) return;
      const durationMs = options?.durationMs ?? 2800;
      const groupKey = options?.groupKey;
      const nowMs = Date.now();

      // If a non-exiting toast with the same groupKey exists, update it in place atomically
      if (groupKey) {
        const existing = toastsRef.current.find((t) => t.groupKey === groupKey && !t.exiting);
        if (existing) {
          const oldTimer = toastTimersRef.current.get(existing.id);
          if (oldTimer !== undefined) {
            window.clearTimeout(oldTimer);
          }
          setToasts((prev) =>
            prev.map((t) =>
              t.id === existing.id
                ? { ...t, message, tone, exiting: false, createdAt: nowMs }
                : t
            )
          );
          const refreshedTimer = window.setTimeout(() => {
            dismissToast(existing.id);
          }, durationMs);
          toastTimersRef.current.set(existing.id, refreshedTimer);
          return;
        }
      }

      const id = `toast-${nowMs}-${Math.random().toString(36).slice(2, 6)}`;
      const nextToast: ToastItem = {
        id,
        message,
        tone,
        ...(groupKey ? { groupKey } : {}),
        createdAt: nowMs,
      };

      // Append newest at bottom (chronological order: oldest top -> newest bottom)
      // Cap active non-exiting toasts at 3, gracefully exiting the oldest if exceeded
      const activeIds = toastsRef.current.filter((t) => !t.exiting).map((t) => t.id);
      if (activeIds.length >= 3) {
        const oldestId = activeIds[0];
        dismissToast(oldestId);
      }

      setToasts((prev) => [...prev, nextToast]);
      const timer = window.setTimeout(() => {
        dismissToast(id);
      }, durationMs);
      toastTimersRef.current.set(id, timer);
    },
    [dismissToast]
  );

  // --- Navigation & Chrome Tab Actions (with Per-Tab View State Isolation) ---
  interface TabViewState {
    activeFolderId: string | null;
    librarySearchQuery: string;
    archiveSortBy: ArchiveSortBy;
    archiveSortOrder: ArchiveSortOrder;
    archiveFavoritesOnly: boolean;
    selectedDocumentIds: string[];
    selectedDocumentId: string | null;
    shareDocumentIds: string[] | null;
    calendarView: CalendarViewMode;
    calendarCursorDate: string;
    calendarYear: number;
    calendarMonth: number;
    selectedCalendarDay: string | null;
    isEventModalOpen: boolean;
    eventModalMode: 'view' | 'edit' | 'create';
    eventModalType: CalendarEventType;
    editingEventId: string | null;
    eventModalPrefill: EventModalPrefill | null;
    isFilePickerOpen: boolean;
  }

  const createCleanTabViewState = useCallback(
    (overrides?: Partial<TabViewState>): TabViewState => {
      const todayIso = getTodayIso();
      const todayDt = parseIsoDate(todayIso);
      return {
        activeFolderId: null,
        librarySearchQuery: '',
        archiveSortBy: 'archivedAt',
        archiveSortOrder: 'desc',
        archiveFavoritesOnly: false,
        selectedDocumentIds: [],
        selectedDocumentId: null,
        shareDocumentIds: null,
        calendarView: 'week',
        calendarCursorDate: todayIso,
        calendarYear: todayDt.getFullYear(),
        calendarMonth: todayDt.getMonth(),
        selectedCalendarDay: todayIso,
        isEventModalOpen: false,
        eventModalMode: 'create',
        eventModalType: 'appuntamento',
        editingEventId: null,
        eventModalPrefill: null,
        isFilePickerOpen: false,
        ...overrides,
      };
    },
    []
  );

  const tabViewStateRef = useRef<Record<string, TabViewState>>({});

  const saveTabViewState = useCallback((tabId: string) => {
    const cur = stateRef.current;
    tabViewStateRef.current[tabId] = {
      activeFolderId: cur.activeFolderId,
      librarySearchQuery: cur.librarySearchQuery,
      archiveSortBy: cur.archiveSortBy,
      archiveSortOrder: cur.archiveSortOrder,
      archiveFavoritesOnly: cur.archiveFavoritesOnly,
      selectedDocumentIds: [...cur.selectedDocumentIds],
      selectedDocumentId: cur.selectedDocumentId,
      shareDocumentIds: cur.shareDocumentIds ? [...cur.shareDocumentIds] : null,
      calendarView: cur.calendarView,
      calendarCursorDate: cur.calendarCursorDate,
      calendarYear: cur.calendarYear,
      calendarMonth: cur.calendarMonth,
      selectedCalendarDay: cur.selectedCalendarDay,
      isEventModalOpen: cur.isEventModalOpen,
      eventModalMode: cur.eventModalMode ?? 'create',
      eventModalType: cur.eventModalType,
      editingEventId: cur.editingEventId,
      eventModalPrefill: cur.eventModalPrefill ? { ...cur.eventModalPrefill } : null,
      isFilePickerOpen: cur.isFilePickerOpen,
    };
  }, []);

  const applyTabViewState = useCallback((snapshot: TabViewState) => {
    const liveFolders = stateRef.current.folders;
    const liveDocs = stateRef.current.documents;
    const liveEvents = stateRef.current.events;

    const validFolderId =
      snapshot.activeFolderId && liveFolders.some((f) => f.id === snapshot.activeFolderId)
        ? snapshot.activeFolderId
        : null;
    const validSelectedDocId =
      snapshot.selectedDocumentId && liveDocs.some((d) => d.id === snapshot.selectedDocumentId)
        ? snapshot.selectedDocumentId
        : null;
    const validSelectedDocIds = snapshot.selectedDocumentIds.filter((id) =>
      liveDocs.some((d) => d.id === id)
    );
    const validShareDocIds = snapshot.shareDocumentIds
      ? snapshot.shareDocumentIds.filter((id) => liveDocs.some((d) => d.id === id))
      : null;
    const safeShareDocIds =
      validShareDocIds && validShareDocIds.length > 0 ? validShareDocIds : null;
    const validEditingEventId =
      snapshot.editingEventId && liveEvents.some((ev) => ev.id === snapshot.editingEventId)
        ? snapshot.editingEventId
        : null;
    const validEventModalOpen =
      snapshot.isEventModalOpen && (snapshot.eventModalMode === 'create' || Boolean(validEditingEventId));

    setActiveFolderId(validFolderId);
    setLibrarySearchQuery(snapshot.librarySearchQuery);
    setArchiveSortByState(snapshot.archiveSortBy);
    setArchiveSortOrderState(snapshot.archiveSortOrder);
    setArchiveFavoritesOnly(snapshot.archiveFavoritesOnly);
    setSelectedDocumentIds(validSelectedDocIds);
    setSelectedDocumentId(validSelectedDocId);
    setShareDocumentIds(safeShareDocIds);
    setCalendarView(snapshot.calendarView);
    setCalendarCursorDate(snapshot.calendarCursorDate);
    setCalendarYear(snapshot.calendarYear);
    setCalendarMonth(snapshot.calendarMonth);
    setSelectedCalendarDay(snapshot.selectedCalendarDay);
    setIsEventModalOpen(validEventModalOpen);
    setEventModalMode(snapshot.eventModalMode);
    setEventModalType(snapshot.eventModalType);
    setEditingEventId(validEditingEventId);
    setEventModalPrefill(validEventModalOpen ? snapshot.eventModalPrefill : null);
    setIsFilePickerOpen(snapshot.isFilePickerOpen);

    stateRef.current = {
      ...stateRef.current,
      activeFolderId: validFolderId,
      librarySearchQuery: snapshot.librarySearchQuery,
      archiveSortBy: snapshot.archiveSortBy,
      archiveSortOrder: snapshot.archiveSortOrder,
      archiveFavoritesOnly: snapshot.archiveFavoritesOnly,
      selectedDocumentIds: validSelectedDocIds,
      selectedDocumentId: validSelectedDocId,
      shareDocumentIds: safeShareDocIds,
      calendarView: snapshot.calendarView,
      calendarCursorDate: snapshot.calendarCursorDate,
      calendarYear: snapshot.calendarYear,
      calendarMonth: snapshot.calendarMonth,
      selectedCalendarDay: snapshot.selectedCalendarDay,
      isEventModalOpen: validEventModalOpen,
      eventModalMode: snapshot.eventModalMode,
      eventModalType: snapshot.eventModalType,
      editingEventId: validEditingEventId,
      eventModalPrefill: validEventModalOpen ? snapshot.eventModalPrefill : null,
      isFilePickerOpen: snapshot.isFilePickerOpen,
    };
  }, []);

  const tabHistoryRef = useRef<
    Record<
      string,
      Array<{
        route: string;
        title: string;
        icon: AppTab['icon'];
        params?: Record<string, unknown>;
      }>
    >
  >({});

  const isValidFullScreenRoute = useCallback(
    (route: string, docs: DocumentItem[]): boolean => {
      const cleanPath = route.split('?')[0];
      if (cleanPath in ROUTE_META) return true;
      if (cleanPath.startsWith('/archive/folder/')) return true;
      if (cleanPath.startsWith('/archive/document/')) {
        const docId = decodeURIComponent(cleanPath.slice('/archive/document/'.length));
        return Boolean(docId) && docs.some((d) => d.id === docId);
      }
      if (cleanPath.startsWith('/document/')) {
        const docId = decodeURIComponent(cleanPath.slice('/document/'.length));
        return Boolean(docId) && docs.some((d) => d.id === docId);
      }
      if (cleanPath.startsWith('/chat/doc/')) {
        const docId = cleanPath.slice('/chat/doc/'.length);
        return Boolean(docId) && docs.some((d) => d.id === docId);
      }
      return false;
    },
    []
  );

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

        const currentTab = prev.find((t) => t.id === activeTabId);
        if (
          currentTab &&
          currentTab.route !== route &&
          isValidFullScreenRoute(currentTab.route, stateRef.current.documents)
        ) {
          const stack = tabHistoryRef.current[currentTab.id] ?? [];
          const last = stack[stack.length - 1];
          if (!last || last.route !== currentTab.route) {
            tabHistoryRef.current[currentTab.id] = [
              ...stack.slice(-49),
              {
                route: currentTab.route,
                title: currentTab.title,
                icon: currentTab.icon,
                params: currentTab.params,
              },
            ];
          }
        }

        return prev.map((t) =>
          t.id === activeTabId
            ? { ...t, title, route, icon, ...(params ? { params } : { params: undefined }) }
            : t
        );
      });
      if (route === '/archive') {
        setActiveFolderId(null);
        setSelectedDocumentId(null);
        setLibrarySearchQuery('');
        setSelectedDocumentIds([]);
        stateRef.current = {
          ...stateRef.current,
          activeFolderId: null,
          selectedDocumentId: null,
          librarySearchQuery: '',
          selectedDocumentIds: [],
        };
      }
      navigate(route);
    },
    [activeTabId, isValidFullScreenRoute, navigate]
  );

  const goBack = useCallback(() => {
    const currentTab = stateRef.current.tabs.find((t) => t.id === activeTabId);
    const currentRoutePath = currentTab?.route ?? location.pathname;
    const docs = stateRef.current.documents;

    const stack = currentTab ? [...(tabHistoryRef.current[currentTab.id] ?? [])] : [];
    let target:
      | {
        route: string;
        title: string;
        icon: AppTab['icon'];
        params?: Record<string, unknown>;
      }
      | undefined;

    while (stack.length > 0) {
      const candidate = stack.pop()!;
      if (
        candidate.route !== currentRoutePath &&
        isValidFullScreenRoute(candidate.route, docs)
      ) {
        target = candidate;
        break;
      }
    }

    if (currentTab) {
      tabHistoryRef.current[currentTab.id] = stack;
    }

    const fallback = { route: '/', title: 'Home', icon: 'home' as const };
    const dest = target ?? fallback;

    setTabs((prev) =>
      prev.map((t) =>
        t.id === activeTabId
          ? {
            ...t,
            title: dest.title,
            route: dest.route,
            icon: dest.icon,
            params: 'params' in dest ? dest.params : undefined,
          }
          : t
      )
    );
    navigate(dest.route);
  }, [activeTabId, isValidFullScreenRoute, location.pathname, navigate]);

  const switchTab = useCallback(
    (tabId: string) => {
      if (tabId === activeTabId) return;
      const target = stateRef.current.tabs.find((t) => t.id === tabId);
      if (!target) return;

      saveTabViewState(activeTabId);

      const saved = tabViewStateRef.current[target.id] ?? createCleanTabViewState();
      const restored: TabViewState = { ...saved };
      if (target.route === '/archive') {
        restored.activeFolderId = null;
        restored.selectedDocumentId = null;
      } else if (target.route.startsWith('/archive/folder/')) {
        restored.activeFolderId = decodeURIComponent(
          target.route.slice('/archive/folder/'.length)
        );
        restored.selectedDocumentId = null;
      } else if (target.route.startsWith('/archive/document/')) {
        const docId = decodeURIComponent(target.route.slice('/archive/document/'.length));
        const matchedDoc = stateRef.current.documents.find((d) => d.id === docId);
        restored.selectedDocumentId = matchedDoc ? matchedDoc.id : null;
        if (matchedDoc) restored.activeFolderId = matchedDoc.folderId;
      }

      applyTabViewState(restored);
      stateRef.current = { ...stateRef.current, activeTabId: target.id };
      setActiveTabId(target.id);
      navigate(target.route, { replace: true });
    },
    [activeTabId, applyTabViewState, createCleanTabViewState, navigate, saveTabViewState]
  );

  const openNewTab = useCallback(
    (initialRoute = '/'): AppTab => {
      saveTabViewState(activeTabId);

      const meta = ROUTE_META[initialRoute] ?? { title: 'Home', icon: 'home' as const };
      const newTab: AppTab = {
        id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: meta.title,
        route: initialRoute,
        icon: meta.icon,
      };

      const cleanState = createCleanTabViewState();
      tabViewStateRef.current[newTab.id] = cleanState;
      applyTabViewState(cleanState);

      stateRef.current = { ...stateRef.current, activeTabId: newTab.id };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      navigate(initialRoute);
      return newTab;
    },
    [activeTabId, applyTabViewState, createCleanTabViewState, navigate, saveTabViewState]
  );

  const closeTab = useCallback(
    (targetTabId?: string) => {
      const idToClose = targetTabId ?? activeTabId;
      const prevTabs = stateRef.current.tabs;
      const idx = prevTabs.findIndex((t) => t.id === idToClose);
      if (idx === -1) return;

      delete tabHistoryRef.current[idToClose];
      delete tabViewStateRef.current[idToClose];

      // If closing the last remaining tab, always open a fresh clean Home tab
      if (prevTabs.length <= 1) {
        const freshHome: AppTab = {
          id: `tab-home-${Date.now()}`,
          title: 'Home',
          route: '/',
          icon: 'home',
        };
        const cleanState = createCleanTabViewState();
        tabViewStateRef.current[freshHome.id] = cleanState;
        applyTabViewState(cleanState);
        stateRef.current = { ...stateRef.current, activeTabId: freshHome.id };
        setTabs([freshHome]);
        setActiveTabId(freshHome.id);
        navigate('/');
        return;
      }

      const nextTabs = prevTabs.filter((t) => t.id !== idToClose);
      setTabs(nextTabs);

      if (activeTabId === idToClose) {
        // Chrome rule: activate right-adjacent tab if it exists, otherwise left-adjacent
        const nextActive = nextTabs[idx] ?? nextTabs[idx - 1] ?? nextTabs[0];
        const restored = tabViewStateRef.current[nextActive.id] ?? createCleanTabViewState();
        applyTabViewState(restored);
        stateRef.current = { ...stateRef.current, activeTabId: nextActive.id };
        setActiveTabId(nextActive.id);
        navigate(nextActive.route, { replace: true });
      }
    },
    [activeTabId, applyTabViewState, createCleanTabViewState, navigate]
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

  // --- Library Actions (synchronized with /archive, /archive/folder/:folderId, /archive/document/:docId) ---
  const setActiveFolderIdWithFeedback = useCallback(
    (folderId: string | null) => {
      setActiveFolderId(folderId);
      if (
        location.pathname === '/archive' ||
        location.pathname.startsWith('/archive/folder/')
      ) {
        const nextRoute = folderId
          ? `/archive/folder/${encodeURIComponent(folderId)}`
          : '/archive';
        if (location.pathname !== nextRoute) {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === activeTabId ? { ...t, route: nextRoute } : t
            )
          );
          navigate(nextRoute);
        }
      }
    },
    [activeTabId, location.pathname, navigate]
  );

  const openDocumentModal = useCallback(
    (docId: string) => {
      setSelectedDocumentId(docId);
      const archivedDoc = stateRef.current.documents.find((d) => d.id === docId);
      if (archivedDoc && location.pathname.startsWith('/archive')) {
        const docRoute = `/archive/document/${encodeURIComponent(docId)}`;
        if (location.pathname !== docRoute) {
          setTabs((prev) =>
            prev.map((t) =>
              t.id === activeTabId ? { ...t, route: docRoute } : t
            )
          );
          navigate(docRoute);
        }
      }
    },
    [activeTabId, location.pathname, navigate]
  );

  const closeDocumentModal = useCallback(() => {
    setSelectedDocumentId(null);
    if (location.pathname.startsWith('/archive/document/')) {
      const folderId = stateRef.current.activeFolderId;
      const returnRoute = folderId
        ? `/archive/folder/${encodeURIComponent(folderId)}`
        : '/archive';
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTabId ? { ...t, route: returnRoute } : t
        )
      );
      navigate(returnRoute);
    }
  }, [activeTabId, location.pathname, navigate]);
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
      const nextFolders = [...stateRef.current.folders, created];
      stateRef.current = { ...stateRef.current, folders: nextFolders };
      setFolders(nextFolders);
      showToast(`Cartella creata: ${created.name}`, 'success');
      return created;
    },
    [showToast]
  );

  const renameFolder = useCallback(
    (folderId: string, newName: string) => {
      const cleaned = newName.trim();
      if (!cleaned) return;
      const nextFolders = stateRef.current.folders.map((f) =>
        f.id === folderId ? { ...f, name: cleaned } : f
      );
      stateRef.current = { ...stateRef.current, folders: nextFolders };
      setFolders(nextFolders);
      showToast(`Cartella rinominata in "${cleaned}"`, 'success');
    },
    [showToast]
  );

  const updateFolderColor = useCallback(
    (folderId: string, color: string) => {
      const cleaned = color.trim();
      if (!cleaned) return;
      const target = stateRef.current.folders.find((f) => f.id === folderId);
      const nextFolders = stateRef.current.folders.map((f) =>
        f.id === folderId ? { ...f, color: cleaned } : f
      );
      stateRef.current = { ...stateRef.current, folders: nextFolders };
      setFolders(nextFolders);
      savePersistedSharedState({
        documents: stateRef.current.documents,
        folders: nextFolders,
        events: stateRef.current.events,
      });
      if (target) {
        showToast(`Colore aggiornato per "${target.name}"`, 'success');
      }
    },
    [showToast]
  );

  const deleteFolder = useCallback(
    (folderId: string) => {
      const liveFolders = stateRef.current.folders;
      const liveDocs = stateRef.current.documents;
      const target = liveFolders.find((f) => f.id === folderId);
      if (!target) return;

      // Recursively collect this folder and every nested descendant folder
      const deletedFolderIds = new Set<string>([folderId]);
      const queue: string[] = [folderId];
      while (queue.length > 0) {
        const currId = queue.shift()!;
        for (const f of liveFolders) {
          if (f.parentId === currId && !deletedFolderIds.has(f.id)) {
            deletedFolderIds.add(f.id);
            queue.push(f.id);
          }
        }
      }

      const removedFolders = liveFolders.filter((f) => deletedFolderIds.has(f.id));
      const removedDocuments = liveDocs.filter(
        (d) => d.folderId !== null && deletedFolderIds.has(d.folderId)
      );
      const removedDocIds = new Set(removedDocuments.map((d) => d.id));
      const previousActiveFolderId = activeFolderId;
      const fallbackParent = target.parentId ?? null;

      const nextFolders = liveFolders.filter((f) => !deletedFolderIds.has(f.id));
      const nextDocs = liveDocs.filter((d) => !removedDocIds.has(d.id));
      stateRef.current = { ...stateRef.current, folders: nextFolders, documents: nextDocs };

      setFolders(nextFolders);
      setDocuments(nextDocs);
      setSelectedDocumentIds((prev) => prev.filter((id) => !removedDocIds.has(id)));
      setSelectedDocumentId((curr) => (curr && removedDocIds.has(curr) ? null : curr));
      setActiveFolderId((curr) => (curr && deletedFolderIds.has(curr) ? fallbackParent : curr));
      if (removedDocIds.size > 0) {
        setChatSources((prev) => {
          const next = { ...prev };
          (Object.keys(next) as ChatFlowId[]).forEach((fid) => {
            next[fid] = (next[fid] ?? []).filter((s) => !removedDocIds.has(s.docId ?? s.id));
          });
          return next;
        });
        setDocumentChatSources((prev) => {
          const next: Record<string, ChatSourceItem[]> = {};
          for (const [k, list] of Object.entries(prev)) {
            next[k] = list.filter((s) => !removedDocIds.has(s.docId ?? s.id));
          }
          return next;
        });
        setSourceDocIds((prev) => ({
          'capire-contratto': (prev['capire-contratto'] ?? []).filter((id) => !removedDocIds.has(id)),
          'trovare-informazione': (prev['trovare-informazione'] ?? []).filter((id) => !removedDocIds.has(id)),
          'verificare-documenti': (prev['verificare-documenti'] ?? []).filter((id) => !removedDocIds.has(id)),
        }));
        setEvents((prev) =>
          prev.map((ev) =>
            ev.attachments && ev.attachments.some((a) => a.documentId && removedDocIds.has(a.documentId))
              ? { ...ev, attachments: ev.attachments.filter((a) => !a.documentId || !removedDocIds.has(a.documentId)) }
              : ev
          )
        );
      }
      if (
        (location.pathname.startsWith('/archive/folder/') &&
          deletedFolderIds.has(decodeURIComponent(location.pathname.slice('/archive/folder/'.length)))) ||
        (location.pathname.startsWith('/archive/document/') &&
          removedDocIds.has(decodeURIComponent(location.pathname.slice('/archive/document/'.length))))
      ) {
        navigate('/archive', { replace: true });
      }

      triggerUndoToast(`Cartella "${target.name}" eliminata`, {
        kind: 'folder',
        folders: removedFolders,
        documents: removedDocuments,
        previousActiveFolderId,
      });
    },
    [activeFolderId, location.pathname, navigate, triggerUndoToast]
  );

  const deleteDocuments = useCallback(
    (docIds: string[]) => {
      if (docIds.length === 0) return;
      const idSet = new Set(docIds);
      const liveDocs = stateRef.current.documents;
      const removed = liveDocs.filter((d) => idSet.has(d.id));
      if (removed.length === 0) return;

      const nextDocs = liveDocs.filter((d) => !idSet.has(d.id));
      stateRef.current = { ...stateRef.current, documents: nextDocs };
      setDocuments(nextDocs);
      setSelectedDocumentIds((prev) => prev.filter((id) => !idSet.has(id)));
      setSelectedDocumentId((curr) => (curr && idSet.has(curr) ? null : curr));
      setChatSources((prev) => {
        const next = { ...prev };
        (Object.keys(next) as ChatFlowId[]).forEach((fid) => {
          next[fid] = (next[fid] ?? []).filter((s) => !idSet.has(s.docId ?? s.id));
        });
        return next;
      });
      setDocumentChatSources((prev) => {
        const next: Record<string, ChatSourceItem[]> = {};
        for (const [k, list] of Object.entries(prev)) {
          next[k] = list.filter((s) => !idSet.has(s.docId ?? s.id));
        }
        return next;
      });
      setSourceDocIds((prev) => ({
        'capire-contratto': (prev['capire-contratto'] ?? []).filter((id) => !idSet.has(id)),
        'trovare-informazione': (prev['trovare-informazione'] ?? []).filter((id) => !idSet.has(id)),
        'verificare-documenti': (prev['verificare-documenti'] ?? []).filter((id) => !idSet.has(id)),
      }));
      setEvents((prev) =>
        prev.map((ev) =>
          ev.attachments && ev.attachments.some((a) => a.documentId && idSet.has(a.documentId))
            ? { ...ev, attachments: ev.attachments.filter((a) => !a.documentId || !idSet.has(a.documentId)) }
            : ev
        )
      );
      if (
        location.pathname.startsWith('/archive/document/') &&
        idSet.has(decodeURIComponent(location.pathname.slice('/archive/document/'.length)))
      ) {
        navigate('/archive', { replace: true });
      }

      triggerUndoToast(
        removed.length === 1
          ? `Documento "${removed[0].name}" eliminato`
          : `${removed.length} documenti eliminati`,
        {
          kind: 'documents',
          documents: removed,
        }
      );
    },
    [location.pathname, navigate, triggerUndoToast]
  );

  const moveFolder = useCallback(
    (folderId: string, targetParentId: string | null): boolean => {
      if (folderId === targetParentId) {
        showToast('Non puoi spostare una cartella dentro sé stessa', 'warning');
        return false;
      }
      const liveFolders = stateRef.current.folders;
      let cursor = targetParentId;
      while (cursor) {
        if (cursor === folderId) {
          showToast('Non puoi spostare una cartella dentro una sua sottocartella', 'warning');
          return false;
        }
        const parent = liveFolders.find((f) => f.id === cursor);
        cursor = parent?.parentId ?? null;
      }
      const moving = liveFolders.find((f) => f.id === folderId);
      const dest = targetParentId ? liveFolders.find((f) => f.id === targetParentId) : null;
      const nextFolders = liveFolders.map((f) =>
        f.id === folderId ? { ...f, parentId: targetParentId } : f
      );
      stateRef.current = { ...stateRef.current, folders: nextFolders };
      setFolders(nextFolders);
      if (moving) {
        showToast(
          `Cartella "${moving.name}" spostata in ${dest ? dest.name : 'Archivio'}`,
          'success'
        );
      }
      return true;
    },
    [showToast]
  );

  const moveDocument = useCallback(
    (docId: string, targetFolderId: string | null, options?: { silentToast?: boolean }) => {
      const doc = stateRef.current.documents.find((d) => d.id === docId);
      if (doc && doc.folderId === targetFolderId) return;
      const dest = targetFolderId
        ? stateRef.current.folders.find((f) => f.id === targetFolderId)
        : null;
      const nextDocs = stateRef.current.documents.map((d) =>
        d.id === docId ? { ...d, folderId: targetFolderId } : d
      );
      stateRef.current = { ...stateRef.current, documents: nextDocs };
      setDocuments(nextDocs);
      savePersistedSharedState({
        documents: nextDocs,
        folders: stateRef.current.folders,
        events: stateRef.current.events,
      });
      if (doc && !options?.silentToast) {
        showToast(
          `"${doc.name}" spostato in ${dest ? dest.name : 'Archivio'}`,
          'success'
        );
      }
    },
    [showToast]
  );

  const moveDocuments = useCallback(
    (docIds: string[], targetFolderId: string | null): DocumentItem[] => {
      if (docIds.length === 0) return [];
      const idSet = new Set(docIds);
      const matched = stateRef.current.documents.filter((d) => idSet.has(d.id));
      if (matched.length === 0) return [];
      const nextDocs = stateRef.current.documents.map((d) =>
        idSet.has(d.id) ? { ...d, folderId: targetFolderId } : d
      );
      stateRef.current = { ...stateRef.current, documents: nextDocs };
      setDocuments(nextDocs);
      savePersistedSharedState({
        documents: nextDocs,
        folders: stateRef.current.folders,
        events: stateRef.current.events,
      });
      const dest = targetFolderId
        ? stateRef.current.folders.find((f) => f.id === targetFolderId)
        : null;
      showToast(
        matched.length === 1
          ? `"${matched[0].name}" spostato in ${dest ? dest.name : 'Archivio'}`
          : `${matched.length} documenti spostati in ${dest ? dest.name : 'Archivio'}`,
        'success'
      );
      return matched;
    },
    [showToast]
  );

  const setDocumentFavorite = useCallback(
    (docId: string, isFavorite: boolean): DocumentItem | null => {
      const target = stateRef.current.documents.find((d) => d.id === docId);
      if (!target) return null;
      const updatedDoc: DocumentItem = { ...target, isFavorite };
      const nextDocs = stateRef.current.documents.map((d) =>
        d.id === docId ? updatedDoc : d
      );
      stateRef.current = { ...stateRef.current, documents: nextDocs };
      setDocuments(nextDocs);
      savePersistedSharedState({
        documents: nextDocs,
        folders: stateRef.current.folders,
        events: stateRef.current.events,
      });
      showToast(
        isFavorite
          ? `"${target.name}" aggiunto ai preferiti`
          : `"${target.name}" rimosso dai preferiti`,
        'info'
      );
      return updatedDoc;
    },
    [showToast]
  );

  const renameDocument = useCallback(
    (docId: string, newTitle: string): DocumentItem | null => {
      const cleaned = newTitle.trim();
      if (!cleaned) return null;
      const target = stateRef.current.documents.find((d) => d.id === docId);
      if (!target) return null;
      const updatedDoc: DocumentItem = { ...target, name: cleaned };
      const nextDocs = stateRef.current.documents.map((d) =>
        d.id === docId ? updatedDoc : d
      );
      stateRef.current = { ...stateRef.current, documents: nextDocs };
      setDocuments(nextDocs);
      savePersistedSharedState({
        documents: nextDocs,
        folders: stateRef.current.folders,
        events: stateRef.current.events,
      });
      showToast(`Documento rinominato in "${cleaned}"`, 'success');
      return updatedDoc;
    },
    [showToast]
  );

  const updateDocumentMetadata = useCallback(
    (
      docId: string,
      updates: {
        expirationDate?: string | null;
        category?: string;
        iconType?: 'contract' | 'identity' | 'generic';
        updatedAt?: string;
      }
    ): DocumentItem | null => {
      const target = stateRef.current.documents.find((d) => d.id === docId);
      if (!target) return null;
      const updatedDoc: DocumentItem = {
        ...target,
        ...('expirationDate' in updates
          ? {
            expirationDate: updates.expirationDate ?? null,
            expiryDate: updates.expirationDate ?? null,
          }
          : {}),
        ...(updates.category ? { category: updates.category, property: updates.category } : {}),
        ...(updates.iconType ? { iconType: updates.iconType } : {}),
        ...(updates.updatedAt ? { updatedAt: updates.updatedAt } : {}),
      };
      const nextDocs = stateRef.current.documents.map((d) =>
        d.id === docId ? updatedDoc : d
      );
      stateRef.current = { ...stateRef.current, documents: nextDocs };
      setDocuments(nextDocs);
      savePersistedSharedState({
        documents: nextDocs,
        folders: stateRef.current.folders,
        events: stateRef.current.events,
      });
      showToast(`Metadati aggiornati per "${target.name}"`, 'success');
      return updatedDoc;
    },
    [showToast]
  );

  const updateDocumentOverview = useCallback(
    (docId: string, newOverview: string): DocumentItem | null => {
      const cleaned = newOverview.trim();
      if (!cleaned) return null;
      const target = stateRef.current.documents.find((d) => d.id === docId);
      if (!target) return null;
      const updatedDoc: DocumentItem = {
        ...target,
        summary: cleaned,
        excerptBody: cleaned,
      };
      const nextDocs = stateRef.current.documents.map((d) =>
        d.id === docId ? updatedDoc : d
      );
      stateRef.current = { ...stateRef.current, documents: nextDocs };
      setDocuments(nextDocs);
      savePersistedSharedState({
        documents: nextDocs,
        folders: stateRef.current.folders,
        events: stateRef.current.events,
      });
      showToast(`Riepilogo AI aggiornato per "${target.name}"`, 'success');
      return updatedDoc;
    },
    [showToast]
  );

  const updateDocumentContent = useCallback(
    (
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
    ): DocumentItem | null => {
      const target = stateRef.current.documents.find((d) => d.id === docId);
      if (!target) return null;

      const previousSnapshot: Partial<DocumentItem> = {
        name: target.name,
        category: target.category,
        expirationDate: target.expirationDate,
        expiryDate: target.expiryDate,
        expirationLabel: target.expirationLabel,
        property: target.property,
        summary: target.summary,
        excerptBody: target.excerptBody,
        extractedText: target.extractedText,
        highlightedClause: target.highlightedClause,
      };

      const nextName = updates.name !== undefined ? updates.name.trim() || target.name : target.name;
      const nextExpiry =
        'expirationDate' in updates ? (updates.expirationDate ?? null) : target.expirationDate;

      const updatedDoc: DocumentItem = {
        ...target,
        ...updates,
        name: nextName,
        expirationDate: nextExpiry,
        expiryDate: nextExpiry,
        ...(updates.summary !== undefined ? { excerptBody: updates.summary } : {}),
        updatedAt: new Intl.DateTimeFormat('it-IT', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(new Date()),
      };

      const nextDocs = stateRef.current.documents.map((d) =>
        d.id === docId ? updatedDoc : d
      );
      stateRef.current = { ...stateRef.current, documents: nextDocs };
      setDocuments(nextDocs);
      savePersistedSharedState({
        documents: nextDocs,
        folders: stateRef.current.folders,
        events: stateRef.current.events,
      });
      triggerUndoToast(`Modifiche salvate in "${updatedDoc.name}"`, {
        kind: 'document-edit',
        docId,
        previousSnapshot,
      });
      return updatedDoc;
    },
    [triggerUndoToast]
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
  const SORT_LABELS_IT: Record<ArchiveSortBy, string> = useMemo(
    () => ({
      archivedAt: 'Data di archiviazione',
      expirationDate: 'Data di scadenza',
      name: 'Nome',
    }),
    []
  );

  const setArchiveSortBy = useCallback(
    (by: ArchiveSortBy) => {
      const currentOrder = stateRef.current.archiveSortOrder;
      setArchiveSortByState(by);
      showToast(
        `Ordinamento: ${SORT_LABELS_IT[by]} (${currentOrder === 'asc' ? 'crescente' : 'decrescente'})`,
        'info',
        { groupKey: 'archive-sort' }
      );
    },
    [SORT_LABELS_IT, showToast]
  );

  const toggleArchiveSortOrder = useCallback(() => {
    const nextOrder: ArchiveSortOrder =
      stateRef.current.archiveSortOrder === 'asc' ? 'desc' : 'asc';
    const currentBy = stateRef.current.archiveSortBy;
    setArchiveSortOrderState(nextOrder);
    showToast(
      `Ordinamento: ${SORT_LABELS_IT[currentBy]} (${nextOrder === 'asc' ? 'crescente' : 'decrescente'})`,
      'info',
      { groupKey: 'archive-sort' }
    );
  }, [SORT_LABELS_IT, showToast]);

  const setArchiveSort = useCallback(
    (by: ArchiveSortBy, order: ArchiveSortOrder) => {
      setArchiveSortByState(by);
      setArchiveSortOrderState(order);
      showToast(
        `Ordinamento: ${SORT_LABELS_IT[by]} (${order === 'asc' ? 'crescente' : 'decrescente'})`,
        'info',
        { groupKey: 'archive-sort' }
      );
    },
    [SORT_LABELS_IT, showToast]
  );

  const toggleSelectDocument = useCallback((docId: string) => {
    setSelectedDocumentIds((prev) =>
      prev.includes(docId) ? prev.filter((id) => id !== docId) : [...prev, docId]
    );
  }, []);

  const clearSelectedDocuments = useCallback(() => setSelectedDocumentIds([]), []);

  const setHighlightedArchiveDocIds = useCallback((docIds: string[], badge = 'Nuovo') => {
    setHighlightedArchiveBadgeState(badge);
    setHighlightedArchiveDocIdsState(docIds);
  }, []);

  const setHighlightedArchiveFolderIds = useCallback((folderIds: string[], badge = 'Aggiornato') => {
    setHighlightedArchiveBadgeState(badge);
    setHighlightedArchiveFolderIdsState(folderIds);
  }, []);

  const clearHighlightedArchiveDocs = useCallback(() => {
    setHighlightedArchiveDocIdsState((prev) => (prev.length === 0 ? prev : []));
  }, []);

  const clearHighlightedArchiveItems = useCallback(() => {
    setHighlightedArchiveDocIdsState((prev) => (prev.length === 0 ? prev : []));
    setHighlightedArchiveFolderIdsState((prev) => (prev.length === 0 ? prev : []));
  }, []);

  const setHighlightedCalendarEventIds = useCallback((eventIds: string[]) => {
    setHighlightedCalendarEventIdsState(eventIds);
  }, []);

  const clearHighlightedCalendarEvents = useCallback(() => {
    setHighlightedCalendarEventIdsState((prev) => (prev.length === 0 ? prev : []));
  }, []);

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

  const createDocumentNote = useCallback(
    (name: string, content: string): DocumentItem => {
      const cleanName = name.trim() || `Nota_House_${Date.now()}.txt`;
      const todayIso = new Date().toISOString().slice(0, 10);
      const todayLabel = new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date());

      const newDoc: DocumentItem = {
        id: `doc-note-${Date.now()}`,
        name: cleanName,
        format: cleanName.toLowerCase().endsWith('.pdf') ? 'PDF' : 'TXT',
        size: `${Math.max(1, Math.ceil(content.length / 1024))} KB`,
        folderId: activeFolderId,
        property: 'Nota creata da House',
        updatedAt: todayLabel,
        archivedAt: todayIso,
        expirationDate: null,
        tagIds: [],
        isRecent: true,
        isFavorite: false,
        ocrApplied: false,
        excerptTitle: cleanName.replace(/\.[^.]+$/, ''),
        excerptBody: content,
        summary: content.slice(0, 260),
        extractedText: content,
        status: 'ok',
        tags: ['nota', 'house'],
      };

      setDocuments((prev) => [newDoc, ...prev]);
      showToast(`Nota salvata in Archivio: "${cleanName}"`, 'success');
      return newDoc;
    },
    [activeFolderId, showToast]
  );

  // Forward refs populated once agentTools, executeAgentTool & addLiveEvent are created below
  const agentToolsRef = useRef<AgentToolDefinition[]>([]);
  const executeAgentToolRef = useRef<
    (toolName: string, args?: Record<string, unknown>) => ToolExecutionResult
  >(() => ({ ok: false, message: 'Tool registry non ancora pronto.' }));
  const addLiveEventRef = useRef<
    (kind: LiveEventKind, summary: string, detail?: string) => void
  >(() => { });

  const appendVoiceTurnToChat = useCallback(
    (flowId: ChatFlowId, role: 'user' | 'assistant', content: string) => {
      const trimmed = content.trim();
      if (!trimmed) return;
      const now = new Date().toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const newMsg: ChatMessage = {
        id: `msg-v-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        role,
        content: trimmed,
        timestamp: now,
        modality: 'voice',
        sourceBadge: role === 'assistant' ? 'House · Voce' : undefined,
      };
      const nextMsgs = [...(stateRef.current.chatThreads[flowId] ?? []), newMsg];
      setChatThreads((prev) => ({
        ...prev,
        [flowId]: [...prev[flowId], newMsg],
      }));
      const sessionId = stateRef.current.activeChatSessionId[flowId];
      const sources = stateRef.current.chatSources[flowId] ?? [];
      const firstUser = nextMsgs.find((m) => m.role === 'user')?.content.trim() || 'Conversazione vocale';
      const title = firstUser.length > 44 ? `${firstUser.slice(0, 44)}…` : firstUser;
      const nowDate = new Date();
      const datePart = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short' }).format(nowDate);
      const nowLabel = `${datePart} · ${now}`;
      setChatHistory((prev) => {
        const existing = prev.find((h) => h.id === sessionId);
        const updated: ChatHistoryEntry = {
          id: sessionId,
          flowId,
          title: existing?.title ?? title,
          createdAt: existing?.createdAt ?? nowLabel,
          updatedAt: nowLabel,
          messages: nextMsgs,
          sources,
        };
        return [updated, ...prev.filter((h) => h.id !== sessionId)];
      });
    },
    []
  );

  const appendVoiceTurnToDocumentChat = useCallback(
    (docId: string, role: 'user' | 'assistant', content: string) => {
      const trimmed = content.trim();
      if (!trimmed) return;
      const now = new Date().toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const newMsg: ChatMessage = {
        id: `msg-dv-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        role,
        content: trimmed,
        timestamp: now,
        modality: 'voice',
        sourceBadge: role === 'assistant' ? 'House · Voce' : undefined,
      };
      const nextMsgs = [...(stateRef.current.documentChatThreads[docId] ?? []), newMsg];
      setDocumentChatThreads((prev) => ({
        ...prev,
        [docId]: [...(prev[docId] ?? []), newMsg],
      }));
      const primaryDoc = stateRef.current.documents.find((d) => d.id === docId);
      const sources = stateRef.current.documentChatSources[docId] ?? [];
      const nowDate = new Date();
      const datePart = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short' }).format(nowDate);
      const nowLabel = `${datePart} · ${now}`;
      const historyId = `doc-session-${docId}`;
      setChatHistory((prev) => {
        const existing = prev.find((h) => h.id === historyId);
        const updated: ChatHistoryEntry = {
          id: historyId,
          flowId: 'capire-contratto',
          docId,
          title: existing?.title ?? primaryDoc?.name ?? 'Chat documento',
          createdAt: existing?.createdAt ?? nowLabel,
          updatedAt: nowLabel,
          messages: nextMsgs,
          sources,
        };
        return [updated, ...prev.filter((h) => h.id !== historyId)];
      });
    },
    []
  );

  const openChatFromVoiceTranscript = useCallback(
    (
      messages: ChatMessage[],
      continuation?: {
        flowId?: ChatFlowId;
        docId?: string;
        title?: string;
        returnRoute?: string;
      }
    ) => {
      const nowDate = new Date();
      const datePart = new Intl.DateTimeFormat('it-IT', { day: '2-digit', month: 'short' }).format(nowDate);
      const timePart = nowDate.toLocaleTimeString('it-IT', { hour: '2-digit', minute: '2-digit' });
      const nowLabel = `${datePart} · ${timePart}`;

      // Case 1: Continuing an existing text/document chat that had switched to voice
      if (continuation?.docId) {
        const dId = continuation.docId;
        const existingMsgs = stateRef.current.documentChatThreads[dId] ?? [];
        const finalMsgs = existingMsgs.length > 0 ? existingMsgs : messages;
        if (existingMsgs.length === 0 && messages.length > 0) {
          setDocumentChatThreads((prev) => ({ ...prev, [dId]: messages }));
        }
        if (finalMsgs.length > 0) {
          const historyId = `doc-session-${dId}`;
          const primaryDoc = stateRef.current.documents.find((d) => d.id === dId);
          const sources = stateRef.current.documentChatSources[dId] ?? [];
          setChatHistory((prev) => {
            const existing = prev.find((h) => h.id === historyId);
            const updated: ChatHistoryEntry = {
              id: historyId,
              flowId: 'capire-contratto',
              docId: dId,
              title: existing?.title ?? continuation.title ?? primaryDoc?.name ?? 'Chat documento',
              createdAt: existing?.createdAt ?? nowLabel,
              updatedAt: nowLabel,
              messages: finalMsgs,
              sources,
            };
            return [updated, ...prev.filter((h) => h.id !== historyId)];
          });
        }
        navigateTo(
          continuation.returnRoute || `/chat/doc/${dId}`,
          continuation.title || 'Chat documento',
          'chat'
        );
        return;
      }

      if (continuation?.flowId) {
        const fId = continuation.flowId;
        const existingMsgs = stateRef.current.chatThreads[fId] ?? [];
        const finalMsgs = existingMsgs.length > 0 ? existingMsgs : messages;
        if (existingMsgs.length === 0 && messages.length > 0) {
          setChatThreads((prev) => ({ ...prev, [fId]: messages }));
        }
        if (finalMsgs.length > 0) {
          const sessionId = stateRef.current.activeChatSessionId[fId];
          const sources = stateRef.current.chatSources[fId] ?? [];
          const firstUser = finalMsgs.find((m) => m.role === 'user')?.content.trim() || continuation.title || 'Conversazione';
          const title = firstUser.length > 44 ? `${firstUser.slice(0, 44)}…` : firstUser;
          setChatHistory((prev) => {
            const existing = prev.find((h) => h.id === sessionId);
            const updated: ChatHistoryEntry = {
              id: sessionId,
              flowId: fId,
              title: existing?.title ?? title,
              createdAt: existing?.createdAt ?? nowLabel,
              updatedAt: nowLabel,
              messages: finalMsgs,
              sources,
            };
            return [updated, ...prev.filter((h) => h.id !== sessionId)];
          });
        }
        navigateTo(
          continuation.returnRoute || `/chat/${fId}`,
          continuation.title || 'Chat con House',
          'chat'
        );
        return;
      }

      // Case 2: Standalone voice session -> create a new text chat with full voice transcript & save to history
      const targetFlow: ChatFlowId = 'trovare-informazione';
      const prevMsgs = stateRef.current.chatThreads[targetFlow] ?? [];
      const prevSources = stateRef.current.chatSources[targetFlow] ?? [];
      const prevSessionId = stateRef.current.activeChatSessionId[targetFlow];

      if (prevMsgs.length > 0) {
        const prevFirstUser = prevMsgs.find((m) => m.role === 'user')?.content.trim() || 'Conversazione';
        const prevTitle = prevFirstUser.length > 44 ? `${prevFirstUser.slice(0, 44)}…` : prevFirstUser;
        setChatHistory((prev) => {
          const existing = prev.find((h) => h.id === prevSessionId);
          const savedPrev: ChatHistoryEntry = {
            id: prevSessionId,
            flowId: targetFlow,
            title: existing?.title ?? prevTitle,
            createdAt: existing?.createdAt ?? nowLabel,
            updatedAt: existing?.updatedAt ?? nowLabel,
            messages: prevMsgs,
            sources: prevSources,
          };
          return [savedPrev, ...prev.filter((h) => h.id !== prevSessionId)];
        });
      }

      const freshSessionId = `session-voice-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setActiveChatSessionId((prev) => ({ ...prev, [targetFlow]: freshSessionId }));
      setChatThreads((prev) => ({ ...prev, [targetFlow]: messages }));
      setChatSources((prev) => ({ ...prev, [targetFlow]: [] }));
      setSourceDocIds((prev) => ({ ...prev, [targetFlow]: [] }));

      const firstUserText =
        messages.find((m) => m.role === 'user')?.content.trim() || 'Conversazione vocale';
      const entryTitle =
        firstUserText.length > 44 ? `${firstUserText.slice(0, 44)}…` : firstUserText;
      const shortTabTitle =
        firstUserText.length > 26 ? `${firstUserText.slice(0, 26)}…` : firstUserText;

      if (messages.length > 0) {
        setChatHistory((prev) => [
          {
            id: freshSessionId,
            flowId: targetFlow,
            title: entryTitle,
            createdAt: nowLabel,
            updatedAt: nowLabel,
            messages,
            sources: [],
          },
          ...prev.filter((h) => h.id !== freshSessionId),
        ]);
      }

      navigateTo(`/chat/${targetFlow}`, messages.length > 0 ? shortTabTitle : 'Nuova chat', 'chat');
    },
    [navigateTo]
  );

  const stopChatGeneration = useCallback(() => {
    if (chatAbortControllerRef.current) {
      chatAbortControllerRef.current.abort();
      chatAbortControllerRef.current = null;
    }
    if (chatStreamIntervalRef.current !== null) {
      window.clearInterval(chatStreamIntervalRef.current);
      chatStreamIntervalRef.current = null;
    }
    if (activeStreamFinalizeRef.current) {
      activeStreamFinalizeRef.current();
      activeStreamFinalizeRef.current = null;
    }
    setIsChatProcessing(false);
    setIsChatStreaming(false);
    addLiveEventRef.current('interrupted', 'Elaborazione risposta AI interrotta dall’utente');
  }, []);

  const buildChatSourceFromDoc = useCallback(
    (doc: DocumentItem, archiveDocs: DocumentItem[]): ChatSourceItem => {
      const isInArchive = !doc.isTransient && archiveDocs.some((d) => d.id === doc.id);
      return {
        id: doc.id,
        name: doc.name,
        size: doc.size,
        format: doc.format,
        isInArchive,
        docId: isInArchive ? doc.id : undefined,
        isActive: true,
        transientDoc: isInArchive ? undefined : doc,
      };
    },
    []
  );

  const buildChatSourceFromFolder = useCallback(
    (folder: FolderItem, allFolders: FolderItem[], allDocs: DocumentItem[]): ChatSourceItem => {
      const count = getFolderDescendantDocIds(folder.id, allFolders, allDocs).length;
      return {
        id: `folder-src-${folder.id}`,
        kind: 'folder',
        name: folder.name,
        size: `${count} ${count === 1 ? 'doc' : 'doc'}`,
        format: 'PDF',
        isInArchive: true,
        folderId: folder.id,
        folderColor: folder.color,
        isActive: true,
      };
    },
    []
  );

  // Adding a folder always adds BOTH the folder item AND every individual descendant document source
  const buildFolderAndChildSources = useCallback(
    (folder: FolderItem, allFolders: FolderItem[], allDocs: DocumentItem[]): ChatSourceItem[] => {
      const folderSource = buildChatSourceFromFolder(folder, allFolders, allDocs);
      const childDocIds = getFolderDescendantDocIds(folder.id, allFolders, allDocs);
      const childSources = childDocIds
        .map((id) => allDocs.find((d) => d.id === id))
        .filter((d): d is DocumentItem => Boolean(d))
        .map((d) => buildChatSourceFromDoc(d, allDocs));
      return [folderSource, ...childSources];
    },
    [buildChatSourceFromDoc, buildChatSourceFromFolder]
  );

  const mergeChatSources = useCallback(
    (existing: ChatSourceItem[], incoming: ChatSourceItem[]): ChatSourceItem[] => {
      if (incoming.length === 0) return existing;
      const result = [...existing];
      for (const item of incoming) {
        if (item.kind === 'folder' && item.folderId) {
          const matchIdx = result.findIndex(
            (s) => s.kind === 'folder' && (s.folderId === item.folderId || s.id === item.id)
          );
          if (matchIdx >= 0) {
            result[matchIdx] = { ...result[matchIdx], ...item, isActive: true };
          } else {
            result.push(item);
          }
          continue;
        }
        const itemNameLower = item.name.trim().toLowerCase();
        const matchIdx = result.findIndex(
          (s) =>
            s.kind !== 'folder' &&
            (s.id === item.id ||
              (Boolean(item.docId) && (s.docId === item.docId || s.id === item.docId)) ||
              (Boolean(s.docId) && s.docId === item.id) ||
              (s.name.trim().toLowerCase() === itemNameLower &&
                (s.size === item.size || (s.isInArchive && item.isInArchive))))
        );
        if (matchIdx >= 0) {
          result[matchIdx] = { ...result[matchIdx], isActive: true };
        } else {
          result.push(item);
        }
      }
      return result;
    },
    []
  );

  const upsertChatHistoryEntry = useCallback(
    (entry: {
      id: string;
      flowId: ChatFlowId;
      docId?: string;
      messages: ChatMessage[];
      sources: ChatSourceItem[];
      titleOverride?: string;
      preserveOrder?: boolean;
    }) => {
      if (entry.messages.length === 0) return;
      const firstUserMsg = entry.messages.find((m) => m.role === 'user');
      const rawTitle =
        entry.titleOverride ||
        firstUserMsg?.content.trim() ||
        'Conversazione';
      const title = rawTitle.length > 44 ? `${rawTitle.slice(0, 44)}…` : rawTitle;
      const nowDate = new Date();
      const nowMs = nowDate.getTime();
      const datePart = new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
      }).format(nowDate);
      const timePart = nowDate.toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
      });
      const nowLabel = `${datePart} · ${timePart}`;

      setChatHistory((prev) => {
        const existing = prev.find((h) => h.id === entry.id);
        const customTitle = stateRef.current.customChatTitles[entry.id];
        const nextInteractedAt =
          entry.preserveOrder && existing?.lastInteractedAt
            ? existing.lastInteractedAt
            : nowMs;
        const nextItem: ChatHistoryEntry = {
          id: entry.id,
          flowId: entry.flowId,
          docId: entry.docId,
          title:
            customTitle ||
            (existing?.title && !entry.titleOverride ? existing.title : title),
          createdAt: existing?.createdAt ?? nowLabel,
          updatedAt:
            entry.preserveOrder && existing?.updatedAt ? existing.updatedAt : nowLabel,
          lastInteractedAt: nextInteractedAt,
          archived: existing?.archived ?? false,
          messages: entry.messages,
          sources: entry.sources,
        };
        const others = prev.filter((h) => h.id !== entry.id);
        const combined = [nextItem, ...others];
        return combined.sort(
          (a, b) => (b.lastInteractedAt ?? 0) - (a.lastInteractedAt ?? 0)
        );
      });
    },
    []
  );

  // --- Chat Actions (Unified Text Agent powered by Gemini + shared Client Tools) ---
  const sendChatMessage = useCallback(
    (
      flowId: ChatFlowId,
      text: string,
      attachmentName?: string,
      options?: {
        attachedDocs?: DocumentItem[];
        attachedFolders?: FolderItem[];
        mentionedSourceIds?: string[];
        resetThread?: boolean;
        silentUserMessage?: boolean;
      }
    ) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      // Cancel any previous in-flight generation cleanly
      if (chatAbortControllerRef.current) {
        chatAbortControllerRef.current.abort();
        chatAbortControllerRef.current = null;
      }
      if (chatStreamIntervalRef.current !== null) {
        window.clearInterval(chatStreamIntervalRef.current);
        chatStreamIntervalRef.current = null;
      }
      if (activeStreamFinalizeRef.current) {
        activeStreamFinalizeRef.current();
        activeStreamFinalizeRef.current = null;
      }

      const controller = new AbortController();
      chatAbortControllerRef.current = controller;

      const now = new Date().toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const resetThread = Boolean(options?.resetThread);
      const silentUserMessage = Boolean(options?.silentUserMessage);
      const prevMessages = stateRef.current.chatThreads[flowId] ?? [];
      const prevSources = stateRef.current.chatSources[flowId] ?? [];
      const prevSessionId = stateRef.current.activeChatSessionId[flowId];

      let sessionId = prevSessionId;
      if (resetThread) {
        if (prevMessages.length > 0) {
          upsertChatHistoryEntry({
            id: prevSessionId,
            flowId,
            messages: prevMessages,
            sources: prevSources,
            preserveOrder: true,
          });
        }
        sessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setActiveChatSessionId((prev) => ({ ...prev, [flowId]: sessionId }));
      }

      const historyBefore = resetThread ? [] : prevMessages;
      const passedDocs = options?.attachedDocs ?? [];
      const passedFolders = options?.attachedFolders ?? [];
      const mentionedIds = options?.mentionedSourceIds ?? [];
      const baseSources = resetThread ? [] : prevSources;
      const incomingDocSources = passedDocs.map((d) =>
        buildChatSourceFromDoc(d, stateRef.current.documents)
      );
      const incomingFolderSources = passedFolders.flatMap((f) =>
        buildFolderAndChildSources(f, stateRef.current.folders, stateRef.current.documents)
      );
      let nextSources = mergeChatSources(baseSources, [
        ...incomingFolderSources,
        ...incomingDocSources,
      ]);

      // Auto-activate any source explicitly tagged with @ for this turn
      if (mentionedIds.length > 0) {
        const mentionSet = new Set(mentionedIds);
        nextSources = nextSources.map((s) =>
          mentionSet.has(s.id) || (s.docId && mentionSet.has(s.docId)) || (s.folderId && mentionSet.has(s.folderId))
            ? { ...s, isActive: true }
            : s
        );
      }

      setChatSources((prev) => ({
        ...prev,
        [flowId]: nextSources,
      }));
      stateRef.current = {
        ...stateRef.current,
        chatSources: { ...stateRef.current.chatSources, [flowId]: nextSources },
      };

      const activeSourceIds = resolveActiveSourceDocIds(
        nextSources,
        stateRef.current.folders,
        stateRef.current.documents
      );
      const activeFolderSourceIds = nextSources
        .filter((s) => s.isActive && s.kind === 'folder' && s.folderId)
        .map((s) => s.folderId!);
      const hasExplicitSources = nextSources.length > 0;
      setSourceDocIds((prev) => ({
        ...prev,
        [flowId]: activeSourceIds,
      }));

      // Resolve @-mentioned sources unambiguously
      const mentionedSourcesMatched =
        mentionedIds.length > 0
          ? nextSources.filter(
            (s) =>
              mentionedIds.includes(s.id) ||
              (s.docId && mentionedIds.includes(s.docId)) ||
              (s.folderId && mentionedIds.includes(s.folderId))
          )
          : [];
      const mentionedDocIds = resolveActiveSourceDocIds(
        mentionedSourcesMatched.map((s) => ({ ...s, isActive: true })),
        stateRef.current.folders,
        stateRef.current.documents
      );
      const mentionedLabels = mentionedSourcesMatched.map((s) =>
        s.kind === 'folder' && s.folderId
          ? `Cartella "${s.name}" (${getFolderDescendantDocIds(s.folderId, stateRef.current.folders, stateRef.current.documents).length} documenti)`
          : `Documento "${s.name}"`
      );

      const transientExtraDocs = nextSources
        .filter((s) => s.isActive && s.transientDoc)
        .map((s) => s.transientDoc!);

      const attachments =
        passedDocs.length > 0 || passedFolders.length > 0
          ? [
            ...passedFolders.map((f) => ({
              id: `folder-src-${f.id}`,
              name: `Cartella: ${f.name}`,
              size: `${getFolderDescendantDocIds(f.id, stateRef.current.folders, stateRef.current.documents).length} doc`,
            })),
            ...passedDocs.map((d) => ({
              id: d.id,
              name: d.name,
              size: d.size,
              format: d.format,
            })),
          ]
          : undefined;

      const userMsg: ChatMessage = {
        id: `msg-u-${Date.now()}`,
        role: 'user',
        content: trimmed,
        attachment:
          !attachments && attachmentName ? { name: attachmentName, size: '2MB' } : undefined,
        attachments,
        timestamp: now,
        modality: 'text',
      };

      const rawNextMessagesAfterUser = silentUserMessage
        ? prevMessages
        : resetThread
          ? [userMsg]
          : [...prevMessages, userMsg];
      const userTurnCountAtSend = rawNextMessagesAfterUser.filter((m) => m.role === 'user').length;
      const nextMessagesAfterUser = expireAndPurgeDeletedSnapshots(
        rawNextMessagesAfterUser,
        userTurnCountAtSend
      );

      // Deterministic chat confirmation for an already-shown pending SOURCE proposal
      if (
        !silentUserMessage &&
        !resetThread &&
        passedDocs.length === 0 &&
        passedFolders.length === 0 &&
        isPureCalendarConfirmation(trimmed)
      ) {
        const pendingSrcMatch = findLatestPendingSourceProposal(historyBefore);
        if (pendingSrcMatch && confirmSourceProposalRef.current) {
          chatAbortControllerRef.current = null;
          setChatThreads((prev) => ({ ...prev, [flowId]: nextMessagesAfterUser }));
          stateRef.current = {
            ...stateRef.current,
            chatThreads: { ...stateRef.current.chatThreads, [flowId]: nextMessagesAfterUser },
          };
          const ok = confirmSourceProposalRef.current(
            pendingSrcMatch.messageId,
            pendingSrcMatch.proposal.id,
            { flowId }
          );
          if (ok) return;
        }
      }

      // Deterministic chat confirmation for an already-shown pending calendar proposal
      if (
        !silentUserMessage &&
        !resetThread &&
        passedDocs.length === 0 &&
        passedFolders.length === 0 &&
        isPureCalendarConfirmation(trimmed)
      ) {
        const pendingMatch = findLatestPendingCalendarProposal(historyBefore);
        if (pendingMatch && confirmCalendarProposalRef.current) {
          chatAbortControllerRef.current = null;
          setChatThreads((prev) => ({ ...prev, [flowId]: nextMessagesAfterUser }));
          const confirmed = confirmCalendarProposalRef.current(
            pendingMatch.messageId,
            pendingMatch.proposal.id,
            { flowId }
          );
          if (confirmed) {
            const actionWord = confirmed.mode === 'update' ? 'aggiornato' : 'aggiunto';
            const dateLong = formatItalianLongDate(confirmed.date);
            const replyMsgId = `msg-a-${Date.now()}`;
            if (confirmed.undoSnapshot) {
              chatUndoSnapshotsRef.current.delete(pendingMatch.messageId);
              chatUndoSnapshotsRef.current.set(replyMsgId, confirmed.undoSnapshot);
            }
            const replyMsg: ChatMessage = {
              id: replyMsgId,
              role: 'assistant',
              content: `Fatto! Ho ${actionWord} l’evento **${confirmed.title}** nel tuo calendario per il **${dateLong}** (${confirmed.timeLabel}).`,
              timestamp: now,
              modality: 'text',
              sourceBadge: 'House · Conferma diretta',
              actionSummary: {
                scope: 'calendar',
                summary:
                  confirmed.mode === 'update' ? '1 evento aggiornato' : '1 evento aggiunto',
                detail: `${confirmed.title} · ${dateLong} (${confirmed.timeLabel})`,
                actionLink: {
                  label: 'Mostra nel Calendario',
                  type: 'calendar',
                  eventId: confirmed.eventId,
                  date: confirmed.date,
                },
              },
            };
            setChatThreads((prev) => {
              const updatedList = [...(prev[flowId] ?? nextMessagesAfterUser), replyMsg];
              upsertChatHistoryEntry({
                id: sessionId,
                flowId,
                messages: updatedList,
                sources: nextSources,
              });
              return { ...prev, [flowId]: updatedList };
            });
            return;
          }
        }
      }

      setChatThreads((prev) => ({
        ...prev,
        [flowId]: nextMessagesAfterUser,
      }));
      upsertChatHistoryEntry({
        id: sessionId,
        flowId,
        messages: nextMessagesAfterUser,
        sources: nextSources,
      });
      setIsChatProcessing(true);

      const preArchiveSnap = captureInPlaceSnapshotRef.current?.('archive');
      const preCalendarSnap = captureInPlaceSnapshotRef.current?.('calendar');

      void runTextAgent({
        prompt: trimmed,
        history: historyBefore,
        attachedDocIds: activeSourceIds,
        activeFolderSourceIds,
        mentionedDocIds,
        mentionedLabels,
        extraDocs: transientExtraDocs,
        hasExplicitSources,
        getState: () => stateRef.current,
        agentTools: agentToolsRef.current,
        executeTool: (toolName, args) => executeAgentToolRef.current(toolName, args),
        onLogEvent: (kind, summary, detail) => addLiveEventRef.current(kind, summary, detail),
        signal: controller.signal,
      })
        .then((reply) => {
          if (controller.signal.aborted) return;
          chatAbortControllerRef.current = null;

          const msgId = `msg-a-${Date.now()}`;
          if (reply.actionSummary) {
            const snapToSave =
              reply.actionSummary.scope === 'archive' ? preArchiveSnap : preCalendarSnap;
            if (snapToSave) {
              chatUndoSnapshotsRef.current.set(msgId, snapToSave);
            }
          }
          const timestamp = new Date().toLocaleTimeString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
          });

          // Insert empty streaming message immediately and hide the thinking spinner
          const streamingMsg: ChatMessage = {
            id: msgId,
            role: 'assistant',
            content: '',
            sourceBadge: reply.sourceBadge,
            modality: 'text',
            isStreaming: true,
            timestamp,
          };

          setIsChatProcessing(false);
          setIsChatStreaming(true);
          setChatThreads((prev) => ({
            ...prev,
            [flowId]: [...prev[flowId], streamingMsg],
          }));

          // Smooth Gemini-like progressive word-by-word reveal
          const fullText = reply.text;
          const tokens = fullText.match(/\S+\s*/g) ?? [fullText];
          const wordsPerTick = tokens.length > 90 ? 3 : tokens.length > 45 ? 2 : 1;
          let tokenIndex = 0;

          const extraFields = {
            citations: reply.citations,
            executedActions: reply.executedActions,
            actionLinks: reply.actionLinks,
            webCitations: reply.webCitations,
            searchQueries: reply.searchQueries,
            ...(reply.isError ? { isError: true, retryPrompt: trimmed } : {}),
            ...(reply.pendingCalendarProposal
              ? { pendingCalendarProposal: reply.pendingCalendarProposal }
              : {}),
            ...(reply.pendingSourceProposal
              ? { pendingSourceProposal: reply.pendingSourceProposal }
              : {}),
            ...(reply.actionSummary ? { actionSummary: reply.actionSummary } : {}),
            ...(reply.documentDiffs && reply.documentDiffs.length > 0
              ? { documentDiffs: reply.documentDiffs }
              : {}),
            highlightDocId: reply.highlightDoc?.id,
            highlightTitle: reply.highlightDoc?.excerptTitle,
            highlightExcerpt:
              reply.highlightDoc?.highlightedClause || reply.highlightDoc?.excerptBody,
          };

          const supersedeOlder = (list: ChatMessage[]): ChatMessage[] =>
            list.map((m) => {
              if (m.id === msgId) return m;
              let nextM = m;
              if (reply.pendingCalendarProposal && nextM.pendingCalendarProposal?.status === 'pending') {
                nextM = {
                  ...nextM,
                  pendingCalendarProposal: { ...nextM.pendingCalendarProposal, status: 'superseded' },
                };
              }
              if (reply.pendingSourceProposal && nextM.pendingSourceProposal?.status === 'pending') {
                nextM = {
                  ...nextM,
                  pendingSourceProposal: { ...nextM.pendingSourceProposal, status: 'superseded' },
                };
              }
              return nextM;
            });

          activeStreamFinalizeRef.current = () => {
            setChatThreads((prev) => ({
              ...prev,
              [flowId]: supersedeOlder(
                prev[flowId].map((m) =>
                  m.id === msgId
                    ? { ...m, content: fullText, isStreaming: false, ...extraFields }
                    : m
                )
              ),
            }));
          };

          const deletedDocRecovery: DeletedDocumentRecovery | undefined =
            reply.deletedDocuments && reply.deletedDocuments.length > 0
              ? {
                id: `rec-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                documents: reply.deletedDocuments,
                documentCount: reply.deletedDocuments.length,
                documentNames: reply.deletedDocuments.map((d) => d.name),
                deletedAtUserTurnIndex: userTurnCountAtSend,
                recovered: false,
                expired: false,
              }
              : undefined;

          const streamInterval = window.setInterval(() => {
            tokenIndex = Math.min(tokens.length, tokenIndex + wordsPerTick);
            const partialText = tokens.slice(0, tokenIndex).join('');
            const isDone = tokenIndex >= tokens.length;

            setChatThreads((prev) => {
              const updated = prev[flowId].map((m) =>
                m.id === msgId
                  ? {
                    ...m,
                    content: isDone ? fullText : partialText,
                    isStreaming: !isDone,
                    ...(isDone
                      ? {
                        ...extraFields,
                        ...(deletedDocRecovery ? { deletedDocRecovery } : {}),
                      }
                      : {}),
                  }
                  : m
              );
              return {
                ...prev,
                [flowId]: isDone ? supersedeOlder(updated) : updated,
              };
            });

            if (isDone) {
              window.clearInterval(streamInterval);
              if (chatStreamIntervalRef.current === streamInterval) {
                chatStreamIntervalRef.current = null;
              }
              activeStreamFinalizeRef.current = null;
              setIsChatStreaming(false);

              const completedAssistantMsg: ChatMessage = {
                ...streamingMsg,
                content: fullText,
                isStreaming: false,
                ...extraFields,
                ...(deletedDocRecovery ? { deletedDocRecovery } : {}),
              };
              upsertChatHistoryEntry({
                id: sessionId,
                flowId,
                messages: [...supersedeOlder(nextMessagesAfterUser), completedAssistantMsg],
                sources: stateRef.current.chatSources[flowId] ?? nextSources,
              });
            }
          }, 26);

          chatStreamIntervalRef.current = streamInterval;
        })
        .catch(() => {
          if (chatAbortControllerRef.current === controller) {
            chatAbortControllerRef.current = null;
          }
          setIsChatProcessing(false);
          setIsChatStreaming(false);
        });
    },
    [buildChatSourceFromDoc, mergeChatSources, upsertChatHistoryEntry]
  );

  const clearChatThread = useCallback(
    (flowId: ChatFlowId) => {
      setChatThreads((prev) => ({ ...prev, [flowId]: [] }));
      showToast('Nuova chat avviata', 'info');
    },
    [showToast]
  );

  const clearDocumentChat = useCallback(
    (docId: string) => {
      setDocumentChatThreads((prev) => ({ ...prev, [docId]: [] }));
      showToast('Nuova chat sul documento avviata', 'info');
    },
    [showToast]
  );

  const openDocumentChat = useCallback(
    (docId: string, options?: { fresh?: boolean }) => {
      const doc = documents.find((d) => d.id === docId);
      if (!doc) return;
      if (options?.fresh) {
        setDocumentChatThreads((prev) => ({ ...prev, [docId]: [] }));
      }
      const cleanTitle = doc.name.replace(/\.[^.]+$/, '');
      const shortTitle = cleanTitle.length > 26 ? `${cleanTitle.slice(0, 26)}…` : cleanTitle;
      navigateTo(`/chat/doc/${docId}`, shortTitle, 'chat');
    },
    [documents, navigateTo]
  );

  const sendDocumentChatMessage = useCallback(
    (
      docId: string,
      text: string,
      extraAttachedDocs?: DocumentItem[],
      options?: {
        attachedFolders?: FolderItem[];
        mentionedSourceIds?: string[];
        silentUserMessage?: boolean;
      }
    ) => {
      const trimmed = text.trim();
      if (!trimmed) return;

      if (chatAbortControllerRef.current) {
        chatAbortControllerRef.current.abort();
        chatAbortControllerRef.current = null;
      }
      if (chatStreamIntervalRef.current !== null) {
        window.clearInterval(chatStreamIntervalRef.current);
        chatStreamIntervalRef.current = null;
      }
      if (activeStreamFinalizeRef.current) {
        activeStreamFinalizeRef.current();
        activeStreamFinalizeRef.current = null;
      }

      const controller = new AbortController();
      chatAbortControllerRef.current = controller;

      const now = new Date().toLocaleTimeString('it-IT', {
        hour: '2-digit',
        minute: '2-digit',
      });

      const silentUserMessage = Boolean(options?.silentUserMessage);
      const passedFolders = options?.attachedFolders ?? [];
      const mentionedIds = options?.mentionedSourceIds ?? [];
      const historyBefore = stateRef.current.documentChatThreads[docId] ?? [];
      const primaryDoc = stateRef.current.documents.find((d) => d.id === docId);
      const existingDocSources = stateRef.current.documentChatSources[docId] ?? [];
      const initialPrimarySource =
        primaryDoc && existingDocSources.length === 0
          ? [buildChatSourceFromDoc(primaryDoc, stateRef.current.documents)]
          : existingDocSources;
      const incomingExtraSources = (extraAttachedDocs ?? []).map((d) =>
        buildChatSourceFromDoc(d, stateRef.current.documents)
      );
      const incomingFolderSources = passedFolders.flatMap((f) =>
        buildFolderAndChildSources(f, stateRef.current.folders, stateRef.current.documents)
      );
      let nextDocSources = mergeChatSources(initialPrimarySource, [
        ...incomingFolderSources,
        ...incomingExtraSources,
      ]);

      if (mentionedIds.length > 0) {
        const mentionSet = new Set(mentionedIds);
        nextDocSources = nextDocSources.map((s) =>
          mentionSet.has(s.id) || (s.docId && mentionSet.has(s.docId)) || (s.folderId && mentionSet.has(s.folderId))
            ? { ...s, isActive: true }
            : s
        );
      }

      setDocumentChatSources((prev) => ({
        ...prev,
        [docId]: nextDocSources,
      }));
      stateRef.current = {
        ...stateRef.current,
        documentChatSources: { ...stateRef.current.documentChatSources, [docId]: nextDocSources },
      };

      const attachedDocIds = resolveActiveSourceDocIds(
        nextDocSources,
        stateRef.current.folders,
        stateRef.current.documents
      );
      const activeFolderSourceIds = nextDocSources
        .filter((s) => s.isActive && s.kind === 'folder' && s.folderId)
        .map((s) => s.folderId!);
      const hasExplicitDocSources = nextDocSources.length > 0;

      const mentionedSourcesMatched =
        mentionedIds.length > 0
          ? nextDocSources.filter(
            (s) =>
              mentionedIds.includes(s.id) ||
              (s.docId && mentionedIds.includes(s.docId)) ||
              (s.folderId && mentionedIds.includes(s.folderId))
          )
          : [];
      const mentionedDocIds = resolveActiveSourceDocIds(
        mentionedSourcesMatched.map((s) => ({ ...s, isActive: true })),
        stateRef.current.folders,
        stateRef.current.documents
      );
      const mentionedLabels = mentionedSourcesMatched.map((s) =>
        s.kind === 'folder' && s.folderId
          ? `Cartella "${s.name}" (${getFolderDescendantDocIds(s.folderId, stateRef.current.folders, stateRef.current.documents).length} documenti)`
          : `Documento "${s.name}"`
      );

      const transientExtraDocs = nextDocSources
        .filter((s) => s.isActive && s.transientDoc)
        .map((s) => s.transientDoc!);

      const attachments =
        (extraAttachedDocs && extraAttachedDocs.length > 0) || passedFolders.length > 0
          ? [
            ...passedFolders.map((f) => ({
              id: `folder-src-${f.id}`,
              name: `Cartella: ${f.name}`,
              size: `${getFolderDescendantDocIds(f.id, stateRef.current.folders, stateRef.current.documents).length} doc`,
            })),
            ...(extraAttachedDocs ?? []).map((d) => ({
              id: d.id,
              name: d.name,
              size: d.size,
              format: d.format,
            })),
          ]
          : undefined;

      const userMsg: ChatMessage = {
        id: `msg-du-${Date.now()}`,
        role: 'user',
        content: trimmed,
        attachments,
        timestamp: now,
        modality: 'text',
      };

      const rawDocMessagesAfterUser = silentUserMessage ? historyBefore : [...historyBefore, userMsg];
      const docUserTurnCount = rawDocMessagesAfterUser.filter((m) => m.role === 'user').length;
      const nextDocMessagesAfterUser = expireAndPurgeDeletedSnapshots(
        rawDocMessagesAfterUser,
        docUserTurnCount
      );

      // Deterministic chat confirmation for an already-shown pending SOURCE proposal (doc chat)
      if (
        !silentUserMessage &&
        (extraAttachedDocs ?? []).length === 0 &&
        passedFolders.length === 0 &&
        isPureCalendarConfirmation(trimmed)
      ) {
        const pendingSrcMatch = findLatestPendingSourceProposal(historyBefore);
        if (pendingSrcMatch && confirmSourceProposalRef.current) {
          chatAbortControllerRef.current = null;
          setDocumentChatThreads((prev) => ({ ...prev, [docId]: nextDocMessagesAfterUser }));
          stateRef.current = {
            ...stateRef.current,
            documentChatThreads: {
              ...stateRef.current.documentChatThreads,
              [docId]: nextDocMessagesAfterUser,
            },
          };
          const ok = confirmSourceProposalRef.current(
            pendingSrcMatch.messageId,
            pendingSrcMatch.proposal.id,
            { docId }
          );
          if (ok) return;
        }
      }

      // Deterministic chat confirmation for an already-shown pending calendar proposal (doc chat)
      if (
        !silentUserMessage &&
        (extraAttachedDocs ?? []).length === 0 &&
        passedFolders.length === 0 &&
        isPureCalendarConfirmation(trimmed)
      ) {
        const pendingMatch = findLatestPendingCalendarProposal(historyBefore);
        if (pendingMatch && confirmCalendarProposalRef.current) {
          chatAbortControllerRef.current = null;
          setDocumentChatThreads((prev) => ({ ...prev, [docId]: nextDocMessagesAfterUser }));
          const confirmed = confirmCalendarProposalRef.current(
            pendingMatch.messageId,
            pendingMatch.proposal.id,
            { docId }
          );
          if (confirmed) {
            const actionWord = confirmed.mode === 'update' ? 'aggiornato' : 'aggiunto';
            const dateLong = formatItalianLongDate(confirmed.date);
            const replyMsgId = `msg-da-${Date.now()}`;
            if (confirmed.undoSnapshot) {
              chatUndoSnapshotsRef.current.delete(pendingMatch.messageId);
              chatUndoSnapshotsRef.current.set(replyMsgId, confirmed.undoSnapshot);
            }
            const replyMsg: ChatMessage = {
              id: replyMsgId,
              role: 'assistant',
              content: `Fatto! Ho ${actionWord} l’evento **${confirmed.title}** nel tuo calendario per il **${dateLong}** (${confirmed.timeLabel}).`,
              timestamp: now,
              modality: 'text',
              sourceBadge: 'House · Conferma diretta',
              actionSummary: {
                scope: 'calendar',
                summary:
                  confirmed.mode === 'update' ? '1 evento aggiornato' : '1 evento aggiunto',
                detail: `${confirmed.title} · ${dateLong} (${confirmed.timeLabel})`,
                actionLink: {
                  label: 'Mostra nel Calendario',
                  type: 'calendar',
                  eventId: confirmed.eventId,
                  date: confirmed.date,
                },
              },
            };
            setDocumentChatThreads((prev) => {
              const updatedList = [...(prev[docId] ?? nextDocMessagesAfterUser), replyMsg];
              upsertChatHistoryEntry({
                id: `doc-session-${docId}`,
                flowId: 'capire-contratto',
                docId,
                titleOverride: primaryDoc?.name,
                messages: updatedList,
                sources: nextDocSources,
              });
              return { ...prev, [docId]: updatedList };
            });
            return;
          }
        }
      }

      setDocumentChatThreads((prev) => ({
        ...prev,
        [docId]: nextDocMessagesAfterUser,
      }));
      upsertChatHistoryEntry({
        id: `doc-session-${docId}`,
        flowId: 'capire-contratto',
        docId,
        titleOverride: primaryDoc?.name,
        messages: nextDocMessagesAfterUser,
        sources: nextDocSources,
      });
      setIsChatProcessing(true);

      const preDocArchiveSnap = captureInPlaceSnapshotRef.current?.('archive');
      const preDocCalendarSnap = captureInPlaceSnapshotRef.current?.('calendar');

      void runTextAgent({
        prompt: trimmed,
        history: historyBefore,
        attachedDocIds,
        activeFolderSourceIds,
        mentionedDocIds,
        mentionedLabels,
        extraDocs: transientExtraDocs,
        hasExplicitSources: hasExplicitDocSources,
        getState: () => stateRef.current,
        agentTools: agentToolsRef.current,
        executeTool: (toolName, args) => executeAgentToolRef.current(toolName, args),
        onLogEvent: (kind, summary, detail) => addLiveEventRef.current(kind, summary, detail),
        signal: controller.signal,
      })
        .then((reply) => {
          if (controller.signal.aborted) return;
          chatAbortControllerRef.current = null;

          const msgId = `msg-da-${Date.now()}`;
          if (reply.actionSummary) {
            const snapToSave =
              reply.actionSummary.scope === 'archive' ? preDocArchiveSnap : preDocCalendarSnap;
            if (snapToSave) {
              chatUndoSnapshotsRef.current.set(msgId, snapToSave);
            }
          }
          const timestamp = new Date().toLocaleTimeString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
          });

          const streamingMsg: ChatMessage = {
            id: msgId,
            role: 'assistant',
            content: '',
            sourceBadge: reply.sourceBadge,
            modality: 'text',
            isStreaming: true,
            timestamp,
          };

          setIsChatProcessing(false);
          setIsChatStreaming(true);
          setDocumentChatThreads((prev) => ({
            ...prev,
            [docId]: [...(prev[docId] ?? []), streamingMsg],
          }));

          const fullText = reply.text;
          const tokens = fullText.match(/\S+\s*/g) ?? [fullText];
          const wordsPerTick = tokens.length > 90 ? 3 : tokens.length > 45 ? 2 : 1;
          let tokenIndex = 0;

          const supersedeOlderDoc = (list: ChatMessage[]): ChatMessage[] =>
            list.map((m) => {
              if (m.id === msgId) return m;
              let nextM = m;
              if (reply.pendingCalendarProposal && nextM.pendingCalendarProposal?.status === 'pending') {
                nextM = {
                  ...nextM,
                  pendingCalendarProposal: { ...nextM.pendingCalendarProposal, status: 'superseded' },
                };
              }
              if (reply.pendingSourceProposal && nextM.pendingSourceProposal?.status === 'pending') {
                nextM = {
                  ...nextM,
                  pendingSourceProposal: { ...nextM.pendingSourceProposal, status: 'superseded' },
                };
              }
              return nextM;
            });

          activeStreamFinalizeRef.current = () => {
            setDocumentChatThreads((prev) => ({
              ...prev,
              [docId]: supersedeOlderDoc(
                (prev[docId] ?? []).map((m) =>
                  m.id === msgId ? { ...m, isStreaming: false } : m
                )
              ),
            }));
          };

          const docDeletedDocRecovery: DeletedDocumentRecovery | undefined =
            reply.deletedDocuments && reply.deletedDocuments.length > 0
              ? {
                id: `rec-doc-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
                documents: reply.deletedDocuments,
                documentCount: reply.deletedDocuments.length,
                documentNames: reply.deletedDocuments.map((d) => d.name),
                deletedAtUserTurnIndex: docUserTurnCount,
                recovered: false,
                expired: false,
              }
              : undefined;

          const streamInterval = window.setInterval(() => {
            tokenIndex = Math.min(tokens.length, tokenIndex + wordsPerTick);
            const partialText = tokens.slice(0, tokenIndex).join('');
            const isDone = tokenIndex >= tokens.length;

            setDocumentChatThreads((prev) => {
              const updated = (prev[docId] ?? []).map((m) =>
                m.id === msgId
                  ? {
                    ...m,
                    content: isDone ? fullText : partialText,
                    isStreaming: !isDone,
                    ...(isDone
                      ? {
                        citations: reply.citations,
                        executedActions: reply.executedActions,
                        actionLinks: reply.actionLinks,
                        ...(reply.isError ? { isError: true, retryPrompt: trimmed } : {}),
                        ...(reply.pendingCalendarProposal
                          ? { pendingCalendarProposal: reply.pendingCalendarProposal }
                          : {}),
                        ...(reply.pendingSourceProposal
                          ? { pendingSourceProposal: reply.pendingSourceProposal }
                          : {}),
                        ...(reply.actionSummary ? { actionSummary: reply.actionSummary } : {}),
                        ...(reply.documentDiffs && reply.documentDiffs.length > 0
                          ? { documentDiffs: reply.documentDiffs }
                          : {}),
                        ...(docDeletedDocRecovery
                          ? { deletedDocRecovery: docDeletedDocRecovery }
                          : {}),
                        webCitations: reply.webCitations,
                        searchQueries: reply.searchQueries,
                        highlightDocId: reply.highlightDoc?.id,
                        highlightTitle: reply.highlightDoc?.excerptTitle,
                        highlightExcerpt:
                          reply.highlightDoc?.highlightedClause ||
                          reply.highlightDoc?.excerptBody,
                      }
                      : {}),
                  }
                  : m
              );
              return {
                ...prev,
                [docId]: isDone ? supersedeOlderDoc(updated) : updated,
              };
            });

            if (isDone) {
              window.clearInterval(streamInterval);
              if (chatStreamIntervalRef.current === streamInterval) {
                chatStreamIntervalRef.current = null;
              }
              activeStreamFinalizeRef.current = null;
              setIsChatStreaming(false);

              const completedAssistantMsg: ChatMessage = {
                ...streamingMsg,
                content: fullText,
                isStreaming: false,
                citations: reply.citations,
                executedActions: reply.executedActions,
                actionLinks: reply.actionLinks,
                ...(reply.isError ? { isError: true, retryPrompt: trimmed } : {}),
                ...(reply.pendingCalendarProposal
                  ? { pendingCalendarProposal: reply.pendingCalendarProposal }
                  : {}),
                ...(reply.pendingSourceProposal
                  ? { pendingSourceProposal: reply.pendingSourceProposal }
                  : {}),
                ...(reply.actionSummary ? { actionSummary: reply.actionSummary } : {}),
                ...(reply.documentDiffs && reply.documentDiffs.length > 0
                  ? { documentDiffs: reply.documentDiffs }
                  : {}),
                ...(docDeletedDocRecovery ? { deletedDocRecovery: docDeletedDocRecovery } : {}),
                webCitations: reply.webCitations,
                searchQueries: reply.searchQueries,
                highlightDocId: reply.highlightDoc?.id,
                highlightTitle: reply.highlightDoc?.excerptTitle,
                highlightExcerpt:
                  reply.highlightDoc?.highlightedClause || reply.highlightDoc?.excerptBody,
              };
              upsertChatHistoryEntry({
                id: `doc-session-${docId}`,
                flowId: 'capire-contratto',
                docId,
                titleOverride: primaryDoc?.name,
                messages: [...nextDocMessagesAfterUser, completedAssistantMsg],
                sources: stateRef.current.documentChatSources[docId] ?? nextDocSources,
              });
            }
          }, 26);

          chatStreamIntervalRef.current = streamInterval;
        })
        .catch(() => {
          if (chatAbortControllerRef.current === controller) {
            chatAbortControllerRef.current = null;
          }
          setIsChatProcessing(false);
          setIsChatStreaming(false);
        });
    },
    [buildChatSourceFromDoc, mergeChatSources, upsertChatHistoryEntry]
  );

  const startNewChat = useCallback(
    (flowId: ChatFlowId, docId?: string) => {
      stopChatGeneration();

      if (docId) {
        const currentDocMessages = stateRef.current.documentChatThreads[docId] ?? [];
        const currentDocSources = stateRef.current.documentChatSources[docId] ?? [];
        const primaryDoc = stateRef.current.documents.find((d) => d.id === docId);
        if (currentDocMessages.length > 0) {
          upsertChatHistoryEntry({
            id: `doc-session-${docId}-${Date.now()}`,
            flowId: 'capire-contratto',
            docId,
            titleOverride: primaryDoc?.name,
            messages: currentDocMessages,
            sources:
              currentDocSources.length > 0
                ? currentDocSources
                : primaryDoc
                  ? [buildChatSourceFromDoc(primaryDoc, stateRef.current.documents)]
                  : [],
          });
        }
        setDocumentChatThreads((prev) => ({ ...prev, [docId]: [] }));
        setDocumentChatSources((prev) => ({ ...prev, [docId]: [] }));

        // Also open a completely fresh empty general chat
        const prevGeneralMsgs = stateRef.current.chatThreads['trovare-informazione'] ?? [];
        const prevGeneralSources = stateRef.current.chatSources['trovare-informazione'] ?? [];
        if (prevGeneralMsgs.length > 0) {
          upsertChatHistoryEntry({
            id: stateRef.current.activeChatSessionId['trovare-informazione'],
            flowId: 'trovare-informazione',
            messages: prevGeneralMsgs,
            sources: prevGeneralSources,
            preserveOrder: true,
          });
        }
        const freshSessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
        setActiveChatSessionId((prev) => ({ ...prev, 'trovare-informazione': freshSessionId }));
        setChatThreads((prev) => ({ ...prev, 'trovare-informazione': [] }));
        setChatSources((prev) => ({ ...prev, 'trovare-informazione': [] }));
        setSourceDocIds((prev) => ({ ...prev, 'trovare-informazione': [] }));
        navigateTo('/chat/trovare-informazione', 'Nuova chat', 'chat');
        return;
      }

      const currentMsgs = stateRef.current.chatThreads[flowId] ?? [];
      const currentSources = stateRef.current.chatSources[flowId] ?? [];
      if (currentMsgs.length > 0) {
        upsertChatHistoryEntry({
          id: stateRef.current.activeChatSessionId[flowId],
          flowId,
          messages: currentMsgs,
          sources: currentSources,
          preserveOrder: true,
        });
      }

      const freshSessionId = `session-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      setActiveChatSessionId((prev) => ({ ...prev, [flowId]: freshSessionId }));
      setChatThreads((prev) => ({ ...prev, [flowId]: [] }));
      setChatSources((prev) => ({ ...prev, [flowId]: [] }));
      setSourceDocIds((prev) => ({ ...prev, [flowId]: [] }));
      setTabs((prev) =>
        prev.map((t) => (t.id === activeTabId ? { ...t, title: 'Nuova chat' } : t))
      );
    },
    [activeTabId, buildChatSourceFromDoc, navigateTo, stopChatGeneration, upsertChatHistoryEntry]
  );

  const openChatFromHistory = useCallback(
    (historyId: string) => {
      const target = stateRef.current.chatHistory.find((h) => h.id === historyId);
      if (!target) return;

      stopChatGeneration();

      // Sync isInArchive with live archive documents
      const liveDocs = stateRef.current.documents;
      const syncedSources = target.sources.map((s) => {
        const archived = liveDocs.find((d) => d.id === (s.docId ?? s.id));
        if (archived) {
          return {
            ...s,
            id: archived.id,
            docId: archived.id,
            isInArchive: true,
            transientDoc: undefined,
          };
        }
        return s;
      });

      const touchTargetInteraction = () => {
        const nowDate = new Date();
        const nowMs = nowDate.getTime();
        const datePart = new Intl.DateTimeFormat('it-IT', {
          day: '2-digit',
          month: 'short',
        }).format(nowDate);
        const timePart = nowDate.toLocaleTimeString('it-IT', {
          hour: '2-digit',
          minute: '2-digit',
        });
        const nowLabel = `${datePart} · ${timePart}`;
        setChatHistory((prev) =>
          prev
            .map((entry) =>
              entry.id === target.id
                ? { ...entry, updatedAt: nowLabel, lastInteractedAt: nowMs }
                : entry
            )
            .sort((a, b) => (b.lastInteractedAt ?? 0) - (a.lastInteractedAt ?? 0))
        );
      };

      if (target.docId) {
        touchTargetInteraction();
        setDocumentChatThreads((prev) => ({ ...prev, [target.docId!]: target.messages }));
        setDocumentChatSources((prev) => ({ ...prev, [target.docId!]: syncedSources }));
        navigateTo(`/chat/doc/${target.docId}`, target.title, 'chat');
        return;
      }

      const targetFlow = target.flowId;
      const currentSessionId = stateRef.current.activeChatSessionId[targetFlow];
      const currentMsgs = stateRef.current.chatThreads[targetFlow] ?? [];
      if (currentSessionId !== target.id && currentMsgs.length > 0) {
        upsertChatHistoryEntry({
          id: currentSessionId,
          flowId: targetFlow,
          messages: currentMsgs,
          sources: stateRef.current.chatSources[targetFlow] ?? [],
          preserveOrder: true,
        });
      }

      touchTargetInteraction();
      setActiveChatSessionId((prev) => ({ ...prev, [targetFlow]: target.id }));
      setChatThreads((prev) => ({ ...prev, [targetFlow]: target.messages }));
      setChatSources((prev) => ({ ...prev, [targetFlow]: syncedSources }));
      setSourceDocIds((prev) => ({
        ...prev,
        [targetFlow]: syncedSources.filter((s) => s.isActive).map((s) => s.docId ?? s.id),
      }));
      navigateTo(`/chat/${targetFlow}`, target.title, 'chat');
    },
    [navigateTo, stopChatGeneration, upsertChatHistoryEntry]
  );

  const renameChatHistoryEntry = useCallback(
    (sessionId: string, newTitle: string) => {
      const cleaned = newTitle.trim();
      if (!cleaned) return;
      setCustomChatTitles((prev) => ({ ...prev, [sessionId]: cleaned }));
      setChatHistory((prev) =>
        prev.map((entry) => (entry.id === sessionId ? { ...entry, title: cleaned } : entry))
      );
      showToast(`Chat rinominata in "${cleaned}"`, 'success');
    },
    [showToast]
  );

  const renameActiveChatSession = useCallback(
    (flowId: ChatFlowId, newTitle: string, docId?: string) => {
      const cleaned = newTitle.trim();
      if (!cleaned) return;
      const sessionKey = docId ? `doc-session-${docId}` : stateRef.current.activeChatSessionId[flowId];
      setCustomChatTitles((prev) => ({ ...prev, [sessionKey]: cleaned }));
      setChatHistory((prev) =>
        prev.map((entry) => (entry.id === sessionKey ? { ...entry, title: cleaned } : entry))
      );
      setTabs((prev) =>
        prev.map((t) =>
          t.id === stateRef.current.activeTabId ? { ...t, title: cleaned } : t
        )
      );
      showToast(`Chat rinominata in "${cleaned}"`, 'success');
    },
    [showToast]
  );

  const addPdfHighlight = useCallback(
    (
      docId: string,
      highlight: Omit<PdfHighlight, 'id' | 'docId' | 'createdAt'>
    ): PdfHighlight => {
      const created: PdfHighlight = {
        ...highlight,
        id: `hl-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docId,
        createdAt: new Date().toISOString(),
      };
      setPdfAnnotations((prev) => {
        const bundle = prev[docId] ?? { highlights: [], stickyNotes: [] };
        return {
          ...prev,
          [docId]: {
            ...bundle,
            highlights: [...bundle.highlights, created],
          },
        };
      });
      return created;
    },
    []
  );

  const deletePdfHighlight = useCallback((docId: string, highlightId: string) => {
    setPdfAnnotations((prev) => {
      const bundle = prev[docId];
      if (!bundle) return prev;
      return {
        ...prev,
        [docId]: {
          ...bundle,
          highlights: bundle.highlights.filter((h) => h.id !== highlightId),
        },
      };
    });
  }, []);

  const addPdfStickyNote = useCallback(
    (
      docId: string,
      note: Omit<PdfStickyNote, 'id' | 'docId' | 'createdAt' | 'updatedAt'>
    ): PdfStickyNote => {
      const nowIso = new Date().toISOString();
      const created: PdfStickyNote = {
        ...note,
        id: `note-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        docId,
        createdAt: nowIso,
        updatedAt: nowIso,
      };
      setPdfAnnotations((prev) => {
        const bundle = prev[docId] ?? { highlights: [], stickyNotes: [] };
        return {
          ...prev,
          [docId]: {
            ...bundle,
            stickyNotes: [...bundle.stickyNotes, created],
          },
        };
      });
      return created;
    },
    []
  );

  const updatePdfStickyNote = useCallback(
    (
      docId: string,
      noteId: string,
      updates: Partial<Pick<PdfStickyNote, 'text' | 'color' | 'x' | 'y'>>
    ) => {
      const nowIso = new Date().toISOString();
      setPdfAnnotations((prev) => {
        const bundle = prev[docId];
        if (!bundle) return prev;
        return {
          ...prev,
          [docId]: {
            ...bundle,
            stickyNotes: bundle.stickyNotes.map((n) =>
              n.id === noteId ? { ...n, ...updates, updatedAt: nowIso } : n
            ),
          },
        };
      });
    },
    []
  );

  const deletePdfStickyNote = useCallback((docId: string, noteId: string) => {
    setPdfAnnotations((prev) => {
      const bundle = prev[docId];
      if (!bundle) return prev;
      return {
        ...prev,
        [docId]: {
          ...bundle,
          stickyNotes: bundle.stickyNotes.filter((n) => n.id !== noteId),
        },
      };
    });
  }, []);

  const deleteChatHistoryEntry = useCallback(
    (sessionId: string) => {
      const target = stateRef.current.chatHistory.find((h) => h.id === sessionId);
      if (!target) return;
      setChatHistory((prev) => prev.filter((h) => h.id !== sessionId));
      triggerUndoToast(`Chat "${target.title}" eliminata`, {
        kind: 'chat-history',
        entries: [target],
      });
    },
    [triggerUndoToast]
  );

  const deleteChatHistoryEntries = useCallback(
    (sessionIds: string[]) => {
      const idSet = new Set(sessionIds);
      const targets = stateRef.current.chatHistory.filter((h) => idSet.has(h.id));
      if (targets.length === 0) return;
      setChatHistory((prev) => prev.filter((h) => !idSet.has(h.id)));
      const label =
        targets.length === 1
          ? `Chat "${targets[0].title}" eliminata`
          : `${targets.length} chat eliminate`;
      triggerUndoToast(label, {
        kind: 'chat-history',
        entries: targets,
      });
    },
    [triggerUndoToast]
  );

  const archiveChatHistoryEntries = useCallback(
    (sessionIds: string[], archived: boolean) => {
      const idSet = new Set(sessionIds);
      const matching = stateRef.current.chatHistory.filter(
        (h) => idSet.has(h.id) && Boolean(h.archived) !== archived
      );
      if (matching.length === 0) return;
      setChatHistory((prev) =>
        prev.map((h) => (idSet.has(h.id) ? { ...h, archived } : h))
      );
      const msg = archived
        ? matching.length === 1
          ? `Chat "${matching[0].title}" archiviata`
          : `${matching.length} chat archiviate`
        : matching.length === 1
          ? `Chat "${matching[0].title}" ripristinata nella cronologia`
          : `${matching.length} chat ripristinate nella cronologia`;
      showToast(msg, 'success');
    },
    [showToast]
  );

  const updateMessagesInContext = useCallback(
    (
      context: { flowId?: ChatFlowId; docId?: string },
      updater: (msgs: ChatMessage[]) => ChatMessage[]
    ) => {
      if (context.docId) {
        setDocumentChatThreads((prev) => {
          const next = updater(prev[context.docId!] ?? []);
          return { ...prev, [context.docId!]: next };
        });
      } else if (context.flowId) {
        setChatThreads((prev) => {
          const next = updater(prev[context.flowId!] ?? []);
          const sid = stateRef.current.activeChatSessionId[context.flowId!];
          upsertChatHistoryEntry({
            id: sid,
            flowId: context.flowId!,
            messages: next,
            sources: stateRef.current.chatSources[context.flowId!] ?? [],
          });
          return { ...prev, [context.flowId!]: next };
        });
      }
    },
    [upsertChatHistoryEntry]
  );

  const deleteChatTurn = useCallback(
    (messageId: string, context: { flowId?: ChatFlowId; docId?: string }) => {
      const current = context.docId
        ? (stateRef.current.documentChatThreads[context.docId] ?? [])
        : context.flowId
          ? (stateRef.current.chatThreads[context.flowId] ?? [])
          : [];
      const idx = current.findIndex((m) => m.id === messageId);
      if (idx === -1) return;
      const removeCount =
        current[idx].role === 'user' && current[idx + 1]?.role === 'assistant' ? 2 : 1;
      const next = [...current.slice(0, idx), ...current.slice(idx + removeCount)];
      updateMessagesInContext(context, () => next);
      triggerUndoToast('Messaggio eliminato dalla chat', {
        kind: 'chat-turn',
        flowId: context.flowId,
        docId: context.docId,
        messages: current,
      });
    },
    [triggerUndoToast, updateMessagesInContext]
  );

  const editAndResendChatMessage = useCallback(
    (messageId: string, newText: string, context: { flowId?: ChatFlowId; docId?: string }) => {
      const cleaned = newText.trim();
      if (!cleaned) return;
      const current = context.docId
        ? (stateRef.current.documentChatThreads[context.docId] ?? [])
        : context.flowId
          ? (stateRef.current.chatThreads[context.flowId] ?? [])
          : [];
      const idx = current.findIndex((m) => m.id === messageId);
      if (idx === -1) return;
      const truncated = current.slice(0, idx);
      if (context.docId) {
        setDocumentChatThreads((prev) => ({ ...prev, [context.docId!]: truncated }));
        sendDocumentChatMessage(context.docId, cleaned);
      } else if (context.flowId) {
        setChatThreads((prev) => ({ ...prev, [context.flowId!]: truncated }));
        window.setTimeout(() => {
          sendChatMessage(context.flowId!, cleaned);
        }, 0);
      }
    },
    [sendChatMessage, sendDocumentChatMessage]
  );

  const retryChatMessage = useCallback(
    (messageId: string, context: { flowId?: ChatFlowId; docId?: string }) => {
      const current = context.docId
        ? (stateRef.current.documentChatThreads[context.docId] ?? [])
        : context.flowId
          ? (stateRef.current.chatThreads[context.flowId] ?? [])
          : [];
      const idx = current.findIndex((m) => m.id === messageId);
      if (idx === -1) return;
      const target = current[idx];
      const promptToRetry =
        target.retryPrompt ||
        [...current.slice(0, idx)].reverse().find((m) => m.role === 'user')?.content;
      if (!promptToRetry) return;
      const prevUserIdx = current.slice(0, idx).map((m) => m.role).lastIndexOf('user');
      const truncated = prevUserIdx >= 0 ? current.slice(0, prevUserIdx) : current.slice(0, idx);
      if (context.docId) {
        setDocumentChatThreads((prev) => ({ ...prev, [context.docId!]: truncated }));
        sendDocumentChatMessage(context.docId, promptToRetry);
      } else if (context.flowId) {
        setChatThreads((prev) => ({ ...prev, [context.flowId!]: truncated }));
        window.setTimeout(() => {
          sendChatMessage(context.flowId!, promptToRetry);
        }, 0);
      }
    },
    [sendChatMessage, sendDocumentChatMessage]
  );

  const revertDocumentDiff = useCallback(
    (messageId: string, docId: string, context: { flowId?: ChatFlowId; docId?: string }) => {
      const current = context.docId
        ? (stateRef.current.documentChatThreads[context.docId] ?? [])
        : context.flowId
          ? (stateRef.current.chatThreads[context.flowId] ?? [])
          : [];
      const msg = current.find((m) => m.id === messageId);
      const diff = msg?.documentDiffs?.find((d) => d.docId === docId);
      if (!diff || diff.reverted) return;

      setDocuments((prev) => {
        const next = prev.map((d) =>
          d.id === docId ? { ...d, ...diff.previousSnapshot } : d
        );
        savePersistedSharedState({
          documents: next,
          folders: stateRef.current.folders,
          events: stateRef.current.events,
        });
        return next;
      });

      updateMessagesInContext(context, (msgs) =>
        msgs.map((m) =>
          m.id === messageId
            ? {
              ...m,
              documentDiffs: (m.documentDiffs ?? []).map((d) =>
                d.docId === docId ? { ...d, reverted: true } : d
              ),
            }
            : m
        )
      );
      showToast(`Ripristinata la versione precedente di "${diff.docName}"`, 'info');
    },
    [showToast, updateMessagesInContext]
  );

  const toggleChatSource = useCallback(
    (flowId: ChatFlowId, sourceId: string, docId?: string) => {
      const applyToggle = (list: ChatSourceItem[]): ChatSourceItem[] => {
        const liveFolders = stateRef.current.folders;
        const liveDocs = stateRef.current.documents;
        const target = list.find((s) => s.id === sourceId);
        if (!target) return list;

        // 1. Toggling a FOLDER source -> automatically selects or deselects ALL its child documents!
        if (target.kind === 'folder' && target.folderId) {
          const descendantIds = new Set(
            getFolderDescendantDocIds(target.folderId, liveFolders, liveDocs)
          );
          const childItems = list.filter(
            (s) => s.kind !== 'folder' && descendantIds.has(s.docId ?? s.id)
          );
          const allChildrenCurrentlyActive =
            childItems.length > 0 ? childItems.every((c) => c.isActive) : target.isActive;
          const nextActive = !allChildrenCurrentlyActive;

          return list.map((s) => {
            if (s.id === sourceId) return { ...s, isActive: nextActive };
            if (s.kind !== 'folder' && descendantIds.has(s.docId ?? s.id)) {
              return { ...s, isActive: nextActive };
            }
            return s;
          });
        }

        // 2. Toggling a single DOCUMENT source -> flips that doc and syncs any parent folder source
        const toggledDocId = target.docId ?? target.id;
        const afterDocToggle = list.map((s) =>
          s.id === sourceId ? { ...s, isActive: !s.isActive } : s
        );

        return afterDocToggle.map((s) => {
          if (s.kind === 'folder' && s.folderId) {
            const descIds = new Set(getFolderDescendantDocIds(s.folderId, liveFolders, liveDocs));
            if (descIds.has(toggledDocId)) {
              const children = afterDocToggle.filter(
                (item) => item.kind !== 'folder' && descIds.has(item.docId ?? item.id)
              );
              const anyChildActive = children.some((c) => c.isActive);
              return { ...s, isActive: anyChildActive };
            }
          }
          return s;
        });
      };

      if (docId) {
        setDocumentChatSources((prev) => {
          const updated = applyToggle(prev[docId] ?? []);
          stateRef.current = {
            ...stateRef.current,
            documentChatSources: { ...stateRef.current.documentChatSources, [docId]: updated },
          };
          return {
            ...prev,
            [docId]: updated,
          };
        });
        return;
      }

      setChatSources((prev) => {
        const updated = applyToggle(prev[flowId] ?? []);
        stateRef.current = {
          ...stateRef.current,
          chatSources: { ...stateRef.current.chatSources, [flowId]: updated },
        };
        setSourceDocIds((prevIds) => ({
          ...prevIds,
          [flowId]: resolveActiveSourceDocIds(
            updated,
            stateRef.current.folders,
            stateRef.current.documents
          ),
        }));
        return {
          ...prev,
          [flowId]: updated,
        };
      });
    },
    []
  );

  const setAllChatSourcesActive = useCallback(
    (flowId: ChatFlowId, isActive: boolean, docId?: string) => {
      if (docId) {
        setDocumentChatSources((prev) => {
          const list = prev[docId] ?? [];
          return {
            ...prev,
            [docId]: list.map((s) => ({ ...s, isActive })),
          };
        });
        return;
      }

      setChatSources((prev) => {
        const list = prev[flowId] ?? [];
        const updated = list.map((s) => ({ ...s, isActive }));
        setSourceDocIds((prevIds) => ({
          ...prevIds,
          [flowId]: resolveActiveSourceDocIds(
            updated,
            stateRef.current.folders,
            stateRef.current.documents
          ),
        }));
        return {
          ...prev,
          [flowId]: updated,
        };
      });
    },
    []
  );

  const removeChatSource = useCallback(
    (flowId: ChatFlowId, sourceId: string, docId?: string) => {
      const applyRemove = (list: ChatSourceItem[]): ChatSourceItem[] => {
        const liveFolders = stateRef.current.folders;
        const liveDocs = stateRef.current.documents;
        const target = list.find((s) => s.id === sourceId);
        if (!target) return list;

        if (target.kind === 'folder' && target.folderId) {
          const descendantIds = new Set(
            getFolderDescendantDocIds(target.folderId, liveFolders, liveDocs)
          );
          return list.filter(
            (s) =>
              s.id !== sourceId &&
              !(s.kind !== 'folder' && descendantIds.has(s.docId ?? s.id))
          );
        }

        const removedDocId = target.docId ?? target.id;
        const remaining = list.filter((s) => s.id !== sourceId);
        // If removing this doc leaves a parent folder source with 0 remaining children in Fonti, drop the empty folder source
        return remaining.filter((s) => {
          if (s.kind === 'folder' && s.folderId) {
            const descIds = new Set(getFolderDescendantDocIds(s.folderId, liveFolders, liveDocs));
            if (descIds.has(removedDocId)) {
              return remaining.some(
                (item) => item.kind !== 'folder' && descIds.has(item.docId ?? item.id)
              );
            }
          }
          return true;
        });
      };

      const previousSources = docId
        ? [...(stateRef.current.documentChatSources[docId] ?? [])]
        : [...(stateRef.current.chatSources[flowId] ?? [])];
      const removedTarget = previousSources.find((s) => s.id === sourceId);

      if (docId) {
        setDocumentChatSources((prev) => {
          const updated = applyRemove(prev[docId] ?? []);
          stateRef.current = {
            ...stateRef.current,
            documentChatSources: { ...stateRef.current.documentChatSources, [docId]: updated },
          };
          return {
            ...prev,
            [docId]: updated,
          };
        });
      } else {
        setChatSources((prev) => {
          const updated = applyRemove(prev[flowId] ?? []);
          stateRef.current = {
            ...stateRef.current,
            chatSources: { ...stateRef.current.chatSources, [flowId]: updated },
          };
          setSourceDocIds((prevIds) => ({
            ...prevIds,
            [flowId]: resolveActiveSourceDocIds(
              updated,
              stateRef.current.folders,
              stateRef.current.documents
            ),
          }));
          return {
            ...prev,
            [flowId]: updated,
          };
        });
      }

      if (removedTarget) {
        const label =
          removedTarget.kind === 'folder'
            ? `Cartella «${removedTarget.name}» rimossa dalle fonti`
            : `Fonte «${removedTarget.name}» rimossa dalla chat`;
        triggerUndoToast(label, {
          kind: 'chat-sources',
          flowId,
          docId,
          previousSources,
        });
      } else {
        showToast('Fonte rimossa dalla chat', 'info');
      }
    },
    [showToast, triggerUndoToast]
  );

  const addSourcesToChat = useCallback(
    (
      docIds: string[],
      target?: { flowId?: ChatFlowId; docId?: string }
    ): DocumentItem[] => {
      if (docIds.length === 0) return [];
      const liveDocs = stateRef.current.documents;
      const matchedDocs = docIds
        .map((id) => liveDocs.find((d) => d.id === id))
        .filter((d): d is DocumentItem => Boolean(d));
      if (matchedDocs.length === 0) return [];

      const incomingSources: ChatSourceItem[] = matchedDocs.map((d) => ({
        id: d.id,
        kind: 'document',
        name: d.name,
        size: d.size,
        format: d.format,
        isInArchive: true,
        docId: d.id,
        isActive: true,
      }));

      // Resolve target chat automatically from current route if not explicitly provided
      const route = stateRef.current.currentRoute;
      let resolvedDocId = target?.docId;
      let resolvedFlowId = target?.flowId;

      if (!resolvedDocId && !resolvedFlowId) {
        if (route.startsWith('/chat/doc/')) {
          resolvedDocId = route.slice('/chat/doc/'.length);
        } else if (
          route === '/chat/capire-contratto' ||
          route === '/chat/trovare-informazione' ||
          route === '/chat/verificare-documenti'
        ) {
          resolvedFlowId = route.replace('/chat/', '') as ChatFlowId;
        } else {
          resolvedFlowId = 'trovare-informazione';
        }
      }

      const isAlreadyActive = (list: ChatSourceItem[], doc: DocumentItem) => {
        const docNameLower = doc.name.trim().toLowerCase();
        return list.some(
          (s) =>
            s.kind !== 'folder' &&
            s.isActive &&
            (s.id === doc.id ||
              s.docId === doc.id ||
              (s.isInArchive && s.name.trim().toLowerCase() === docNameLower))
        );
      };

      if (resolvedDocId) {
        const dId = resolvedDocId;
        const primaryDoc = liveDocs.find((d) => d.id === dId);
        const existingList = stateRef.current.documentChatSources[dId] ?? [];
        const baseList =
          existingList.length > 0
            ? existingList
            : primaryDoc
              ? [
                {
                  id: primaryDoc.id,
                  kind: 'document' as const,
                  name: primaryDoc.name,
                  size: primaryDoc.size,
                  format: primaryDoc.format,
                  isInArchive: true,
                  docId: primaryDoc.id,
                  isActive: true,
                },
              ]
              : [];
        const newlyAdded = matchedDocs.filter((d) => !isAlreadyActive(baseList, d));
        if (newlyAdded.length === 0) return [];
        const newlyAddedSources = incomingSources.filter((s) =>
          newlyAdded.some((d) => d.id === s.id)
        );
        const merged = mergeChatSources(baseList, newlyAddedSources);
        setDocumentChatSources((prev) => ({ ...prev, [dId]: merged }));
        stateRef.current = {
          ...stateRef.current,
          documentChatSources: { ...stateRef.current.documentChatSources, [dId]: merged },
        };
        const historyId = `doc-session-${dId}`;
        setChatHistory((histPrev) =>
          histPrev.map((entry) =>
            entry.id === historyId ? { ...entry, sources: merged } : entry
          )
        );
        return newlyAdded;
      }

      const fId = resolvedFlowId ?? 'trovare-informazione';
      const sessionId = stateRef.current.activeChatSessionId[fId];
      const existingFlowSources = stateRef.current.chatSources[fId] ?? [];
      const newlyAdded = matchedDocs.filter((d) => !isAlreadyActive(existingFlowSources, d));
      if (newlyAdded.length === 0) return [];

      const newlyAddedSources = incomingSources.filter((s) =>
        newlyAdded.some((d) => d.id === s.id)
      );
      const merged = mergeChatSources(existingFlowSources, newlyAddedSources);
      setChatSources((prev) => ({ ...prev, [fId]: merged }));
      stateRef.current = {
        ...stateRef.current,
        chatSources: { ...stateRef.current.chatSources, [fId]: merged },
      };
      setSourceDocIds((prevIds) => ({
        ...prevIds,
        [fId]: resolveActiveSourceDocIds(
          merged,
          stateRef.current.folders,
          stateRef.current.documents
        ),
      }));
      setChatHistory((histPrev) =>
        histPrev.map((entry) =>
          entry.id === sessionId ? { ...entry, sources: merged } : entry
        )
      );

      return newlyAdded;
    },
    [mergeChatSources]
  );

  const addFolderSourcesToChat = useCallback(
    (
      folderIds: string[],
      target?: { flowId?: ChatFlowId; docId?: string }
    ): FolderItem[] => {
      if (folderIds.length === 0) return [];
      const liveFolders = stateRef.current.folders;
      const liveDocs = stateRef.current.documents;
      const matchedFolders = folderIds
        .map((id) => liveFolders.find((f) => f.id === id))
        .filter((f): f is FolderItem => Boolean(f));
      if (matchedFolders.length === 0) return [];

      const incomingSources = matchedFolders.flatMap((f) =>
        buildFolderAndChildSources(f, liveFolders, liveDocs)
      );

      const route = stateRef.current.currentRoute;
      let resolvedDocId = target?.docId;
      let resolvedFlowId = target?.flowId;
      if (!resolvedDocId && !resolvedFlowId) {
        if (route.startsWith('/chat/doc/')) {
          resolvedDocId = route.slice('/chat/doc/'.length);
        } else if (
          route === '/chat/capire-contratto' ||
          route === '/chat/trovare-informazione' ||
          route === '/chat/verificare-documenti'
        ) {
          resolvedFlowId = route.replace('/chat/', '') as ChatFlowId;
        } else {
          resolvedFlowId = 'trovare-informazione';
        }
      }

      const isAlreadyActiveFolder = (list: ChatSourceItem[], folder: FolderItem) =>
        list.some((s) => s.kind === 'folder' && s.folderId === folder.id && s.isActive);

      if (resolvedDocId) {
        const dId = resolvedDocId;
        const primaryDoc = liveDocs.find((d) => d.id === dId);
        const existingList = stateRef.current.documentChatSources[dId] ?? [];
        const baseList =
          existingList.length > 0
            ? existingList
            : primaryDoc
              ? [buildChatSourceFromDoc(primaryDoc, liveDocs)]
              : [];
        const newlyAdded = matchedFolders.filter((f) => !isAlreadyActiveFolder(baseList, f));
        if (newlyAdded.length === 0) return [];
        const allowedFolderIds = new Set(newlyAdded.map((f) => f.id));
        const allowedChildDocIds = new Set(
          newlyAdded.flatMap((f) => getFolderDescendantDocIds(f.id, liveFolders, liveDocs))
        );
        const merged = mergeChatSources(
          baseList,
          incomingSources.filter(
            (s) =>
              (s.kind === 'folder' && s.folderId && allowedFolderIds.has(s.folderId)) ||
              (s.kind !== 'folder' && allowedChildDocIds.has(s.docId ?? s.id))
          )
        );
        setDocumentChatSources((prev) => ({ ...prev, [dId]: merged }));
        stateRef.current = {
          ...stateRef.current,
          documentChatSources: { ...stateRef.current.documentChatSources, [dId]: merged },
        };
        const historyId = `doc-session-${dId}`;
        setChatHistory((histPrev) =>
          histPrev.map((entry) =>
            entry.id === historyId ? { ...entry, sources: merged } : entry
          )
        );
        return newlyAdded;
      }

      const fId = resolvedFlowId ?? 'trovare-informazione';
      const sessionId = stateRef.current.activeChatSessionId[fId];
      const existingFlowSources = stateRef.current.chatSources[fId] ?? [];
      const newlyAdded = matchedFolders.filter((f) => !isAlreadyActiveFolder(existingFlowSources, f));
      if (newlyAdded.length === 0) return [];

      const allowedFolderIds = new Set(newlyAdded.map((f) => f.id));
      const allowedChildDocIds = new Set(
        newlyAdded.flatMap((f) => getFolderDescendantDocIds(f.id, liveFolders, liveDocs))
      );
      const merged = mergeChatSources(
        existingFlowSources,
        incomingSources.filter(
          (s) =>
            (s.kind === 'folder' && s.folderId && allowedFolderIds.has(s.folderId)) ||
            (s.kind !== 'folder' && allowedChildDocIds.has(s.docId ?? s.id))
        )
      );
      setChatSources((prev) => ({ ...prev, [fId]: merged }));
      stateRef.current = {
        ...stateRef.current,
        chatSources: { ...stateRef.current.chatSources, [fId]: merged },
      };
      setSourceDocIds((prevIds) => ({
        ...prevIds,
        [fId]: resolveActiveSourceDocIds(merged, liveFolders, liveDocs),
      }));
      setChatHistory((histPrev) =>
        histPrev.map((entry) =>
          entry.id === sessionId ? { ...entry, sources: merged } : entry
        )
      );
      return newlyAdded;
    },
    [buildChatSourceFromDoc, buildChatSourceFromFolder, mergeChatSources]
  );

  const addTransientSourceToChat = useCallback(
    (doc: DocumentItem, target?: { flowId?: ChatFlowId; docId?: string }) => {
      const incoming = buildChatSourceFromDoc(doc, stateRef.current.documents);
      const resolvedDocId = target?.docId;
      const resolvedFlowId = target?.flowId ?? 'trovare-informazione';

      if (resolvedDocId) {
        setDocumentChatSources((prev) => {
          const existing = prev[resolvedDocId] ?? [];
          const merged = mergeChatSources(existing, [incoming]);
          const historyId = `doc-session-${resolvedDocId}`;
          setChatHistory((histPrev) =>
            histPrev.map((entry) =>
              entry.id === historyId ? { ...entry, sources: merged } : entry
            )
          );
          return { ...prev, [resolvedDocId]: merged };
        });
        return;
      }

      const sessionId = stateRef.current.activeChatSessionId[resolvedFlowId];
      setChatSources((prev) => {
        const existing = prev[resolvedFlowId] ?? [];
        const merged = mergeChatSources(existing, [incoming]);
        setSourceDocIds((prevIds) => ({
          ...prevIds,
          [resolvedFlowId]: merged.filter((s) => s.isActive).map((s) => s.docId ?? s.id),
        }));
        setChatHistory((histPrev) =>
          histPrev.map((entry) =>
            entry.id === sessionId ? { ...entry, sources: merged } : entry
          )
        );
        return { ...prev, [resolvedFlowId]: merged };
      });
    },
    [buildChatSourceFromDoc, mergeChatSources]
  );

  const prepareTransientPcAttachment = useCallback(
    async (file: File): Promise<DocumentItem | null> => {
      if (!isSupportedUploadFile(file)) {
        showToast(
          `Formato non supportato (${file.name}). Usa PDF, immagini o TXT.`,
          'warning'
        );
        return null;
      }

      const fileUrl = URL.createObjectURL(file);
      const analyzed = await analyzeUploadedFile(file);
      const todayFormatted = new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date());

      const tempDocId = `pc-src-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      void saveDocumentBlob(tempDocId, file);

      return {
        id: tempDocId,
        name: file.name,
        format: analyzed.format,
        size: analyzed.sizeLabel,
        folderId: null,
        property: analyzed.category,
        updatedAt: todayFormatted,
        archivedAt: new Date().toISOString().slice(0, 10),
        expirationDate: analyzed.expiryDate,
        expirationLabel: analyzed.expiryLabel,
        tagIds: [],
        isRecent: true,
        isFavorite: false,
        ocrApplied: true,
        excerptTitle: analyzed.cleanTitle,
        excerptBody: analyzed.extractedText || analyzed.summary,
        highlightedClause:
          analyzed.highlightedClause ||
          (analyzed.expiryDate
            ? `${analyzed.expiryLabel || 'Scadenza'}: ${formatItalianLongDate(analyzed.expiryDate)}`
            : undefined),
        status:
          analyzed.readStatus === 'unreadable'
            ? 'issue'
            : analyzed.readStatus === 'warning' || analyzed.readStatus === 'too_large'
              ? 'warning'
              : 'ok',
        tags: ['allegato-pc', analyzed.format.toLowerCase()],
        fileUrl,
        mimeType: file.type || undefined,
        category: analyzed.category,
        expiryDate: analyzed.expiryDate,
        summary: analyzed.summary,
        extractedText: analyzed.extractedText,
        pageCount: analyzed.pageCount,
        readStatus: analyzed.readStatus,
        readErrorMessage: analyzed.readErrorMessage,
        scanReport: analyzed.scanReport,
        isUserUploaded: true,
        isTransient: true,
        rawFile: file,
      };
    },
    [showToast]
  );

  const saveChatSourceToArchive = useCallback(
    (
      source: ChatSourceItem,
      targetFolderId: string | null,
      context?: { flowId?: ChatFlowId; docId?: string; skipAiOverview?: boolean }
    ): DocumentItem | null => {
      const baseDoc = source.transientDoc;
      const skipAi = Boolean(context?.skipAiOverview);
      const newDocId = `doc-local-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;
      const todayFormatted = new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date());
      const noAiSummary =
        'Riepilogo AI disattivato all’archiviazione. Il documento è archiviato localmente su questo dispositivo.';

      const archivedDoc: DocumentItem = baseDoc
        ? {
          ...baseDoc,
          id: newDocId,
          folderId: targetFolderId,
          isTransient: false,
          rawFile: undefined,
          updatedAt: todayFormatted,
          archivedAt: new Date().toISOString().slice(0, 10),
          ...(skipAi
            ? {
              ocrApplied: false,
              aiOverviewSkipped: true,
              summary: noAiSummary,
              scanReport: undefined,
              expirationDate: null,
              expirationLabel: undefined,
              expiryDate: null,
              highlightedClause: undefined,
              status: 'ok' as const,
            }
            : {}),
        }
        : {
          id: newDocId,
          name: source.name,
          format: source.format,
          size: source.size,
          folderId: targetFolderId,
          property: 'Documento salvato da chat',
          updatedAt: todayFormatted,
          archivedAt: new Date().toISOString().slice(0, 10),
          expirationDate: null,
          tagIds: [],
          isRecent: true,
          isFavorite: false,
          ocrApplied: !skipAi,
          ...(skipAi ? { aiOverviewSkipped: true } : {}),
          excerptTitle: source.name.replace(/\.[^.]+$/, ''),
          excerptBody: skipAi
            ? noAiSummary
            : `Documento ${source.name} salvato in Archivio dalla chat.`,
          ...(skipAi ? { summary: noAiSummary } : {}),
          status: 'ok',
          tags: ['caricato', source.format.toLowerCase()],
          isUserUploaded: true,
        };

      if (baseDoc?.rawFile) {
        void saveDocumentBlob(newDocId, baseDoc.rawFile);
      } else if (baseDoc?.id) {
        void copyDocumentBlob(baseDoc.id, newDocId);
      }

      setDocuments((prev) => [archivedDoc, ...prev]);
      setLastUploadedDocumentId(newDocId);
      if (!skipAi) {
        createAutoDeadlineEventForDocument(archivedDoc);
      }

      const updateSourceList = (list: ChatSourceItem[]) =>
        list.map((s) =>
          s.id === source.id
            ? {
              ...s,
              id: newDocId,
              docId: newDocId,
              isInArchive: true,
              transientDoc: undefined,
            }
            : s
        );

      const updateMessageAttachments = (msgs: ChatMessage[]) =>
        msgs.map((m) =>
          m.attachments
            ? {
              ...m,
              attachments: m.attachments.map((att) =>
                att.id === source.id ? { ...att, id: newDocId } : att
              ),
            }
            : m
        );

      if (context?.flowId) {
        const fId = context.flowId;
        setChatSources((prev) => ({
          ...prev,
          [fId]: updateSourceList(prev[fId] ?? []),
        }));
        setSourceDocIds((prev) => ({
          ...prev,
          [fId]: (prev[fId] ?? []).map((id) => (id === source.id ? newDocId : id)),
        }));
        setChatThreads((prev) => ({
          ...prev,
          [fId]: updateMessageAttachments(prev[fId] ?? []),
        }));
      }

      if (context?.docId) {
        const dId = context.docId;
        setDocumentChatSources((prev) => ({
          ...prev,
          [dId]: updateSourceList(prev[dId] ?? []),
        }));
        setDocumentChatThreads((prev) => ({
          ...prev,
          [dId]: updateMessageAttachments(prev[dId] ?? []),
        }));
      }

      setChatHistory((prev) =>
        prev.map((entry) => ({
          ...entry,
          sources: updateSourceList(entry.sources),
          messages: updateMessageAttachments(entry.messages),
        }))
      );

      const targetFolder = targetFolderId
        ? stateRef.current.folders.find((f) => f.id === targetFolderId)
        : null;
      const destName = targetFolder ? targetFolder.name : 'Archivio';
      showToast(`«${archivedDoc.name}» salvato in «${destName}»`, 'success');
      return archivedDoc;
    },
    [showToast]
  );

  const recoverChatDeletedDocuments = useCallback(
    (
      messageId: string,
      context: { flowId?: ChatFlowId; docId?: string }
    ): boolean => {
      const thread = context.docId
        ? (stateRef.current.documentChatThreads[context.docId] ?? [])
        : context.flowId
          ? (stateRef.current.chatThreads[context.flowId] ?? [])
          : [];
      const targetMsg = thread.find((m) => m.id === messageId);
      const rec = targetMsg?.deletedDocRecovery;
      if (!rec || rec.recovered || rec.expired || rec.documents.length === 0) {
        return false;
      }

      const currentUserTurns = thread.filter((m) => m.role === 'user').length;
      if (currentUserTurns >= rec.deletedAtUserTurnIndex + 2) {
        // Past validity window -> permanently expire & purge snapshot
        const markExpired = (msgs: ChatMessage[]) =>
          msgs.map((m) =>
            m.id === messageId && m.deletedDocRecovery
              ? {
                ...m,
                deletedDocRecovery: {
                  ...m.deletedDocRecovery,
                  documents: [],
                  expired: true,
                },
              }
              : m
          );
        if (context.docId) {
          setDocumentChatThreads((prev) => ({
            ...prev,
            [context.docId!]: markExpired(prev[context.docId!] ?? []),
          }));
        } else if (context.flowId) {
          setChatThreads((prev) => ({
            ...prev,
            [context.flowId!]: markExpired(prev[context.flowId!] ?? []),
          }));
        }
        setChatHistory((prev) =>
          prev.map((entry) => ({ ...entry, messages: markExpired(entry.messages) }))
        );
        return false;
      }

      // Restore deleted documents integrally to their original folder & metadata
      const toRestore = rec.documents;
      setDocuments((prev) => {
        const existingIds = new Set(prev.map((d) => d.id));
        const uniqueRestored = toRestore.filter((d) => !existingIds.has(d.id));
        const next = [...uniqueRestored, ...prev];
        savePersistedSharedState({
          documents: next,
          folders: stateRef.current.folders,
          events: stateRef.current.events,
        });
        return next;
      });

      const markRecovered = (msgs: ChatMessage[]) =>
        msgs.map((m) =>
          m.id === messageId && m.deletedDocRecovery
            ? {
              ...m,
              deletedDocRecovery: {
                ...m.deletedDocRecovery,
                documents: [],
                recovered: true,
              },
            }
            : m
        );

      if (context.docId) {
        setDocumentChatThreads((prev) => ({
          ...prev,
          [context.docId!]: markRecovered(prev[context.docId!] ?? []),
        }));
      } else if (context.flowId) {
        setChatThreads((prev) => ({
          ...prev,
          [context.flowId!]: markRecovered(prev[context.flowId!] ?? []),
        }));
      }
      setChatHistory((prev) =>
        prev.map((entry) => ({ ...entry, messages: markRecovered(entry.messages) }))
      );

      showToast(
        toRestore.length === 1
          ? `Documento «${toRestore[0].name}» recuperato nell’Archivio`
          : `${toRestore.length} documenti recuperati nell’Archivio`,
        'success'
      );
      return true;
    },
    [showToast]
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
          folderId: 'folder-affitto',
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
  const setCalendarViewSynced = useCallback((view: CalendarViewMode) => {
    setCalendarView(view);
    stateRef.current = { ...stateRef.current, calendarView: view };
  }, []);

  const syncCalendarCursor = useCallback((isoDate: string) => {
    const dt = parseIsoDate(isoDate);
    setCalendarCursorDate(isoDate);
    setCalendarYear(dt.getFullYear());
    setCalendarMonth(dt.getMonth());
  }, []);

  const goToPreviousMonth = useCallback(() => {
    const nextIso = addMonthsIso(calendarCursorDate, -1);
    syncCalendarCursor(nextIso);
  }, [calendarCursorDate, syncCalendarCursor]);

  const goToNextMonth = useCallback(() => {
    const nextIso = addMonthsIso(calendarCursorDate, 1);
    syncCalendarCursor(nextIso);
  }, [calendarCursorDate, syncCalendarCursor]);

  const goToPreviousPeriod = useCallback(() => {
    if (calendarView === 'week') {
      syncCalendarCursor(addDaysIso(calendarCursorDate, -7));
    } else {
      syncCalendarCursor(addMonthsIso(calendarCursorDate, -1));
    }
  }, [calendarCursorDate, calendarView, syncCalendarCursor]);

  const goToNextPeriod = useCallback(() => {
    if (calendarView === 'week') {
      syncCalendarCursor(addDaysIso(calendarCursorDate, 7));
    } else {
      syncCalendarCursor(addMonthsIso(calendarCursorDate, 1));
    }
  }, [calendarCursorDate, calendarView, syncCalendarCursor]);

  const goToTodayMonth = useCallback(() => {
    const todayIso = getTodayIso();
    syncCalendarCursor(todayIso);
    setSelectedCalendarDay(todayIso);
    setTodayScrollTick((t) => t + 1);
    showToast('Calendario centrato su Oggi', 'info');
  }, [showToast, syncCalendarCursor]);

  const goToDateMonth = useCallback(
    (isoDate: string) => {
      syncCalendarCursor(isoDate);
      setSelectedCalendarDay(isoDate);
    },
    [syncCalendarCursor]
  );

  const selectCalendarDay = useCallback((isoDate: string | null) => {
    setSelectedCalendarDay(isoDate);
  }, []);

  const openEventModal = useCallback(
    (
      type: CalendarEventType = 'appuntamento',
      prefillDate?: string,
      extraPrefill?: Omit<EventModalPrefill, 'eventId'>,
      options?: { openInNewTab?: boolean; tabTitle?: string }
    ) => {
      const targetDate = prefillDate || extraPrefill?.date || selectedCalendarDay || getTodayIso();
      const fullPrefill: EventModalPrefill = {
        ...extraPrefill,
        date: targetDate,
        type,
      };
      const newEventRoute = targetDate
        ? `/calendar/new?date=${encodeURIComponent(targetDate)}`
        : '/calendar/new';

      if (options?.openInNewTab) {
        saveTabViewState(stateRef.current.activeTabId);
        const hasValidDate = /^\d{4}-\d{2}-\d{2}$/.test(targetDate);
        const targetDt = hasValidDate ? parseIsoDate(targetDate) : null;
        const rawTitle = options.tabTitle || (extraPrefill?.title ? `Modifica: ${extraPrefill.title}` : 'Nuovo evento');
        const tabTitle = rawTitle.length > 26 ? `${rawTitle.slice(0, 26)}…` : rawTitle;
        const newTab: AppTab = {
          id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: tabTitle,
          route: newEventRoute,
          icon: 'calendar',
        };
        const cleanState = createCleanTabViewState({
          ...(hasValidDate && targetDt
            ? {
              calendarCursorDate: targetDate,
              calendarYear: targetDt.getFullYear(),
              calendarMonth: targetDt.getMonth(),
              selectedCalendarDay: targetDate,
            }
            : {}),
          isEventModalOpen: true,
          editingEventId: null,
          eventModalMode: 'create',
          eventModalType: type,
          eventModalPrefill: fullPrefill,
        });
        tabViewStateRef.current[newTab.id] = cleanState;
        applyTabViewState(cleanState);
        stateRef.current = { ...stateRef.current, activeTabId: newTab.id };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
        navigate(newEventRoute);
        return;
      }

      setEditingEventId(null);
      setEventModalMode('create');
      setEventModalType(type);
      if (prefillDate || extraPrefill?.date) {
        setSelectedCalendarDay(targetDate);
      }
      setEventModalPrefill(fullPrefill);
      setIsEventModalOpen(true);

      if (`${location.pathname}${location.search}` !== newEventRoute) {
        setTabs((prev) =>
          prev.map((t) =>
            t.id === activeTabId ? { ...t, route: newEventRoute } : t
          )
        );
        navigate(newEventRoute);
      }
    },
    [
      activeTabId,
      applyTabViewState,
      createCleanTabViewState,
      location.pathname,
      location.search,
      navigate,
      saveTabViewState,
      selectedCalendarDay,
    ]
  );

  const openEditEventModal = useCallback(
    (eventId: string) => {
      const target = events.find((e) => e.id === eventId);
      if (!target) return;
      setEditingEventId(eventId);
      setEventModalMode('edit');
      setEventModalType(target.type);
      setSelectedCalendarDay(target.date);
      setEventModalPrefill({
        eventId: target.id,
        date: target.date,
        startTime: target.startTime,
        endTime: target.endTime,
        isAllDay: target.isAllDay,
        type: target.type,
      });
      setIsEventModalOpen(true);
    },
    [events]
  );

  const openViewEventModal = useCallback(
    (eventId: string) => {
      const target = events.find((e) => e.id === eventId);
      if (!target) return;
      setEditingEventId(eventId);
      setEventModalMode('view');
      setEventModalType(target.type);
      setSelectedCalendarDay(target.date);
      setEventModalPrefill({
        eventId: target.id,
        date: target.date,
        startTime: target.startTime,
        endTime: target.endTime,
        isAllDay: target.isAllDay,
        type: target.type,
      });
      setIsEventModalOpen(true);
    },
    [events]
  );

  const closeEventModal = useCallback(() => {
    setIsEventModalOpen(false);
    setEditingEventId(null);
    setEventModalMode('create');
    setEventModalPrefill(null);
    if (location.pathname === '/calendar/new') {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === activeTabId ? { ...t, route: '/calendar', title: 'Calendario' } : t
        )
      );
      navigate('/calendar');
    }
  }, [activeTabId, location.pathname, navigate]);

  const addCalendarEvent = useCallback(
    (input: NewEventInput): CalendarEvent => {
      const safeTitle = input.title.trim().slice(0, 80);
      const isAllDay = input.isAllDay ?? (!input.startTime && !input.time);
      const resolvedEndTime =
        !isAllDay && input.startTime
          ? input.endTime || getDefaultEndTime(input.startTime)
          : undefined;
      const formattedTime = isAllDay
        ? undefined
        : input.startTime
          ? formatTimeRange24(input.startTime, resolvedEndTime, false)
          : input.time;
      const type: CalendarEventType = input.type ?? (isAllDay ? 'scadenza' : 'appuntamento');
      const color = input.color || CALENDAR_COLOR_PALETTE[0].hex;
      const subtitle =
        input.subtitle ||
        input.location ||
        input.description?.slice(0, 60) ||
        input.linkedPractice ||
        (isAllDay ? 'Tutto il giorno' : formattedTime || 'Impegno');

      const occurrenceDates = expandRecurringDates(input.date, input.recurrence);
      const isRecurring = occurrenceDates.length > 1;
      const recurrenceGroupId = isRecurring ? `rec-${Date.now()}` : undefined;
      const baseId = `${Date.now()}-${Math.random().toString(36).slice(2, 5)}`;

      const createdList: CalendarEvent[] = occurrenceDates.map((occDate, idx) => ({
        id: idx === 0 ? `ev-${baseId}` : `ev-${baseId}-${idx}`,
        title: safeTitle,
        shortTitle: safeTitle,
        subtitle,
        description: input.description,
        date: occDate,
        isAllDay,
        startTime: isAllDay ? undefined : input.startTime,
        endTime: isAllDay ? undefined : resolvedEndTime,
        time: formattedTime,
        color,
        attachments: input.attachments ?? [],
        location: input.location,
        linkedPractice: input.linkedPractice,
        reminder: input.reminder || '1 giorno prima',
        type,
        ...(input.isAutoGenerated ? { isAutoGenerated: true } : {}),
        ...(input.recurrence && input.recurrence.frequency !== 'none'
          ? { recurrence: input.recurrence, recurrenceGroupId }
          : {}),
      }));

      const created = createdList[0];

      const nextEvents = [...stateRef.current.events, ...createdList].sort((a, b) => {
        const d = a.date.localeCompare(b.date);
        if (d !== 0) return d;
        if (a.isAllDay && !b.isAllDay) return -1;
        if (!a.isAllDay && b.isAllDay) return 1;
        return (a.startTime || '').localeCompare(b.startTime || '');
      });
      stateRef.current = { ...stateRef.current, events: nextEvents };
      setEvents(nextEvents);
      setIsEventModalOpen(false);
      setEditingEventId(null);
      setEventModalMode('create');
      setEventModalPrefill(null);
      if (location.pathname === '/calendar/new') {
        setTabs((prev) =>
          prev.map((t) =>
            t.id === activeTabId ? { ...t, route: '/calendar', title: 'Calendario' } : t
          )
        );
        navigate('/calendar');
      }
      showToast(
        isRecurring
          ? `Evento salvato: ${created.title} (${createdList.length} occorrenze)`
          : `Evento salvato: ${created.title}`,
        'success'
      );
      return created;
    },
    [activeTabId, location.pathname, navigate, showToast]
  );

  const updateCalendarEvent = useCallback(
    (eventId: string, input: NewEventInput) => {
      const safeTitle = input.title.trim().slice(0, 80);
      const isAllDay = input.isAllDay ?? (!input.startTime && !input.time);
      const resolvedEndTime =
        !isAllDay && input.startTime
          ? input.endTime || getDefaultEndTime(input.startTime)
          : undefined;
      const formattedTime = isAllDay
        ? undefined
        : input.startTime
          ? formatTimeRange24(input.startTime, resolvedEndTime, false)
          : input.time;
      const type: CalendarEventType = input.type ?? (isAllDay ? 'scadenza' : 'appuntamento');
      const subtitle =
        input.subtitle ||
        input.location ||
        input.description?.slice(0, 60) ||
        input.linkedPractice ||
        (isAllDay ? 'Tutto il giorno' : formattedTime || 'Impegno');

      const nextEvents = stateRef.current.events
        .map((ev) =>
          ev.id === eventId
            ? {
              ...ev,
              title: safeTitle,
              shortTitle: safeTitle,
              subtitle,
              description: input.description,
              date: input.date,
              isAllDay,
              startTime: isAllDay ? undefined : input.startTime,
              endTime: isAllDay ? undefined : resolvedEndTime,
              time: formattedTime,
              color: input.color || ev.color,
              attachments: input.attachments ?? ev.attachments ?? [],
              location: input.location,
              linkedPractice: input.linkedPractice,
              reminder: input.reminder || 'Nessuno',
              type,
              ...(input.recurrence !== undefined ? { recurrence: input.recurrence } : {}),
            }
            : ev
        )
        .sort((a, b) => {
          const d = a.date.localeCompare(b.date);
          if (d !== 0) return d;
          if (a.isAllDay && !b.isAllDay) return -1;
          if (!a.isAllDay && b.isAllDay) return 1;
          return (a.startTime || '').localeCompare(b.startTime || '');
        });
      stateRef.current = { ...stateRef.current, events: nextEvents };
      setEvents(nextEvents);
      setIsEventModalOpen(false);
      setEditingEventId(null);
      setEventModalMode('create');
      setEventModalPrefill(null);
      showToast(`Evento aggiornato: ${input.title}`, 'success');
    },
    [showToast]
  );

  const confirmCalendarProposal = useCallback(
    (
      messageId: string,
      proposalId: string,
      context: { flowId?: ChatFlowId; docId?: string },
      overrideInput?: NewEventInput
    ) => {
      const current = context.docId
        ? (stateRef.current.documentChatThreads[context.docId] ?? [])
        : context.flowId
          ? (stateRef.current.chatThreads[context.flowId] ?? [])
          : [];
      const msgIdx = current.findIndex((m) => m.id === messageId);
      const msg = msgIdx >= 0 ? current[msgIdx] : undefined;
      const proposal = msg?.pendingCalendarProposal;
      const hasNewerProposal =
        msgIdx >= 0 &&
        current.slice(msgIdx + 1).some((later) => Boolean(later.pendingCalendarProposal));
      if (
        !proposal ||
        proposal.id !== proposalId ||
        proposal.status !== 'pending' ||
        hasNewerProposal
      ) {
        return null;
      }

      const effectiveInput: NewEventInput = overrideInput ?? proposal.eventInput;
      const preConfirmSnap = captureInPlaceSnapshotRef.current?.('calendar');

      let targetEventId = proposal.targetEventId;
      if (proposal.mode === 'update' && proposal.targetEventId) {
        updateCalendarEvent(proposal.targetEventId, effectiveInput);
      } else {
        const created = addCalendarEvent(effectiveInput);
        targetEventId = created.id;
      }

      if (preConfirmSnap) {
        chatUndoSnapshotsRef.current.set(messageId, preConfirmSnap);
      }

      updateMessagesInContext(context, (msgs) =>
        msgs.map((m) =>
          m.id === messageId
            ? {
              ...m,
              pendingCalendarProposal: {
                ...proposal,
                eventInput: effectiveInput,
                status: 'confirmed',
                createdEventId: targetEventId,
              },
              actionLinks: (m.actionLinks ?? []).filter((l) => l.type !== 'calendar'),
            }
            : m
        )
      );

      const ev = effectiveInput;
      const resolvedEnd = !ev.isAllDay && ev.startTime ? ev.endTime || getDefaultEndTime(ev.startTime) : undefined;
      return {
        eventId: targetEventId,
        date: ev.date,
        title: ev.title,
        timeLabel: ev.isAllDay ? 'Tutto il giorno' : formatTimeRange24(ev.startTime, resolvedEnd, false),
        mode: proposal.mode,
        undoSnapshot: preConfirmSnap,
      };
    },
    [addCalendarEvent, updateCalendarEvent, updateMessagesInContext]
  );
  confirmCalendarProposalRef.current = confirmCalendarProposal;

  const cancelCalendarProposal = useCallback(
    (
      messageId: string,
      proposalId: string,
      context: { flowId?: ChatFlowId; docId?: string }
    ) => {
      updateMessagesInContext(context, (msgs) =>
        msgs.map((m) =>
          m.id === messageId && m.pendingCalendarProposal?.id === proposalId
            ? {
              ...m,
              pendingCalendarProposal: {
                ...m.pendingCalendarProposal,
                status: 'cancelled',
              },
            }
            : m
        )
      );
      showToast('Operazione sul calendario annullata', 'info');
    },
    [showToast, updateMessagesInContext]
  );

  const hasChatUndoSnapshot = useCallback((messageId: string) => {
    return chatUndoSnapshotsRef.current.has(messageId);
  }, []);

  const undoChatAction = useCallback(
    (messageId: string, context: { flowId?: ChatFlowId; docId?: string }) => {
      const current = context.docId
        ? (stateRef.current.documentChatThreads[context.docId] ?? [])
        : context.flowId
          ? (stateRef.current.chatThreads[context.flowId] ?? [])
          : [];
      const msgIdx = current.findIndex((m) => m.id === messageId);
      if (msgIdx < 0) return;
      const hasNewerUserMsg = current.slice(msgIdx + 1).some((later) => later.role === 'user');
      if (hasNewerUserMsg) return;

      const snap = chatUndoSnapshotsRef.current.get(messageId);
      if (!snap) return;

      restoreInPlaceSnapshotRef.current?.(snap);
      chatUndoSnapshotsRef.current.delete(messageId);

      updateMessagesInContext(context, (msgs) =>
        msgs.map((m) => {
          if (m.id !== messageId) return m;
          return {
            ...m,
            ...(m.actionSummary
              ? { actionSummary: { ...m.actionSummary, undone: true } }
              : {}),
            ...(m.pendingCalendarProposal && m.pendingCalendarProposal.status === 'confirmed'
              ? {
                pendingCalendarProposal: {
                  ...m.pendingCalendarProposal,
                  status: 'undone',
                },
              }
              : {}),
          };
        })
      );
    },
    [updateMessagesInContext]
  );

  const confirmSourceProposal = useCallback(
    (
      messageId: string,
      proposalId: string,
      context: { flowId?: ChatFlowId; docId?: string }
    ): boolean => {
      const current = context.docId
        ? (stateRef.current.documentChatThreads[context.docId] ?? [])
        : context.flowId
          ? (stateRef.current.chatThreads[context.flowId] ?? [])
          : [];
      const msgIdx = current.findIndex((m) => m.id === messageId);
      const msg = msgIdx >= 0 ? current[msgIdx] : undefined;
      const proposal = msg?.pendingSourceProposal;
      const hasNewerProposal =
        msgIdx >= 0 &&
        current.slice(msgIdx + 1).some((later) => Boolean(later.pendingSourceProposal));
      if (
        !proposal ||
        proposal.id !== proposalId ||
        proposal.status !== 'pending' ||
        hasNewerProposal
      ) {
        return false;
      }

      if (proposal.docIds.length > 0) {
        addSourcesToChat(proposal.docIds, context);
      }
      if (proposal.folderIds && proposal.folderIds.length > 0) {
        addFolderSourcesToChat(proposal.folderIds, context);
      }

      updateMessagesInContext(context, (msgs) =>
        msgs.map((m) =>
          m.id === messageId
            ? {
              ...m,
              pendingSourceProposal: {
                ...proposal,
                status: 'confirmed',
              },
            }
            : m
        )
      );

      const addedLabels = [
        ...(proposal.folderNames ?? []).map((n) => `cartella «${n}»`),
        ...proposal.docNames.map((n) => `«${n}»`),
      ];
      showToast(
        addedLabels.length === 1
          ? `${addedLabels[0]} aggiunto alle Fonti`
          : `${addedLabels.length} fonti aggiunte alla chat`,
        'success'
      );

      const rawOrig = proposal.originalPrompt.trim();
      // If the user's original prompt was purely a request to add sources (no further question to answer),
      // confirm cleanly in chat instead of re-running "aggiungi ..." which could trigger duplicate proposals!
      const isPureAddSourcesRequest =
        rawOrig.length > 0 &&
        /^(?:puoi\s+|per\s+favore\s+)?(?:aggiungi|metti|inserisci|allega|includi|carica)\b/i.test(
          rawOrig
        ) &&
        !/\b(dimmi|spiega|riassumi|confronta|controlla|verifica|trova|quanto|quando|qual[ei]?|perch[eé]|crea|sposta|elimina|event[oi]|calendario)\b|\?/i.test(
          rawOrig
        );

      if (isPureAddSourcesRequest) {
        const confirmReply: ChatMessage = {
          id: `ai-src-added-${Date.now()}`,
          role: 'assistant',
          content: `Fatto! Ho aggiunto alle **Fonti** della chat: ${addedLabels.join(', ')}. Ora puoi chiedermi qualsiasi informazione su questi documenti.`,
          timestamp: new Date().toLocaleTimeString('it-IT', {
            hour: '2-digit',
            minute: '2-digit',
          }),
          sourceBadge: 'House · Fonti aggiornate',
        };
        updateMessagesInContext(context, (msgs) => [...msgs, confirmReply]);
        return true;
      }

      const followUpPrompt =
        rawOrig ||
        `Ora che hai accesso alle fonti richieste (${addedLabels.join(', ')}), rispondi alla mia domanda.`;

      window.setTimeout(() => {
        if (context.docId) {
          sendDocumentChatMessage(context.docId, followUpPrompt, [], {
            silentUserMessage: true,
          });
        } else if (context.flowId) {
          sendChatMessage(context.flowId, followUpPrompt, undefined, {
            silentUserMessage: true,
          });
        }
      }, 40);

      return true;
    },
    [
      addFolderSourcesToChat,
      addSourcesToChat,
      sendChatMessage,
      sendDocumentChatMessage,
      artisticBackgroundEnabled,
      setArtisticBackgroundEnabled,
      toggleArtisticBackground,
      christmasModeEnabled,
      setChristmasModeEnabled,
      toggleChristmasMode,
      showToast,
      updateMessagesInContext,
    ]
  );
  confirmSourceProposalRef.current = confirmSourceProposal;

  const cancelSourceProposal = useCallback(
    (
      messageId: string,
      proposalId: string,
      context: { flowId?: ChatFlowId; docId?: string }
    ) => {
      updateMessagesInContext(context, (msgs) =>
        msgs.map((m) =>
          m.id === messageId && m.pendingSourceProposal?.id === proposalId
            ? {
              ...m,
              pendingSourceProposal: {
                ...m.pendingSourceProposal,
                status: 'cancelled',
              },
            }
            : m
        )
      );
      showToast('Aggiunta alle fonti annullata', 'info');
    },
    [showToast, updateMessagesInContext]
  );

  const deleteCalendarEvent = useCallback(
    (eventId: string) => {
      const target = stateRef.current.events.find((e) => e.id === eventId);
      const nextEvents = stateRef.current.events.filter((e) => e.id !== eventId);
      stateRef.current = { ...stateRef.current, events: nextEvents };
      setEvents(nextEvents);
      setIsEventModalOpen(false);
      setEditingEventId(null);
      setEventModalPrefill(null);
      if (target) {
        triggerUndoToast(`Evento "${target.title}" eliminato`, {
          kind: 'calendar-event',
          event: target,
        });
      }
    },
    [events, triggerUndoToast]
  );

  // --- Upload & OCR Actions ---
  const openFilePickerModal = useCallback(() => setIsFilePickerOpen(true), []);
  const closeFilePickerModal = useCallback(() => setIsFilePickerOpen(false), []);

  const selectFileForUpload = useCallback((file: PendingUploadFile) => {
    setPendingUploadFile(file);
    setIsFilePickerOpen(false);
    setUploadStep('ocr-choice');
  }, []);

  const createAutoDeadlineEventForDocument = useCallback(
    (doc: DocumentItem) => {
      const expiryIso = (doc.expirationDate ?? doc.expiryDate ?? '').trim();
      if (!/^\d{4}-\d{2}-\d{2}$/.test(expiryIso)) return;

      const cleanBaseTitle = (doc.excerptTitle || doc.name.replace(/\.[^.]+$/, '')).trim();
      const eventTitle = `Scadenza · ${cleanBaseTitle}`.slice(0, 40);

      setEvents((prev) => {
        const alreadyExists = prev.some(
          (ev) =>
            ev.date === expiryIso &&
            (ev.attachments?.some((a) => a.documentId === doc.id) ||
              ev.title.toLowerCase() === eventTitle.toLowerCase())
        );
        if (alreadyExists) return prev;

        const created: CalendarEvent = {
          id: `ev-auto-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          title: eventTitle,
          shortTitle: eventTitle,
          subtitle: `Scadenza automatica · ${doc.name}`,
          description: `Evento creato automaticamente dalla scadenza rilevata nel documento "${doc.name}".`,
          date: expiryIso,
          isAllDay: true,
          color: '#0f6b52',
          attachments: [
            {
              id: `att-${doc.id}`,
              name: doc.name,
              documentId: doc.id,
              size: doc.size,
            },
          ],
          reminder: '1 giorno prima',
          type: 'scadenza',
          isAutoGenerated: true,
        };

        const next = [...prev, created].sort((a, b) => {
          const d = a.date.localeCompare(b.date);
          if (d !== 0) return d;
          if (a.isAllDay && !b.isAllDay) return -1;
          if (!a.isAllDay && b.isAllDay) return 1;
          return (a.startTime || '').localeCompare(b.startTime || '');
        });

        savePersistedSharedState({
          documents: stateRef.current.documents,
          folders: stateRef.current.folders,
          events: next,
        });
        return next;
      });

      showToast(
        `Scadenza aggiunta automaticamente al Calendario (${formatItalianLongDate(expiryIso)})`,
        'info'
      );
    },
    [showToast]
  );

  const addUploadedDocument = useCallback(
    async (
      file: File,
      options?: {
        openPreview?: boolean;
        folderId?: string | null;
        silentToast?: boolean;
        skipAiOverview?: boolean;
      }
    ): Promise<DocumentItem | null> => {
      if (!isSupportedUploadFile(file)) {
        if (!options?.silentToast) {
          showToast(
            `Formato non supportato (${file.name}). Usa PDF, immagini o TXT.`,
            'warning'
          );
        }
        return null;
      }

      setIsAnalyzingUpload(true);
      if (!options?.silentToast) {
        showToast(
          options?.skipAiOverview
            ? `Archiviazione locale in corso: ${file.name}...`
            : `Analisi documento in corso: ${file.name}...`,
          'info'
        );
      }

      const fileUrl = URL.createObjectURL(file);
      const todayFormatted = new Intl.DateTimeFormat('it-IT', {
        day: '2-digit',
        month: 'short',
        year: 'numeric',
      }).format(new Date());

      const targetFolderId =
        options && 'folderId' in options ? (options.folderId ?? null) : activeFolderId;

      if (options?.skipAiOverview) {
        const ext = file.name.split('.').pop()?.toLowerCase() ?? '';
        const format: DocumentItem['format'] =
          file.type === 'application/pdf' || ext === 'pdf'
            ? 'PDF'
            : file.type === 'image/png' || ext === 'png'
              ? 'PNG'
              : file.type === 'image/webp' || ext === 'webp'
                ? 'WEBP'
                : file.type === 'text/plain' || ext === 'txt' || ext === 'md'
                  ? 'TXT'
                  : 'JPEG';
        const sizeLabel =
          file.size >= 1024 * 1024
            ? `${(file.size / (1024 * 1024)).toFixed(1)} MB`
            : `${Math.max(1, Math.round(file.size / 1024))} KB`;
        const cleanTitle = file.name.replace(/\.[^.]+$/, '') || file.name;

        let localText = '';
        let localPageCount = 1;
        try {
          if (format === 'PDF') {
            const localPdf = await extractPdfClientSide(file);
            localText = localPdf.extractedText || '';
            localPageCount = localPdf.pageCount || 1;
          } else if (format === 'TXT') {
            localText = await file.text();
          }
        } catch {
          // Keep empty extracted text if local parsing fails
        }

        const localSummary =
          'Riepilogo AI disattivato al caricamento. Il documento è archiviato localmente su questo dispositivo.';
        const localDoc: DocumentItem = {
          id: `doc-local-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
          name: file.name,
          format,
          size: sizeLabel,
          folderId: targetFolderId,
          property: 'Documento locale',
          updatedAt: todayFormatted,
          archivedAt: new Date().toISOString().slice(0, 10),
          expirationDate: null,
          tagIds: [],
          isRecent: true,
          isFavorite: false,
          ocrApplied: false,
          aiOverviewSkipped: true,
          excerptTitle: cleanTitle,
          excerptBody: localText || localSummary,
          status: 'ok',
          tags: ['caricato', format.toLowerCase(), 'locale'],
          fileUrl,
          mimeType: file.type || undefined,
          category: 'Documento locale',
          expiryDate: null,
          summary: localSummary,
          extractedText: localText,
          pageCount: localPageCount,
          readStatus: 'ok',
          isUserUploaded: true,
        };

        void saveDocumentBlob(localDoc.id, file);
        setDocuments((prev) => [localDoc, ...prev]);
        setLastUploadedDocumentId(localDoc.id);
        setIsAnalyzingUpload(false);
        setIsFilePickerOpen(false);
        if (!options?.silentToast) {
          showToast(`Documento archiviato localmente: ${cleanTitle}`, 'success');
        }
        if (options?.openPreview) {
          setSelectedDocumentId(localDoc.id);
        }
        return localDoc;
      }

      const analyzed = await analyzeUploadedFile(file);

      const newDoc: DocumentItem = {
        id: `doc-local-${Date.now()}-${Math.random().toString(36).slice(2, 5)}`,
        name: file.name,
        format: analyzed.format,
        size: analyzed.sizeLabel,
        folderId: targetFolderId,
        property: analyzed.category,
        updatedAt: todayFormatted,
        archivedAt: new Date().toISOString().slice(0, 10),
        expirationDate: analyzed.expiryDate,
        expirationLabel: analyzed.expiryLabel,
        tagIds: [],
        isRecent: true,
        isFavorite: false,
        ocrApplied: true,
        excerptTitle: analyzed.cleanTitle,
        excerptBody: analyzed.extractedText || analyzed.summary,
        highlightedClause:
          analyzed.highlightedClause ||
          (analyzed.expiryDate
            ? `${analyzed.expiryLabel || 'Scadenza'}: ${formatItalianLongDate(analyzed.expiryDate)}`
            : undefined),
        status:
          analyzed.readStatus === 'unreadable'
            ? 'issue'
            : analyzed.readStatus === 'warning' || analyzed.readStatus === 'too_large'
              ? 'warning'
              : 'ok',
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
        pageCount: analyzed.pageCount,
        readStatus: analyzed.readStatus,
        readErrorMessage: analyzed.readErrorMessage,
        scanReport: analyzed.scanReport,
        isUserUploaded: true,
      };

      void saveDocumentBlob(newDoc.id, file);
      setDocuments((prev) => [newDoc, ...prev]);
      setLastUploadedDocumentId(newDoc.id);
      createAutoDeadlineEventForDocument(newDoc);
      setIsAnalyzingUpload(false);
      setIsFilePickerOpen(false);
      if (!options?.silentToast) {
        showToast(`Documento caricato: ${analyzed.cleanTitle}`, 'success');
      }

      if (options?.openPreview) {
        setSelectedDocumentId(newDoc.id);
      }

      return newDoc;
    },
    [activeFolderId, createAutoDeadlineEventForDocument, showToast]
  );

  const generateDocumentAiOverview = useCallback(
    async (docId: string): Promise<boolean> => {
      const targetDoc = stateRef.current.documents.find((d) => d.id === docId);
      if (!targetDoc) return false;

      setIsAnalyzingUpload(true);
      showToast(`Generazione Riepilogo AI in corso: ${targetDoc.name}...`, 'info');

      try {
        let fileToAnalyze: File | null = null;
        const storedBlob = await loadDocumentBlob(docId);
        if (storedBlob) {
          fileToAnalyze = new File([storedBlob], targetDoc.name, {
            type: storedBlob.type || targetDoc.mimeType || 'application/pdf',
          });
        } else if (targetDoc.extractedText || targetDoc.excerptBody) {
          const textContent = targetDoc.extractedText || targetDoc.excerptBody || targetDoc.name;
          fileToAnalyze = new File([textContent], targetDoc.name.replace(/\.[^.]+$/, '.txt'), {
            type: 'text/plain',
          });
        }

        if (!fileToAnalyze) {
          showToast(
            'File locale non disponibile nel browser per generare il Riepilogo AI.',
            'warning'
          );
          return false;
        }

        const analyzed = await analyzeUploadedFile(fileToAnalyze);
        const todayFormatted = new Intl.DateTimeFormat('it-IT', {
          day: '2-digit',
          month: 'short',
          year: 'numeric',
        }).format(new Date());

        let updatedDocResult: DocumentItem | null = null;

        setDocuments((prev) => {
          const next = prev.map((d) => {
            if (d.id !== docId) return d;
            const updated: DocumentItem = {
              ...d,
              property: analyzed.category || d.property,
              category: analyzed.category || d.category,
              updatedAt: todayFormatted,
              expirationDate: analyzed.expiryDate,
              expirationLabel: analyzed.expiryLabel,
              expiryDate: analyzed.expiryDate,
              ocrApplied: true,
              aiOverviewSkipped: false,
              excerptTitle: analyzed.cleanTitle || d.excerptTitle,
              excerptBody: analyzed.extractedText || analyzed.summary || d.excerptBody,
              highlightedClause:
                analyzed.highlightedClause ||
                (analyzed.expiryDate
                  ? `${analyzed.expiryLabel || 'Scadenza'}: ${formatItalianLongDate(analyzed.expiryDate)}`
                  : d.highlightedClause),
              summary: analyzed.summary,
              extractedText: analyzed.extractedText || d.extractedText,
              pageCount: analyzed.pageCount || d.pageCount,
              readStatus: analyzed.readStatus,
              readErrorMessage: analyzed.readErrorMessage,
              scanReport: analyzed.scanReport,
              status:
                analyzed.readStatus === 'unreadable'
                  ? 'issue'
                  : analyzed.readStatus === 'warning' || analyzed.readStatus === 'too_large'
                    ? 'warning'
                    : 'ok',
            };
            updatedDocResult = updated;
            return updated;
          });
          stateRef.current = { ...stateRef.current, documents: next };
          savePersistedSharedState({
            documents: next,
            folders: stateRef.current.folders,
            events: stateRef.current.events,
          });
          return next;
        });

        if (updatedDocResult) {
          createAutoDeadlineEventForDocument(updatedDocResult);
        }

        showToast(`Riepilogo AI generato per «${targetDoc.name}»`, 'success');
        return true;
      } catch {
        showToast('Impossibile generare il Riepilogo AI in questo momento.', 'warning');
        return false;
      } finally {
        setIsAnalyzingUpload(false);
      }
    },
    [createAutoDeadlineEventForDocument, showToast]
  );

  const reattachDocumentFile = useCallback(
    async (docId: string, file: File) => {
      if (!docId || !file) return;
      await saveDocumentBlob(docId, file);
      const freshUrl = URL.createObjectURL(file);
      const mimeType = file.type || 'application/pdf';

      setDocuments((prev) => {
        const next = prev.map((d) =>
          d.id === docId ? { ...d, fileUrl: freshUrl, mimeType } : d
        );
        savePersistedSharedState({
          documents: next,
          folders: stateRef.current.folders,
          events: stateRef.current.events,
        });
        return next;
      });

      const patchSourceList = (list: ChatSourceItem[]) =>
        list.map((s) =>
          (s.id === docId || s.docId === docId) && s.transientDoc
            ? {
              ...s,
              transientDoc: { ...s.transientDoc, fileUrl: freshUrl, mimeType, rawFile: file },
            }
            : s
        );

      setChatSources((prev) => ({
        'capire-contratto': patchSourceList(prev['capire-contratto'] ?? []),
        'trovare-informazione': patchSourceList(prev['trovare-informazione'] ?? []),
        'verificare-documenti': patchSourceList(prev['verificare-documenti'] ?? []),
      }));
      setDocumentChatSources((prev) => {
        const next: Record<string, ChatSourceItem[]> = {};
        for (const [k, v] of Object.entries(prev)) {
          next[k] = patchSourceList(v);
        }
        return next;
      });

      // Ensure IndexedDB holds the blob if caller wants to open immediately
      void loadDocumentBlob(docId);
      showToast('File PDF ricollegato e salvato', 'success');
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
        folderId: activeFolderId ?? 'folder-affitto',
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
    if (lower.includes('contratto') || lower.includes('affitto') || lower.includes('locaz')) {
      setVoiceExchange({
        question: trimmed,
        answer:
          'Il contratto di Via Antonio Gramsci 114 decorre dal 1° gennaio 2027 al 31 dicembre 2030 (4+4), con canone di 1.150 euro più 150 euro di spese condominiali al mese e preavviso di 6 mesi.',
        summary: [
          { id: 'vs-c1', label: 'Scadenza prima durata: 31 dicembre 2030', docId: 'doc-contratto-locazione' },
          { id: 'vs-c2', label: 'Canone + spese: € 1.300/mese entro il 5', docId: 'doc-contratto-locazione' },
          {
            id: 'vs-c3',
            label: 'Preavviso disdetta: 6 mesi (entro 30 giugno 2030)',
            docId: 'doc-contratto-locazione',
          },
        ],
      });
    } else if (lower.includes('cald') || lower.includes('manutenz') || lower.includes('fumi')) {
      setVoiceExchange({
        question: trimmed,
        answer:
          'La manutenzione della caldaia Vaillant del 4 dicembre 2026 ha avuto esito positivo (rendimento 97,8%). La prossima manutenzione ordinaria è prevista entro il 4 dicembre 2027.',
        summary: [
          { id: 'vs-m1', label: 'Esito controllo: POSITIVO (97,8%)', docId: 'doc-manutenzione-caldaia' },
          {
            id: 'vs-m2',
            label: 'Prossima manutenzione: 04/12/2027',
            docId: 'doc-manutenzione-caldaia',
          },
          { id: 'vs-m3', label: 'Prossimo Bollino Blu: 04/12/2028', docId: 'doc-manutenzione-caldaia' },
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
      archiveFavoritesOnly,
      selectedDocumentIds,
      selectedDocumentId,
      shareDocumentIds,
      chatThreads,
      documentChatThreads,
      sourceDocIds,
      chatSources,
      documentChatSources,
      activeChatSessionId,
      customChatTitles,
      pdfAnnotations,
      chatHistory,
      isChatProcessing,
      calendarYear,
      calendarMonth,
      calendarView,
      calendarCursorDate,
      todayScrollTick,
      events,
      isEventModalOpen,
      eventModalMode,
      eventModalType,
      editingEventId,
      eventModalPrefill,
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
      archiveFavoritesOnly,
      selectedDocumentIds,
      selectedDocumentId,
      shareDocumentIds,
      chatThreads,
      documentChatThreads,
      sourceDocIds,
      chatSources,
      documentChatSources,
      activeChatSessionId,
      customChatTitles,
      pdfAnnotations,
      chatHistory,
      isChatProcessing,
      calendarYear,
      calendarMonth,
      calendarView,
      calendarCursorDate,
      todayScrollTick,
      events,
      isEventModalOpen,
      eventModalMode,
      eventModalType,
      editingEventId,
      eventModalPrefill,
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

  const isHydratingFromStorageRef = useRef(false);

  // Keep localStorage continuously synced with documents, folders, events & tags
  useEffect(() => {
    if (isHydratingFromStorageRef.current) return;
    savePersistedSharedState({ documents, folders, events, tags });
  }, [documents, folders, events, tags]);

  // Persist chat history, threads, doc threads, sources, custom titles & active session IDs
  useEffect(() => {
    if (isHydratingFromStorageRef.current) return;
    const ok = savePersistedChatState({
      chatHistory,
      chatThreads,
      chatSources,
      documentChatThreads,
      documentChatSources,
      activeChatSessionId,
      customChatTitles,
    });
    if (!ok) {
      showToast('Spazio locale quasi pieno: alcune chat meno recenti non sono state salvate.', 'warning');
    }
  }, [
    chatHistory,
    chatThreads,
    chatSources,
    documentChatThreads,
    documentChatSources,
    activeChatSessionId,
    customChatTitles,
    showToast,
  ]);

  // Persist PDF highlights & sticky notes independently in localStorage
  useEffect(() => {
    savePersistedPdfAnnotations(pdfAnnotations);
  }, [pdfAnnotations]);

  // Clear archive search filter automatically when leaving /archive (Problema 18)
  useEffect(() => {
    if (!location.pathname.startsWith('/archive')) {
      setLibrarySearchQuery('');
    }
  }, [location.pathname]);

  // Cross-tab synchronization via native storage events
  useEffect(() => {
    const handleStorage = (e: StorageEvent) => {
      if (!e.newValue) return;
      if (e.key === SHARED_STATE_STORAGE_KEY) {
        try {
          isHydratingFromStorageRef.current = true;
          const parsed = JSON.parse(e.newValue) as Partial<PersistedSharedState>;
          if (Array.isArray(parsed.documents)) setDocuments(parsed.documents);
          if (Array.isArray(parsed.folders)) setFolders(parsed.folders);
          if (Array.isArray(parsed.events)) setEvents(parsed.events);
          if (Array.isArray(parsed.tags)) setTags(parsed.tags);
        } catch {
          // Ignore malformed storage payload
        } finally {
          window.setTimeout(() => {
            isHydratingFromStorageRef.current = false;
          }, 0);
        }
      } else if (e.key === PDF_ANNOTATIONS_STORAGE_KEY) {
        try {
          const parsed = JSON.parse(e.newValue) as Record<string, PdfAnnotationsBundle>;
          if (parsed && typeof parsed === 'object') setPdfAnnotations(parsed);
        } catch {
          // Ignore malformed storage payload
        }
      }
    };
    window.addEventListener('storage', handleStorage);
    return () => window.removeEventListener('storage', handleStorage);
  }, []);

  // Bidirectional URL -> State synchronization (runs on route changes only to prevent tab clobbering — Problema 9.1)
  useEffect(() => {
    const pathname = location.pathname;
    const searchParams = new URLSearchParams(location.search);
    const currentActiveTabId = stateRef.current.activeTabId;

    if (pathname === '/calendar/new') {
      const dateParam = searchParams.get('date');
      const targetDate =
        dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)
          ? dateParam
          : stateRef.current.selectedCalendarDay || getTodayIso();
      if (dateParam && /^\d{4}-\d{2}-\d{2}$/.test(dateParam)) {
        goToDateMonth(dateParam);
      }
      setEditingEventId(null);
      setEventModalMode('create');
      setEventModalPrefill((prev) => ({
        ...prev,
        date: prev?.date ?? targetDate,
        type: prev?.type ?? 'appuntamento',
        startTime: prev?.startTime ?? '09:00',
        endTime: prev?.endTime ?? '10:00',
        isAllDay: prev?.isAllDay ?? false,
      }));
      setIsEventModalOpen(true);
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId
            ? {
              ...t,
              route: `${pathname}${location.search}`,
              title: t.title && t.title !== 'Nuova scheda' ? t.title : 'Calendario',
              icon: 'calendar',
            }
            : t
        )
      );
      return;
    }

    if (pathname === '/calendar') {
      if (stateRef.current.isEventModalOpen && !stateRef.current.editingEventId) {
        setIsEventModalOpen(false);
        setEventModalPrefill(null);
      }
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId && t.route !== '/calendar'
            ? { ...t, route: '/calendar', title: 'Calendario', icon: 'calendar' }
            : t
        )
      );
      return;
    }

    if (pathname.startsWith('/archive/document/')) {
      const rawDocId = pathname.slice('/archive/document/'.length);
      const docId = decodeURIComponent(rawDocId);
      const matchedDoc = stateRef.current.documents.find((d) => d.id === docId);
      if (!matchedDoc) {
        setSelectedDocumentId(null);
        navigate('/archive', { replace: true });
        return;
      }
      setActiveFolderId(matchedDoc.folderId);
      setSelectedDocumentId(matchedDoc.id);
      const shortTitle =
        matchedDoc.name.length > 24 ? `${matchedDoc.name.slice(0, 24)}…` : matchedDoc.name;
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId
            ? { ...t, route: pathname, title: shortTitle, icon: 'library' }
            : t
        )
      );
      return;
    }

    if (pathname.startsWith('/archive/folder/')) {
      const rawFolderId = pathname.slice('/archive/folder/'.length);
      const folderId = decodeURIComponent(rawFolderId);
      const matchedFolder = stateRef.current.folders.find((f) => f.id === folderId);
      setSelectedDocumentId(null);
      if (!matchedFolder) {
        setActiveFolderId(null);
        navigate('/archive', { replace: true });
        return;
      }
      setActiveFolderId(matchedFolder.id);
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId
            ? { ...t, route: pathname, title: matchedFolder.name, icon: 'library' }
            : t
        )
      );
      return;
    }

    if (pathname === '/archive') {
      setSelectedDocumentId(null);
      setActiveFolderId(null);
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId && t.route !== '/archive'
            ? { ...t, route: '/archive', title: 'Archivio', icon: 'library' }
            : t
        )
      );
      return;
    }

    if (pathname.startsWith('/document/')) {
      const rawDocId = pathname.slice('/document/'.length);
      const targetId = decodeURIComponent(rawDocId);
      const matchedDoc =
        stateRef.current.documents.find((d) => d.id === targetId) ??
        Object.values(stateRef.current.chatSources)
          .flat()
          .find((s) => s.id === targetId || s.docId === targetId)?.transientDoc ??
        Object.values(stateRef.current.documentChatSources)
          .flat()
          .find((s) => s.id === targetId || s.docId === targetId)?.transientDoc ??
        stateRef.current.chatHistory
          .flatMap((h) => h.sources)
          .find((s) => s.id === targetId || s.docId === targetId)?.transientDoc;
      setSelectedDocumentId(null);
      const shortTitle = matchedDoc
        ? matchedDoc.name.length > 24
          ? `${matchedDoc.name.slice(0, 24)}…`
          : matchedDoc.name
        : 'Documento';
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId
            ? { ...t, route: pathname, title: shortTitle, icon: 'document' }
            : t
        )
      );
      return;
    }

    if (pathname === '/') {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId && t.route !== '/'
            ? { ...t, route: '/', title: 'Home', icon: 'home' }
            : t
        )
      );
      return;
    }

    if (pathname === '/voce-live') {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId && t.route !== '/voce-live'
            ? { ...t, route: '/voce-live', title: 'House · Voce', icon: 'voice' }
            : t
        )
      );
      return;
    }

    if (pathname.startsWith('/chat/doc/')) {
      const targetId = decodeURIComponent(pathname.slice('/chat/doc/'.length));
      const matchedDoc = stateRef.current.documents.find((d) => d.id === targetId);
      const title = matchedDoc
        ? matchedDoc.name.length > 22
          ? `${matchedDoc.name.slice(0, 22)}…`
          : matchedDoc.name
        : 'Chat documento';
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId && t.route !== pathname
            ? { ...t, route: pathname, title, icon: 'chat' }
            : t
        )
      );
      return;
    }

    if (pathname === '/chat/trovare-informazione') {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId && t.route !== pathname
            ? { ...t, route: pathname, title: 'Chat', icon: 'chat' }
            : t
        )
      );
      return;
    }

    if (pathname === '/chat/demo') {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId && t.route !== '/chat/demo'
            ? { ...t, route: '/chat/demo', title: 'Chat · Demo', icon: 'chat' }
            : t
        )
      );
      return;
    }

    if (pathname === '/chat/cronologia') {
      setTabs((prev) =>
        prev.map((t) =>
          t.id === currentActiveTabId &&
            (t.route !== '/chat/cronologia' || t.icon !== 'history')
            ? { ...t, route: '/chat/cronologia', title: 'Cronologia chat', icon: 'history' }
            : t
        )
      );
      return;
    }
  }, [goToDateMonth, location.pathname, location.search, navigate]);

  const openDocumentInNewTab = useCallback(
    (docId: string) => {
      const matchedDoc =
        stateRef.current.documents.find((d) => d.id === docId) ??
        Object.values(stateRef.current.chatSources)
          .flat()
          .find((s) => s.id === docId || s.docId === docId)?.transientDoc ??
        Object.values(stateRef.current.documentChatSources)
          .flat()
          .find((s) => s.id === docId || s.docId === docId)?.transientDoc ??
        stateRef.current.chatHistory
          .flatMap((h) => h.sources)
          .find((s) => s.id === docId || s.docId === docId)?.transientDoc;
      if (!matchedDoc) return;

      // Save leaving tab state before opening document in new clean tab
      saveTabViewState(stateRef.current.activeTabId);

      const targetRoute = `/document/${encodeURIComponent(matchedDoc.id)}`;
      const tabTitle =
        matchedDoc.name.length > 24 ? `${matchedDoc.name.slice(0, 24)}…` : matchedDoc.name;

      const newTab: AppTab = {
        id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: tabTitle,
        route: targetRoute,
        icon: 'document',
      };
      const cleanState = createCleanTabViewState();
      tabViewStateRef.current[newTab.id] = cleanState;
      applyTabViewState(cleanState);

      stateRef.current = { ...stateRef.current, activeTabId: newTab.id };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      navigate(targetRoute);
    },
    [applyTabViewState, createCleanTabViewState, navigate, saveTabViewState]
  );

  // Open an AI ActionLink ("Mostra") in a NEW internal prototype tab, keeping the current Chat tab intact
  const openActionLinkInNewTab = useCallback(
    (link: ActionLink) => {
      saveTabViewState(stateRef.current.activeTabId);

      if (link.type === 'calendar') {
        const matchedEvent = link.eventId
          ? stateRef.current.events.find((e) => e.id === link.eventId)
          : undefined;
        const targetDate = matchedEvent?.date || link.date;
        const hasValidDate = Boolean(targetDate && /^\d{4}-\d{2}-\d{2}$/.test(targetDate));
        const targetDt = hasValidDate ? parseIsoDate(targetDate!) : null;

        const newTab: AppTab = {
          id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: 'Calendario',
          route: '/calendar',
          icon: 'calendar',
        };
        const cleanState = createCleanTabViewState(
          hasValidDate && targetDt
            ? {
              calendarCursorDate: targetDate!,
              calendarYear: targetDt.getFullYear(),
              calendarMonth: targetDt.getMonth(),
              selectedCalendarDay: targetDate!,
            }
            : undefined
        );
        tabViewStateRef.current[newTab.id] = cleanState;
        applyTabViewState(cleanState);
        stateRef.current = { ...stateRef.current, activeTabId: newTab.id };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
        navigate('/calendar');
        if (matchedEvent) {
          window.setTimeout(() => {
            openEditEventModal(matchedEvent.id);
          }, 80);
        }
        return;
      }

      if (link.type === 'document' && link.docId) {
        const matchedDoc = stateRef.current.documents.find((d) => d.id === link.docId);
        const targetRoute = matchedDoc
          ? `/archive/document/${encodeURIComponent(matchedDoc.id)}`
          : '/archive';
        const tabTitle = matchedDoc
          ? matchedDoc.name.length > 24
            ? `${matchedDoc.name.slice(0, 24)}…`
            : matchedDoc.name
          : 'Archivio';
        const newTab: AppTab = {
          id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
          title: tabTitle,
          route: targetRoute,
          icon: 'library',
        };
        const cleanState = createCleanTabViewState({
          activeFolderId: matchedDoc ? matchedDoc.folderId : null,
          selectedDocumentId: matchedDoc ? matchedDoc.id : null,
        });
        tabViewStateRef.current[newTab.id] = cleanState;
        applyTabViewState(cleanState);
        stateRef.current = { ...stateRef.current, activeTabId: newTab.id };
        setTabs((prev) => [...prev, newTab]);
        setActiveTabId(newTab.id);
        navigate(targetRoute);
        return;
      }

      // Archive / folder
      const targetFolderId = link.folderId ?? null;
      const matchedFolder = targetFolderId
        ? stateRef.current.folders.find((f) => f.id === targetFolderId)
        : null;
      const targetRoute = matchedFolder
        ? `/archive/folder/${encodeURIComponent(matchedFolder.id)}`
        : '/archive';
      const newTab: AppTab = {
        id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: matchedFolder ? matchedFolder.name : 'Archivio',
        route: targetRoute,
        icon: 'library',
      };
      const cleanState = createCleanTabViewState({
        activeFolderId: matchedFolder ? matchedFolder.id : null,
      });
      tabViewStateRef.current[newTab.id] = cleanState;
      applyTabViewState(cleanState);
      stateRef.current = { ...stateRef.current, activeTabId: newTab.id };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      navigate(targetRoute);
    },
    [applyTabViewState, createCleanTabViewState, navigate, openEditEventModal, saveTabViewState]
  );

  const persistNow = useCallback(() => {
    savePersistedSharedState({
      documents: stateRef.current.documents,
      folders: stateRef.current.folders,
      events: stateRef.current.events,
    });
  }, []);

  const agentTools = useMemo(
    () =>
      createAgentTools(() => stateRef.current, {
        createFolder,
        renameFolder,
        updateFolderColor,
        moveFolder,
        deleteFolder,
        moveDocuments,
        renameDocument,
        updateDocumentMetadata,
        updateDocumentOverview,
        updateDocumentContent,
        setDocumentFavorite,
        deleteDocuments,
        addCalendarEvent,
        updateCalendarEvent,
        deleteCalendarEvent,
        addSourcesToChat,
        addFolderSourcesToChat,
        persistNow,
      }),
    [
      createFolder,
      renameFolder,
      updateFolderColor,
      moveFolder,
      deleteFolder,
      moveDocuments,
      renameDocument,
      updateDocumentMetadata,
      updateDocumentOverview,
      updateDocumentContent,
      setDocumentFavorite,
      deleteDocuments,
      addCalendarEvent,
      updateCalendarEvent,
      deleteCalendarEvent,
      addSourcesToChat,
      addFolderSourcesToChat,
      persistNow,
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

      const shouldShowActingStatus =
        toolName !== 'set_agent_status' && !suppressToastsRef.current;

      if (shouldShowActingStatus) {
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

      if (shouldShowActingStatus) {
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

  const captureInPlaceSnapshot = useCallback((scope: InPlaceScope): InPlaceSnapshot => {
    const st = stateRef.current;
    if (scope === 'archive') {
      return {
        scope: 'archive',
        documents: st.documents.map((d) => ({ ...d, tagIds: [...d.tagIds], tags: [...d.tags] })),
        folders: st.folders.map((f) => ({ ...f })),
        activeFolderId: st.activeFolderId,
        librarySearchQuery: st.librarySearchQuery,
        archiveSortBy: st.archiveSortBy,
        archiveSortOrder: st.archiveSortOrder,
        archiveFavoritesOnly: st.archiveFavoritesOnly,
      };
    }
    return {
      scope: 'calendar',
      events: st.events.map((e) => ({
        ...e,
        ...(e.attachments ? { attachments: e.attachments.map((a) => ({ ...a })) } : {}),
        ...(e.recurrence ? { recurrence: { ...e.recurrence } } : {}),
      })),
      calendarView: st.calendarView,
      calendarCursorDate: st.calendarCursorDate,
      calendarYear: st.calendarYear,
      calendarMonth: st.calendarMonth,
    };
  }, []);
  captureInPlaceSnapshotRef.current = captureInPlaceSnapshot;

  const restoreInPlaceSnapshot = useCallback(
    (snapshot: InPlaceSnapshot, options?: { silent?: boolean }) => {
      if (snapshot.scope === 'archive') {
        setDocuments(snapshot.documents);
        setFolders(snapshot.folders);
        setActiveFolderIdWithFeedback(snapshot.activeFolderId);
        setLibrarySearchQuery(snapshot.librarySearchQuery);
        setArchiveSortByState(snapshot.archiveSortBy);
        setArchiveSortOrderState(snapshot.archiveSortOrder);
        setArchiveFavoritesOnly(snapshot.archiveFavoritesOnly);
        clearHighlightedArchiveItems();
        stateRef.current = {
          ...stateRef.current,
          documents: snapshot.documents,
          folders: snapshot.folders,
          activeFolderId: snapshot.activeFolderId,
          librarySearchQuery: snapshot.librarySearchQuery,
          archiveSortBy: snapshot.archiveSortBy,
          archiveSortOrder: snapshot.archiveSortOrder,
          archiveFavoritesOnly: snapshot.archiveFavoritesOnly,
        };
        savePersistedSharedState({
          documents: snapshot.documents,
          folders: snapshot.folders,
          events: stateRef.current.events,
        });
      } else {
        setEvents(snapshot.events);
        setCalendarView(snapshot.calendarView);
        setCalendarCursorDate(snapshot.calendarCursorDate);
        setCalendarYear(snapshot.calendarYear);
        setCalendarMonth(snapshot.calendarMonth);
        clearHighlightedCalendarEvents();
        stateRef.current = {
          ...stateRef.current,
          events: snapshot.events,
          calendarView: snapshot.calendarView,
          calendarCursorDate: snapshot.calendarCursorDate,
          calendarYear: snapshot.calendarYear,
          calendarMonth: snapshot.calendarMonth,
        };
        savePersistedSharedState({
          documents: stateRef.current.documents,
          folders: stateRef.current.folders,
          events: snapshot.events,
        });
      }
      if (!options?.silent) {
        showToast('Modifiche annullate', 'info', { groupKey: 'inplace-undo' });
      }
    },
    [
      clearHighlightedArchiveItems,
      clearHighlightedCalendarEvents,
      setActiveFolderIdWithFeedback,
      artisticBackgroundEnabled,
      setArtisticBackgroundEnabled,
      toggleArtisticBackground,
      christmasModeEnabled,
      setChristmasModeEnabled,
      toggleChristmasMode,
      showToast,
    ]
  );
  restoreInPlaceSnapshotRef.current = restoreInPlaceSnapshot;

  const runInPlaceCommand = useCallback(
    async (
      scope: InPlaceScope,
      prompt: string,
      options?: {
        localHistory?: Array<{ role: 'user' | 'model'; text: string }>;
        attachedDocs?: DocumentItem[];
        attachedFolders?: FolderItem[];
        previousTurn?: InPlacePreviousTurnContext;
        signal?: AbortSignal;
      }
    ): Promise<InPlaceAgentResult> => {
      const snapshot = captureInPlaceSnapshot(scope);
      const executeSilentTool = (toolName: string, args: Record<string, unknown>) => {
        suppressToastsRef.current = true;
        try {
          return executeAgentTool(toolName, args);
        } finally {
          suppressToastsRef.current = false;
        }
      };

      const viewBridge = {
        setActiveFolderId: (folderId: string | null) => {
          setActiveFolderIdWithFeedback(folderId);
          stateRef.current = { ...stateRef.current, activeFolderId: folderId };
        },
        setLibrarySearchQuery: (query: string) => {
          setLibrarySearchQuery(query);
          stateRef.current = { ...stateRef.current, librarySearchQuery: query };
        },
        setArchiveSort: (by: ArchiveSortBy, order: ArchiveSortOrder) => {
          setArchiveSortByState(by);
          setArchiveSortOrderState(order);
          stateRef.current = {
            ...stateRef.current,
            archiveSortBy: by,
            archiveSortOrder: order,
          };
        },
        setArchiveFavoritesOnly: (only: boolean) => {
          setArchiveFavoritesOnly(only);
          stateRef.current = { ...stateRef.current, archiveFavoritesOnly: only };
        },
        setCalendarView: (view: CalendarViewMode) => {
          setCalendarView(view);
          stateRef.current = { ...stateRef.current, calendarView: view };
        },
        goToDateMonth: (isoDate: string) => {
          goToDateMonth(isoDate);
        },
        goToTodayMonth: () => {
          goToTodayMonth();
        },
      };

      const result = await runInPlaceAgent({
        scope,
        prompt,
        localHistory: options?.localHistory ?? [],
        attachedDocs: options?.attachedDocs,
        attachedFolders: options?.attachedFolders,
        previousTurn: options?.previousTurn,
        rollbackToSnapshot: (prevSnap) => restoreInPlaceSnapshot(prevSnap, { silent: true }),
        getState: () => stateRef.current,
        agentTools,
        executeTool: executeSilentTool,
        viewBridge,
        snapshot,
        onLogEvent: addLiveEvent,
        signal: options?.signal,
      });

      if (result.kind === 'executed' || result.kind === 'confirm_destructive') {
        if (scope === 'archive') {
          if (result.navigateToFolderId !== undefined) {
            setActiveFolderIdWithFeedback(result.navigateToFolderId);
            setLibrarySearchQuery('');
          }
          const badge = result.highlightBadge ?? 'Aggiornato';
          if (result.kind === 'executed') {
            setHighlightedArchiveBadgeState(badge);
            setHighlightedArchiveDocIdsState(result.highlightedDocIds ?? []);
            setHighlightedArchiveFolderIdsState(result.highlightedFolderIds ?? []);
          } else if (
            (result.highlightedDocIds && result.highlightedDocIds.length > 0) ||
            (result.highlightedFolderIds && result.highlightedFolderIds.length > 0)
          ) {
            setHighlightedArchiveBadgeState(badge);
            setHighlightedArchiveDocIdsState(result.highlightedDocIds ?? []);
            setHighlightedArchiveFolderIdsState(result.highlightedFolderIds ?? []);
          }
        } else {
          if (result.navigateToCalendarDate) {
            goToDateMonth(result.navigateToCalendarDate);
          }
          if (result.kind === 'executed') {
            setHighlightedCalendarEventIdsState(result.highlightedEventIds ?? []);
          } else if (result.highlightedEventIds && result.highlightedEventIds.length > 0) {
            setHighlightedCalendarEventIdsState(result.highlightedEventIds);
          }
        }
      }

      return result;
    },
    [
      addLiveEvent,
      agentTools,
      captureInPlaceSnapshot,
      executeAgentTool,
      goToDateMonth,
      goToTodayMonth,
      restoreInPlaceSnapshot,
      setActiveFolderIdWithFeedback,
    ]
  );

  const confirmInPlaceDestructive = useCallback(
    (
      scope: InPlaceScope,
      confirmation: InPlaceDestructiveConfirmation,
      existingSnapshot?: InPlaceSnapshot
    ): InPlaceAgentResult => {
      const snapshot = existingSnapshot ?? captureInPlaceSnapshot(scope);
      const prevChanges = confirmation.preparatoryChanges ?? [];
      suppressToastsRef.current = true;
      try {
        if (confirmation.kind === 'delete_documents') {
          deleteDocuments(confirmation.docIds);
          persistNow();
          return {
            kind: 'executed',
            summary:
              confirmation.docIds.length === 1
                ? `Documento «${confirmation.items[0]?.label ?? ''}» eliminato dall’Archivio.`
                : `${confirmation.docIds.length} documenti eliminati dall’Archivio.`,
            changes: [
              ...prevChanges,
              ...confirmation.items.map((it) => ({
                label: `Eliminato: ${it.label}`,
                kind: 'deleted' as const,
              })),
            ],
            snapshot,
            canUndo: true,
          };
        }

        if (confirmation.kind === 'delete_folder') {
          deleteFolder(confirmation.folderId);
          persistNow();
          return {
            kind: 'executed',
            summary:
              prevChanges.length > 0
                ? `Operazione completata: documenti riorganizzati e cartella «${confirmation.folderName}» eliminata.`
                : `Cartella «${confirmation.folderName}» eliminata dall’Archivio.`,
            changes: [
              ...prevChanges,
              {
                label: `Eliminata cartella «${confirmation.folderName}»${confirmation.documentCount > 0
                    ? ` (${confirmation.documentCount} ${confirmation.documentCount === 1 ? 'documento' : 'documenti'
                    })`
                    : ''
                  }`,
                kind: 'deleted' as const,
              },
            ],
            snapshot,
            canUndo: true,
          };
        }

        // delete_calendar_events_bulk
        const toDelete = new Set(confirmation.eventIds);
        const nextEvents = stateRef.current.events.filter((ev) => !toDelete.has(ev.id));
        stateRef.current = { ...stateRef.current, events: nextEvents };
        setEvents(nextEvents);
        setIsEventModalOpen(false);
        setEditingEventId(null);
        setEventModalPrefill(null);
        clearHighlightedCalendarEvents();
        savePersistedSharedState({
          documents: stateRef.current.documents,
          folders: stateRef.current.folders,
          events: nextEvents,
        });
        return {
          kind: 'executed',
          summary: `${confirmation.eventIds.length} ${confirmation.eventIds.length === 1 ? 'evento eliminato' : 'eventi eliminati'
            } dal Calendario.`,
          changes: [
            ...prevChanges,
            ...confirmation.items.slice(0, 4).map((it) => ({
              label: `Eliminato: ${it.label}`,
              kind: 'deleted' as const,
            })),
          ],
          snapshot,
          canUndo: true,
        };
      } finally {
        suppressToastsRef.current = false;
      }
    },
    [
      captureInPlaceSnapshot,
      clearHighlightedCalendarEvents,
      deleteDocuments,
      deleteFolder,
      persistNow,
    ]
  );

  const openHandoffChatInNewTab = useCallback(
    (handoff: InPlaceChatHandoff) => {
      saveTabViewState(activeTabId);
      const flowId: ChatFlowId = 'trovare-informazione';
      const fallbackTitle =
        handoff.originalPrompt.length > 26
          ? `${handoff.originalPrompt.slice(0, 26)}…`
          : handoff.originalPrompt || 'Nuova chat';
      const newTab: AppTab = {
        id: `tab-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`,
        title: fallbackTitle,
        route: '/chat/trovare-informazione',
        icon: 'chat',
      };
      const cleanState = createCleanTabViewState();
      tabViewStateRef.current[newTab.id] = cleanState;
      applyTabViewState(cleanState);
      stateRef.current = { ...stateRef.current, activeTabId: newTab.id };
      setTabs((prev) => [...prev, newTab]);
      setActiveTabId(newTab.id);
      navigate('/chat/trovare-informazione');

      sendChatMessage(flowId, handoff.originalPrompt, undefined, {
        attachedDocs: handoff.attachedDocs ?? [],
        attachedFolders: handoff.attachedFolders ?? [],
        resetThread: true,
      });
    },
    [
      activeTabId,
      applyTabViewState,
      createCleanTabViewState,
      navigate,
      saveTabViewState,
      sendChatMessage,
    ]
  );

  // Sync forward refs for the unified text agent
  agentToolsRef.current = agentTools;
  executeAgentToolRef.current = executeAgentTool;
  addLiveEventRef.current = addLiveEvent;

  const value = useMemo<AppStateContextValue>(
    () => ({
      ...stateData,
      navigateTo,
      goBack,
      switchTab,
      closeTab,
      openNewTab,
      openActionLinkInNewTab,
      openDocumentInNewTab,
      reorderTabs,
      setLibrarySearchQuery,
      setActiveFolderId: setActiveFolderIdWithFeedback,
      openDocumentModal,
      closeDocumentModal,
      toggleFavoriteDocument,
      setDocumentFavorite,
      renameDocument,
      updateDocumentMetadata,
      updateDocumentOverview,
      updateDocumentContent,
      moveDocuments,
      createFolder,
      renameFolder,
      updateFolderColor,
      deleteFolder,
      deleteDocuments,
      moveFolder,
      moveDocument,
      createTag,
      updateTag,
      deleteTag,
      toggleTagOnDocument,
      setArchiveSortBy,
      toggleArchiveSortOrder,
      setArchiveSort,
      setArchiveFavoritesOnly,
      highlightedArchiveDocIds,
      highlightedArchiveFolderIds,
      highlightedArchiveBadge,
      setHighlightedArchiveDocIds,
      setHighlightedArchiveFolderIds,
      clearHighlightedArchiveDocs,
      clearHighlightedArchiveItems,
      highlightedCalendarEventIds,
      setHighlightedCalendarEventIds,
      clearHighlightedCalendarEvents,
      runInPlaceCommand,
      confirmInPlaceDestructive,
      restoreInPlaceSnapshot,
      openHandoffChatInNewTab,
      toggleSelectDocument,
      clearSelectedDocuments,
      toggleTagFilter,
      clearTagFilters,
      openShareModal,
      closeShareModal,
      triggerPrintDocument,
      getFolderBreadcrumb,
      createDocumentNote,
      isChatStreaming,
      stopChatGeneration,
      sendChatMessage,
      sendDocumentChatMessage,
      openDocumentChat,
      clearChatThread,
      clearDocumentChat,
      startNewChat,
      openChatFromHistory,
      renameChatHistoryEntry,
      renameActiveChatSession,
      deleteChatHistoryEntry,
      deleteChatHistoryEntries,
      archiveChatHistoryEntries,
      addPdfHighlight,
      deletePdfHighlight,
      addPdfStickyNote,
      updatePdfStickyNote,
      deletePdfStickyNote,
      editAndResendChatMessage,
      deleteChatTurn,
      retryChatMessage,
      confirmCalendarProposal,
      cancelCalendarProposal,
      confirmSourceProposal,
      cancelSourceProposal,
      hasChatUndoSnapshot,
      undoChatAction,
      revertDocumentDiff,
      toggleChatSource,
      setAllChatSourcesActive,
      removeChatSource,
      addSourcesToChat,
      addFolderSourcesToChat,
      addTransientSourceToChat,
      saveChatSourceToArchive,
      recoverChatDeletedDocuments,
      prepareTransientPcAttachment,
      appendVoiceTurnToChat,
      appendVoiceTurnToDocumentChat,
      openChatFromVoiceTranscript,
      toggleSourceDocument,
      uploadCorrectedSubentroDocument,
      setCalendarView: setCalendarViewSynced,
      goToPreviousPeriod,
      goToNextPeriod,
      goToPreviousMonth,
      goToNextMonth,
      goToTodayMonth,
      goToDateMonth,
      selectCalendarDay,
      openEventModal,
      openEditEventModal,
      openViewEventModal,
      setEventModalMode,
      closeEventModal,
      setEventModalType,
      addCalendarEvent,
      updateCalendarEvent,
      deleteCalendarEvent,
      openFilePickerModal,
      closeFilePickerModal,
      selectFileForUpload,
      addUploadedDocument,
      generateDocumentAiOverview,
      reattachDocumentFile,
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
      artisticBackgroundEnabled,
      setArtisticBackgroundEnabled,
      toggleArtisticBackground,
      christmasModeEnabled,
      setChristmasModeEnabled,
      toggleChristmasMode,
      showToast,
      dismissToast,
      undoToast,
      executeUndo,
      dismissUndoToast,
      pauseUndoToast,
      resumeUndoToast,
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
      goBack,
      switchTab,
      closeTab,
      openNewTab,
      openActionLinkInNewTab,
      openDocumentInNewTab,
      reorderTabs,
      setActiveFolderIdWithFeedback,
      openDocumentModal,
      closeDocumentModal,
      toggleFavoriteDocument,
      setDocumentFavorite,
      renameDocument,
      updateDocumentMetadata,
      updateDocumentOverview,
      updateDocumentContent,
      moveDocuments,
      createFolder,
      renameFolder,
      updateFolderColor,
      deleteFolder,
      deleteDocuments,
      moveFolder,
      moveDocument,
      createTag,
      updateTag,
      deleteTag,
      toggleTagOnDocument,
      setArchiveSortBy,
      toggleArchiveSortOrder,
      setArchiveSort,
      setArchiveFavoritesOnly,
      highlightedArchiveDocIds,
      highlightedArchiveFolderIds,
      highlightedArchiveBadge,
      setHighlightedArchiveDocIds,
      setHighlightedArchiveFolderIds,
      clearHighlightedArchiveDocs,
      clearHighlightedArchiveItems,
      highlightedCalendarEventIds,
      setHighlightedCalendarEventIds,
      clearHighlightedCalendarEvents,
      runInPlaceCommand,
      confirmInPlaceDestructive,
      restoreInPlaceSnapshot,
      openHandoffChatInNewTab,
      toggleSelectDocument,
      clearSelectedDocuments,
      toggleTagFilter,
      clearTagFilters,
      openShareModal,
      closeShareModal,
      triggerPrintDocument,
      getFolderBreadcrumb,
      createDocumentNote,
      isChatStreaming,
      stopChatGeneration,
      sendChatMessage,
      sendDocumentChatMessage,
      openDocumentChat,
      clearChatThread,
      clearDocumentChat,
      startNewChat,
      openChatFromHistory,
      renameChatHistoryEntry,
      renameActiveChatSession,
      deleteChatHistoryEntry,
      deleteChatHistoryEntries,
      archiveChatHistoryEntries,
      addPdfHighlight,
      deletePdfHighlight,
      addPdfStickyNote,
      updatePdfStickyNote,
      deletePdfStickyNote,
      editAndResendChatMessage,
      deleteChatTurn,
      retryChatMessage,
      confirmCalendarProposal,
      cancelCalendarProposal,
      confirmSourceProposal,
      cancelSourceProposal,
      hasChatUndoSnapshot,
      undoChatAction,
      revertDocumentDiff,
      toggleChatSource,
      setAllChatSourcesActive,
      removeChatSource,
      addSourcesToChat,
      addFolderSourcesToChat,
      addTransientSourceToChat,
      saveChatSourceToArchive,
      recoverChatDeletedDocuments,
      prepareTransientPcAttachment,
      appendVoiceTurnToChat,
      appendVoiceTurnToDocumentChat,
      openChatFromVoiceTranscript,
      toggleSourceDocument,
      uploadCorrectedSubentroDocument,
      goToPreviousMonth,
      goToNextMonth,
      goToTodayMonth,
      goToDateMonth,
      selectCalendarDay,
      openEventModal,
      openEditEventModal,
      openViewEventModal,
      setEventModalMode,
      closeEventModal,
      addCalendarEvent,
      updateCalendarEvent,
      deleteCalendarEvent,
      openFilePickerModal,
      closeFilePickerModal,
      selectFileForUpload,
      addUploadedDocument,
      generateDocumentAiOverview,
      reattachDocumentFile,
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
      artisticBackgroundEnabled,
      setArtisticBackgroundEnabled,
      toggleArtisticBackground,
      christmasModeEnabled,
      setChristmasModeEnabled,
      toggleChristmasMode,
      showToast,
      dismissToast,
      undoToast,
      executeUndo,
      dismissUndoToast,
      pauseUndoToast,
      resumeUndoToast,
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
