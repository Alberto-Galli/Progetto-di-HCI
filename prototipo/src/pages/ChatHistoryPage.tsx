import React from 'react';
import {
  ArrowLeft,
  ChevronRight,
  Clock,
  History,
  MessageSquare,
  Paperclip,
  SquarePen,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { ChatFlowId } from '../types/app';

export const ChatHistoryPage: React.FC = () => {
  const {
    tabs,
    activeTabId,
    chatHistory,
    activeChatSessionId,
    chatThreads,
    openChatFromHistory,
    startNewChat,
    navigateTo,
    goBack,
  } = useAppState();

  const activeTab = tabs.find((t) => t.id === activeTabId);
  const returnFlowId =
    (activeTab?.params?.flowId as ChatFlowId | undefined) ?? 'trovare-informazione';
  const returnDocId =
    typeof activeTab?.params?.docId === 'string' ? activeTab.params.docId : undefined;

  const handleBackToChat = () => {
    goBack();
  };

  const handleCreateNewChat = () => {
    startNewChat(returnFlowId, returnDocId);
    if (!returnDocId) {
      navigateTo(`/chat/${returnFlowId}`, 'Nuova chat', 'chat');
    }
  };

  const activeSessionIds = new Set(
    (Object.keys(activeChatSessionId) as ChatFlowId[])
      .filter((fid) => (chatThreads[fid]?.length ?? 0) > 0)
      .map((fid) => activeChatSessionId[fid])
  );

  return (
    <div className="flex-1 h-full flex flex-col overflow-hidden bg-gradient-to-b from-white via-white to-[#f7faf8]">
      {/* Top Header: Left Back · Center Title · Right Quick New Chat */}
      <header className="px-6 pt-5 pb-4 shrink-0">
        <div className="max-w-[780px] mx-auto grid grid-cols-[1fr_auto_1fr] items-center gap-3">
          <div className="flex items-center justify-start">
            <button
              type="button"
              onClick={handleBackToChat}
              className="w-8 h-7 rounded-full border border-[#616161] flex items-center justify-center text-[#616161] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
              title="Indietro"
              aria-label="Torna indietro"
            >
              <ArrowLeft className="w-4 h-4" />
            </button>
          </div>

          <div className="flex items-center justify-center gap-2.5 min-w-0">
            <div className="w-8 h-8 rounded-xl bg-[#edf5f1] border border-[#d2e6dc] flex items-center justify-center text-[#0f6b52] shrink-0">
              <History className="w-4 h-4" />
            </div>
            <h1 className="text-[20px] sm:text-[22px] font-semibold text-[#141414] truncate">
              Cronologia chat
            </h1>
          </div>

          <div className="flex items-center justify-end">
            <button
              type="button"
              onClick={handleCreateNewChat}
              className="inline-flex items-center gap-1.5 h-9 px-3.5 sm:px-4 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13px] font-semibold shadow-2xs transition-colors cursor-pointer shrink-0"
              title="Inizia una nuova chat vuota"
              aria-label="Nuova chat"
            >
              <SquarePen className="w-3.5 h-3.5" />
              <span className="hidden sm:inline">Nuova chat</span>
            </button>
          </div>
        </div>
      </header>

      {/* Central Dedicated Scrollable Container */}
      <main className="flex-1 min-h-0 px-6 pb-6 flex flex-col items-center">
        <div className="w-full max-w-[780px] flex-1 min-h-0 max-h-[calc(100vh-185px)] bg-white rounded-[24px] border border-[#e3e8e6] shadow-[0_8px_32px_rgba(0,0,0,0.06)] flex flex-col overflow-hidden">
          {/* Container Subheader */}
          <div className="px-5 py-3.5 border-b border-[#eff2f1] bg-[#fafcfb] flex items-center justify-between gap-2 shrink-0">
            <span className="text-[12.5px] font-semibold uppercase tracking-wider text-[#6b7270]">
              {chatHistory.length === 0
                ? 'Conversazioni'
                : chatHistory.length === 1
                  ? '1 conversazione'
                  : `${chatHistory.length} conversazioni`}
            </span>
            <span className="text-[12px] text-[#8a9390]">
              Dalla più recente
            </span>
          </div>

          {/* Scrollable Multi-Row List */}
          {chatHistory.length === 0 ? (
            <div className="flex-1 flex flex-col items-center justify-center text-center px-6 py-12 space-y-4">
              <div className="w-12 h-12 rounded-2xl bg-[#f3f6f5] border border-[#e4eae7] flex items-center justify-center text-[#7c8582]">
                <MessageSquare className="w-5 h-5" />
              </div>
              <div className="space-y-1 max-w-[360px]">
                <p className="text-[16px] font-semibold text-[#141414]">
                  Nessuna chat nella cronologia
                </p>
                <p className="text-[13.5px] text-[#6b7270]">
                  Quando invii un messaggio, la conversazione e i suoi documenti allegati vengono salvati qui automaticamente.
                </p>
              </div>
              <button
                type="button"
                onClick={handleCreateNewChat}
                className="inline-flex items-center gap-2 h-10 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[13.5px] font-semibold shadow-xs transition-colors cursor-pointer"
              >
                <SquarePen className="w-4 h-4" />
                <span>Inizia una nuova chat</span>
              </button>
            </div>
          ) : (
            <div className="flex-1 min-h-0 overflow-y-auto prompt-textarea-scroll divide-y divide-[#eff2f1]">
              {chatHistory.map((entry) => {
                const isActive = activeSessionIds.has(entry.id);
                const firstUserMsg = entry.messages.find((m) => m.role === 'user');
                const previewText = firstUserMsg?.content.trim() || entry.messages[0]?.content.trim() || '';
                const sourceCount = entry.sources.length;

                return (
                  <button
                    key={entry.id}
                    type="button"
                    onClick={() => openChatFromHistory(entry.id)}
                    className={`w-full text-left px-5 py-4 flex items-center justify-between gap-4 transition-colors cursor-pointer group ${
                      isActive ? 'bg-[#f2f9f6]' : 'hover:bg-[#f7faf8]'
                    }`}
                  >
                    <div className="flex items-start gap-3.5 min-w-0 flex-1">
                      <div
                        className={`w-10 h-10 rounded-[14px] flex items-center justify-center shrink-0 mt-0.5 border ${
                          isActive
                            ? 'bg-[#0f6b52] border-[#0f6b52] text-white'
                            : 'bg-[#f4f7f6] border-[#e4eae7] text-[#0f6b52] group-hover:bg-[#e8f5ef]'
                        }`}
                      >
                        <MessageSquare className="w-4 h-4" />
                      </div>

                      <div className="min-w-0 flex-1 space-y-1">
                        <div className="flex items-center gap-2 min-w-0">
                          <span className="text-[15px] font-semibold text-[#141414] truncate">
                            {entry.title}
                          </span>
                          {isActive && (
                            <span className="inline-flex items-center px-2 py-0.5 rounded-full bg-[#def0e5] text-[#0f6b52] text-[11px] font-semibold shrink-0">
                              Attiva
                            </span>
                          )}
                        </div>

                        {previewText && previewText !== entry.title && (
                          <p className="text-[13.5px] text-[#5c6562] truncate">
                            {previewText}
                          </p>
                        )}

                        <div className="flex flex-wrap items-center gap-x-3.5 gap-y-1 text-[12px] text-[#7a8380] pt-0.5">
                          <span className="inline-flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5 shrink-0" />
                            {entry.updatedAt}
                          </span>

                          <span>
                            {entry.messages.length}{' '}
                            {entry.messages.length === 1 ? 'messaggio' : 'messaggi'}
                          </span>

                          {sourceCount > 0 && (
                            <span className="inline-flex items-center gap-1 text-[#0f6b52] font-medium">
                              <Paperclip className="w-3.5 h-3.5 shrink-0" />
                              {sourceCount}{' '}
                              {sourceCount === 1 ? 'documento allegato' : 'documenti allegati'}
                            </span>
                          )}
                        </div>
                      </div>
                    </div>

                    <ChevronRight className="w-4 h-4 text-[#9aa3a0] group-hover:text-[#0f6b52] group-hover:translate-x-0.5 transition-all shrink-0" />
                  </button>
                );
              })}
            </div>
          )}
        </div>
      </main>
    </div>
  );
};
