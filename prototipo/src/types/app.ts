export type DocumentFormat = 'PDF' | 'JPEG' | 'PNG' | 'WEBP' | 'TXT';

export interface TagItem {
  id: string;
  name: string;
  color: string;
}

export type ArchiveSortBy = 'archivedAt' | 'expirationDate' | 'name';
export type ArchiveSortOrder = 'asc' | 'desc';

export interface DocumentItem {
  id: string;
  name: string;
  format: DocumentFormat;
  size: string;
  folderId: string | null;
  property: string;
  updatedAt: string;
  archivedAt: string; // ISO date YYYY-MM-DD
  expirationDate?: string | null; // ISO date YYYY-MM-DD or null
  tagIds: string[];
  isRecent: boolean;
  isFavorite: boolean;
  ocrApplied: boolean;
  excerptTitle: string;
  excerptBody: string;
  highlightedClause?: string;
  status?: 'ok' | 'warning' | 'issue' | 'resolved';
  tags: string[];
  // Real local file preview & AI extraction fields
  fileUrl?: string;
  mimeType?: string;
  category?: string;
  iconType?: 'contract' | 'identity' | 'generic';
  expiryDate?: string | null;
  summary?: string;
  extractedText?: string;
  isUserUploaded?: boolean;
  /** True when attached directly from PC in chat and not yet saved into Archive */
  isTransient?: boolean;
  /** Optional browser File reference for transient PC attachments */
  rawFile?: File;
}

export interface FolderItem {
  id: string;
  name: string;
  parentId: string | null;
  color: string;
  createdAt: string;
  section?: 'recents' | 'favorite';
  itemCount?: number;
}

export type CalendarEventType = 'appuntamento' | 'scadenza';
export type CalendarViewMode = 'week' | 'month';

export interface CalendarAttachment {
  id: string;
  name: string;
  documentId?: string;
  size?: string;
}

export interface CalendarEvent {
  id: string;
  title: string;
  shortTitle: string;
  subtitle: string;
  description?: string;
  date: string; // YYYY-MM-DD
  isAllDay: boolean;
  startTime?: string; // HH:MM (24h internal, formatted as AM-PM in UI)
  endTime?: string; // HH:MM (24h internal, formatted as AM-PM in UI)
  time?: string; // Formatted summary e.g. "9:00 AM – 10:00 AM"
  color: string; // Hex color from curated palette
  attachments?: CalendarAttachment[];
  location?: string;
  linkedPractice?: string;
  reminder: string;
  type: CalendarEventType;
}

export interface EventModalPrefill {
  eventId?: string;
  date?: string;
  startTime?: string;
  endTime?: string;
  isAllDay?: boolean;
  type?: CalendarEventType;
}

export interface NewEventInput {
  title: string;
  date: string; // YYYY-MM-DD
  type?: CalendarEventType;
  description?: string;
  isAllDay?: boolean;
  startTime?: string;
  endTime?: string;
  time?: string;
  color?: string;
  attachments?: CalendarAttachment[];
  location?: string;
  linkedPractice?: string;
  reminder?: string;
  subtitle?: string;
}

export type ChatFlowId =
  | 'capire-contratto'
  | 'trovare-informazione'
  | 'verificare-documenti';

export interface ChatAttachment {
  id?: string;
  name: string;
  size: string;
  format?: DocumentFormat;
}

export interface ChatSourceItem {
  id: string;
  name: string;
  size: string;
  format: DocumentFormat;
  isInArchive: boolean;
  docId?: string;
  isActive: boolean;
  transientDoc?: DocumentItem;
}

export interface ChatHistoryEntry {
  id: string;
  flowId: ChatFlowId;
  docId?: string;
  title: string;
  createdAt: string;
  updatedAt: string;
  messages: ChatMessage[];
  sources: ChatSourceItem[];
}

export interface ActionLink {
  label: string;
  type: 'calendar' | 'archive' | 'document';
  eventId?: string;
  date?: string; // YYYY-MM-DD
  folderId?: string | null;
  docId?: string;
}

export interface DeletedDocumentRecovery {
  id: string;
  documents: DocumentItem[];
  documentCount: number;
  documentNames: string[];
  deletedAtUserTurnIndex: number;
  recovered: boolean;
  expired: boolean;
}

