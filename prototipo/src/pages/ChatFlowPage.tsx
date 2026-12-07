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
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { PromptBar } from '../components/PromptBar';
import { HomeUploadModal } from '../components/HomeUploadModal';
import { DEMO_CHAT_MESSAGES, DEMO_CHAT_SOURCES } from '../data/mockData';
import type { ChatFlowId, ChatSourceItem, DocumentItem } from '../types/app';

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
    chatHistory,
    documents,
    isChatProcessing,
    sendChatMessage,
    sendDocumentChatMessage,
    startNewChat,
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

  const activeSessionKey = docId ? `doc-session-${docId}` : activeChatSessionId[flowId];
  const activeHistoryEntry = chatHistory.find((h) => h.id === activeSessionKey);
  const headerTitle = demoMode
    ? 'Bolletta Energia Elettrica'
    : activeDoc
      ? activeDoc.name
      : messages.length === 0
        ? 'Nuova chat'
        : activeHistoryEntry?.title || FLOW_LABELS[flowId];
  const scrollRef = useRef<HTMLDivElement | null>(null);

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
    navigateTo('/chat/cronologia', 'Cronologia chat', 'chat', {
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
    <div className="flex-1 h-full min-h-0 flex flex-col relative overflow-hidden">
      {/* Top Bar inside Chat Canvas */}
      <div className="px-6 pt-4 pb-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goBack}
            className="w-8 h-7 rounded-full border border-[#616161] flex items-center justify-center text-[#616161] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
            title="Indietro"
            aria-label="Torna indietro"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="h-[34px] px-3.5 rounded-[12px] border-2 border-[#191919]/10 flex items-center gap-2 text-[15px] text-[#191919]/80 font-normal max-w-[320px]">
            {activeDoc && <FileText className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />}
            <span className="truncate">{headerTitle}</span>
          </div>
        </div>

        {/* Top-Right: ONLY 2 Icon-Only Quick Action Buttons (Nuova chat, Cronologia chat) */}
        <div className="flex items-center gap-1.5 shrink-0">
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
      </div>

      {/* Center Conversation (permanently centered to viewport) + Out-of-Flow Right Sources Panel */}
      <div className="flex-1 min-h-0 relative">
        <div
          ref={scrollRef}
          className="w-full h-full overflow-y-auto prompt-textarea-scroll px-6 pb-28 pt-4"
        >
          <div className="max-w-[740px] mx-auto space-y-7">
            {/* Compact inline Sources bar on narrow viewports (<1280px) so it never overlaps the centered chat */}
            {currentSources.length > 0 && (
              <div className="xl:hidden bg-[#f7f7f7] rounded-[16px] p-2.5 border border-[#ecefef] space-y-2">
                <span className="block text-[13px] font-semibold text-[#141414] px-1">
                  Sources ({currentSources.length})
                </span>
                <div className="flex flex-wrap gap-1.5">
                  {currentSources.map((source) => {
                    const targetDocId = source.docId ?? source.id;
                    const isInArchive =
                      source.isInArchive || documents.some((d) => d.id === targetDocId);
                    return (
                      <div
                        key={`compact-${source.id}`}
                        className="inline-flex items-center gap-1.5 bg-[#e9eceb] rounded-[10px] px-2.5 py-1.5 max-w-[240px]"
                      >
                        <button
                          type="button"
                          onClick={() => openDocumentModal(targetDocId)}
                          className="flex items-center gap-1.5 min-w-0 cursor-pointer text-left"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#d13b3b] shrink-0" />
                          <span className="text-[12px] font-medium text-[#141414] truncate">
                            {source.name}
                          </span>
                        </button>
                        {!isInArchive && (
                          <button
                            type="button"
                            onClick={() => setSourcePendingArchive(source)}
                            className="w-5 h-5 rounded-full bg-white hover:bg-[#0f6b52] text-[#0f6b52] hover:text-white border border-[#cde0d7] flex items-center justify-center shrink-0 cursor-pointer"
                            title="Salva in Archivio"
                            aria-label={`Salva ${source.name} in Archivio`}
                          >
                            <Plus className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    );
                  })}
                </div>
              </div>
            )}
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
                    <div className="bg-[#28b28d]/20 rounded-[19px] px-4 py-2.5 max-w-[580px]">
                      <p className="text-[15.5px] leading-[1.45] text-[#191919]/85">{msg.content}</p>
                    </div>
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

                    {/* Executed Client Tool Actions Pills (silent execution in chat) */}
                    {msg.executedActions && msg.executedActions.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {msg.executedActions.map((act, idx) => (
                          <div
                            key={`${msg.id}-act-${idx}`}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#edf5f1] border border-[#cde3d8] text-[12.5px] text-[#0f6b52] font-medium"
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>{act.summary}</span>
                          </div>
                        ))}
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
                          onClick={() => openDocumentModal(msg.highlightDocId!)}
                          className="absolute bottom-4 left-4 h-9 px-6 rounded-[16px] bg-[#f7f7f7]/95 hover:bg-[#eaeaea] border border-[#e0e0e0] text-[13px] font-medium text-black shadow-xs transition-colors cursor-pointer"
                        >
                          Open file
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

        {/* Out-of-Flow Right Sources Sidebar on Desktop (0px horizontal shift on center chat & PromptBar) */}
        {currentSources.length > 0 && (
          <aside className="hidden xl:block absolute right-4 top-4 z-20 w-[236px] 2xl:w-[276px] max-h-[calc(100%-116px)] overflow-y-auto prompt-textarea-scroll">
            <div className="bg-[#f7f7f7]/95 backdrop-blur-xs rounded-[16px] p-2.5 space-y-2 border border-[#ecefef] shadow-[0_4px_18px_rgba(0,0,0,0.04)]">
              <div className="flex items-center justify-between px-1.5 py-0.5">
                <span className="text-[14.5px] font-semibold text-[#141414]">
                  Sources ({currentSources.length})
                </span>
              </div>

              <div className="space-y-1.5">
                {currentSources.map((source) => {
                  const targetDocId = source.docId ?? source.id;
                  const isInArchive =
                    source.isInArchive || documents.some((d) => d.id === targetDocId);
                  const justArchived = recentlyArchivedIds.includes(targetDocId);

                  return (
                    <div
                      key={source.id}
                      className="bg-[#e9eceb] hover:bg-[#e1e6e4] rounded-[10px] px-2.5 py-2 flex items-center justify-between gap-2 transition-colors"
                    >
                      <button
                        type="button"
                        onClick={() => openDocumentModal(targetDocId)}
                        className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        title={`Apri ${source.name}`}
                      >
                        <FileText className="w-3.5 h-3.5 text-[#d13b3b] shrink-0" />
                        <div className="min-w-0">
                          <span className="block text-[12.5px] font-medium text-[#141414] truncate">
                            {source.name}
                          </span>
                          {!isInArchive && (
                            <span className="block text-[10.5px] text-[#6b7270]">
                              Allegato da PC
                            </span>
                          )}
                        </div>
                      </button>

                      <div className="flex items-center gap-1 shrink-0">
                        {!isInArchive ? (
                          <button
                            type="button"
                            onClick={() => setSourcePendingArchive(source)}
                            className="w-6 h-6 rounded-full bg-white hover:bg-[#0f6b52] text-[#0f6b52] hover:text-white border border-[#cde0d7] flex items-center justify-center transition-colors cursor-pointer"
                            title="Salva in Archivio"
                            aria-label={`Salva ${source.name} in Archivio`}
                          >
                            <Plus className="w-3.5 h-3.5" />
                          </button>
                        ) : justArchived ? (
                          <span
                            className="w-6 h-6 rounded-full bg-[#def0e5] text-[#0f6b52] flex items-center justify-center"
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
                          className="w-6 h-6 rounded-full flex items-center justify-center cursor-pointer"
                          title={source.isActive ? 'Disattiva sorgente' : 'Attiva sorgente'}
                          aria-label={source.isActive ? 'Disattiva sorgente' : 'Attiva sorgente'}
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
                })}
              </div>
            </div>
          </aside>
        )}
      </div>

      {/* Bottom Floating Unified PromptBar (identical to Home) */}
      <div className="absolute inset-x-0 bottom-5 px-6 z-30">
        <PromptBar
          maxLines={5}
          onSubmitPrompt={handleSend}
          onActivateLiveVoice={handleActivateLiveVoice}
        />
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
