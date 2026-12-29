import React, { useEffect, useState } from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

export const UndoToast: React.FC = () => {
  const { undoToast, executeUndo, dismissUndoToast, pauseUndoToast, resumeUndoToast } =
    useAppState();
  const [isPaused, setIsPaused] = useState(false);

  useEffect(() => {
    setIsPaused(false);
  }, [undoToast?.id]);

  // Allow Ctrl+Z / Cmd+Z to trigger Undo when UndoToast is visible (outside text inputs)
  useEffect(() => {
    if (!undoToast || undoToast.exiting) return;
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
      executeUndo();
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [undoToast, executeUndo]);

  const handlePause = () => {
    setIsPaused(true);
    pauseUndoToast();
  };

  const handleResume = () => {
    setIsPaused(false);
    resumeUndoToast();
  };

  // Permanently mounted live region so screen readers reliably announce deletions
  return (
    <div
      role="status"
      aria-live="polite"
      aria-atomic="true"
      className="fixed bottom-4 left-4 z-[55] max-w-[390px] w-[min(390px,calc(100vw-2rem))] pointer-events-none"
    >
      {undoToast && (
        <div
          key={undoToast.id}
          data-undo-toast="true"
          data-toast-exiting={undoToast.exiting ? 'true' : 'false'}
          onMouseEnter={handlePause}
          onMouseLeave={handleResume}
          onFocus={handlePause}
          onBlur={handleResume}
          className={`will-change-transform ${
            undoToast.exiting
              ? 'pointer-events-none animate-toast-out'
              : 'pointer-events-auto animate-toast-in'
          }`}
        >
          <div className="relative overflow-hidden rounded-[18px] bg-[#141414] text-white border border-white/10 shadow-[0_10px_28px_rgba(0,0,0,0.16)]">
            <div className="flex items-center gap-2.5 px-4 py-2.5">
              <Trash2 className="w-4 h-4 text-[#fca5a5] shrink-0" aria-hidden="true" />

              <p className="text-[13.5px] font-medium text-white/95 leading-snug flex-1 min-w-0 line-clamp-2">
                {undoToast.message}
              </p>

              <button
                type="button"
                onClick={executeUndo}
                className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-white text-[12.5px] font-semibold cursor-pointer shrink-0 transition-colors"
                title="Annulla eliminazione (Ctrl+Z)"
              >
                <RotateCcw className="w-3.5 h-3.5" aria-hidden="true" />
                <span>Annulla</span>
              </button>

              <button
                type="button"
                onClick={dismissUndoToast}
                className="w-6 h-6 rounded-full hover:bg-white/15 flex items-center justify-center opacity-75 hover:opacity-100 cursor-pointer shrink-0 transition-colors"
                aria-label="Chiudi avviso annulla"
              >
                <X className="w-3.5 h-3.5" aria-hidden="true" />
              </button>
            </div>

            {/* Smooth 5-second shrinking progress bar (pauses on hover/focus) */}
            <div className="h-[2.5px] w-full bg-white/10">
              <div
                className="h-full w-full bg-[#28b28d] animate-undo-countdown"
                style={{ animationPlayState: isPaused ? 'paused' : 'running' }}
              />
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