export interface ExecutedActionPill {
  summary: string;
  ctaType?: 'calendar' | 'doc' | 'library';
  docId?: string;
}

export interface WebCitation {
  url: string;
  title: string;
}

export interface ChatMessage {
  id: string;
  role: 'user' | 'assistant';
  content: string;
  attachment?: ChatAttachment;
  attachments?: ChatAttachment[];
  highlightDocId?: string;
  highlightTitle?: string;
  highlightExcerpt?: string;
  timestamp: string;
  sourceBadge?: string;
  executedActions?: ExecutedActionPill[];
  actionLinks?: ActionLink[];
  deletedDocRecovery?: DeletedDocumentRecovery;
  webCitations?: WebCitation[];
  searchQueries?: string[];
  modality?: 'text' | 'voice';
  isStreaming?: boolean;
}

export interface VoiceSummaryItem {
  id: string;
  label: string;
  docId: string;
}

export interface VoiceExchange {
  question: string;
  answer: string;
  summary: VoiceSummaryItem[];
}

export interface OcrIssueItem {
  id: string;
  pageLabel: string;
  detectedText: string;
  reason: string;
  proposal: string | null;
  correctedValue: string;
  status: 'pending' | 'confirmed' | 'corrected';
  contextBefore: string;
  contextAfter: string;
}

export type AppTabIcon = 'home' | 'library' | 'chat' | 'calendar' | 'upload' | 'voice';

export interface AppTab {
  id: string;
  title: string;
  route: string;
  icon: AppTabIcon;
  params?: Record<string, unknown>;
}

export type UploadStep =
  | 'select'
  | 'ocr-choice'
  | 'processing'
  | 'ocr-review'
  | 'ocr-manual'
  | 'completed';

export interface PendingUploadFile {
  name: string;
  format: DocumentFormat;
  size: string;
}

export type VoiceMode = 'listening' | 'responding' | 'speaking';

// --- Agentic Layer Types ---

export type AgentStatus = 'idle' | 'listening' | 'thinking' | 'acting' | 'speaking';

export type LiveConnectionState = 'disconnected' | 'connecting' | 'connected' | 'error';

export type WakeWordState = 'off' | 'standby' | 'active';

export type ToastTone = 'success' | 'info' | 'warning';

export interface ToastItem {
  id: string;
  message: string;
  tone: ToastTone;
}

export type UndoActionPayload =
  | {
      kind: 'documents';
      documents: DocumentItem[];
    }
  | {
      kind: 'folder';
      folders: FolderItem[];
      documents: DocumentItem[];
      previousActiveFolderId: string | null;
    }
  | {
      kind: 'calendar-event';
      event: CalendarEvent;
    };

export interface UndoToastState {
  id: string;
  message: string;
  durationMs: number;
  payload: UndoActionPayload;
}

export type LiveEventKind = 'connection' | 'audio' | 'context' | 'tool' | 'interrupted' | 'error' | 'text';

export interface LiveEventLogEntry {
  id: string;
  timestamp: string;
  kind: LiveEventKind;
  summary: string;
  detail?: string;
}

export interface ToolExecutionResult {
  ok: boolean;
  success?: boolean;
  message: string;
  data?: unknown;
  actionLink?: ActionLink;
  deletedDocuments?: DocumentItem[];
}

export interface JsonSchemaProperty {
  type: 'string' | 'number' | 'boolean' | 'object' | 'array';
  description: string;
  enum?: string[];
  nullable?: boolean;
  items?: {
    type: 'string' | 'number' | 'boolean' | 'object';
  };
  properties?: Record<string, JsonSchemaProperty>;
}

export interface ToolParametersSchema {
  type: 'object';
  properties: Record<string, JsonSchemaProperty>;
  required?: string[];
}

export interface AgentToolDefinition {
  name: string;
  description: string;
  parameters: ToolParametersSchema;
  sampleArgs: Record<string, unknown>;
  execute: (args: Record<string, unknown>) => ToolExecutionResult;
}

export interface ToolLogEntry {
  id: string;
  timestamp: string;
  toolName: string;
  args: Record<string, unknown>;
  result: ToolExecutionResult;
}

