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
  AlertTriangle,
  AlertCircle,
  Pencil,
  Trash2,
  Calendar as CalendarIcon,
  Repeat,
  X,
  BookOpen,
  PanelLeftOpen,
  PanelLeftClose,
  FilePenLine,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { PromptBar } from '../components/PromptBar';
import { HomeUploadModal } from '../components/HomeUploadModal';
import { ChatDocumentDiffPanel, DocumentDiffCard } from '../components/ChatDocumentDiffPanel';
import { PdfReaderEditor, isPdfDocument } from '../components/PdfReaderEditor';
import { DEMO_CHAT_MESSAGES, DEMO_CHAT_SOURCES } from '../data/mockData';
import {
  formatItalianLongDate,
  formatRecurrenceLabel,
  formatTimeRange24,
} from '../agent/calendarUtils';
import type { ChatFlowId, ChatSourceItem, DocumentEditDiff, DocumentItem } from '../types/app';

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
    revertDocumentDiff,
    toggleChatSource,
    saveChatSourceToArchive,
    recoverChatDeletedDocuments,
    openDocumentModal,
    openActionLinkInNewTab,
    navigateTo,
    goBack,
    showToast,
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
  const [editingMessageId, setEditingMessageId] = useState<string | null>(null);
  const [editingMessageDraft, setEditingMessageDraft] = useState<string>('');
  const [leftPaneDocId, setLeftPaneDocId] = useState<string | null>(null);
  const [leftPaneTab, setLeftPaneTab] = useState<'reader' | 'details'>('reader');
  const [leftPaneFocusPage, setLeftPaneFocusPage] = useState<number | undefined>(undefined);
  const [leftPaneDiff, setLeftPaneDiff] = useState<DocumentEditDiff | null>(null);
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

  // All PDF documents linked to this conversation for quick left-pane switching
  const pdfSourcesInChat = useMemo(() => {
    const items: DocumentItem[] = [];
    const seen = new Set<string>();
    for (const s of currentSources) {
      const id = s.docId ?? s.id;
      const d = documents.find((x) => x.id === id) ?? s.transientDoc ?? null;
      if (d && isPdfDocument(d) && !seen.has(d.id)) {
        seen.add(d.id);
        items.push(d);
      }
    }
    return items;
  }, [currentSources, documents]);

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

  // Auto-open the 50/50 left PDF reader when discussing a document (respecting manual close)
  useEffect(() => {
    if (!latestDiscussedDocId) {
      setLeftPaneDocId(null);
      return;
    }
    if (leftPaneDocId) return;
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
    options?: { page?: number; tab?: 'reader' | 'details'; diff?: DocumentEditDiff | null }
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
  };

  const closeSplitView = () => {
    dismissedAtMsgCountRef.current = messages.length;
    setLeftPaneDocId(null);
    setLeftPaneDiff(null);
  };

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

  const activeSourcesCount = currentSources.filter((s) => s.isActive).length;

  const handleSend = (text: string, attachedDocs: DocumentItem[] = []) => {
    if (demoMode) {
      navigateTo('/chat/trovare-informazione', 'Trovare un’informazione', 'chat');
      sendChatMessage(
        'trovare-informazione',
        text,
        undefined,
        attachedDocs.length > 0 ? { attachedDocs } : undefined
      );
      return;
    }
    if (docId) {
      sendDocumentChatMessage(docId, text, attachedDocs);
    } else {
      sendChatMessage(
        flowId,
        text,
        undefined,
        attachedDocs.length > 0 ? { attachedDocs } : undefined
      );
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

  const handleConfirmSaveSourceToArchive = (targetFolderId: string | null) => {
    if (!sourcePendingArchive) return;
    const saved = saveChatSourceToArchive(sourcePendingArchive, targetFolderId, {
      flowId: docId ? undefined : flowId,
      docId,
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
    if (scrollRef.current) {
      scrollRef.current.scrollTop = demoMode ? 0 : scrollRef.current.scrollHeight;
    }
  }, [demoMode, messages, isChatProcessing]);

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col relative overflow-hidden bg-white">
      {/* Refreshed Top Bar inside Chat Canvas */}
      <header className="px-4 sm:px-5 py-2.5 border-b border-[#edf1ef] bg-white flex items-center justify-between gap-3 shrink-0 z-30">
        {/* Left: Back + Inline Directly Editable Chat Title */}
        <div className="flex items-center gap-2.5 min-w-0 flex-1">
          <button
            type="button"
            onClick={goBack}
            className="w-8 h-7 rounded-full border border-[#616161]/70 flex items-center justify-center text-[#4a524f] hover:bg-[#f2f5f4] transition-colors cursor-pointer shrink-0"
            title="Indietro"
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
                {leftPaneDoc ? 'Chiudi editor' : 'Apri PDF'}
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
            title="Apri pannello Fonti"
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
              {currentSources.length > 0
                ? `${activeSourcesCount}/${currentSources.length}`
                : '0'}
            </span>
          </button>

          <button
            type="button"
            onClick={handleStartFreshChat}
            className="w-9 h-9 rounded-full bg-[#f5f7f6] hover:bg-[#e8eeeb] border border-[#e4e9e7] flex items-center justify-center text-[#0f6b52] cursor-pointer transition-colors"
            title="Nuova chat"
            aria-label="Nuova chat"
          >
            <SquarePen className="w-[17px] h-[17px]" />
          </button>

          <button
            type="button"
            onClick={handleOpenChatHistory}
            className="w-9 h-9 rounded-full bg-[#f5f7f6] hover:bg-[#e8eeeb] border border-[#e4e9e7] flex items-center justify-center text-[#0f6b52] cursor-pointer transition-colors"
            title="Cronologia chat"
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
            className="w-full lg:w-1/2 lg:min-w-[380px] h-full min-h-0 flex flex-col border-r border-[#e1e7e4] bg-[#f4f7f5] absolute inset-0 z-20 lg:static lg:z-auto shrink-0"
          >
            {/* Left Pane Mini-Header: Doc selector + Lettore PDF / Dati & Modifiche switch */}
            <div className="px-3.5 py-2 bg-[#fafcfb] border-b border-[#e4eae7] flex flex-wrap items-center justify-between gap-2 shrink-0">
              <div className="flex items-center gap-2 min-w-0 flex-1">
                <FileText className="w-4 h-4 text-[#d13b3b] shrink-0" />
                {pdfSourcesInChat.length > 1 && isPdfDocument(leftPaneDoc) ? (
                  <select
                    value={leftPaneDoc.id}
                    onChange={(e) =>
                      openDocumentInSplitView(e.target.value, { tab: 'reader' })
                    }
                    className="h-7 max-w-[210px] rounded-lg border border-[#d6dedb] bg-white px-2 text-[12.5px] font-semibold text-[#141414] focus:outline-none focus:border-[#0f6b52] truncate"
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
                <div className="inline-flex items-center bg-[#edf1ef] p-0.5 rounded-full">
                  <button
                    type="button"
                    onClick={() => setLeftPaneTab('reader')}
                    className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors ${
                      leftPaneTab === 'reader'
                        ? 'bg-white text-[#0f6b52] shadow-2xs'
                        : 'text-[#5c6663] hover:text-[#141414]'
                    }`}
                  >
                    <BookOpen className="w-3 h-3" />
                    <span>Lettore PDF</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => setLeftPaneTab('details')}
                    className={`inline-flex items-center gap-1 h-7 px-2.5 rounded-full text-[11.5px] font-semibold cursor-pointer transition-colors ${
                      leftPaneTab === 'details'
                        ? 'bg-white text-[#0f6b52] shadow-2xs'
                        : 'text-[#5c6663] hover:text-[#141414]'
                    }`}
                  >
                    <FilePenLine className="w-3 h-3" />
                    <span>Dati & Modifiche</span>
                  </button>
                </div>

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

        {/* RIGHT HALF (or 100% when closed): Conversation Column + Scoped Bottom PromptBar */}
        <div className="flex-1 min-w-0 h-full flex flex-col relative bg-white overflow-hidden">
          <div
            ref={scrollRef}
            className="flex-1 min-h-0 overflow-y-auto prompt-textarea-scroll px-5 sm:px-6 pb-32 pt-5"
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

                {activeDoc && (
                  <div className="flex flex-wrap justify-center gap-2">
                    {[
                      'Riassumimi i punti principali di questo documento',
                      'Quali sono le scadenze o gli obblighi indicati?',
                      'Ci sono clausole critiche o dati mancanti?',
                    ].map((promptText) => (
                      <button
                        key={promptText}
                        type="button"
                        onClick={() => handleSend(promptText)}
                        className="inline-flex items-center gap-2 px-4 py-2.5 rounded-full bg-[#f7f7f7] hover:bg-[#def0e5] text-[13.5px] font-medium text-[#141414] hover:text-[#0f6b52] transition-colors cursor-pointer"
                      >
                        <Sparkles className="w-3.5 h-3.5 text-[#28b28d]" />
                        {promptText}
                      </button>
                    ))}
                  </div>
                )}
              </div>
            )}

            {messages.map((msg) => (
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
                        <div className="bg-[#28b28d]/20 rounded-[19px] px-4 py-2.5 max-w-[580px]">
                          <p className="text-[15.5px] leading-[1.45] text-[#191919]/85">
                            {msg.content}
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

                    {/* Executed Client Tool Actions Pills (honest status: success / warning / error — Problema 3) */}
                    {msg.executedActions && msg.executedActions.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {msg.executedActions.map((act, idx) => {
                          const status = act.status ?? 'success';
                          const pillClass =
                            status === 'error'
                              ? 'bg-red-50 border-red-200 text-red-800'
                              : status === 'warning'
                                ? 'bg-amber-50 border-amber-200 text-amber-800'
                                : 'bg-[#edf5f1] border-[#cde3d8] text-[#0f6b52]';
                          return (
                            <div
                              key={`${msg.id}-act-${idx}`}
                              className={`inline-flex items-center gap-2 px-3 py-1.5 rounded-full border text-[12.5px] font-medium ${pillClass}`}
                            >
                              {status === 'error' ? (
                                <AlertCircle className="w-3.5 h-3.5 shrink-0" />
                              ) : status === 'warning' ? (
                                <AlertTriangle className="w-3.5 h-3.5 shrink-0" />
                              ) : (
                                <Check className="w-3.5 h-3.5 shrink-0" />
                              )}
                              <span>{act.summary}</span>
                            </div>
                          );
                        })}
                      </div>
                    )}

                    {/* Inline Calendar Event Proposal Card (Problema 8: Confirm / Cancel before saving) */}
                    {msg.pendingCalendarProposal && !msg.isStreaming && (() => {
                      const prop = msg.pendingCalendarProposal;
                      const ev = prop.eventInput;
                      return (
                        <div className="rounded-[20px] border border-[#cde3d8] bg-[#f7faf8] p-4 space-y-3 max-w-[540px]">
                          <div className="flex items-center justify-between gap-2">
                            <div className="flex items-center gap-2 min-w-0">
                              <span className="w-8 h-8 rounded-xl bg-[#def0e5] text-[#0f6b52] flex items-center justify-center shrink-0">
                                <CalendarIcon className="w-4 h-4" />
                              </span>
                              <div className="min-w-0">
                                <p className="text-[11px] font-semibold uppercase tracking-wider text-[#0f6b52]">
                                  {prop.mode === 'update'
                                    ? 'Modifica evento proposta'
                                    : 'Nuovo evento proposto'}
                                </p>
                                <p className="text-[15px] font-semibold text-[#141414] truncate">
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
                            {prop.status === 'cancelled' && (
                              <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-[#ecefef] text-[#6b7270] text-[12px] font-semibold shrink-0">
                                Annullato
                              </span>
                            )}
                          </div>

                          <div className="text-[13px] text-[#3a4240] space-y-1 pl-1">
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
                                <Repeat className="w-3.5 h-3.5 text-[#0f6b52]" />
                                <span>{formatRecurrenceLabel(ev.recurrence)}</span>
                              </p>
                            )}
                            {ev.location && (
                              <p>
                                <strong>Luogo:</strong> {ev.location}
                              </p>
                            )}
                          </div>

                          {prop.status === 'pending' && (
                            <div className="flex items-center gap-2 pt-1">
                              <button
                                type="button"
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

                    {/* Clickable Document Citations (Problemi 1 & 5: opens directly in left 50% PDF reader) */}
                    {msg.citations && msg.citations.length > 0 && !msg.isStreaming && (
                      <div className="flex flex-wrap items-center gap-1.5 pt-0.5">
                        <span className="text-[11.5px] font-semibold text-[#6b7270] mr-0.5">
                          Fonti citate:
                        </span>
                        {msg.citations.map((cit, cIdx) => (
                          <button
                            key={`${msg.id}-cit-${cit.docId}-${cIdx}`}
                            type="button"
                            onClick={() =>
                              openDocumentInSplitView(cit.docId, {
                                page: cit.page,
                                tab: 'reader',
                              })
                            }
                            className="inline-flex items-center gap-1.5 h-7 px-2.5 rounded-full bg-[#edf5f1] hover:bg-[#d9ece3] border border-[#cde3d8] text-[12px] font-medium text-[#0f6b52] transition-colors cursor-pointer"
                            title={`Apri ${cit.docName} a sinistra`}
                          >
                            <FileText className="w-3 h-3 shrink-0" />
                            <span className="truncate max-w-[220px]">
                              {cit.docName}
                              {cit.page ? ` · Pag. ${cit.page}` : ''}
                              {cit.section ? ` · ${cit.section}` : ''}
                            </span>
                          </button>
                        ))}
                      </div>
                    )}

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
                    {((msg.actionLinks && msg.actionLinks.length > 0) || msg.deletedDocRecovery) &&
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

                          {msg.deletedDocRecovery && (() => {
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

          {/* Scoped Bottom Floating PromptBar (always centered inside the chat pane!) */}
          <div className="absolute inset-x-0 bottom-5 px-4 sm:px-6 z-10 pointer-events-none">
            <div className="pointer-events-auto">
              <PromptBar
                maxLines={5}
                onSubmitPrompt={handleSend}
                onActivateLiveVoice={handleActivateLiveVoice}
              />
            </div>
          </div>
        </div>

        {/* Collapsible Lateral Fonti Slide-Over Drawer */}
        {isSourcesDrawerOpen && (
          <>
            <div
              className="absolute inset-0 bg-black/15 backdrop-blur-[1px] z-30 animate-backdrop-in"
              onClick={() => setIsSourcesDrawerOpen(false)}
              aria-hidden="true"
            />
            <aside
              aria-label="Fonti della chat"
              className="absolute top-0 right-0 bottom-0 z-40 w-[310px] sm:w-[340px] bg-white border-l border-[#e2e8e5] shadow-[-12px_0_36px_rgba(0,0,0,0.09)] flex flex-col animate-drawer-in"
            >
              <div className="px-4 py-3.5 border-b border-[#edf1ef] flex items-center justify-between gap-2 shrink-0 bg-[#fafcfb]">
                <div className="flex items-center gap-2 min-w-0">
                  <BookOpen className="w-4 h-4 text-[#0f6b52] shrink-0" />
                  <h2 className="text-[14.5px] font-semibold text-[#141414] truncate">
                    Fonti della chat ({activeSourcesCount}/{currentSources.length})
                  </h2>
                </div>
                <button
                  type="button"
                  onClick={() => setIsSourcesDrawerOpen(false)}
                  className="w-8 h-8 rounded-full flex items-center justify-center text-[#5c6663] hover:bg-[#eaf0ed] cursor-pointer"
                  aria-label="Chiudi pannello Fonti"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>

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
                      Allega un documento dalla barra in basso o dall’Archivio per discuterne a schermo diviso con House.
                    </p>
                  </div>
                ) : (
                  currentSources.map((source) => {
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
                        className={`rounded-[13px] px-3 py-2.5 border flex items-center justify-between gap-2 transition-all ${
                          source.isActive
                            ? 'bg-[#f6faf8] border-[#dce7e2] hover:bg-[#edf5f1]'
                            : 'bg-[#f4f5f5] border-[#e7e9e8] opacity-65'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            openDocumentInSplitView(targetDocId);
                            setIsSourcesDrawerOpen(false);
                          }}
                          className="flex items-center gap-2.5 min-w-0 flex-1 text-left cursor-pointer"
                          title={`Apri ${source.name} nell’editor a sinistra`}
                        >
                          <FileText
                            className={`w-4 h-4 shrink-0 ${
                              isUnreadable ? 'text-red-600' : 'text-[#d13b3b]'
                            }`}
                          />
                          <div className="min-w-0">
                            <span className="block text-[13px] font-medium text-[#141414] truncate">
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
                              className="w-7 h-7 rounded-full bg-white hover:bg-[#0f6b52] text-[#0f6b52] hover:text-white border border-[#cde0d7] flex items-center justify-center transition-colors cursor-pointer"
                              title="Salva in Archivio"
                              aria-label={`Salva ${source.name} in Archivio`}
                            >
                              <Plus className="w-3.5 h-3.5" />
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
                                ? 'Escludi fonte dalla chat'
                                : 'Includi fonte nella chat'
                            }
                          >
                            {source.isActive ? (
                              <CheckCircle2 className="w-4 h-4 text-[#28b28d]" />
                            ) : (
                              <Circle className="w-4 h-4 text-[#999]" />
                            )}
                          </button>
                        </div>
                      </div>
                    );
                  })
                )}
              </div>
            </aside>
          </>
        )}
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
