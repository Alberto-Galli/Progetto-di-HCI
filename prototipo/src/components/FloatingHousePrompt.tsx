import React, { useCallback, useEffect, useRef, useState } from 'react';
import { X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { PromptBar, type PromptBarStateSnapshot } from './PromptBar';
import type { DocumentItem, FolderItem } from '../types/app';

export const FloatingHousePrompt: React.FC = () => {
  const { navigateTo, sendChatMessage, chatThreads, activeChatSessionId, chatHistory } =
    useAppState();
  const { startVoiceSession } = useVoiceAgentContext();

  const [isExpanded, setIsExpanded] = useState(false);
  const [barState, setBarState] = useState<PromptBarStateSnapshot>({
    hasContent: false,
    hasOpenPopover: false,
    isDictating: false,
  });

  const expandedWrapperRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLButtonElement | null>(null);

  const isLockedOpen = barState.hasContent || barState.hasOpenPopover || barState.isDictating;

  const handleStateChange = useCallback((next: PromptBarStateSnapshot) => {
    setBarState(next);
  }, []);

  const handleClose = useCallback(() => {
    setIsExpanded(false);
    window.requestAnimationFrame(() => pillRef.current?.focus());
  }, []);

  const handlePillClick = () => {
    setIsExpanded(true);
  };

  // Close with Escape (when no inner popover is open) or click outside (when empty & idle)
  useEffect(() => {
    if (!isExpanded) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !barState.hasOpenPopover) {
        e.stopPropagation();
        handleClose();
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      if (isLockedOpen) return;
      const container = expandedWrapperRef.current;
      if (!container) return;
      if (!container.contains(e.target as Node)) {
        setIsExpanded(false);
      }
    };

    window.addEventListener('keydown', handleKeyDown);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.removeEventListener('keydown', handleKeyDown);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [isExpanded, isLockedOpen, barState.hasOpenPopover, handleClose]);

  const handleSubmitPrompt = (
    text: string,
    attachedDocs: DocumentItem[],
    attachedFolders: FolderItem[] = []
  ) => {
    const flowId = 'trovare-informazione';
    const hasOngoingMessages = (chatThreads[flowId]?.length ?? 0) > 0;
    const activeSessionId = activeChatSessionId[flowId];
    const activeHistoryEntry = activeSessionId
      ? chatHistory.find((entry) => entry.id === activeSessionId)
      : undefined;
    const fallbackTitle = text.length > 26 ? `${text.slice(0, 26)}…` : text;
    const tabTitle =
      hasOngoingMessages && activeHistoryEntry?.title
        ? activeHistoryEntry.title
        : fallbackTitle;

    setIsExpanded(false);
    navigateTo('/chat/trovare-informazione', tabTitle, 'chat');
    sendChatMessage(flowId, text, undefined, {
      attachedDocs,
      attachedFolders,
      resetThread: false,
    });
  };

  const handleActivateLiveVoice = () => {
    setIsExpanded(false);
    navigateTo('/voce-live', 'House · Voce', 'voice');
    void startVoiceSession();
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-40 flex justify-center px-4 sm:px-6">
      {!isExpanded ? (
        <button
          ref={pillRef}
          type="button"
          onClick={handlePillClick}
          className="pointer-events-auto h-10 px-6 rounded-full border backdrop-blur-md flex items-center justify-center cursor-pointer transition-all duration-200 animate-modal-in bg-[#f1f3f2]/95 hover:bg-[#e3e9e6] border-[#d9dedc] hover:border-[#c4d3cc] shadow-[0_6px_20px_rgba(0,0,0,0.08)]"
          title="Clicca per chiedere qualcosa ad House"
          aria-label="Apri barra comandi House"
        >
          <span className="font-pacifico text-[20px] text-[#0f6b52] leading-none select-none">
            House
          </span>
        </button>
      ) : (
        <div
          ref={expandedWrapperRef}
          className="pointer-events-auto w-full max-w-[740px] flex items-end gap-2 animate-modal-in"
        >
          <div className="flex-1 min-w-0">
            <PromptBar
              maxLines={5}
              autoFocus
              onSubmitPrompt={handleSubmitPrompt}
              onActivateLiveVoice={handleActivateLiveVoice}
              onStateChange={handleStateChange}
            />
          </div>
          <button
            type="button"
            onClick={handleClose}
            className="w-10 h-10 mb-3 rounded-full bg-white hover:bg-[#f2f5f3] border border-[#dce3e0] shadow-[0_4px_14px_rgba(0,0,0,0.08)] flex items-center justify-center text-[#4a524f] cursor-pointer shrink-0 transition-colors"
            title="Chiudi barra comandi (Esc)"
            aria-label="Chiudi barra comandi House"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}
    </div>
  );
};