export interface AgentContextSnapshot {
  currentDateTime: string;
  todayIso: string;
  currentRoute: string;
  screenTitle: string;
  activeTabTitle: string;
  agentStatus: AgentStatus;
  openTabs: Array<{ id: string; title: string; route: string; isActive: boolean }>;
  activeFilters: {
    librarySearchQuery: string;
    activeFolderId: string | null;
    activeFolderName: string | null;
    breadcrumbPath: string[];
    archiveSortBy: ArchiveSortBy;
    archiveSortOrder: ArchiveSortOrder;
    calendarYear: number;
    calendarMonth: number;
    calendarMonthLabel: string;
    calendarView: CalendarViewMode;
    calendarCursorDate: string;
    selectedCalendarDay: string | null;
  };
  openModals: {
    selectedDocumentId: string | null;
    selectedDocumentName: string | null;
    selectedDocumentIsFavorite: boolean | null;
    isEventModalOpen: boolean;
    eventModalType: CalendarEventType;
    isFilePickerOpen: boolean;
    shareDocumentIds: string[] | null;
  };
  visibleContent: Record<string, unknown>;
  uploadState: {
    step: UploadStep;
    pendingFileName: string | null;
    usedOcr: boolean;
    pendingOcrIssues: number;
    ocrConfirmedCheckbox: boolean;
  };
  voiceState: {
    mode: VoiceMode;
    lastQuestion: string;
  };
  visibleItems: {
    documents: Array<{
      id: string;
      name: string;
      folderId: string | null;
      isFavorite: boolean;
      status?: string;
      archivedAt: string;
      expirationDate?: string | null;
      category?: string;
      expiryDate?: string | null;
      summary?: string;
      isUserUploaded?: boolean;
    }>;
    folders: Array<{ id: string; name: string; parentId: string | null; itemCount: number }>;
    events: Array<{ id: string; title: string; date: string; time?: string; subtitle: string; type: CalendarEventType }>;
    ocrIssues: Array<{ id: string; pageLabel: string; detectedText: string; status: string }>;
  };
  lastUploadedDocument: {
    id: string;
    name: string;
    category: string;
    expiryDate: string | null;
    summary: string;
  } | null;
}

export interface AppStateData {
  currentRoute: string;
  tabs: AppTab[];
  activeTabId: string;
  documents: DocumentItem[];
  folders: FolderItem[];
  tags: TagItem[];
  librarySearchQuery: string;
  activeFolderId: string | null;
  activeTagFilterIds: string[];
  archiveSortBy: ArchiveSortBy;
  archiveSortOrder: ArchiveSortOrder;
  selectedDocumentIds: string[];
  selectedDocumentId: string | null;
  shareDocumentIds: string[] | null;
  isTagManagerOpen: boolean;
  chatThreads: Record<ChatFlowId, ChatMessage[]>;
  documentChatThreads: Record<string, ChatMessage[]>;
  sourceDocIds: Record<ChatFlowId, string[]>;
  chatSources: Record<ChatFlowId, ChatSourceItem[]>;
  documentChatSources: Record<string, ChatSourceItem[]>;
  activeChatSessionId: Record<ChatFlowId, string>;
  chatHistory: ChatHistoryEntry[];
  isChatProcessing: boolean;
  calendarYear: number;
  calendarMonth: number;
  calendarView: CalendarViewMode;
  calendarCursorDate: string;
  todayScrollTick: number;
  events: CalendarEvent[];
  isEventModalOpen: boolean;
  eventModalType: CalendarEventType;
  editingEventId: string | null;
  eventModalPrefill: EventModalPrefill | null;
  selectedCalendarDay: string | null;
  uploadStep: UploadStep;
  pendingUploadFile: PendingUploadFile | null;
  uploadUsedOcr: boolean;
  ocrIssues: OcrIssueItem[];
  activeOcrIssueId: string | null;
  ocrConfirmedCheckbox: boolean;
  isFilePickerOpen: boolean;
  voiceMode: VoiceMode;
  voiceExchange: VoiceExchange;
  agentStatus: AgentStatus;
  toolHistory: ToolLogEntry[];
  isDebugDrawerOpen: boolean;
  liveConnectionState: LiveConnectionState;
  liveError: string | null;
  liveEvents: LiveEventLogEntry[];
  wakeWordState: WakeWordState;
  isMicGated: boolean;
  toasts: ToastItem[];
  isAnalyzingUpload: boolean;
  lastUploadedDocumentId: string | null;
}
