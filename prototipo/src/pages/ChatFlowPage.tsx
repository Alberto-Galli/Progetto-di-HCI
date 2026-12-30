import React, { useRef, useEffect, useState, useMemo } from 'react';
import { useLocation, useParams } from 'react-router-dom';
import {
  ArrowLeft,
  Plus,
  FileText,
  CheckCircle2,
  Circle,
  Loader2,
  Volume2,
  VolumeX,
  Check,
  ExternalLink,
  Sparkles,
  Mic,
  SquarePen,
  History,
  RotateCcw,
  Pencil,
  Trash2,
  Calendar as CalendarIcon,
  Repeat,
  X,
  BookOpen,
  PanelLeftOpen,
  PanelLeftClose,
  FolderOpen,
  FolderPlus,
  ShieldCheck,
  LocateFixed,
  Upload,
  Search,
  ChevronRight,
  MinusCircle,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { PromptBar } from '../components/PromptBar';
import { HomeUploadModal } from '../components/HomeUploadModal';
import { ChatDocumentDiffPanel, DocumentDiffCard } from '../components/ChatDocumentDiffPanel';
import { PdfReaderEditor, isPdfDocument, type PdfSpotlightTarget } from '../components/PdfReaderEditor';
import { extractSpotlightQuotes, getFolderDescendantDocIds } from '../agent/textAgent';
import { DEMO_CHAT_MESSAGES, DEMO_CHAT_SOURCES } from '../data/mockData';
import {
  formatItalianLongDate,
  formatRecurrenceLabel,
  formatTimeRange24,
} from '../agent/calendarUtils';
import type {
  ChatFlowId,
  ChatSourceItem,
  DocumentEditDiff,
  DocumentItem,
  FolderItem,
} from '../types/app';

const FLOW_LABELS: Record<ChatFlowId, string> = {
  'capire-contratto': 'Capire il contratto',
  'trovare-informazione': 'Trovare un’informazione',
  'verificare-documenti': 'Verificare i documenti',
};

function renderFormattedText(text: string) {
  const paragraphs = text.split('\n');
  return paragraphs.map((line, i) => {
    if (!line.trim()) {
      return <div key={i} className="h-2.5" />;
    }
    const isBullet = line.trim().startsWith('- ');
    const cleanLine = isBullet ? line.trim().slice(2) : line;

    const parts = cleanLine.split(/(\*\*[^*]+\*\*)/g).map((segment, j) => {
      if (segment.startsWith('**') && segment.endsWith('**')) {
        return (
          <strong key={j} className="font-semibold text-[#141414]">
            {segment.slice(2, -2)}
          </strong>
        );
      }
      return <React.Fragment key={j}>{segment}</React.Fragment>;
    });

    if (isBullet) {
      return (
        <div key={i} className="flex items-start gap-2.5 pl-3">
          <span className="mt-2 w-1.5 h-1.5 rounded-full bg-[#141414] shrink-0" />
          <p className="leading-[1.55] text-[15.5px] text-[#191919]/85">{parts}</p>
        </div>
      );
    }

    return (
      <p key={i} className="leading-[1.55] text-[15.5px] text-[#191919]/85">
        {parts}
      </p>
    );
  });
}

export const ChatFlowPage: React.FC<{ flowId: ChatFlowId; demoMode?: boolean }> = ({
  flowId,
  demoMode = false,
}) => {
  const { docId } = useParams<{ docId?: string }>();
  const location = useLocation();
  const {
    chatThreads,
    documentChatThreads,
    chatSources,
    documentChatSources,
    activeChatSessionId,
    customChatTitles,
    chatHistory,
    documents,
    folders,
    isChatProcessing,
    sendChatMessage,
    sendDocumentChatMessage,
    startNewChat,
    renameActiveChatSession,
    editAndResendChatMessage,
    deleteChatTurn,
    retryChatMessage,
    confirmCalendarProposal,
    cancelCalendarProposal,
    confirmSourceProposal,
    cancelSourceProposal,
    revertDocumentDiff,
    toggleChatSource,
    setAllChatSourcesActive,
    removeChatSource,
    addSourcesToChat,
    addFolderSourcesToChat,
    addTransientSourceToChat,
    prepareTransientPcAttachment,
    saveChatSourceToArchive,
    recoverChatDeletedDocuments,
    openDocumentModal,
    openEventModal,
    openActionLinkInNewTab,
    navigateTo,
    goBack,
    showToast,
    hasChatUndoSnapshot,
    undoChatAction,
  } = useAppState();

  const { isTtsSpeaking, ttsSourceId, speakText, stopSpeaking, startVoiceSession } =
    useVoiceAgentContext();

  const [sourcePendingArchive, setSourcePendingArchive] = useState<ChatSourceItem | null>(null);
  const [recentlyArchivedIds, setRecentlyArchivedIds] = useState<string[]>([]);
  const [demoSources, setDemoSources] = useState<ChatSourceItem[]>(DEMO_CHAT_SOURCES);
  const [demoTitle, setDemoTitle] = useState<string>('Bolletta Energia Elettrica');
  const [isEditingHeaderTitle, setIsEditingHeaderTitle] = useState<boolean>(false);
  const [headerTitleDraft, setHeaderTitleDraft] = useState<string>('');
  const [isSourcesDrawerOpen, setIsSourcesDrawerOpen] = useState<boolean>(false);
  const [isSourceAddOpen, setIsSourceAddOpen] = useState<boolean>(false);
  const [sourceArchiveSearch, setSourceArchiveSearch] = useState<string>('');
  const [isSourceFoldersExpanded, setIsSourceFoldersExpanded] = useState<boolean>(false);
  const [isSourceDocsExpanded, setIsSourceDocsExpanded] = useState<boolean>(false);
  const [expandedSourceFolderIds, setExpandedSourceFolderIds] = useState<string[]>([]);
  const [isUploadingSourceFromPc, setIsUploadingSourceFromPc] = useState<boolean>(false);
  const sourcePcInputRef = useRef<HTMLInputElement | null>(null);
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageDraft, setEditingMessageDraft] = useState<string>('');
  const [leftPaneDocId, setLeftPaneDocId] = useState<string | null>(null);
  const [leftPaneTab, setLeftPaneTab] = useState<'reader' | 'details'>('reader');
  const [leftPaneFocusPage, setLeftPaneFocusPage] = useState<number | undefined>(undefined);
  const [leftPaneDiff, setLeftPaneDiff] = useState<DocumentEditDiff | null>(null);
  const [tempSpotlight, setTempSpotlight] = useState<{ docId: string; target: PdfSpotlightTarget } | null>(null);
  const dismissedAtMsgCountRef = useRef<number | null>(null);

  const activeDoc = !demoMode && docId ? documents.find((d) => d.id === docId) ?? null : null;
  const messages = demoMode
    ? DEMO_CHAT_MESSAGES
    : docId
      ? (documentChatThreads[docId] ?? [])
      : chatThreads[flowId];
  const currentUserTurnCount = useMemo(
    () => messages.filter((m) => m.role === 'user').length,
    [messages]
  );

  const currentSources: ChatSourceItem[] = useMemo(() => {
    if (demoMode) return demoSources;
    if (docId) {
      const stored = documentChatSources[docId] ?? [];
      if (stored.length > 0) return stored;
      if (activeDoc) {
        return [
          {
            id: activeDoc.id,
            name: activeDoc.name,
            size: activeDoc.size,
            format: activeDoc.format,
            isInArchive: true,
            docId: activeDoc.id,
            isActive: true,
          },
        ];
      }
      return [];
    }
    return chatSources[flowId] ?? [];
  }, [activeDoc, chatSources, demoMode, demoSources, docId, documentChatSources, flowId]);

  const resolveDocById = (targetId: string | null | undefined): DocumentItem | null => {
    if (!targetId) return null;
    const archived = documents.find((d) => d.id === targetId);
    if (archived) return archived;
    const fromSource = currentSources.find(
      (s) => s.id === targetId || s.docId === targetId
    )?.transientDoc;
    return fromSource ?? null;
  };

  // All PDF documents linked to this conversation (including inside active folder sources) for quick left-pane switching
  const pdfSourcesInChat = useMemo(() => {
    const items: DocumentItem[] = [];
    const seen = new Set<string>();
    const pushIfPdf = (d: DocumentItem | null | undefined) => {
      if (d && isPdfDocument(d) && !seen.has(d.id)) {
        seen.add(d.id);
        items.push(d);
      }
    };
    for (const s of currentSources) {
      if (s.kind === 'folder' && s.folderId) {
        const descIds = getFolderDescendantDocIds(s.folderId, folders, documents);
        for (const id of descIds) {
          pushIfPdf(documents.find((x) => x.id === id));
        }
      } else {
        const id = s.docId ?? s.id;
        pushIfPdf(documents.find((x) => x.id === id) ?? s.transientDoc ?? null);
      }
    }
    return items;
  }, [currentSources, documents, folders]);

  // Automatically determine the latest discussed document (for auto 50/50 split-view)
  const latestDiscussedDocId = useMemo<string | null>(() => {
    if (demoMode) return 'doc-bolletta-luce';
    if (docId) return docId;
    for (let i = messages.length - 1; i >= 0; i -= 1) {
      const m = messages[i];
      if (m.documentDiffs && m.documentDiffs.length > 0) {
        return m.documentDiffs[0].docId;
      }
      if (m.citations && m.citations.length > 0) {
        return m.citations[0].docId;
      }
      if (m.highlightDocId) {
        return m.highlightDocId;
      }
      if (m.attachments && m.attachments.length > 0) {
        const attId = m.attachments[0].id;
        if (attId) return attId;
      }
    }
    if (currentSources.length > 0) {
      const firstActive = currentSources.find((s) => s.isActive);
      if (firstActive) return firstActive.docId ?? firstActive.id;
    }
    return null;
  }, [currentSources, demoMode, docId, messages]);

  // Auto-open the 50/50 left PDF reader when discussing a document (respecting manual close & narrow viewports)
  useEffect(() => {
    if (!latestDiscussedDocId) {
      setLeftPaneDocId(null);
      return;
    }
    if (leftPaneDocId) return;
    if (typeof window !== 'undefined' && window.innerWidth < 1024) return;
    if (
      dismissedAtMsgCountRef.current !== null &&
      messages.length <= dismissedAtMsgCountRef.current
    ) {
      return;
    }
    const targetDoc = resolveDocById(latestDiscussedDocId);
    if (targetDoc && isPdfDocument(targetDoc)) {
      setLeftPaneDocId(targetDoc.id);
      setLeftPaneTab('reader');
      dismissedAtMsgCountRef.current = null;
    }
  }, [latestDiscussedDocId, leftPaneDocId, messages.length]);

  const leftPaneDoc = useMemo<DocumentItem | null>(() => {
    if (!leftPaneDocId) return null;
    const archived = documents.find((d) => d.id === leftPaneDocId);
    if (archived) return archived;
    return (
      currentSources.find((s) => s.id === leftPaneDocId || s.docId === leftPaneDocId)
        ?.transientDoc ?? null
    );
  }, [currentSources, documents, leftPaneDocId]);

  const openDocumentInSplitView = (
    targetDocId: string,
    options?: {
      page?: number;
      tab?: 'reader' | 'details';
      diff?: DocumentEditDiff | null;
      spotlightQuotes?: string[];
    }
  ) => {
    const target = resolveDocById(targetDocId);
    if (!target) {
      openDocumentModal(targetDocId);
      return;
    }
    dismissedAtMsgCountRef.current = null;
    setLeftPaneDocId(target.id);
    if (options?.tab) {
      setLeftPaneTab(options.tab);
    } else {
      setLeftPaneTab(isPdfDocument(target) ? 'reader' : 'details');
    }
    setLeftPaneFocusPage(options?.page);
    setLeftPaneDiff(options?.diff ?? null);
    if (options?.spotlightQuotes && options.spotlightQuotes.length > 0) {
      setTempSpotlight({
        docId: target.id,
        target: {
          page: options.page,
          quotes: options.spotlightQuotes,
          nonce: Date.now(),
        },
      });
    } else {
      setTempSpotlight(null);
    }
  };

  const closeSplitView = () => {
    dismissedAtMsgCountRef.current = messages.length;
    setLeftPaneDocId(null);
    setLeftPaneDiff(null);
    setTempSpotlight(null);
  };

  // Chat keyboard shortcuts:
  // Ctrl+Shift+O (new chat), Ctrl+Shift+H (chat history), Ctrl+Shift+F (toggle Fonti), / (focus prompt)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if ((e.ctrlKey || e.metaKey) && e.shiftKey && !e.altKey) {
        const key = e.key.toLowerCase();
        if (key === 'o') {
          e.preventDefault();
          handleStartFreshChat();
          return;
        }
        if (key === 'h') {
          e.preventDefault();
          handleOpenChatHistory();
          return;
        }
        if (key === 'f') {
          e.preventDefault();
          setIsSourcesDrawerOpen((v) => !v);
          return;
        }
      }
      if (!isEditing && !e.ctrlKey && !e.metaKey && !e.altKey && e.key === '/') {
        e.preventDefault();
        const ta = document.querySelector<HTMLTextAreaElement>(
          'textarea[aria-label="Chiedi qualcosa ad House"]'
        );
        ta?.focus();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  });

  // Close lateral Fonti drawer on Escape
  useEffect(() => {
    if (!isSourcesDrawerOpen) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.stopPropagation();
        setIsSourcesDrawerOpen(false);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isSourcesDrawerOpen]);

  // Reset inline title editor when switching sessions
  const activeSessionKey = docId ? `doc-session-${docId}` : activeChatSessionId[flowId];
  useEffect(() => {
    setIsEditingHeaderTitle(false);
  }, [activeSessionKey]);

  const activeHistoryEntry = chatHistory.find((h) => h.id === activeSessionKey);
  const customTitle = !demoMode ? customChatTitles[activeSessionKey] : undefined;
  const headerTitle = demoMode
    ? demoTitle
    : customTitle ||
      activeHistoryEntry?.title ||
      (activeDoc
        ? activeDoc.name
        : messages.length === 0
          ? 'Nuova chat'
          : FLOW_LABELS[flowId]);
  const scrollRef = useRef<HTMLDivElement | null>(null);
  const isNearBottomRef = useRef<boolean>(true);

  const handleStartEditHeaderTitle = () => {
    setHeaderTitleDraft(headerTitle);
    setIsEditingHeaderTitle(true);
  };

  const handleSaveHeaderTitle = () => {
    const cleaned = headerTitleDraft.trim();
    if (!cleaned) {
      setIsEditingHeaderTitle(false);
      return;
    }
    if (demoMode) {
      setDemoTitle(cleaned);
    } else {
      renameActiveChatSession(flowId, cleaned, docId);
    }
    setIsEditingHeaderTitle(false);
  };

  const docOnlySources = useMemo(
    () => currentSources.filter((s) => s.kind !== 'folder'),
    [currentSources]
  );
  const totalSourcesCount =
    docOnlySources.length > 0 ? docOnlySources.length : currentSources.length;
  const activeSourcesCount =
    docOnlySources.length > 0
      ? docOnlySources.filter((s) => s.isActive).length
      : currentSources.filter((s) => s.isActive).length;

  const handleSend = (
    text: string,
    attachedDocs: DocumentItem[] = [],
    attachedFolders: FolderItem[] = [],
    mentionedSourceIds: string[] = []
  ) => {
    if (demoMode) {
      navigateTo('/chat/trovare-informazione', 'Trovare un’informazione', 'chat');
      sendChatMessage('trovare-informazione', text, undefined, {
        ...(attachedDocs.length > 0 ? { attachedDocs } : {}),
        ...(attachedFolders.length > 0 ? { attachedFolders } : {}),
        ...(mentionedSourceIds.length > 0 ? { mentionedSourceIds } : {}),
      });
      return;
    }
    if (docId) {
      sendDocumentChatMessage(docId, text, attachedDocs, {
        ...(attachedFolders.length > 0 ? { attachedFolders } : {}),
        ...(mentionedSourceIds.length > 0 ? { mentionedSourceIds } : {}),
      });
    } else {
      sendChatMessage(flowId, text, undefined, {
        ...(attachedDocs.length > 0 ? { attachedDocs } : {}),
        ...(attachedFolders.length > 0 ? { attachedFolders } : {}),
        ...(mentionedSourceIds.length > 0 ? { mentionedSourceIds } : {}),
      });
    }
  };

  const handleActivateLiveVoice = () => {
    const chatTitle = activeDoc ? activeDoc.name : FLOW_LABELS[flowId];
    const attachedDocNames = currentSources.filter((s) => s.isActive).map((s) => s.name);

    navigateTo('/voce-live', `Voce · ${chatTitle}`, 'voice');
    void startVoiceSession({
      continuation:
        messages.length > 0
          ? {
              flowId: docId ? undefined : flowId,
              docId,
              title: chatTitle,
              returnRoute: location.pathname,
              messages,
              attachedDocNames,
            }
          : undefined,
    });
  };

  const handleStartFreshChat = () => {
    if (demoMode) {
      startNewChat('trovare-informazione');
      navigateTo('/chat/trovare-informazione', 'Nuova chat', 'chat');
      return;
    }
    startNewChat(flowId, docId);
  };

  const handleOpenChatHistory = () => {
    navigateTo('/chat/cronologia', 'Cronologia chat', 'history', {
      returnRoute: location.pathname,
      flowId,
      docId,
    });
  };

  const handleUploadSourcesFromPc = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const fileList = e.target.files ? Array.from(e.target.files) : [];
    e.target.value = '';
    if (fileList.length === 0) return;
    setIsUploadingSourceFromPc(true);
    try {
      let addedCount = 0;
      for (const file of fileList) {
        const prepared = await prepareTransientPcAttachment(file);
        if (!prepared) continue;
        if (demoMode) {
          setDemoSources((prev) => [
            ...prev,
            {
              id: prepared.id,
              name: prepared.name,
              size: prepared.size,
              format: prepared.format,
              isInArchive: false,
              docId: prepared.id,
              isActive: true,
              transientDoc: prepared,
            },
          ]);
        } else {
          addTransientSourceToChat(prepared, {
            flowId: docId ? undefined : flowId,
            docId,
          });
        }
        addedCount++;
      }
      if (addedCount > 0) {
        showToast(
          addedCount === 1
            ? 'Fonte aggiunta alla chat'
            : `${addedCount} fonti aggiunte alla chat`,
          'success'
        );
        setIsSourceAddOpen(false);
      }
    } finally {
      setIsUploadingSourceFromPc(false);
    }
  };

  const handleAddArchiveDocToSources = (archiveDoc: DocumentItem) => {
    const alreadyAdded = currentSources.some(
      (s) => s.docId === archiveDoc.id || s.id === archiveDoc.id
    );
    if (alreadyAdded) return;
    if (demoMode) {
      setDemoSources((prev) => [
        ...prev,
        {
          id: archiveDoc.id,
          name: archiveDoc.name,
          size: archiveDoc.size,
          format: archiveDoc.format,
          isInArchive: true,
          docId: archiveDoc.id,
          isActive: true,
        },
      ]);
    } else {
      addSourcesToChat([archiveDoc.id], {
        flowId: docId ? undefined : flowId,
        docId,
      });
    }
    showToast(`«${archiveDoc.name}» aggiunto alle fonti`, 'success');
  };

  const handleAddArchiveFolderToSources = (archiveFolder: FolderItem) => {
    const alreadyAdded = currentSources.some(
      (s) => s.kind === 'folder' && s.folderId === archiveFolder.id
    );
    if (alreadyAdded) return;
    if (demoMode) {
      const count = getFolderDescendantDocIds(archiveFolder.id, folders, documents).length;
      setDemoSources((prev) => [
        ...prev,
        {
          id: `folder-src-${archiveFolder.id}`,
          kind: 'folder',
          name: archiveFolder.name,
          size: `${count} doc`,
          format: 'PDF',
          isInArchive: true,
          folderId: archiveFolder.id,
          folderColor: archiveFolder.color,
          isActive: true,
        },
      ]);
    } else {
      addFolderSourcesToChat([archiveFolder.id], {
        flowId: docId ? undefined : flowId,
        docId,
      });
    }
    showToast(`Cartella «${archiveFolder.name}» aggiunta alle fonti`, 'success');
  };

  const filteredArchiveFoldersForSources = useMemo(() => {
    const q = sourceArchiveSearch.trim().toLowerCase();
    return folders.filter((f) => !q || f.name.toLowerCase().includes(q));
  }, [folders, sourceArchiveSearch]);

  const filteredArchiveDocsForSources = useMemo(() => {
    const q = sourceArchiveSearch.trim().toLowerCase();
    return documents.filter((d) => {
      if (!q) return true;
      return (
        d.name.toLowerCase().includes(q) ||
        (d.category ?? '').toLowerCase().includes(q) ||
        d.property.toLowerCase().includes(q)
      );
    });
  }, [documents, sourceArchiveSearch]);

  const handleConfirmSaveSourceToArchive = (
    targetFolderId: string | null,
    options?: { skipAiOverview?: boolean }
  ) => {
    if (!sourcePendingArchive) return;
    const saved = saveChatSourceToArchive(sourcePendingArchive, targetFolderId, {
      flowId: docId ? undefined : flowId,
      docId,
      skipAiOverview: options?.skipAiOverview,
    });
    if (saved) {
      setRecentlyArchivedIds((prev) => [...prev, saved.id]);
      window.setTimeout(() => {
        setRecentlyArchivedIds((prev) => prev.filter((id) => id !== saved.id));
      }, 2200);
    }
    setSourcePendingArchive(null);
  };

  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    if (demoMode) {
      el.scrollTop = 0;
      return;
    }
    const lastMsg = messages[messages.length - 1];
    if (isNearBottomRef.current || lastMsg?.role === 'user') {
      el.scrollTop = el.scrollHeight;
    }
  }, [demoMode, messages, isChatProcessing]);

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col relative overflow-hidden bg-transparent">
      <h1 className="sr-only">{headerTitle}</h1>
      {/* Refreshed Top Bar inside Chat Canvas */}
      <header className="px-4 sm:px-5 py-2.5 border-b border-[#0f6b52]/10 bg-transparent flex items-center justify-between gap-3 shrink-0 z-30">
        {/* Left: Back + Inline Directly Editable Chat Title */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={goBack}
            className="w-8 h-7 rounded-full border border-[#616161]/70 flex items-center justify-center text-[#4a524f] hover:bg-[#f2f5f4] transition-colors cursor-pointer shrink-0"
            title="Indietro (Alt+←)"
            aria-label="Torna indietro"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          {isEditingHeaderTitle ? (
            <div className="flex items-center gap-1.5 min-w-0 flex-1 max-w-[420px]">
              <input
                type="text"
                value={headerTitleDraft}
                onChange={(e) => setHeaderTitleDraft(e.target.value)}
                autoFocus
                onFocus={(e) => e.currentTarget.select()}
                onKeyDown={(e) => {
                  if (e.key === 'Enter') {
                    e.preventDefault();
                    handleSaveHeaderTitle();
                  } else if (e.key === 'Escape') {
                    setIsEditingHeaderTitle(false);
                  }
                }}
                aria-label="Modifica nome chat"
                className="flex-1 min-w-0 h-[34px] px-3 rounded-[11px] border-2 border-[#0f6b52] bg-[#f8fbf9] text-[14.5px] font-medium text-[#141414] focus:outline-none"
              />
              <button
                type="button"
                onClick={handleSaveHeaderTitle}
                className="w-8 h-8 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white flex items-center justify-center shrink-0 cursor-pointer"
                title="Salva nome chat"
                aria-label="Salva nome chat"
              >
                <Check className="w-4 h-4" />
              </button>
              <button
                type="button"
                onClick={() => setIsEditingHeaderTitle(false)}
                className="w-8 h-8 rounded-full bg-[#f2f5f4] hover:bg-[#e4eae7] text-[#4a524f] flex items-center justify-center shrink-0 cursor-pointer"
                title="Annulla modifica"
                aria-label="Annulla modifica"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
          ) : (
            <button
              type="button"
              onClick={handleStartEditHeaderTitle}
              className="group h-[34px] pl-3 pr-2.5 rounded-[11px] border border-[#dce3e0] hover:border-[#0f6b52]/50 hover:bg-[#f6faf8] flex items-center gap-2 text-[14.5px] font-medium text-[#141414] max-w-[360px] min-w-0 transition-colors cursor-pointer"
              title="Clicca per rinominare la chat"
              aria-label={`Rinomina chat: ${headerTitle}`}
            >
              {activeDoc && <FileText className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />}
              <span className="truncate">{headerTitle}</span>
              <Pencil className="w-3.5 h-3.5 text-[#8a9390] group-hover:text-[#0f6b52] shrink-0 transition-colors" />
            </button>
          )}
        </div>

        {/* Right: Split-View PDF Toggle · Compact Fonti Drawer Button · Nuova chat · Cronologia */}
        <div className="flex items-center gap-1.5 shrink-0">
          {(leftPaneDoc || latestDiscussedDocId) && (
            <button
              type="button"
              onClick={() => {
                if (leftPaneDoc) {
                  closeSplitView();
                } else if (latestDiscussedDocId) {
                  openDocumentInSplitView(latestDiscussedDocId);
                }
              }}
              className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-[12.5px] font-semibold transition-colors cursor-pointer ${
                leftPaneDoc
                  ? 'bg-[#edf5f1] border-[#cde2d8] text-[#0f6b52]'
                  : 'bg-[#f5f7f6] hover:bg-[#e8eeeb] border-[#e2e8e5] text-[#3a4240]'
              }`}
              title={leftPaneDoc ? 'Chiudi lettore documento' : 'Apri documento affiancato'}
            >
              {leftPaneDoc ? (
                <PanelLeftClose className="w-4 h-4 shrink-0" />
              ) : (
                <PanelLeftOpen className="w-4 h-4 shrink-0" />
              )}
              <span className="hidden sm:inline">
                {leftPaneDoc
                  ? 'Chiudi editor'
                  : (() => {
                      const target = latestDiscussedDocId ? resolveDocById(latestDiscussedDocId) : null;
                      return target && isPdfDocument(target) ? 'Apri PDF' : 'Apri documento';
                    })()}
              </span>
            </button>
          )}

          <button
            type="button"
            onClick={() => setIsSourcesDrawerOpen((v) => !v)}
            className={`inline-flex items-center gap-1.5 h-9 px-3 rounded-full border text-[12.5px] font-semibold transition-colors cursor-pointer ${
              isSourcesDrawerOpen
                ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                : 'bg-[#f5f7f6] hover:bg-[#e8eeeb] border-[#e2e8e5] text-[#0f6b52]'
            }`}
            title="Apri pannello Fonti (Ctrl+Shift+F)"
            aria-label="Apri pannello Fonti"
            aria-expanded={isSourcesDrawerOpen}
          >
            <BookOpen className="w-4 h-4 shrink-0" />
            <span className="hidden sm:inline">Fonti</span>
            <span
              className={`inline-flex items-center justify-center min-w-[20px] h-5 px-1.5 rounded-full text-[11px] font-bold ${
                isSourcesDrawerOpen
                  ? 'bg-white/20 text-white'
                  : 'bg-white text-[#0f6b52] border border-[#d6e4dd]'
              }`}
            >
              {totalSourcesCount > 0
                ? `${activeSourcesCount}/${totalSourcesCount}`
                : '0'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleStartFreshChat}
            className="w-9 h-9 rounded-full bg-[#f5f7f6] hover:bg-[#e8eeeb] border border-[#e4e9e7] flex items-center justify-center text-[#0f6b52] cursor-pointer transition-colors"
            title="Nuova chat (Ctrl+Shift+O)"
            aria-label="Nuova chat"
          >
            <SquarePen className="w-[17px] h-[17px]" />
          </button>

          <button
            type="button"
            onClick={handleOpenChatHistory}
            className="w-9 h-9 rounded-full bg-[#f5f7f6] hover:bg-[#e8eeeb] border border-[#e4e9e7] flex items-center justify-center text-[#0f6b52] cursor-pointer transition-colors"
            title="Cronologia chat (Ctrl+Shift+H)"
            aria-label="Cronologia chat"
          >
            <History className="w-[17px] h-[17px]" />
          </button>
        </div>
      </header>

      {/* Main Workspace: Automatic 50/50 Split-View (Left PDF Reader/Editor · Right Chat) */}
      <div className="flex-1 min-h-0 flex relative overflow-hidden">
        {/* LEFT HALF: Document PDF Reader / Highlighter / Sticky Notes + Dati & Modifiche */}
        {leftPaneDoc && (
          <section
            aria-label="Editor documento affiancato"
            className="w-full lg:w-1/2 xl:w-auto xl:flex-1 xl:min-w-[280px] h-full min-h-0 flex flex-col border-r border-[#e1e7e4] bg-[#f4f7f5] absolute inset-0 z-20 lg:static lg:z-auto shrink-0 xl:shrink"
          >
            {/* Left Pane Mini-Header: clean doc selector + close (and back-to-PDF when inspecting a diff) */}
            <div className="px-3.5 py-2 bg-[#fafcfb] border-b border-[#e4eae7] flex items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <FileText className="w-4 h-4 text-[#d13b3b] shrink-0" />
                {pdfSourcesInChat.length > 1 && isPdfDocument(leftPaneDoc) ? (
                  <select
                    value={leftPaneDoc.id}
                    onChange={(e) =>
                      openDocumentInSplitView(e.target.value, { tab: 'reader' })
                    }
                    className="h-7 max-w-[260px] rounded-lg border border-[#d6dedb] bg-white px-2 text-[12.5px] font-semibold text-[#141414] focus:outline-none focus:border-[#0f6b52] truncate"
                    aria-label="Cambia documento PDF"
                  >
                    {pdfSourcesInChat.map((p) => (
                      <option key={p.id} value={p.id}>
                        {p.name}
                      </option>
                    ))}
                  </select>
                ) : (
                  <span className="text-[13px] font-semibold text-[#141414] truncate">
                    {leftPaneDoc.name}
                  </span>
                )}
              </div>

              <div className="flex items-center gap-1.5 shrink-0">
                {leftPaneTab === 'details' && isPdfDocument(leftPaneDoc) && (
                  <button
                    type="button"
                    onClick={() => setLeftPaneTab('reader')}
                    className="inline-flex items-center gap-1 h-7 px-2.5 rounded-full bg-white hover:bg-[#edf5f1] border border-[#d6e0dc] text-[#0f6b52] text-[11.5px] font-semibold cursor-pointer transition-colors"
                  >
                    <ArrowLeft className="w-3 h-3" />
                    <span>Torna al PDF</span>
                  </button>
                )}

                <button
                  type="button"
                  onClick={closeSplitView}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[#5c6663] hover:bg-[#e7ecea] cursor-pointer"
                  title="Chiudi editor documento"
                  aria-label="Chiudi editor documento"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            <div className="flex-1 min-h-0 flex flex-col overflow-hidden">
              {leftPaneTab === 'reader' ? (
                <PdfReaderEditor
                  doc={leftPaneDoc}
                  focusPage={leftPaneFocusPage}
                  spotlight={tempSpotlight?.docId === leftPaneDoc.id ? tempSpotlight.target : null}
                  onClearSpotlight={() => setTempSpotlight(null)}
                  className="flex-1"
                />
              ) : (
                <ChatDocumentDiffPanel
                  docId={leftPaneDoc.id}
                  highlightedDiff={leftPaneDiff}
                  onClose={closeSplitView}
                  embedded
                />
              )}
            </div>
          </section>
        )}

        {/* RIGHT HALF (or 100% when closed): Conversation Column + Flex Footer PromptBar (keeps full 50% width when Fonti opens) */}
        <div
          data-chat-column
          className={`${
            leftPaneDoc ? 'flex-1 xl:flex-none xl:w-1/2 xl:shrink-0' : 'flex-1'
          } min-w-0 h-full flex flex-col relative bg-transparent overflow-hidden`}
        >
          <div
            ref={scrollRef}
            onScroll={(e) => {
              const el = e.currentTarget;
              isNearBottomRef.current = el.scrollHeight - el.scrollTop - el.clientHeight < 96;
            }}
            className="flex-1 min-h-0 overflow-y-auto prompt-textarea-scroll px-5 sm:px-6 pb-6 pt-5"
          >
            <div className={`${leftPaneDoc ? 'max-w-[660px]' : 'max-w-[740px]'} mx-auto space-y-6`}>
            {/* Clean empty state for a brand new chat */}
            {messages.length === 0 && !isChatProcessing && (
              <div className="py-16 flex flex-col items-center text-center space-y-5">
                <div className="space-y-1.5 max-w-[480px]">
                  <h2 className="text-[26px] font-semibold text-[#141414]">
                    {activeDoc ? `Chat su ${activeDoc.name}` : 'Nuova chat'}
                  </h2>
                  <p className="text-[15px] text-[#6b7270]">
                    {activeDoc
                      ? 'Scrivi qui sotto una domanda su questo documento oppure scegli uno spunto rapido.'
                      : 'Scrivi un messaggio qui sotto o allega documenti dall’Archivio o dal tuo PC per iniziare.'}
                  </p>
                </div>

                <div className="flex flex-wrap justify-center gap-2">
                  {(activeDoc
                    ? [
                        'Riassumimi i punti principali di questo documento',
                        'Quali sono le scadenze o gli obblighi indicati?',
                        'Ci sono clausole critiche o dati mancanti?',
                      ]
                    : [
                        'Quali scadenze ho nei miei documenti?',
                        'Controlla se ci sono errori nelle bollette',
                        'Crea un promemoria in calendario',
                      ]
                  ).map((promptText) => (
                    <button
                      key={promptText}
                      type="button"
                      onClick={() => handleSend(promptText)}
                      className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#f7f7f7] hover:bg-[#def0e5] text-[13.5px] font-medium text-[#141414] hover:text-[#0f6b52] transition-colors cursor-pointer"
                    >
                      <Sparkles className="w-3.5 h-3.5 text-[#0f6b52]" />
                      {promptText}
                    </button>
                  ))}
                </div>
              </div>
            )}

            {messages.map((msg, msgIdx) => (
              <div key={msg.id} className="space-y-3">
                {msg.role === 'user' ? (
                  <div className="flex flex-col items-end gap-2">
                    {msg.attachments && msg.attachments.length > 0 && (
                      <div className="flex flex-wrap justify-end gap-2 max-w-[580px]">
                        {msg.attachments.map((att, attIdx) => (
                          <button
                            key={att.id ?? `${att.name}-${attIdx}`}
                            type="button"
                            onClick={() => {
                              const found =
                                (att.id && documents.find((d) => d.id === att.id)) ||
                                documents.find((d) => d.name === att.name);
                              const foundSource =
                                (att.id && currentSources.find((s) => s.id === att.id)) ||
                                currentSources.find((s) => s.name === att.name);
                              if (found) {
                                openDocumentModal(found.id);
                              } else if (foundSource) {
                                openDocumentModal(foundSource.docId ?? foundSource.id);
                              } else {
                                showToast(`Anteprima di ${att.name} non disponibile`, 'info');
                              }
                            }}
                            className="bg-[#f7f7f7] hover:bg-[#eeeeee] rounded-[16px] p-1.5 pr-3.5 flex items-center gap-2 max-w-[260px] cursor-pointer text-left border border-[#ececec]"
                            title={`Apri ${att.name}`}
                          >
                            <div className="w-8 h-8 rounded-[10px] bg-[#e7e7e7] flex items-center justify-center shrink-0">
                              <FileText className="w-4 h-4 text-[#d13b3b]" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[13px] font-medium text-black truncate">
                                {att.name}
                              </p>
                              <p className="text-[11px] text-[#717171]">{att.size}</p>
                            </div>
                          </button>
                        ))}
                      </div>
                    )}
                    {msg.attachment && (
                      <button
                        type="button"
                        onClick={() => {
                          const found = documents.find((d) => d.name === msg.attachment?.name);
                          if (found) {
                            openDocumentModal(found.id);
                          } else {
                            showToast(`Anteprima di ${msg.attachment?.name} non disponibile`, 'info');
                          }
                        }}
                        className="bg-[#f7f7f7] hover:bg-[#eeeeee] rounded-[18px] p-1.5 pr-4 flex items-center gap-2.5 max-w-[300px] cursor-pointer text-left"
                        title="Apri allegato"
                      >
                        <div className="w-10 h-10 rounded-[12px] bg-[#e7e7e7] flex items-center justify-center shrink-0">
                          <FileText className="w-5 h-5 text-[#d13b3b]" />
                        </div>
                        <div className="min-w-0">
                          <p className="text-[14px] font-medium text-black truncate">
                            {msg.attachment.name}
                          </p>
                          <p className="text-[12px] text-[#717171]">{msg.attachment.size}</p>
                        </div>
                      </button>
                    )}
                    {editingMessageId === msg.id ? (
                      <div className="w-full max-w-[580px] bg-[#edf5f1] border border-[#cde3d8] rounded-[19px] p-3 space-y-2.5">
                        <textarea
                          value={editingMessageDraft}
                          onChange={(e) => setEditingMessageDraft(e.target.value)}
                          rows={3}
                          autoFocus
                          onKeyDown={(e) => {
                            if (e.key === 'Escape') {
                              setEditingMessageId(null);
                            } else if (e.key === 'Enter' && (e.metaKey || e.ctrlKey)) {
                              e.preventDefault();
                              editAndResendChatMessage(msg.id, editingMessageDraft, {
                                flowId: docId ? undefined : flowId,
                                docId,
                              });
                              setEditingMessageId(null);
                            }
                          }}
                          className="w-full bg-white rounded-[12px] border border-[#cde3d8] px-3 py-2 text-[14.5px] text-[#141414] focus:outline-none focus:border-[#0f6b52] resize-y"
                        />
                        <div className="flex items-center justify-end gap-2">
                          <button
                            type="button"
                            onClick={() => setEditingMessageId(null)}
                            className="inline-flex items-center gap-1 h-8 px-3 rounded-full bg-white hover:bg-[#f5f5f5] border border-[#d6dedb] text-[12.5px] font-medium text-[#4a5451] cursor-pointer"
                          >
                            <X className="w-3.5 h-3.5" />
                            Annulla
                          </button>
                          <button
                            type="button"
                            disabled={!editingMessageDraft.trim()}
                            onClick={() => {
                              editAndResendChatMessage(msg.id, editingMessageDraft, {
                                flowId: docId ? undefined : flowId,
                                docId,
                              });
                              setEditingMessageId(null);
                            }}
                            className="inline-flex items-center gap-1 h-8 px-3.5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] disabled:opacity-50 text-white text-[12.5px] font-semibold cursor-pointer"
                          >
                            <Check className="w-3.5 h-3.5" />
                            Salva e rigenera
                          </button>
                        </div>
                      </div>
                    ) : (
                      <div className="group flex items-end gap-1.5 max-w-[640px]">
                        {!demoMode && (
                          <div className="opacity-0 group-hover:opacity-100 focus-within:opacity-100 transition-opacity flex items-center gap-1 shrink-0 pb-1">
                            <button
                              type="button"
                              onClick={() => {
                                setEditingMessageId(msg.id);
                                setEditingMessageDraft(msg.content);
                              }}
                              className="w-7 h-7 rounded-full bg-[#f5f7f6] hover:bg-[#e5eeea] text-[#5c6663] hover:text-[#0f6b52] flex items-center justify-center cursor-pointer"
                              title="Modifica messaggio e rigenera risposta"
                              aria-label="Modifica messaggio"
                            >
                              <Pencil className="w-3.5 h-3.5" />
                            </button>
                            <button
                              type="button"
                              onClick={() =>
                                deleteChatTurn(msg.id, {
                                  flowId: docId ? undefined : flowId,
                                  docId,
                                })
                              }
                              className="w-7 h-7 rounded-full bg-[#f5f7f6] hover:bg-red-50 text-[#5c6663] hover:text-red-600 flex items-center justify-center cursor-pointer"
                              title="Elimina messaggio"
                              aria-label="Elimina messaggio"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        )}
                        <div className="bg-[#28b28d]/30 rounded-[19px] px-4 py-2.5 max-w-[580px]">
                          <p className="text-[15.5px] leading-[1.45] text-[#141414]/90 whitespace-pre-wrap">
                            {msg.content.split(/(@\[[^\]]+\])/g).map((seg, segIdx) => {
                              const m = seg.match(/^@\[([^\]]+)\]$/);
                              if (!m) return <React.Fragment key={segIdx}>{seg}</React.Fragment>;
                              const label = m[1];
                              const matchedSrc = currentSources.find(
                                (s) => s.name.trim().toLowerCase() === label.trim().toLowerCase()
                              );
                              const isFolderMention = matchedSrc?.kind === 'folder';
                              return (
                                <span
                                  key={segIdx}
                                  data-mention-pill={label}
                                  className="inline-flex items-center gap-1 px-1.5 py-0.5 mx-0.5 rounded-md bg-[#0f6b52]/15 text-[#0b5641] text-[13.5px] font-semibold align-baseline"
                                >
                                  {isFolderMention ? (
                                    <FolderOpen className="w-3.5 h-3.5 shrink-0" />
                                  ) : (
                                    <FileText className="w-3.5 h-3.5 shrink-0" />
                                  )}
                                  <span>@{label}</span>
                                </span>
                              );
                            })}
                          </p>
                        </div>
                      </div>
                    )}
                  </div>
                ) : (
                  <div className="space-y-3">
                    <div className="space-y-1">
                      {renderFormattedText(msg.content)}
                      {msg.isStreaming && (
                        <span
                          className="inline-block w-2 h-4 ml-1 align-middle rounded-full bg-[#28b28d] animate-pulse"
                          aria-hidden="true"
                        />
                      )}
                    </div>

                    {/* Inline Source Addition Confirmation Card (Confirm before adding non-source Archive docs/folders) */}
                    {msg.pendingSourceProposal && !msg.isStreaming && (() => {
                      const prop = msg.pendingSourceProposal;
                      const hasNewerSourceProp = messages
                        .slice(msgIdx + 1)
                        .some((later) => Boolean(later.pendingSourceProposal));
                      const isSuperseded =
                        prop.status === 'superseded' ||
                        (prop.status === 'pending' && hasNewerSourceProp);
                      const proposedFolders = (prop.folderIds ?? []).map((fid, i) => ({
                        id: fid,
                        name: prop.folderNames?.[i] ?? fid,
                        count: getFolderDescendantDocIds(fid, folders, documents).length,
                      }));
                      const proposedDocs = prop.docIds.map((did, i) => {
                        const d = documents.find((x) => x.id === did);
                        return {
                          id: did,
                          name: prop.docNames[i] ?? d?.name ?? did,
                          meta: d ? `${d.format} · ${d.size}` : 'Documento Archivio',
                        };
                      });

                      return (
                        <div
                          data-source-proposal-id={prop.id}
                          data-source-proposal-status={isSuperseded ? 'superseded' : prop.status}
                          className={`rounded-[20px] border p-4 space-y-3 max-w-[540px] transition-colors ${
                            isSuperseded
                              ? 'border-[#e1e4e3] bg-[#f4f5f5] opacity-75'
                              : 'border-[#cde3d8] bg-[#f7faf8]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                  isSuperseded
                                    ? 'bg-[#e3e6e5] text-[#848d8a]'
                                    : 'bg-[#def0e5] text-[#0f6b52]'
                                }`}
                              >
                                <BookOpen className="w-4 h-4" />
                              </span>
                              <div className="min-w-0">
                                <p
                                  className={`text-[11px] font-semibold uppercase tracking-wider ${
                                    isSuperseded ? 'text-[#848d8a]' : 'text-[#0f6b52]'
                                  }`}
                                >
                                  Richiesta aggiunta alle Fonti
                                </p>
                                <p
                                  className={`text-[14px] font-semibold ${
                                    isSuperseded ? 'text-[#6c7572]' : 'text-[#141414]'
                                  }`}
                                >
                                  Vuoi aggiungere queste fonti per consultarle?
                                </p>
                              </div>
                            </div>
                            {prop.status === 'confirmed' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#def0e5] text-[#0f6b52] text-[12px] font-semibold shrink-0">
                                <Check className="w-3.5 h-3.5" />
                                Aggiunte
                              </span>
                            )}
                            {prop.status === 'cancelled' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ecefef] text-[#5e6663] text-[12px] font-semibold shrink-0">
                                Annullata
                              </span>
                            )}
                            {isSuperseded && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#e3e6e5] text-[#5e6663] text-[12px] font-semibold shrink-0">
                                Sostituita
                              </span>
                            )}
                          </div>

                          <div className="space-y-1.5">
                            {proposedFolders.map((f) => (
                              <div
                                key={f.id}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-[12px] bg-white border border-[#e3ece7]"
                              >
                                <FolderOpen className="w-4 h-4 text-[#0f6b52] shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-[13.5px] font-semibold text-[#141414] truncate">
                                    {f.name}
                                  </p>
                                  <p className="text-[11.5px] text-[#5e6663]">
                                    Intera cartella · {f.count}{' '}
                                    {f.count === 1 ? 'documento' : 'documenti'}
                                  </p>
                                </div>
                              </div>
                            ))}
                            {proposedDocs.map((d) => (
                              <div
                                key={d.id}
                                className="flex items-center gap-2.5 px-3 py-2 rounded-[12px] bg-white border border-[#e3ece7]"
                              >
                                <FileText className="w-4 h-4 text-[#d13b3b] shrink-0" />
                                <div className="min-w-0 flex-1">
                                  <p className="text-[13.5px] font-semibold text-[#141414] truncate">
                                    {d.name}
                                  </p>
                                  <p className="text-[11.5px] text-[#5e6663]">{d.meta}</p>
                                </div>
                              </div>
                            ))}
                          </div>

                          {prop.status === 'pending' && !isSuperseded && (
                            <p className="flex items-start gap-1.5 text-[11.5px] text-[#5e6663] leading-snug pt-0.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-[#0f6b52] shrink-0 mt-0.5" />
                              <span>
                                Solo le fonti confermate vengono condivise con l’AI esterna (Gemini) per rispondere in questa chat.
                              </span>
                            </p>
                          )}

                          {prop.status === 'pending' && !isSuperseded && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                onClick={() =>
                                  confirmSourceProposal(msg.id, prop.id, {
                                    flowId: docId ? undefined : flowId,
                                    docId,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Conferma e aggiungi alle Fonti
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  cancelSourceProposal(msg.id, prop.id, {
                                    flowId: docId ? undefined : flowId,
                                    docId,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white hover:bg-[#f1f3f2] border border-[#dce3df] text-[#4a5451] text-[13px] font-semibold cursor-pointer"
                              >
                                Annulla
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Inline Calendar Event Proposal Card (Problema 8: Confirm / Cancel before saving; older proposals greyed-out) */}
                    {msg.pendingCalendarProposal && !msg.isStreaming && (() => {
                      const prop = msg.pendingCalendarProposal;
                      const ev = prop.eventInput;
                      const hasNewerProposal = messages
                        .slice(msgIdx + 1)
                        .some((later) => Boolean(later.pendingCalendarProposal));
                      const isSuperseded =
                        prop.status === 'superseded' ||
                        (prop.status === 'pending' && hasNewerProposal);
                      const isUndone = prop.status === 'undone';
                      const isMuted = isSuperseded || isUndone;
                      const isLatestRequestTurn = !messages
                        .slice(msgIdx + 1)
                        .some((later) => later.role === 'user');
                      const canUndoConfirmed =
                        prop.status === 'confirmed' &&
                        isLatestRequestTurn &&
                        hasChatUndoSnapshot(msg.id);

                      return (
                        <div
                          data-calendar-proposal-id={prop.id}
                          data-proposal-status={isSuperseded ? 'superseded' : prop.status}
                          className={`rounded-[20px] border p-4 space-y-3 max-w-[540px] transition-colors ${
                            isMuted
                              ? 'border-[#e1e4e3] bg-[#f4f5f5] opacity-80'
                              : 'border-[#cde3d8] bg-[#f7faf8]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                  isMuted
                                    ? 'bg-[#e3e6e5] text-[#848d8a]'
                                    : 'bg-[#def0e5] text-[#0f6b52]'
                                }`}
                              >
                                <CalendarIcon className="w-4 h-4" />
                              </span>
                              <div className="min-w-0">
                                <p
                                  className={`text-[11px] font-semibold uppercase tracking-wider ${
                                    isMuted ? 'text-[#848d8a]' : 'text-[#0f6b52]'
                                  }`}
                                >
                                  {isUndone
                                    ? 'Modifica calendario annullata'
                                    : prop.status === 'confirmed'
                                      ? prop.mode === 'update'
                                        ? 'Evento aggiornato'
                                        : 'Evento aggiunto'
                                      : prop.mode === 'update'
                                        ? 'Modifica evento proposta'
                                        : 'Nuovo evento proposto'}
                                </p>
                                <p
                                  className={`text-[15px] font-semibold truncate ${
                                    isMuted ? 'text-[#6c7572]' : 'text-[#141414]'
                                  }`}
                                >
                                  {ev.title}
                                </p>
                              </div>
                            </div>
                            {prop.status === 'confirmed' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#def0e5] text-[#0f6b52] text-[12px] font-semibold shrink-0">
                                <Check className="w-3.5 h-3.5" />
                                Confermato
                              </span>
                            )}
                            {(prop.status === 'cancelled' || isUndone) && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ecefef] text-[#6b7270] text-[12px] font-semibold shrink-0">
                                Annullato
                              </span>
                            )}
                            {isSuperseded && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#e3e6e5] text-[#6b7270] text-[12px] font-semibold shrink-0">
                                Sostituita
                              </span>
                            )}
                          </div>

                          <div
                            className={`text-[13px] space-y-1 pl-1 ${
                              isMuted ? 'text-[#7b8481]' : 'text-[#3a4240]'
                            }`}
                          >
                            <p>
                              <strong>Data:</strong> {formatItalianLongDate(ev.date)}
                            </p>
                            <p>
                              <strong>Orario:</strong>{' '}
                              {ev.isAllDay
                                ? 'Tutto il giorno'
                                : formatTimeRange24(ev.startTime, ev.endTime, false)}
                            </p>
                            {ev.recurrence && ev.recurrence.frequency !== 'none' && (
                              <p className="flex items-center gap-1.5">
                                <Repeat
                                  className={`w-3.5 h-3.5 ${
                                    isMuted ? 'text-[#8c9491]' : 'text-[#0f6b52]'
                                  }`}
                                />
                                <span>{formatRecurrenceLabel(ev.recurrence)}</span>
                              </p>
                            )}
                            {ev.location && (
                              <p>
                                <strong>Luogo:</strong> {ev.location}
                              </p>
                            )}
                            {ev.reminder && ev.reminder !== 'Nessuno' && (
                              <p>
                                <strong>Promemoria:</strong> {ev.reminder}
                              </p>
                            )}
                            {ev.description && (
                              <p className="line-clamp-2">
                                <strong>Note:</strong> {ev.description}
                              </p>
                            )}
                            {ev.attachments && ev.attachments.length > 0 && (
                              <p>
                                <strong>Allegati:</strong> {ev.attachments.length}
                              </p>
                            )}
                          </div>

                          {prop.status === 'confirmed' && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                data-ripple="light"
                                onClick={() =>
                                  openActionLinkInNewTab({
                                    label: 'Mostra nel Calendario',
                                    type: 'calendar',
                                    eventId: prop.createdEventId ?? prop.targetEventId,
                                    date: ev.date,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold cursor-pointer"
                                title="Mostra nel Calendario (apre in una nuova scheda dell’app)"
                              >
                                <span>Mostra nel Calendario</span>
                                <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                              </button>
                              {canUndoConfirmed && (
                                <button
                                  type="button"
                                  data-ripple="emerald"
                                  data-chat-undo-btn="calendar"
                                  onClick={() =>
                                    undoChatAction(msg.id, {
                                      flowId: docId ? undefined : flowId,
                                      docId,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white hover:bg-[#f2f4f3] border border-[#d6dedb] text-[#4a5451] text-[13px] font-semibold cursor-pointer"
                                  title="Annulla l’operazione sul calendario"
                                >
                                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                  <span>Annulla</span>
                                </button>
                              )}
                            </div>
                          )}

                          {prop.status === 'pending' && !isSuperseded && (
                            <p className="flex items-start gap-1.5 text-[11.5px] text-[#5e6663] leading-snug pt-0.5">
                              <ShieldCheck className="w-3.5 h-3.5 text-[#0f6b52] shrink-0 mt-0.5" />
                              <span>
                                Solo le fonti confermate vengono condivise con l’AI esterna (Gemini) per rispondere in questa chat.
                              </span>
                            </p>
                          )}

                          {prop.status === 'pending' && !isSuperseded && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              <button
                                type="button"
                                data-ripple="light"
                                onClick={() =>
                                  confirmCalendarProposal(msg.id, prop.id, {
                                    flowId: docId ? undefined : flowId,
                                    docId,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold cursor-pointer"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Conferma
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  openEventModal(
                                    ev.type ?? (ev.isAllDay ? 'scadenza' : 'appuntamento'),
                                    ev.date,
                                    {
                                      ...ev,
                                      sourceProposal: {
                                        messageId: msg.id,
                                        proposalId: prop.id,
                                        flowId: docId ? undefined : flowId,
                                        docId,
                                      },
                                    },
                                    {
                                      openInNewTab: true,
                                      tabTitle: ev.title ? `Modifica: ${ev.title}` : 'Nuovo evento',
                                    }
                                  )
                                }
                                className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white hover:bg-[#edf5f1] border border-[#cde0d7] text-[#0f6b52] text-[13px] font-semibold cursor-pointer"
                              >
                                <Pencil className="w-3.5 h-3.5" />
                                Modifica dettagli
                              </button>
                              <button
                                type="button"
                                onClick={() =>
                                  cancelCalendarProposal(msg.id, prop.id, {
                                    flowId: docId ? undefined : flowId,
                                    docId,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white hover:bg-[#f2f4f3] border border-[#d6dedb] text-[#4a5451] text-[13px] font-semibold cursor-pointer"
                              >
                                <X className="w-3.5 h-3.5" />
                                Annulla
                              </button>
                            </div>
                          )}

                          {isSuperseded && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
                                disabled
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#dfe3e2] text-[#8c9491] text-[13px] font-semibold cursor-not-allowed select-none"
                              >
                                <Check className="w-3.5 h-3.5" />
                                Conferma
                              </button>
                              <button
                                type="button"
                                disabled
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#eceeed] border border-[#d9dddd] text-[#98a09d] text-[13px] font-semibold cursor-not-allowed select-none"
                              >
                                <X className="w-3.5 h-3.5" />
                                Annulla
                              </button>
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Unified Archive / Calendar Action Summary Card with Last-Turn Undo */}
                    {msg.actionSummary && !msg.isStreaming && (() => {
                      const actSummary = msg.actionSummary;
                      const isUndone = Boolean(actSummary.undone);
                      const isLatestRequestTurn = !messages
                        .slice(msgIdx + 1)
                        .some((later) => later.role === 'user');
                      const canUndo =
                        !isUndone && isLatestRequestTurn && hasChatUndoSnapshot(msg.id);
                      const isCalendar = actSummary.scope === 'calendar';

                      return (
                        <div
                          data-chat-action-summary={actSummary.scope}
                          data-chat-action-undone={isUndone ? 'true' : 'false'}
                          className={`rounded-[20px] border p-4 space-y-3 max-w-[540px] transition-colors ${
                            isUndone
                              ? 'border-[#e1e4e3] bg-[#f4f5f5] opacity-80'
                              : 'border-[#cde3d8] bg-[#f7faf8]'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span
                                className={`w-8 h-8 rounded-xl flex items-center justify-center shrink-0 ${
                                  isUndone
                                    ? 'bg-[#e3e6e5] text-[#848d8a]'
                                    : 'bg-[#def0e5] text-[#0f6b52]'
                                }`}
                              >
                                {isCalendar ? (
                                  <CalendarIcon className="w-4 h-4" />
                                ) : (
                                  <FolderOpen className="w-4 h-4" />
                                )}
                              </span>
                              <div className="min-w-0">
                                <p
                                  className={`text-[11px] font-semibold uppercase tracking-wider ${
                                    isUndone ? 'text-[#848d8a]' : 'text-[#0f6b52]'
                                  }`}
                                >
                                  {isUndone
                                    ? 'Modifiche annullate'
                                    : isCalendar
                                      ? 'Calendario aggiornato'
                                      : 'Archivio aggiornato'}
                                </p>
                                <p
                                  className={`text-[15px] font-semibold truncate ${
                                    isUndone ? 'text-[#6c7572]' : 'text-[#141414]'
                                  }`}
                                >
                                  {actSummary.summary}
                                </p>
                              </div>
                            </div>
                            {isUndone ? (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ecefef] text-[#6b7270] text-[12px] font-semibold shrink-0">
                                Annullato
                              </span>
                            ) : (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#def0e5] text-[#0f6b52] text-[12px] font-semibold shrink-0">
                                <Check className="w-3.5 h-3.5" />
                                Applicato
                              </span>
                            )}
                          </div>

                          {actSummary.detail && (
                            <p
                              className={`text-[13px] pl-1 ${
                                isUndone ? 'text-[#7b8481]' : 'text-[#3a4240]'
                              }`}
                            >
                              {actSummary.detail}
                            </p>
                          )}

                          {!isUndone && (actSummary.actionLink || canUndo) && (
                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {actSummary.actionLink && (
                                <button
                                  type="button"
                                  data-ripple="light"
                                  onClick={() => openActionLinkInNewTab(actSummary.actionLink!)}
                                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold cursor-pointer"
                                  title={`${actSummary.actionLink.label} (apre in una nuova scheda dell’app)`}
                                >
                                  <span>{actSummary.actionLink.label || 'Mostra'}</span>
                                  <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                                </button>
                              )}
                              {canUndo && (
                                <button
                                  type="button"
                                  data-ripple="emerald"
                                  data-chat-undo-btn={actSummary.scope}
                                  onClick={() =>
                                    undoChatAction(msg.id, {
                                      flowId: docId ? undefined : flowId,
                                      docId,
                                    })
                                  }
                                  className="inline-flex items-center gap-1.5 h-9 px-3.5 rounded-full bg-white hover:bg-[#f2f4f3] border border-[#d6dedb] text-[#4a5451] text-[13px] font-semibold cursor-pointer"
                                  title="Annulla le modifiche di questa richiesta"
                                >
                                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                  <span>Annulla</span>
                                </button>
                              )}
                            </div>
                          )}
                        </div>
                      );
                    })()}

                    {/* Inline Document Diff Cards (Professor Feedback P2: Verify in-context without losing chat) */}
                    {msg.documentDiffs && msg.documentDiffs.length > 0 && !msg.isStreaming && (
                      <div className="space-y-2.5 pt-1">
                        {msg.documentDiffs.map((diff, diffIdx) => (
                          <DocumentDiffCard
                            key={`${msg.id}-diff-${diff.docId}-${diffIdx}`}
                            diff={diff}
                            onOpenSidePanel={(d) =>
                              openDocumentInSplitView(d.docId, { tab: 'details', diff: d })
                            }
                            onRevert={(d) =>
                              revertDocumentDiff(msg.id, d.docId, {
                                flowId: docId ? undefined : flowId,
                                docId,
                              })
                            }
                          />
                        ))}
                      </div>
                    )}

                    {/* Clickable Document Citations (ONLY shown when a concrete new value/snippet is matched — avoids button clutter!) */}
                    {msg.citations && msg.citations.length > 0 && !msg.isStreaming && (() => {
                      // Check if the user asked a pure conceptual explanation without asking to locate it
                      const prevUserMsg = [...messages.slice(0, msgIdx)]
                        .reverse()
                        .find((m) => m.role === 'user');
                      const prevUserText = (prevUserMsg?.content ?? '').toLowerCase();
                      const userExplicitlyAskedLocation =
                        /\b(dove|pagina|pag\.|evidenzia|mostra|trova|riportat|indica)\b/i.test(
                          prevUserText
                        );

                      // Collect quotes already surfaced by the immediately preceding assistant message
                      const prevAssistantMsg = [...messages.slice(0, msgIdx)]
                        .reverse()
                        .find((m) => m.role === 'assistant');
                      const prevQuoteKeys = new Set<string>();
                      if (prevAssistantMsg?.citations) {
                        for (const pc of prevAssistantMsg.citations) {
                          const pQuotes =
                            pc.quotes && pc.quotes.length > 0
                              ? pc.quotes
                              : (() => {
                                  const pDoc = resolveDocById(pc.docId);
                                  return extractSpotlightQuotes(
                                    prevAssistantMsg.content,
                                    pDoc?.extractedText || pDoc?.excerptBody || '',
                                    pDoc?.name ?? pc.docName,
                                    undefined,
                                    pc.page
                                  ).quotes;
                                })();
                          if (pQuotes[0]) {
                            prevQuoteKeys.add(`${pc.docId}::${pQuotes[0].toLowerCase()}`);
                          }
                        }
                      }

                      const resolvedCitations = msg.citations
                        .map((cit) => {
                          // Prefer exact AI-emitted semantic spotlight quotes when present!
                          if (cit.quotes && cit.quotes.length > 0) {
                            return {
                              cit,
                              quotes: cit.quotes,
                              page: cit.page,
                            };
                          }
                          const citedDoc = resolveDocById(cit.docId);
                          const extracted = extractSpotlightQuotes(
                            msg.content,
                            citedDoc?.extractedText || citedDoc?.excerptBody || '',
                            citedDoc?.name ?? cit.docName,
                            prevUserMsg?.content,
                            cit.page
                          );
                          return {
                            cit,
                            quotes: extracted.quotes,
                            page: extracted.bestPage ?? cit.page,
                          };
                        })
                        .filter((item) => {
                          if (item.quotes.length === 0) return false;
                          // Suppress redundant identical button on conceptual follow-ups
                          const primaryKey = `${item.cit.docId}::${item.quotes[0].toLowerCase()}`;
                          if (!userExplicitlyAskedLocation && prevQuoteKeys.has(primaryKey)) {
                            return false;
                          }
                          return true;
                        });

                      if (resolvedCitations.length === 0) return null;

                      return (
                        <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                          {resolvedCitations.map(({ cit, quotes, page }, cIdx) => (
                            <button
                              key={`${msg.id}-cit-${cit.docId}-${cIdx}`}
                              type="button"
                              onClick={() =>
                                openDocumentInSplitView(cit.docId, {
                                  page,
                                  tab: 'reader',
                                  spotlightQuotes: quotes,
                                })
                              }
                              className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#f5f3ff] hover:bg-[#ede9fe] border border-[#ddd6fe] text-[12px] font-medium text-[#5b21b6] transition-colors cursor-pointer"
                              title={`Vai a «${quotes[0]}» in ${cit.docName}${page ? ` (Pag. ${page})` : ''}`}
                            >
                              <LocateFixed className="w-3 h-3 shrink-0" />
                              <span className="truncate max-w-[260px]">
                                Vai a «{quotes[0]}»
                                {page ? ` · Pag. ${page}` : ''}
                              </span>
                            </button>
                          ))}
                        </div>
                      );
                    })()}

                    {/* User-friendly Error Retry Button (Problema 6) */}
                    {msg.isError && !msg.isStreaming && (
                      <div className="pt-1">
                        <button
                          type="button"
                          onClick={() =>
                            retryChatMessage(msg.id, {
                              flowId: docId ? undefined : flowId,
                              docId,
                            })
                          }
                          className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold cursor-pointer"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          Riprova
                        </button>
                      </div>
                    )}

                    {/* "Mostra" Buttons + Optional "Recupera documento" Button (valid for current turn + 1 subsequent prompt) */}
                    {((msg.actionLinks && msg.actionLinks.length > 0) ||
                      (msg.deletedDocRecovery && !msg.actionSummary)) &&
                      !msg.isStreaming && (
                        <div className="flex flex-wrap items-center gap-2 pt-1">
                          {msg.actionLinks?.map((link, idx) => (
                            <button
                              key={`${link.type}-${link.eventId ?? link.docId ?? link.folderId ?? idx}`}
                              type="button"
                              onClick={() => openActionLinkInNewTab(link)}
                              className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold shadow-xs transition-colors cursor-pointer"
                              title={`${link.label} (apre in una nuova scheda dell’app)`}
                            >
                              <span>{link.label || 'Mostra'}</span>
                              <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                            </button>
                          ))}

                          {msg.deletedDocRecovery && !msg.actionSummary && (() => {
                            const rec = msg.deletedDocRecovery;
                            const isPlural = rec.documentCount > 1;
                            const isExpired =
                              rec.expired ||
                              currentUserTurnCount >= rec.deletedAtUserTurnIndex + 2;

                            if (rec.recovered) {
                              return (
                                <span
                                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#edf5f1] border border-[#cde3d8] text-[#0f6b52] text-[13px] font-semibold select-none"
                                  title="Documento già ripristinato nell’Archivio"
                                >
                                  <Check className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {isPlural ? 'Documenti recuperati' : 'Documento recuperato'}
                                  </span>
                                </span>
                              );
                            }

                            if (isExpired) {
                              return (
                                <button
                                  type="button"
                                  disabled
                                  className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-[#ecefef] border border-[#dfe4e2] text-[#949c99] text-[13px] font-semibold cursor-not-allowed select-none"
                                  title="Tempo per il recupero scaduto: documento eliminato definitivamente"
                                >
                                  <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                  <span>
                                    {isPlural ? 'Recupera documenti' : 'Recupera documento'}
                                  </span>
                                </button>
                              );
                            }

                            return (
                              <button
                                type="button"
                                onClick={() =>
                                  recoverChatDeletedDocuments(msg.id, {
                                    flowId: docId ? undefined : flowId,
                                    docId,
                                  })
                                }
                                className="inline-flex items-center gap-1.5 h-9 px-4 rounded-full bg-white hover:bg-[#edf5f1] border border-[#cde3d8] text-[#0f6b52] text-[13px] font-semibold shadow-2xs transition-colors cursor-pointer"
                                title="Ripristina il documento eliminato nella cartella originale"
                              >
                                <RotateCcw className="w-3.5 h-3.5 shrink-0" />
                                <span>
                                  {isPlural ? 'Recupera documenti' : 'Recupera documento'}
                                </span>
                              </button>
                            );
                          })()}
                        </div>
                      )}

                    {/* Official Online Sources Card (Google Search Grounding on .gov.it / Normattiva) */}
                    {((msg.webCitations && msg.webCitations.length > 0) ||
                      (msg.searchQueries && msg.searchQueries.length > 0)) && (
                      <div className="rounded-[20px] border border-[#e3e3e3] bg-[#f8faf9] p-4 space-y-2">
                        <p className="text-[11.5px] font-semibold uppercase tracking-wider text-[#0f6b52]">
                          Fonti ufficiali consultate online
                        </p>
                        {msg.searchQueries && msg.searchQueries.length > 0 && (
                          <p className="text-[12px] text-[#616161]">
                            Ricerca: {msg.searchQueries.map((q) => `“${q}”`).join(', ')}
                          </p>
                        )}
                        {msg.webCitations && msg.webCitations.length > 0 && (
                          <div className="flex flex-wrap gap-1.5 pt-0.5">
                            {msg.webCitations.map((c) => (
                              <a
                                key={c.url}
                                href={c.url}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-white border border-[#dcdcdc] hover:border-[#0f6b52] text-[12px] font-medium text-[#0f6b52] transition-colors"
                              >
                                <span className="truncate max-w-[260px]">{c.title}</span>
                                <ExternalLink className="w-3 h-3 shrink-0" />
                              </a>
                            ))}
                          </div>
                        )}
                      </div>
                    )}

                    {/* Discrete "Ascolta" TTS button + AI source badge */}
                    {!msg.isStreaming && (
                      <div className="flex flex-wrap items-center gap-2.5">
                        <button
                          type="button"
                          onClick={() => {
                            if (isTtsSpeaking && ttsSourceId === msg.id) {
                              stopSpeaking();
                            } else {
                              speakText(msg.content, msg.id);
                            }
                          }}
                          className={`inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full text-[12px] font-semibold transition-colors cursor-pointer ${
                            isTtsSpeaking && ttsSourceId === msg.id
                              ? 'bg-[#0f6b52] text-white'
                              : 'bg-[#f5f5f5] hover:bg-[#def0e5] text-[#616161] hover:text-[#0f6b52]'
                          }`}
                          title={
                            isTtsSpeaking && ttsSourceId === msg.id
                              ? 'Ferma lettura vocale'
                              : 'Ascolta questa risposta'
                          }
                        >
                          {isTtsSpeaking && ttsSourceId === msg.id ? (
                            <>
                              <VolumeX className="w-3.5 h-3.5" />
                              Ferma lettura
                            </>
                          ) : (
                            <>
                              <Volume2 className="w-3.5 h-3.5" />
                              Ascolta
                            </>
                          )}
                        </button>

                        {msg.modality === 'voice' && (
                          <span className="inline-flex items-center gap-1 text-[11.5px] font-medium text-[#0f6b52] bg-[#def0e5]/70 px-2 py-0.5 rounded-full">
                            <Mic className="w-3 h-3" />
                            Voce
                          </span>
                        )}

                        {msg.sourceBadge && (
                          <span className="inline-flex items-center gap-1 text-[11.5px] text-[#888]">
                            <Sparkles className="w-3 h-3 text-[#28b28d]" />
                            {msg.sourceBadge}
                          </span>
                        )}
                      </div>
                    )}

                    {/* Highlighted document excerpt card (matching Trovare un'informazione Figma) */}
                    {msg.highlightDocId && msg.highlightExcerpt && (
                      <div className="relative rounded-[28px] border-3 border-[#e3e3e3] bg-[#fafafa] p-7 shadow-[0_0_24px_rgba(0,0,0,0.04)] overflow-hidden">
                        <div className="space-y-3 pb-10">
                          <p className="text-[12px] font-semibold uppercase tracking-wider text-[#616161]">
                            Estratto dal documento
                          </p>
                          <h4 className="text-[18px] font-semibold text-[#141414]">
                            {msg.highlightTitle}
                          </h4>
                          <p className="text-[15px] leading-[1.7] text-[#333] bg-[#fff5b8]/75 px-3 py-2 rounded-[10px]">
                            {msg.highlightExcerpt}
                          </p>
                        </div>
                        <button
                          type="button"
                          onClick={() => openDocumentInSplitView(msg.highlightDocId!)}
                          className="absolute bottom-4 left-4 h-9 px-6 rounded-[16px] bg-[#f7f7f7]/95 hover:bg-[#eaeaea] border border-[#e0e0e0] text-[13px] font-medium text-black shadow-xs transition-colors cursor-pointer"
                        >
                          Apri nell’editor
                        </button>
                      </div>
                    )}
                  </div>
                )}
              </div>
            ))}

            {isChatProcessing && (
              <div className="flex items-center gap-2.5 text-[#616161] text-[14px] py-2">
                <Loader2 className="w-4 h-4 animate-spin text-[#28b28d]" />
                Elaborazione della risposta in corso...
              </div>
            )}
          </div>
          </div>

          {/* Flex-flow Bottom PromptBar (never covers messages when expanded!) */}
          <div className="shrink-0 px-4 sm:px-6 pt-2 pb-3 bg-transparent z-10">
            <div className={`${leftPaneDoc ? 'max-w-[660px]' : 'max-w-[740px]'} mx-auto`}>
              <PromptBar
                maxLines={5}
                onSubmitPrompt={handleSend}
                onActivateLiveVoice={handleActivateLiveVoice}
                mentionableSources={currentSources}
              />
              <p className="mt-2 text-center text-[11.5px] text-[#737c79] select-none">
                House è un’AI e può commettere errori: verifica sempre i dati e le scadenze importanti.
              </p>
            </div>
          </div>
        </div>

        {/* Docked Lateral Fonti Side Panel (overlay below xl to prevent squeezing Split-View) */}
        {isSourcesDrawerOpen && (() => {
          const allSourcesActive =
            totalSourcesCount > 0 && activeSourcesCount === totalSourcesCount;

          const handleToggleAllSources = () => {
            const nextActive = !allSourcesActive;
            if (demoMode) {
              setDemoSources((prev) => prev.map((s) => ({ ...s, isActive: nextActive })));
            } else {
              setAllChatSourcesActive(flowId, nextActive, docId);
            }
          };

          return (
            <aside
              aria-label="Fonti della chat"
              className="w-full max-w-[340px] xl:max-w-none xl:w-[310px] h-full min-h-0 bg-white border-l border-[#e2e8e5] shadow-xl xl:shadow-none flex flex-col shrink-0 absolute right-0 top-0 bottom-0 z-30 xl:static xl:z-auto animate-drawer-in"
            >
              <input
                ref={sourcePcInputRef}
                type="file"
                multiple
                accept=".pdf,.png,.jpg,.jpeg,.webp,.txt"
                onChange={(e) => void handleUploadSourcesFromPc(e)}
                className="hidden"
              />

              <div className="px-4 py-3 border-b border-[#edf1ef] flex items-center justify-between gap-2 shrink-0 bg-[#fafcfb]">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-[#0f6b52] shrink-0" />
                  <h2 className="text-[14px] font-semibold text-[#141414] truncate">
                    Fonti della chat ({activeSourcesCount}/{totalSourcesCount})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSourcesDrawerOpen(false)}
                  className="w-7 h-7 rounded-full flex items-center justify-center text-[#5c6663] hover:bg-[#eaf0ed] cursor-pointer shrink-0"
                  title="Chiudi pannello Fonti"
                  aria-label="Chiudi pannello Fonti"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

              <div className="px-3.5 py-2 border-b border-[#edf1ef] bg-[#f7faf8] flex items-start gap-1.5 text-[11px] text-[#5e6663] leading-snug shrink-0">
                <ShieldCheck className="w-3.5 h-3.5 text-[#0f6b52] shrink-0 mt-0.5" />
                <span>
                  House consulta solo le fonti attive (elaborate tramite AI esterna); gli altri file restano privati nel tuo archivio locale.
                </span>
              </div>

              <div className="px-3.5 py-2.5 border-b border-[#edf1ef] bg-white space-y-2 shrink-0">
                {currentSources.length > 0 && (
                  <div className="flex items-center justify-between gap-2">
                    <button
                      type="button"
                      role="checkbox"
                      aria-checked={
                        allSourcesActive
                          ? true
                          : activeSourcesCount > 0
                            ? 'mixed'
                            : false
                      }
                      onClick={handleToggleAllSources}
                      className="inline-flex items-center gap-2 h-8 px-2.5 -ml-1 rounded-full hover:bg-[#edf5f1] text-[12.5px] font-semibold text-[#141414] transition-colors cursor-pointer"
                    >
                      {allSourcesActive ? (
                        <CheckCircle2 className="w-4 h-4 text-[#28b28d] shrink-0" />
                      ) : (
                        <Circle className="w-4 h-4 text-[#8c9491] shrink-0" />
                      )}
                      <span>
                        {allSourcesActive ? 'Deseleziona tutte' : 'Seleziona tutte'}
                      </span>
                    </button>
                    <span className="text-[11.5px] text-[#6b7270] font-medium shrink-0">
                      {activeSourcesCount === 0
                        ? 'Nessuna attiva'
                        : `${activeSourcesCount} ${activeSourcesCount === 1 ? 'attiva' : 'attive'}`}
                    </span>
                  </div>
                )}

                <button
                  type="button"
                  onClick={() => setIsSourceAddOpen((v) => !v)}
                  className="w-full inline-flex items-center justify-center gap-1.5 h-9 px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold shadow-2xs transition-colors cursor-pointer"
                  title="Aggiungi fonti dall’Archivio o dal PC"
                  aria-label="Aggiungi fonte"
                  aria-expanded={isSourceAddOpen}
                >
                  <Plus className="w-4 h-4 shrink-0" />
                  <span>Aggiungi fonte</span>
                </button>
              </div>

              {/* Inline Add Sources Drawer (Da PC / Da Archivio) */}
              {isSourceAddOpen && (
                <div className="px-3.5 py-3 border-b border-[#dce7e2] bg-[#f6faf8] space-y-2.5 shrink-0">
                  <div className="grid grid-cols-2 gap-1.5">
                    <button
                      type="button"
                      disabled={isUploadingSourceFromPc}
                      onClick={() => sourcePcInputRef.current?.click()}
                      className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] disabled:opacity-60 text-white text-[12px] font-semibold cursor-pointer transition-colors"
                    >
                      {isUploadingSourceFromPc ? (
                        <Loader2 className="w-3.5 h-3.5 animate-spin shrink-0" />
                      ) : (
                        <Upload className="w-3.5 h-3.5 shrink-0" />
                      )}
                      <span>{isUploadingSourceFromPc ? 'Analisi…' : 'Dal PC'}</span>
                    </button>

                    <button
                      type="button"
                      onClick={() => {
                        setIsSourceAddOpen(false);
                        setSourceArchiveSearch('');
                      }}
                      className="inline-flex items-center justify-center gap-1.5 h-8 px-2.5 rounded-full bg-white hover:bg-[#eef2f0] border border-[#d6e0dc] text-[#3a4240] text-[12px] font-semibold cursor-pointer transition-colors"
                    >
                      <X className="w-3.5 h-3.5 shrink-0" />
                      <span>Chiudi</span>
                    </button>
                  </div>

                  <div className="space-y-1.5">
                    <div className="flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wider text-[#52605b]">
                      <FolderOpen className="w-3.5 h-3.5 text-[#0f6b52]" />
                      <span>Aggiungi dall’Archivio</span>
                    </div>
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-[#7c8582] absolute left-2.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="text"
                        value={sourceArchiveSearch}
                        onChange={(e) => setSourceArchiveSearch(e.target.value)}
                        placeholder="Cerca cartella o documento…"
                        aria-label="Cerca cartella o documento in Archivio"
                        className="w-full h-8 pl-8 pr-2.5 rounded-full bg-white border border-[#d6e0dc] text-[12.5px] text-[#141414] placeholder:text-[#8a9390] focus:outline-none focus:border-[#0f6b52]"
                      />
                    </div>
                    <div className="max-h-[240px] overflow-y-auto prompt-textarea-scroll space-y-1.5 pr-0.5">
                      {filteredArchiveFoldersForSources.length === 0 &&
                      filteredArchiveDocsForSources.length === 0 ? (
                        <p className="text-[12px] text-[#6b7270] text-center py-3">
                          Nessuna cartella o documento trovato.
                        </p>
                      ) : (
                        <>
                          {filteredArchiveFoldersForSources.length > 0 && (() => {
                            const showFolders =
                              isSourceFoldersExpanded || Boolean(sourceArchiveSearch.trim());
                            return (
                              <div className="rounded-[12px] border border-[#dfe8e4] bg-white overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => setIsSourceFoldersExpanded((v) => !v)}
                                  aria-expanded={showFolders}
                                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#f4f8f6] text-left transition-colors cursor-pointer"
                                >
                                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#1c2421]">
                                    <ChevronRight
                                      className={`w-3.5 h-3.5 text-[#0f6b52] transition-transform duration-150 ${
                                        showFolders ? 'rotate-90' : ''
                                      }`}
                                    />
                                    <FolderOpen className="w-3.5 h-3.5 text-[#0f6b52]" />
                                    <span>Cartelle</span>
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#edf5f1] text-[#0f6b52] text-[11px] font-bold">
                                    {filteredArchiveFoldersForSources.length}
                                  </span>
                                </button>
                                {showFolders && (
                                  <div className="p-1.5 pt-0.5 space-y-1 border-t border-[#eef3f1]">
                                    {filteredArchiveFoldersForSources.map((archFolder) => {
                                      const alreadyIn = currentSources.some(
                                        (s) => s.kind === 'folder' && s.folderId === archFolder.id
                                      );
                                      const fDocCount = getFolderDescendantDocIds(
                                        archFolder.id,
                                        folders,
                                        documents
                                      ).length;
                                      return (
                                        <button
                                          key={archFolder.id}
                                          type="button"
                                          disabled={alreadyIn}
                                          onClick={() => handleAddArchiveFolderToSources(archFolder)}
                                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] border text-left transition-colors ${
                                            alreadyIn
                                              ? 'bg-[#edf5f1]/70 border-[#d6e6de] text-[#6b7270] cursor-default'
                                              : 'bg-white hover:bg-[#edf5f1] border-[#e2e8e5] hover:border-[#cde2d8] text-[#141414] cursor-pointer'
                                          }`}
                                        >
                                          <div className="flex items-center gap-2 min-w-0 flex-1">
                                            <FolderOpen
                                              className="w-3.5 h-3.5 shrink-0"
                                              style={{ color: archFolder.color || '#0f6b52' }}
                                            />
                                            <div className="min-w-0">
                                              <span className="block text-[12.5px] font-medium truncate">
                                                {archFolder.name}
                                              </span>
                                              <span className="block text-[10.5px] text-[#5e6663]">
                                                {fDocCount}{' '}
                                                {fDocCount === 1 ? 'documento' : 'documenti'}
                                              </span>
                                            </div>
                                          </div>
                                          {alreadyIn ? (
                                            <Check className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />
                                          ) : (
                                            <Plus className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })()}

                          {filteredArchiveDocsForSources.length > 0 && (() => {
                            const showDocs =
                              isSourceDocsExpanded || Boolean(sourceArchiveSearch.trim());
                            return (
                              <div className="rounded-[12px] border border-[#dfe8e4] bg-white overflow-hidden">
                                <button
                                  type="button"
                                  onClick={() => setIsSourceDocsExpanded((v) => !v)}
                                  aria-expanded={showDocs}
                                  className="w-full flex items-center justify-between gap-2 px-2.5 py-2 hover:bg-[#f4f8f6] text-left transition-colors cursor-pointer"
                                >
                                  <span className="inline-flex items-center gap-1.5 text-[12px] font-semibold text-[#1c2421]">
                                    <ChevronRight
                                      className={`w-3.5 h-3.5 text-[#0f6b52] transition-transform duration-150 ${
                                        showDocs ? 'rotate-90' : ''
                                      }`}
                                    />
                                    <FileText className="w-3.5 h-3.5 text-[#0f6b52]" />
                                    <span>Documenti</span>
                                  </span>
                                  <span className="px-1.5 py-0.5 rounded-full bg-[#edf5f1] text-[#0f6b52] text-[11px] font-bold">
                                    {filteredArchiveDocsForSources.length}
                                  </span>
                                </button>
                                {showDocs && (
                                  <div className="p-1.5 pt-0.5 space-y-1 border-t border-[#eef3f1]">
                                    {filteredArchiveDocsForSources.map((archDoc) => {
                                      const alreadyIn = currentSources.some(
                                        (s) =>
                                          s.kind !== 'folder' &&
                                          (s.docId === archDoc.id || s.id === archDoc.id)
                                      );
                                      return (
                                        <button
                                          key={archDoc.id}
                                          type="button"
                                          disabled={alreadyIn}
                                          onClick={() => handleAddArchiveDocToSources(archDoc)}
                                          className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-[10px] border text-left transition-colors ${
                                            alreadyIn
                                              ? 'bg-[#edf5f1]/70 border-[#d6e6de] text-[#6b7270] cursor-default'
                                              : 'bg-white hover:bg-[#edf5f1] border-[#e2e8e5] hover:border-[#cde2d8] text-[#141414] cursor-pointer'
                                          }`}
                                        >
                                          <div className="flex items-center gap-2 min-w-0 flex-1">
                                            <FileText className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />
                                            <span className="text-[12.5px] font-medium truncate">
                                              {archDoc.name}
                                            </span>
                                          </div>
                                          {alreadyIn ? (
                                            <Check className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />
                                          ) : (
                                            <Plus className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />
                                          )}
                                        </button>
                                      );
                                    })}
                                  </div>
                                )}
                              </div>
                            );
                          })()}
                        </>
                      )}
                    </div>
                  </div>
                </div>
              )}

              <div className="flex-1 min-h-0 overflow-y-auto prompt-textarea-scroll p-3.5 space-y-2">
                {currentSources.length === 0 ? (
                  <div className="py-12 px-4 text-center space-y-2">
                    <div className="w-10 h-10 mx-auto rounded-2xl bg-[#f3f6f5] border border-[#e3e9e6] flex items-center justify-center text-[#7c8582]">
                      <FileText className="w-5 h-5" />
                    </div>
                    <p className="text-[13.5px] font-semibold text-[#141414]">
                      Nessuna fonte allegata
                    </p>
                    <p className="text-[12.5px] text-[#6b7270] leading-relaxed">
                      Usa il pulsante «Aggiungi fonte» qui sopra per allegare un documento dall’Archivio o dal tuo PC.
                    </p>
                  </div>
                ) : (
                  (() => {
                    const folderSources = currentSources.filter(
                      (s) => s.kind === 'folder' && Boolean(s.folderId)
                    );
                    const folderChildMap = new Map<string, ChatSourceItem[]>();
                    const nestedDocIdSet = new Set<string>();

                    for (const fSrc of folderSources) {
                      const descIds = getFolderDescendantDocIds(fSrc.folderId!, folders, documents);
                      const descSet = new Set(descIds);
                      const childItems: ChatSourceItem[] = [];
                      for (const docIdKey of descIds) {
                        nestedDocIdSet.add(docIdKey);
                        const existingChild = currentSources.find(
                          (s) => s.kind !== 'folder' && (s.docId ?? s.id) === docIdKey
                        );
                        if (existingChild) {
                          childItems.push(existingChild);
                        }
                      }
                      for (const s of currentSources) {
                        if (
                          s.kind !== 'folder' &&
                          descSet.has(s.docId ?? s.id) &&
                          !childItems.some((c) => c.id === s.id)
                        ) {
                          childItems.push(s);
                        }
                      }
                      folderChildMap.set(fSrc.id, childItems);
                    }

                    const standaloneDocSources = currentSources.filter(
                      (s) => s.kind !== 'folder' && !nestedDocIdSet.has(s.docId ?? s.id)
                    );

                    const renderDocSourceRow = (source: ChatSourceItem, nested = false) => {
                      const targetDocId = source.docId ?? source.id;
                      const isInArchive =
                        source.isInArchive || documents.some((d) => d.id === targetDocId);
                      const justArchived = recentlyArchivedIds.includes(targetDocId);
                      const matchedSourceDoc =
                        documents.find((d) => d.id === targetDocId) ?? source.transientDoc;
                      const isUnreadable =
                        matchedSourceDoc?.readStatus === 'unreadable' ||
                        matchedSourceDoc?.readStatus === 'too_large';

                      return (
                        <div
                          key={source.id}
                          data-source-kind="document"
                          data-source-nested={nested ? 'true' : 'false'}
                          data-source-active={source.isActive ? 'true' : 'false'}
                          className={`rounded-[12px] ${
                            nested ? 'px-2.5 py-2' : 'px-3 py-2.5'
                          } border flex items-center justify-between gap-2 transition-all ${
                            source.isActive
                              ? 'bg-[#f6faf8] border-[#dce7e2] hover:bg-[#edf5f1]'
                              : 'bg-[#f4f5f5] border-[#e7e9e8] opacity-65'
                          }`}
                        >
                          <button
                            type="button"
                            onClick={() => {
                              openDocumentInSplitView(targetDocId);
                              if (window.innerWidth < 1024) {
                                setIsSourcesDrawerOpen(false);
                              }
                            }}
                            className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                            title={`Apri ${source.name} nell’editor a sinistra`}
                          >
                            <FileText
                              className={`w-3.5 h-3.5 shrink-0 ${
                                isUnreadable ? 'text-red-600' : 'text-[#d13b3b]'
                              }`}
                            />
                            <div className="min-w-0">
                              <span
                                className={`block ${
                                  nested ? 'text-[12.5px]' : 'text-[13px]'
                                } font-medium text-[#141414] truncate`}
                              >
                                {source.name}
                              </span>
                              {isUnreadable ? (
                                <span className="block text-[10.5px] text-red-700 font-semibold">
                                  {matchedSourceDoc?.readStatus === 'too_large'
                                    ? 'Troppo grande'
                                    : 'Illeggibile'}
                                </span>
                              ) : !source.isActive ? (
                                <span className="block text-[10.5px] text-[#6b7270] font-semibold">
                                  Escluso dalla chat
                                </span>
                              ) : !isInArchive ? (
                                <span className="block text-[10.5px] text-[#6b7270]">
                                  Allegato da PC · {source.size}
                                </span>
                              ) : (
                                <span className="block text-[10.5px] text-[#6b7270]">
                                  {source.format} · {source.size}
                                </span>
                              )}
                            </div>
                          </button>

                          <div className="flex items-center gap-1 shrink-0">
                            {!isInArchive ? (
                              <button
                                type="button"
                                onClick={() => setSourcePendingArchive(source)}
                                className="inline-flex items-center gap-1 h-7 px-2 rounded-full bg-white hover:bg-[#0f6b52] text-[#0f6b52] hover:text-white border border-[#cde0d7] text-[11px] font-semibold transition-colors cursor-pointer"
                                title="Salva in Archivio"
                                aria-label={`Salva ${source.name} in Archivio`}
                              >
                                <FolderPlus className="w-3 h-3" />
                                <span>Archivia</span>
                              </button>
                            ) : justArchived ? (
                              <span
                                className="w-7 h-7 rounded-full bg-[#def0e5] text-[#0f6b52] flex items-center justify-center"
                                title="Salvato in Archivio"
                              >
                                <Check className="w-3.5 h-3.5" />
                              </span>
                            ) : null}

                            <button
                              type="button"
                              data-toggle-doc-source={targetDocId}
                              onClick={() => {
                                if (demoMode) {
                                  setDemoSources((prev) =>
                                    prev.map((s) =>
                                      s.id === source.id ? { ...s, isActive: !s.isActive } : s
                                    )
                                  );
                                } else {
                                  toggleChatSource(flowId, source.id, docId);
                                }
                              }}
                              className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
                              title={
                                source.isActive
                                  ? 'Escludi fonte dalla chat'
                                  : 'Includi fonte nella chat'
                              }
                              aria-label={
                                source.isActive
                                  ? `Escludi ${source.name} dalla chat`
                                  : `Includi ${source.name} nella chat`
                              }
                            >
                              {source.isActive ? (
                                <CheckCircle2 className="w-4 h-4 text-[#0f6b52]" />
                              ) : (
                                <Circle className="w-4 h-4 text-[#7d8683]" />
                              )}
                            </button>

                            <button
                              type="button"
                              onClick={() => {
                                if (demoMode) {
                                  setDemoSources((prev) => prev.filter((s) => s.id !== source.id));
                                } else {
                                  removeChatSource(flowId, source.id, docId);
                                }
                              }}
                              className="w-7 h-7 rounded-full flex items-center justify-center text-[#5e6663] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                              title="Rimuovi fonte dalla chat"
                              aria-label={`Rimuovi ${source.name} dalla chat`}
                            >
                              <X className="w-3.5 h-3.5" />
                            </button>
                          </div>
                        </div>
                      );
                    };

                    return (
                      <>
                        {folderSources.map((source) => {
                          const childItems = folderChildMap.get(source.id) ?? [];
                          const totalChildren = childItems.length;
                          const activeChildren = childItems.filter((c) => c.isActive).length;
                          const allChildrenActive =
                            totalChildren > 0 ? activeChildren === totalChildren : source.isActive;
                          const someChildrenActive =
                            totalChildren > 0 &&
                            activeChildren > 0 &&
                            activeChildren < totalChildren;
                          const isExpanded = expandedSourceFolderIds.includes(source.id);

                          const toggleExpand = () => {
                            setExpandedSourceFolderIds((prev) =>
                              prev.includes(source.id)
                                ? prev.filter((id) => id !== source.id)
                                : [...prev, source.id]
                            );
                          };

                          return (
                            <div
                              key={source.id}
                              data-source-kind="folder"
                              data-folder-source-id={source.folderId}
                              className="space-y-1.5"
                            >
                              <div
                                className={`rounded-[13px] px-2.5 py-2.5 border flex items-center justify-between gap-1.5 transition-all ${
                                  allChildrenActive || someChildrenActive
                                    ? 'bg-[#f6faf8] border-[#dce7e2] hover:bg-[#edf5f1]'
                                    : 'bg-[#f4f5f5] border-[#e7e9e8] opacity-65'
                                }`}
                              >
                                <button
                                  type="button"
                                  data-expand-folder-source={source.folderId}
                                  onClick={toggleExpand}
                                  className="w-6 h-6 rounded-full hover:bg-[#e1ece7] flex items-center justify-center text-[#4c5954] shrink-0 cursor-pointer transition-colors"
                                  title={
                                    isExpanded
                                      ? `Comprimi cartella ${source.name}`
                                      : `Espandi documenti in ${source.name}`
                                  }
                                  aria-label={
                                    isExpanded
                                      ? `Comprimi cartella ${source.name}`
                                      : `Espandi documenti in ${source.name}`
                                  }
                                  aria-expanded={isExpanded}
                                >
                                  <ChevronRight
                                    className={`w-3.5 h-3.5 transition-transform duration-150 ${
                                      isExpanded ? 'rotate-90 text-[#0f6b52]' : ''
                                    }`}
                                  />
                                </button>

                                <button
                                  type="button"
                                  onClick={toggleExpand}
                                  className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                                  title={
                                    isExpanded
                                      ? `Comprimi ${source.name}`
                                      : `Mostra i ${totalChildren} documenti in ${source.name}`
                                  }
                                >
                                  <FolderOpen
                                    className="w-4 h-4 shrink-0"
                                    style={{ color: source.folderColor || '#0f6b52' }}
                                  />
                                  <div className="min-w-0">
                                    <span className="block text-[13px] font-semibold text-[#141414] truncate">
                                      {source.name}
                                    </span>
                                    <span className="block text-[11px] text-[#5e6663]">
                                      {totalChildren === 0
                                        ? 'Cartella vuota'
                                        : activeChildren === 0
                                          ? 'Esclusa dalla chat'
                                          : someChildrenActive
                                            ? `${activeChildren}/${totalChildren} documenti attivi`
                                            : `${totalChildren} ${
                                                totalChildren === 1 ? 'documento' : 'documenti'
                                              }`}
                                    </span>
                                  </div>
                                </button>

                                <div className="flex items-center gap-1 shrink-0">
                                  <button
                                    type="button"
                                    data-toggle-folder-source={source.folderId}
                                    onClick={() => {
                                      if (!demoMode) {
                                        toggleChatSource(flowId, source.id, docId);
                                      }
                                    }}
                                    className="w-7 h-7 rounded-full flex items-center justify-center cursor-pointer"
                                    title={
                                      allChildrenActive
                                        ? `Deseleziona cartella ${source.name} e tutti i suoi documenti`
                                        : `Seleziona cartella ${source.name} e tutti i suoi documenti`
                                    }
                                    aria-label={
                                      allChildrenActive
                                        ? `Deseleziona cartella ${source.name}`
                                        : `Seleziona cartella ${source.name}`
                                    }
                                  >
                                    {allChildrenActive ? (
                                      <CheckCircle2 className="w-4 h-4 text-[#0f6b52]" />
                                    ) : someChildrenActive ? (
                                      <MinusCircle className="w-4 h-4 text-[#0f6b52]" />
                                    ) : (
                                      <Circle className="w-4 h-4 text-[#7d8683]" />
                                    )}
                                  </button>

                                  <button
                                    type="button"
                                    onClick={() => {
                                      if (!demoMode) {
                                        removeChatSource(flowId, source.id, docId);
                                      }
                                    }}
                                    className="w-7 h-7 rounded-full flex items-center justify-center text-[#5e6663] hover:text-red-700 hover:bg-red-50 transition-colors cursor-pointer"
                                    title={`Rimuovi cartella ${source.name} e i suoi documenti dalle Fonti`}
                                    aria-label={`Rimuovi ${source.name} dalla chat`}
                                  >
                                    <X className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {isExpanded && childItems.length > 0 && (
                                <div
                                  data-folder-children={source.folderId}
                                  className="ml-3.5 pl-2.5 border-l-2 border-[#d4e5dd] space-y-1.5"
                                >
                                  {childItems.map((child) => renderDocSourceRow(child, true))}
                                </div>
                              )}
                            </div>
                          );
                        })}

                        {standaloneDocSources.map((source) => renderDocSourceRow(source, false))}
                      </>
                    );
                  })()
                )}
              </div>
            </aside>
          );
        })()}
      </div>

      {/* Save PC Source to Archive Modal (reuses exact same destination folder modal as Home upload) */}
      {sourcePendingArchive && (
        <HomeUploadModal
          sourceItem={sourcePendingArchive}
          onConfirmSourceSave={handleConfirmSaveSourceToArchive}
          onCancel={() => setSourcePendingArchive(null)}
          onCompleted={() => setSourcePendingArchive(null)}
        />
      )}
    </div>
  );
};
