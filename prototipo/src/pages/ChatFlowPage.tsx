import React, { useRef, useEffect } from 'react';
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
  MessageSquarePlus,
  MessageSquare,
  SquarePen,
  CalendarDays,
  FolderOpen,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { PromptBar } from '../components/PromptBar';
import type { ChatFlowId, DocumentItem } from '../types/app';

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

export const ChatFlowPage: React.FC<{ flowId: ChatFlowId }> = ({ flowId }) => {
  const { docId } = useParams<{ docId?: string }>();
  const location = useLocation();
  const {
    chatThreads,
    documentChatThreads,
    documents,
    sourceDocIds,
    isChatProcessing,
    sendChatMessage,
    sendDocumentChatMessage,
    openDocumentChat,
    clearChatThread,
    clearDocumentChat,
    toggleSourceDocument,
    openDocumentModal,
    navigateTo,
    resetUploadFlow,
    showToast,
  } = useAppState();

  const { isTtsSpeaking, ttsSourceId, speakText, stopSpeaking, startVoiceSession } =
    useVoiceAgentContext();

  const activeDoc = docId ? documents.find((d) => d.id === docId) ?? null : null;
  const messages = docId ? (documentChatThreads[docId] ?? []) : chatThreads[flowId];
  const activeSources = docId ? [docId] : sourceDocIds[flowId];
  const showSourceSidebar =
    Boolean(docId) || flowId !== 'trovare-informazione' || activeSources.length > 0;
  const scrollRef = useRef<HTMLDivElement | null>(null);

  const handleSend = (text: string, attachedDocs: DocumentItem[] = []) => {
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
    const attachedDocNames = documents
      .filter((d) => activeSources.includes(d.id))
      .map((d) => d.name);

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
    if (docId) {
      clearDocumentChat(docId);
    } else {
      clearChatThread(flowId);
    }
  };

  useEffect(() => {
    if (scrollRef.current) {
      scrollRef.current.scrollTop = scrollRef.current.scrollHeight;
    }
  }, [messages, isChatProcessing]);

  return (
    <div className="flex-1 flex flex-col relative overflow-hidden">
      {/* Top Bar inside Chat Canvas */}
      <div className="px-6 pt-4 pb-3 flex items-center justify-between shrink-0">
        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={() => navigateTo('/', 'Home', 'home')}
            className="w-8 h-7 rounded-full border border-[#616161] flex items-center justify-center text-[#616161] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
            title="Torna alla Home"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="h-[34px] px-3.5 rounded-[12px] border-2 border-[#191919]/10 flex items-center gap-2 text-[15px] text-[#191919]/80 font-normal max-w-[320px]">
            {activeDoc && <FileText className="w-3.5 h-3.5 text-[#0f6b52] shrink-0" />}
            <span className="truncate">{activeDoc ? activeDoc.name : FLOW_LABELS[flowId]}</span>
          </div>
        </div>

        {/* Top-Right: 3 Icon-Only Quick Action Buttons (Nuova chat, Calendario, Archivio) */}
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
            onClick={() => navigateTo('/calendario', 'Calendario', 'calendar')}
            className="w-9 h-9 rounded-full bg-[#f5f7f6] hover:bg-[#e8eeeb] border border-[#e4e9e7] flex items-center justify-center text-[#0f6b52] cursor-pointer transition-colors"
            title="Calendario"
            aria-label="Calendario"
          >
            <CalendarDays className="w-[17px] h-[17px]" />
          </button>

          <button
            type="button"
            onClick={() => navigateTo('/library', 'Archivio', 'library')}
            className="w-9 h-9 rounded-full bg-[#f5f7f6] hover:bg-[#e8eeeb] border border-[#e4e9e7] flex items-center justify-center text-[#0f6b52] cursor-pointer transition-colors"
            title="Archivio documenti"
            aria-label="Archivio documenti"
          >
            <FolderOpen className="w-[17px] h-[17px]" />
          </button>
        </div>
      </div>

      {/* Center Conversation + Optional Right Source Sidebar */}
      <div className="flex-1 flex min-h-0 relative">
        <div ref={scrollRef} className="flex-1 overflow-y-auto px-6 pb-28 pt-4">
          <div className="max-w-[750px] mx-auto space-y-7">
            {/* Clean empty state: start a new chat or resume an existing session chat for any document */}
            {messages.length === 0 && !isChatProcessing && (
              <div className="py-8 space-y-6">
                <div className="space-y-1.5">
                  <h2 className="text-[26px] font-semibold text-[#141414]">
                    {activeDoc ? `Chat su ${activeDoc.name}` : FLOW_LABELS[flowId]}
                  </h2>
                  <p className="text-[15px] text-[#616161]">
                    {activeDoc
                      ? 'Scrivi qui sotto una domanda su questo documento oppure scegli uno spunto rapido.'
                      : 'Seleziona un documento per aprire una nuova chat dedicata o continuare una conversazione già avviata in questa sessione.'}
                  </p>
                </div>

                {activeDoc ? (
                  <div className="flex flex-wrap gap-2">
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
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
                    {documents.map((doc) => {
                      const existingCount = documentChatThreads[doc.id]?.length ?? 0;
                      const hasExisting = existingCount > 0;
                      return (
                        <div
                          key={doc.id}
                          className="rounded-[20px] bg-[#f7f7f7] border border-[#ececec] p-4 flex flex-col justify-between gap-3"
                        >
                          <div className="flex items-start gap-2.5 min-w-0">
                            <div className="w-9 h-9 rounded-[11px] bg-white flex items-center justify-center shrink-0 border border-[#ececec]">
                              <FileText className="w-4 h-4 text-[#0f6b52]" />
                            </div>
                            <div className="min-w-0">
                              <p className="text-[14px] font-semibold text-[#141414] truncate">
                                {doc.name}
                              </p>
                              <p className="text-[12px] text-[#616161] truncate">
                                {doc.property} · {doc.format}
                              </p>
                            </div>
                          </div>

                          <div className="flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => openDocumentChat(doc.id)}
                              className={`flex-1 inline-flex items-center justify-center gap-1.5 h-8 px-3 rounded-full text-[12.5px] font-semibold cursor-pointer transition-colors ${
                                hasExisting
                                  ? 'bg-[#0f6b52] text-white'
                                  : 'bg-white border border-[#dcdcdc] hover:bg-[#def0e5] hover:border-[#28b28d]/40 text-[#141414] hover:text-[#0f6b52]'
                              }`}
                            >
                              {hasExisting ? (
                                <>
                                  <MessageSquare className="w-3.5 h-3.5" />
                                  Continua chat ({existingCount})
                                </>
                              ) : (
                                <>
                                  <MessageSquarePlus className="w-3.5 h-3.5" />
                                  Nuova chat
                                </>
                              )}
                            </button>

                            {hasExisting && (
                              <button
                                type="button"
                                onClick={() => openDocumentChat(doc.id, { fresh: true })}
                                className="h-8 px-3 rounded-full bg-white border border-[#dcdcdc] hover:bg-[#f0f0f0] text-[12px] font-semibold text-[#616161] cursor-pointer"
                                title="Apri una nuova chat vuota su questo documento"
                              >
                                + Nuova
                              </button>
                            )}
                          </div>
                        </div>
                      );
                    })}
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
                              if (found) {
                                openDocumentModal(found.id);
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

                    {/* Executed Client Tool Actions Pills (from unified text+voice tool calling) */}
                    {msg.executedActions && msg.executedActions.length > 0 && (
                      <div className="flex flex-wrap gap-2 pt-1">
                        {msg.executedActions.map((act, idx) => (
                          <div
                            key={`${msg.id}-act-${idx}`}
                            className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-[#def0e5]/75 border border-[#28b28d]/30 text-[12.5px] text-[#0f6b52] font-medium"
                          >
                            <Check className="w-3.5 h-3.5 shrink-0" />
                            <span>{act.summary}</span>
                            {act.ctaType === 'calendar' && (
                              <button
                                type="button"
                                onClick={() => navigateTo('/calendario', 'Calendario', 'calendar')}
                                className="font-semibold underline hover:text-[#094a38] cursor-pointer ml-1"
                              >
                                Apri calendario →
                              </button>
                            )}
                            {act.ctaType === 'doc' && act.docId && (
                              <button
                                type="button"
                                onClick={() => openDocumentModal(act.docId!)}
                                className="font-semibold underline hover:text-[#094a38] cursor-pointer ml-1"
                              >
                                Apri documento →
                              </button>
                            )}
                            {act.ctaType === 'library' && (
                              <button
                                type="button"
                                onClick={() => navigateTo('/library', 'Library', 'library')}
                                className="font-semibold underline hover:text-[#094a38] cursor-pointer ml-1"
                              >
                                Apri archivio →
                              </button>
                            )}
                          </div>
                        ))}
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

        {/* Right Source Sidebar (matching Figma 27:1019 & 27:1874) */}
        {showSourceSidebar && (
          <aside className="hidden lg:block w-[300px] shrink-0 pr-5 pt-4">
            <div className="bg-[#f7f7f7] rounded-[16px] p-2.5 space-y-2">
              <div className="flex items-center justify-between px-1.5 py-0.5">
                <span className="text-[15px] font-medium text-black">Source</span>
                <button
                  type="button"
                  onClick={() => {
                    resetUploadFlow();
                    navigateTo('/carica', 'Caricare documenti', 'upload');
                  }}
                  className="w-7 h-7 rounded-full hover:bg-[#e5e5e5] flex items-center justify-center text-[#191919] cursor-pointer"
                  title="Aggiungi sorgente"
                >
                  <Plus className="w-4 h-4" />
                </button>
              </div>

              <div className="space-y-1.5">
                {documents
                  .filter((d) =>
                    docId
                      ? d.id === docId
                      : flowId === 'capire-contratto'
                        ? d.id === 'doc-contratto-matteo' || activeSources.includes(d.id)
                        : flowId === 'verificare-documenti'
                          ? d.folderId === 'folder-subentri' || activeSources.includes(d.id)
                          : activeSources.includes(d.id)
                  )
                  .map((doc) => {
                    const isChecked = activeSources.includes(doc.id);
                    return (
                      <div
                        key={doc.id}
                        className="bg-[#e3e3e3] hover:bg-[#dcdcdc] rounded-[8px] px-2 py-1.5 flex items-center justify-between gap-2 transition-colors"
                      >
                        <button
                          type="button"
                          onClick={() => openDocumentModal(doc.id)}
                          className="flex items-center gap-2 min-w-0 flex-1 text-left cursor-pointer"
                        >
                          <FileText className="w-3.5 h-3.5 text-[#d13b3b] shrink-0" />
                          <span className="text-[12px] text-black truncate">{doc.name}</span>
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleSourceDocument(flowId, doc.id)}
                          className="shrink-0 cursor-pointer"
                          title={isChecked ? 'Disattiva sorgente' : 'Attiva sorgente'}
                        >
                          {isChecked ? (
                            <CheckCircle2 className="w-4 h-4 text-[#28b28d]" />
                          ) : (
                            <Circle className="w-4 h-4 text-[#999]" />
                          )}
                        </button>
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
    </div>
  );
};
