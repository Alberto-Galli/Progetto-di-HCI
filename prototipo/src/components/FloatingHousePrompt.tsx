import React, { useCallback, useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpRight,
  CheckCircle2,
  FolderOpen,
  CalendarDays,
  FileText,
  Loader2,
  MessageSquarePlus,
  RotateCcw,
  Sparkles,
  Trash2,
  X,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { useVoiceAgentContext } from '../context/VoiceAgentContext';
import { PromptBar, type PromptBarStateSnapshot } from './PromptBar';
import type {
  DocumentItem,
  FolderItem,
  InPlaceAgentResult,
  InPlacePreviousTurnContext,
  InPlaceScope,
} from '../types/app';

const ARCHIVE_INPLACE_SUGGESTIONS = [
  'Modifica o organizza l’archivio con House',
  'Crea una nuova cartella e sposta i file',
  'Ordina i documenti per scadenza',
  'Mostra solo i documenti preferiti',
  'Rinomina o sposta un documento',
] as const;

const CALENDAR_INPLACE_SUGGESTIONS = [
  'Modifica il calendario con House',
  'Aggiungi un impegno domani alle 15:00',
  'Sposta un evento a un’altra data',
  'Passa alla vista mensile',
  'Mostra gli impegni della prossima settimana',
] as const;

export interface FloatingHousePromptProps {
  mode: InPlaceScope;
}

export const FloatingHousePrompt: React.FC<FloatingHousePromptProps> = ({ mode }) => {
  const {
    navigateTo,
    runInPlaceCommand,
    confirmInPlaceDestructive,
    restoreInPlaceSnapshot,
    openHandoffChatInNewTab,
    clearHighlightedArchiveItems,
    clearHighlightedCalendarEvents,
  } = useAppState();
  const { startVoiceSession } = useVoiceAgentContext();

  const [isExpanded, setIsExpanded] = useState(false);
  const [isRunning, setIsRunning] = useState(false);
  const [result, setResult] = useState<InPlaceAgentResult | null>(null);
  const [lastTurnContext, setLastTurnContext] = useState<InPlacePreviousTurnContext | null>(null);
  const [localHistory, setLocalHistory] = useState<
    Array<{ role: 'user' | 'model'; text: string }>
  >([]);
  const [barState, setBarState] = useState<PromptBarStateSnapshot>({
    hasContent: false,
    hasOpenPopover: false,
    isDictating: false,
  });

  const expandedWrapperRef = useRef<HTMLDivElement | null>(null);
  const pillRef = useRef<HTMLButtonElement | null>(null);
  const abortControllerRef = useRef<AbortController | null>(null);

  const hasActiveCard = isRunning || result !== null;
  const isLockedOpen =
    barState.hasContent ||
    barState.hasOpenPopover ||
    barState.isDictating ||
    isRunning ||
    result !== null;

  const clearCurrentHighlights = useCallback(() => {
    if (mode === 'archive') {
      clearHighlightedArchiveItems();
    } else {
      clearHighlightedCalendarEvents();
    }
  }, [mode, clearHighlightedArchiveItems, clearHighlightedCalendarEvents]);

  const handleStateChange = useCallback((next: PromptBarStateSnapshot) => {
    setBarState(next);
  }, []);

  const handleStop = useCallback(() => {
    if (abortControllerRef.current) {
      abortControllerRef.current.abort();
      abortControllerRef.current = null;
    }
    setIsRunning(false);
  }, []);

  const handleDismissCard = useCallback(() => {
    // If dismissing a compound destructive confirmation that already applied preparatory steps,
    // atomically restore the original pre-command snapshot so no partial edits are left behind.
    if (
      result?.kind === 'confirm_destructive' &&
      result.destructiveConfirmation?.preparatoryChanges &&
      result.destructiveConfirmation.preparatoryChanges.length > 0 &&
      result.snapshot
    ) {
      restoreInPlaceSnapshot(result.snapshot);
    }
    setResult(null);
    setLastTurnContext(null);
    setLocalHistory([]);
    clearCurrentHighlights();
  }, [clearCurrentHighlights, restoreInPlaceSnapshot, result]);

  const handleClose = useCallback(() => {
    handleStop();
    if (
      result?.kind === 'confirm_destructive' &&
      result.destructiveConfirmation?.preparatoryChanges &&
      result.destructiveConfirmation.preparatoryChanges.length > 0 &&
      result.snapshot
    ) {
      restoreInPlaceSnapshot(result.snapshot);
    }
    setResult(null);
    setLastTurnContext(null);
    setLocalHistory([]);
    clearCurrentHighlights();
    setIsExpanded(false);
    window.requestAnimationFrame(() => pillRef.current?.focus());
  }, [clearCurrentHighlights, handleStop, restoreInPlaceSnapshot, result]);

  const handleUndo = useCallback(() => {
    if (!result?.snapshot) return;
    restoreInPlaceSnapshot(result.snapshot);
    setResult(null);
    setLastTurnContext(null);
    setLocalHistory([]);
  }, [result, restoreInPlaceSnapshot]);

  // Allow Ctrl+Z / Cmd+Z to trigger Undo when an executed in-place card with Undo is visible
  useEffect(() => {
    if (!result || result.kind !== 'executed' || !result.canUndo || !result.snapshot) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.shiftKey || e.key.toLowerCase() !== 'z') return;
      const target = e.target as HTMLElement | null;
      if (
        target &&
        (target.tagName === 'INPUT' ||
          target.tagName === 'TEXTAREA' ||
          target.tagName === 'SELECT' ||
          target.isContentEditable)
      ) {
        return;
      }
      e.preventDefault();
      handleUndo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [result, handleUndo]);

  // Ctrl+J / Cmd+J toggles the in-place House command bar
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (!(e.ctrlKey || e.metaKey) || e.altKey || e.shiftKey) return;
      if (e.key.toLowerCase() !== 'j') return;
      e.preventDefault();
      if (isExpanded) {
        handleClose();
      } else {
        setIsExpanded(true);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [isExpanded, handleClose]);

  // Cleanup pending abort on unmount
  useEffect(() => {
    return () => {
      abortControllerRef.current?.abort();
    };
  }, []);

  // Close with Escape (when no inner popover is open) or click outside (when empty & no active card)
  useEffect(() => {
    if (!isExpanded) return;

    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !barState.hasOpenPopover) {
        e.stopPropagation();
        if (result) {
          handleDismissCard();
        } else {
          handleClose();
        }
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
  }, [isExpanded, isLockedOpen, barState.hasOpenPopover, result, handleClose, handleDismissCard]);

  const handleSubmitPrompt = async (
    text: string,
    attachedDocs: DocumentItem[],
    attachedFolders: FolderItem[] = []
  ) => {
    const trimmed = text.trim();
    if (!trimmed && attachedDocs.length === 0 && attachedFolders.length === 0) return;

    handleStop();
    const controller = new AbortController();
    abortControllerRef.current = controller;

    setIsRunning(true);
    setResult(null);

    try {
      const effectivePrompt =
        trimmed ||
        (attachedDocs.length > 0
          ? `Vorrei lavorare su: ${attachedDocs.map((d) => d.name).join(', ')}`
          : `Vorrei lavorare su: ${attachedFolders.map((f) => f.name).join(', ')}`);

      const res = await runInPlaceCommand(mode, effectivePrompt, {
        localHistory,
        attachedDocs,
        attachedFolders,
        previousTurn: lastTurnContext ?? undefined,
        signal: controller.signal,
      });

      if (controller.signal.aborted) return;

      setResult(res);
      if (res.kind === 'executed' || res.kind === 'confirm_destructive' || res.kind === 'clarification') {
        setLocalHistory((prev) => [
          ...prev.slice(-4),
          { role: 'user', text: effectivePrompt },
          { role: 'model', text: res.summary },
        ]);
        if ((res.kind === 'executed' || res.kind === 'confirm_destructive') && res.snapshot) {
          setLastTurnContext({
            prompt: effectivePrompt,
            summary: res.summary,
            changes: res.changes.map((c) => c.label),
            snapshot: res.snapshot,
            pendingDestructiveTitle: res.destructiveConfirmation?.title,
          });
        } else if (res.kind === 'executed' && !res.snapshot) {
          // Pure rollback completed: no further reversible turn remains
          setLastTurnContext(null);
        }
      } else {
        setLocalHistory([]);
      }
    } catch (err) {
      if (err instanceof DOMException && err.name === 'AbortError') {
        return;
      }
      setResult({
        kind: 'error',
        summary: 'Errore imprevisto durante l’elaborazione. Riprova.',
        changes: [],
        canUndo: false,
      });
    } finally {
      if (abortControllerRef.current === controller) {
        abortControllerRef.current = null;
      }
      setIsRunning(false);
    }
  };

  const handleConfirmDestructive = () => {
    if (!result?.destructiveConfirmation) return;
    const executed = confirmInPlaceDestructive(
      mode,
      result.destructiveConfirmation,
      result.snapshot
    );
    setResult(executed);
    if (executed.snapshot) {
      setLastTurnContext({
        prompt: lastTurnContext?.prompt ?? result.destructiveConfirmation.title,
        summary: executed.summary,
        changes: executed.changes.map((c) => c.label),
        snapshot: executed.snapshot,
      });
    } else {
      setLastTurnContext(null);
    }
  };

  const handleContinueInChat = () => {
    if (!result?.chatHandoff) return;
    const handoff = result.chatHandoff;
    setResult(null);
    setLastTurnContext(null);
    setLocalHistory([]);
    setIsExpanded(false);
    clearCurrentHighlights();
    openHandoffChatInNewTab(handoff);
  };

  const handleActivateLiveVoice = () => {
    handleClose();
    navigateTo('/voce-live', 'House · Voce', 'voice');
    void startVoiceSession();
  };

  const scopeLabel = mode === 'archive' ? 'Archivio' : 'Calendario';
  const suggestions =
    mode === 'archive' ? ARCHIVE_INPLACE_SUGGESTIONS : CALENDAR_INPLACE_SUGGESTIONS;

  return (
    <div
      data-floating-house-prompt="true"
      className="pointer-events-none absolute inset-x-0 bottom-4 z-40 flex justify-center px-4 sm:px-6"
    >
      {!isExpanded ? (
        <button
          ref={pillRef}
          type="button"
          onClick={() => setIsExpanded(true)}
          className="pointer-events-auto h-10 px-6 rounded-full border backdrop-blur-md flex items-center justify-center cursor-pointer transition-all duration-200 animate-modal-in bg-[#f1f3f2]/95 hover:bg-[#e3e9e6] border-[#d9dedc] hover:border-[#c4d3cc] shadow-[0_6px_20px_rgba(0,0,0,0.08)]"
          title={`Modifica ${scopeLabel} in loco con House (Ctrl+J)`}
          aria-label={`Apri barra comandi House per ${scopeLabel}`}
        >
          <span className="font-pacifico text-[20px] text-[#0f6b52] leading-none select-none">
            House
          </span>
        </button>
      ) : (
        <div
          ref={expandedWrapperRef}
          className="pointer-events-auto w-full max-w-[740px] flex flex-col gap-2.5 animate-modal-in"
        >
          {/* Compact In-Place Status / Undo / Destructive Confirm / Chat Handoff Card */}
          {hasActiveCard && (
            <div
              role={result?.kind === 'confirm_destructive' ? 'alertdialog' : 'status'}
              aria-live="polite"
              data-inplace-card={isRunning ? 'loading' : (result?.kind ?? 'idle')}
              className="w-full pr-12 animate-modal-in"
            >
              {isRunning && (
                <div className="rounded-[20px] bg-white/95 backdrop-blur-md border border-[#d6e4dd] shadow-[0_10px_28px_rgba(15,107,82,0.12)] px-4 py-3 flex items-center justify-between gap-3">
                  <div className="flex items-center gap-2.5 min-w-0">
                    <Loader2 className="w-4 h-4 animate-spin text-[#0f6b52] shrink-0" />
                    <span className="text-[13.5px] font-medium text-[#1c2421] truncate">
                      House sta aggiornando {mode === 'archive' ? 'l’Archivio' : 'il Calendario'}…
                    </span>
                  </div>
                  <button
                    type="button"
                    onClick={handleStop}
                    className="h-7 px-3 rounded-full bg-[#f1f4f2] hover:bg-[#e5ebe8] text-[12px] font-semibold text-[#47524e] cursor-pointer shrink-0 transition-colors"
                  >
                    Interrompi
                  </button>
                </div>
              )}

              {!isRunning && result?.kind === 'executed' && (
                <div className="rounded-[20px] bg-white border border-[#b9dac9] shadow-[0_12px_32px_rgba(15,107,82,0.14)] px-4 py-3">
                  <div className="flex items-start justify-between gap-3">
                    <div className="flex items-start gap-2.5 min-w-0">
                      <CheckCircle2 className="w-[18px] h-[18px] text-[#0f6b52] shrink-0 mt-0.5" />
                      <p className="text-[13.5px] font-semibold text-[#141414] leading-snug min-w-0">
                        {result.summary}
                      </p>
                    </div>

                    <div className="flex items-center gap-1.5 shrink-0">
                      {result.canUndo && result.snapshot && (
                        <button
                          type="button"
                          data-ripple="emerald"
                          onClick={handleUndo}
                          data-inplace-undo="true"
                          className="inline-flex items-center gap-1.5 h-8 px-3 rounded-full bg-[#edf5f1] hover:bg-[#def0e5] border border-[#c2dfd0] text-[#0f6b52] text-[12.5px] font-semibold cursor-pointer transition-colors"
                          title="Annulla modifiche appena applicate (Ctrl+Z)"
                        >
                          <RotateCcw className="w-3.5 h-3.5" />
                          <span>Annulla</span>
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={handleDismissCard}
                        className="w-7 h-7 rounded-full hover:bg-[#f1f3f2] flex items-center justify-center text-[#6b7270] hover:text-[#141414] cursor-pointer transition-colors"
                        aria-label="Chiudi riepilogo modifica"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                </div>
              )}

              {!isRunning &&
                result?.kind === 'confirm_destructive' &&
                result.destructiveConfirmation && (
                  <div className="rounded-[20px] bg-white border border-red-200 shadow-[0_14px_36px_rgba(185,28,28,0.16)] overflow-hidden">
                    <div className="px-4 py-3 bg-red-50/75 border-b border-red-100 flex items-start justify-between gap-3">
                      <div className="flex items-start gap-2.5 min-w-0">
                        <AlertTriangle className="w-[18px] h-[18px] text-red-600 shrink-0 mt-0.5" />
                        <div className="min-w-0">
                          <p className="text-[14px] font-semibold text-[#1c1c1c] leading-snug">
                            {result.destructiveConfirmation.title}
                          </p>
                          <p className="text-[12.5px] text-red-800/90 mt-0.5 leading-snug">
                            {result.destructiveConfirmation.warning}
                          </p>
                        </div>
                      </div>
                      <button
                        type="button"
                        onClick={handleDismissCard}
                        className="w-7 h-7 rounded-full hover:bg-red-100/70 flex items-center justify-center text-red-700/70 hover:text-red-900 cursor-pointer shrink-0 transition-colors"
                        aria-label="Annulla conferma eliminazione"
                      >
                        <X className="w-3.5 h-3.5" />
                      </button>
                    </div>

                    {result.destructiveConfirmation.items.length > 0 && (
                      <div className="px-4 py-2.5 max-h-[155px] overflow-y-auto divide-y divide-[#f2f4f3]">
                        {result.destructiveConfirmation.items.map((item) => (
                          <div
                            key={item.id}
                            className="py-1.5 flex items-center justify-between gap-2 text-[12.5px]"
                          >
                            <div className="flex items-center gap-2 min-w-0">
                              {result.destructiveConfirmation?.kind ===
                              'delete_calendar_events_bulk' ? (
                                <CalendarDays className="w-3.5 h-3.5 text-red-500 shrink-0" />
                              ) : item.sublabel === 'Sottocartella' ? (
                                <FolderOpen className="w-3.5 h-3.5 text-red-500 shrink-0" />
                              ) : (
                                <FileText className="w-3.5 h-3.5 text-red-500 shrink-0" />
                              )}
                              <span className="font-medium text-[#1c1c1c] truncate">
                                {item.label}
                              </span>
                            </div>
                            {item.sublabel && (
                              <span className="text-[11.5px] text-[#6b7270] shrink-0">
                                {item.sublabel}
                              </span>
                            )}
                          </div>
                        ))}
                      </div>
                    )}

                    <div className="px-4 py-2.5 bg-[#fafafa] border-t border-[#efefef] flex items-center justify-end gap-2">
                      <button
                        type="button"
                        onClick={handleDismissCard}
                        data-inplace-cancel-delete="true"
                        className="h-8 px-3.5 rounded-full bg-white hover:bg-[#f2f4f3] border border-[#dce2df] text-[12.5px] font-semibold text-[#3f4744] cursor-pointer transition-colors"
                      >
                        {result.destructiveConfirmation.preparatoryChanges &&
                        result.destructiveConfirmation.preparatoryChanges.length > 0
                          ? 'Annulla tutto'
                          : 'Annulla'}
                      </button>
                      <button
                        type="button"
                        onClick={handleConfirmDestructive}
                        data-inplace-confirm-delete="true"
                        className="inline-flex items-center gap-1.5 h-8 px-4 rounded-full bg-red-600 hover:bg-red-700 text-white text-[12.5px] font-semibold cursor-pointer shadow-xs transition-colors"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                        <span>Conferma eliminazione</span>
                      </button>
                    </div>
                  </div>
                )}

              {!isRunning && result?.kind === 'handoff_chat' && result.chatHandoff && (
                <div className="rounded-[20px] bg-white border border-[#d6e4dd] shadow-[0_12px_32px_rgba(15,107,82,0.12)] px-4 py-3 space-y-2.5">
                  <div className="flex items-start justify-between gap-3">
                    <div className="space-y-1 min-w-0">
                      <div className="inline-flex items-center gap-1.5 text-[11px] font-semibold uppercase tracking-wide text-[#0f6b52]">
                        <Sparkles className="w-3 h-3" />
                        <span>Risposta rapida · Barra di modifica {scopeLabel}</span>
                      </div>
                      <p className="text-[13.5px] text-[#1c1c1c] leading-relaxed">
                        {result.chatHandoff.shortAnswer}
                      </p>
                      <p className="text-[12px] text-[#64706b] leading-snug">
                        {result.chatHandoff.reason ||
                          'Per approfondire o consultare i dettagli dei documenti, continua in una chat dedicata.'}
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={handleDismissCard}
                      className="w-7 h-7 rounded-full hover:bg-[#f1f3f2] flex items-center justify-center text-[#6b7270] hover:text-[#141414] cursor-pointer shrink-0 transition-colors"
                      aria-label="Chiudi suggerimento chat"
                    >
                      <X className="w-3.5 h-3.5" />
                    </button>
                  </div>

                  <div className="flex items-center justify-between gap-2 pt-1 border-t border-[#eef2f0]">
                    <span className="text-[11.5px] text-[#737d79] truncate">
                      {result.chatHandoff.attachedDocs && result.chatHandoff.attachedDocs.length > 0
                        ? `Fonti pronte: ${result.chatHandoff.attachedDocs
                            .slice(0, 2)
                            .map((d) => d.name)
                            .join(', ')}${
                            result.chatHandoff.attachedDocs.length > 2
                              ? ` +${result.chatHandoff.attachedDocs.length - 2}`
                              : ''
                          }`
                        : 'Apre una nuova scheda chat senza perdere questa schermata'}
                    </span>
                    <button
                      type="button"
                      data-ripple="light"
                      onClick={handleContinueInChat}
                      data-inplace-continue-chat="true"
                      className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[12.5px] font-semibold cursor-pointer shrink-0 shadow-xs transition-colors"
                    >
                      <MessageSquarePlus className="w-3.5 h-3.5" />
                      <span>Continua in una chat a parte</span>
                      <ArrowUpRight className="w-3.5 h-3.5" />
                    </button>
                  </div>
                </div>
              )}

              {!isRunning && result?.kind === 'clarification' && (
                <div className="rounded-[20px] bg-white border border-[#d6e4dd] shadow-[0_10px_28px_rgba(0,0,0,0.09)] px-4 py-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <Sparkles className="w-4 h-4 text-[#0f6b52] shrink-0 mt-0.5" />
                    <p className="text-[13.5px] text-[#1c1c1c] leading-snug">{result.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDismissCard}
                    className="w-7 h-7 rounded-full hover:bg-[#f1f3f2] flex items-center justify-center text-[#6b7270] hover:text-[#141414] cursor-pointer shrink-0 transition-colors"
                    aria-label="Chiudi domanda"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}

              {!isRunning && result?.kind === 'error' && (
                <div className="rounded-[20px] bg-white border border-amber-200 shadow-[0_10px_26px_rgba(0,0,0,0.08)] px-4 py-3 flex items-start justify-between gap-3">
                  <div className="flex items-start gap-2.5 min-w-0">
                    <AlertTriangle className="w-4 h-4 text-amber-600 shrink-0 mt-0.5" />
                    <p className="text-[13.5px] text-[#1c1c1c] leading-snug">{result.summary}</p>
                  </div>
                  <button
                    type="button"
                    onClick={handleDismissCard}
                    className="w-7 h-7 rounded-full hover:bg-[#f1f3f2] flex items-center justify-center text-[#6b7270] hover:text-[#141414] cursor-pointer shrink-0 transition-colors"
                    aria-label="Chiudi errore"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              )}
            </div>
          )}

          {/* Prompt Bar + Close Button Row */}
          <div className="w-full flex items-end gap-2">
            <div className="flex-1 min-w-0">
              <PromptBar
                maxLines={5}
                autoFocus
                customSuggestions={suggestions}
                externalBusy={isRunning}
                onExternalStop={handleStop}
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
          <p className="pr-12 text-center text-[11px] text-[#737c79] select-none">
            House è un’AI e può commettere errori: verifica sempre le modifiche applicate.
          </p>
        </div>
      )}
    </div>
  );
};
