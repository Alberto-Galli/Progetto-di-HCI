import React, { useCallback, useEffect, useRef, useState } from 'react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { PromptBar, type PromptBarStateSnapshot } from './PromptBar';
import type { DocumentItem } from '../types/app';

const CLOSE_DISTANCE_PX = 72;
const HOVER_INTENT_MS = 300;

export const FloatingHousePrompt: React.FC = () => {
  const { navigateTo, sendChatMessage, chatThreads, activeChatSessionId, chatHistory } =
    useAppState();
  const { startVoiceSession } = useVoiceAgentContext();

  const [isExpanded, setIsExpanded] = useState(false);
  const [isHoveringPill, setIsHoveringPill] = useState(false);
  const [shouldAutoFocus, setShouldAutoFocus] = useState(false);
  const [barState, setBarState] = useState<PromptBarStateSnapshot>({
    hasContent: false,
    hasOpenPopover: false,
    isDictating: false,
  });

  const expandedWrapperRef = useRef<HTMLDivElement | null>(null);
  const hoverTimerRef = useRef<number | null>(null);

  const isLockedOpen = barState.hasContent || barState.hasOpenPopover || barState.isDictating;

  const clearHoverTimer = useCallback(() => {
    if (hoverTimerRef.current !== null) {
      window.clearTimeout(hoverTimerRef.current);
      hoverTimerRef.current = null;
    }
  }, []);

  // Cleanup hover intent timer on unmount
  useEffect(() => {
    return () => {
      clearHoverTimer();
    };
  }, [clearHoverTimer]);

  const handleStateChange = useCallback((next: PromptBarStateSnapshot) => {
    setBarState(next);
  }, []);

  const handlePillMouseEnter = () => {
    setIsHoveringPill(true);
    clearHoverTimer();
    hoverTimerRef.current = window.setTimeout(() => {
      hoverTimerRef.current = null;
      setIsHoveringPill(false);
      setShouldAutoFocus(false);
      setIsExpanded(true);
    }, HOVER_INTENT_MS);
  };

  const handlePillMouseLeave = () => {
    setIsHoveringPill(false);
    clearHoverTimer();
  };

  const handlePillClick = () => {
    clearHoverTimer();
    setIsHoveringPill(false);
    setShouldAutoFocus(true);
    setIsExpanded(true);
  };

  // Collapse when pointer moves > CLOSE_DISTANCE_PX away OR user clicks outside (only if empty & idle)
  useEffect(() => {
    if (!isExpanded || isLockedOpen) return;

    const handleMouseMove = (e: MouseEvent) => {
      const container = expandedWrapperRef.current;
      if (!container) return;
      const rect = container.getBoundingClientRect();
      const isFarOutside =
        e.clientX < rect.left - CLOSE_DISTANCE_PX ||
        e.clientX > rect.right + CLOSE_DISTANCE_PX ||
        e.clientY < rect.top - CLOSE_DISTANCE_PX ||
        e.clientY > rect.bottom + CLOSE_DISTANCE_PX;

      if (isFarOutside) {
        setIsExpanded(false);
        setShouldAutoFocus(false);
      }
    };

    const handleMouseDown = (e: MouseEvent) => {
      const container = expandedWrapperRef.current;
      if (!container) return;
      if (!container.contains(e.target as Node)) {
        setIsExpanded(false);
        setShouldAutoFocus(false);
      }
    };

    window.addEventListener('mousemove', handleMouseMove);
    document.addEventListener('mousedown', handleMouseDown);
    return () => {
      window.removeEventListener('mousemove', handleMouseMove);
      document.removeEventListener('mousedown', handleMouseDown);
    };
  }, [isExpanded, isLockedOpen]);

  const handleSubmitPrompt = (text: string, attachedDocs: DocumentItem[]) => {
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
    setShouldAutoFocus(false);
    navigateTo('/chat/trovare-informazione', tabTitle, 'chat');
    sendChatMessage(flowId, text, undefined, {
      attachedDocs,
      resetThread: false,
    });
  };

  const handleActivateLiveVoice = () => {
    setIsExpanded(false);
    setShouldAutoFocus(false);
    navigateTo('/voce-live', 'House · Voce', 'voice');
    void startVoiceSession();
  };

  return (
    <div className="pointer-events-none absolute inset-x-0 bottom-4 z-40 flex justify-center px-4 sm:px-6">
      {!isExpanded ? (
        <button
          type="button"
          onMouseEnter={handlePillMouseEnter}
          onMouseLeave={handlePillMouseLeave}
          onClick={handlePillClick}
          className={`pointer-events-auto h-10 px-6 rounded-full border backdrop-blur-md flex items-center justify-center cursor-pointer transition-all duration-200 animate-modal-in ${
            isHoveringPill
              ? 'bg-[#e3e9e6] border-[#c4d3cc] scale-[1.03] shadow-[0_8px_24px_rgba(15,107,82,0.14)]'
              : 'bg-[#f1f3f2]/95 border-[#d9dedc] shadow-[0_6px_20px_rgba(0,0,0,0.08)]'
          }`}
          title="Soffermati o clicca per chiedere qualcosa ad House"
          aria-label="Apri barra comandi House"
        >
          <span className="font-pacifico text-[20px] text-[#0f6b52] leading-none select-none">
            House
          </span>
        </button>
      ) : (
        <div
          ref={expandedWrapperRef}
          className="pointer-events-auto w-full max-w-[740px] animate-modal-in"
        >
          <PromptBar
            maxLines={5}
            autoFocus={shouldAutoFocus}
            onSubmitPrompt={handleSubmitPrompt}
            onActivateLiveVoice={handleActivateLiveVoice}
            onStateChange={handleStateChange}
          />
        </div>
      )}
    </div>
  );
};
