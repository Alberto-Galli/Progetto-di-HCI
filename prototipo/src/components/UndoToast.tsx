import React from 'react';
import { RotateCcw, Trash2, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

export const UndoToast: React.FC = () => {
  const { undoToast, executeUndo, dismissUndoToast } = useAppState();

  if (!undoToast) return null;

  return (
    <div
      key={undoToast.id}
      role="status"
      aria-live="polite"
      className="fixed bottom-5 left-5 z-[55] max-w-[390px] w-[min(390px,calc(100vw-2.5rem))] animate-toast-in"
    >
      <div className="relative overflow-hidden rounded-2xl bg-[#161c1a] text-white border border-white/12 shadow-[0_14px_40px_rgba(0,0,0,0.26)]">
        <div className="flex items-center gap-3 px-4 py-3">
          <span className="w-8 h-8 rounded-full bg-white/10 flex items-center justify-center text-[#fca5a5] shrink-0">
            <Trash2 className="w-4 h-4" />
          </span>

          <p className="text-[13.5px] font-medium text-white/95 leading-snug flex-1 min-w-0 truncate">
            {undoToast.message}
          </p>

          <button
            type="button"
            onClick={executeUndo}
            className="inline-flex items-center gap-1.5 h-8 px-3.5 rounded-full bg-[#28b28d] hover:bg-[#229a7a] text-white text-[13px] font-semibold cursor-pointer shrink-0 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Annulla</span>
          </button>

          <button
            type="button"
            onClick={dismissUndoToast}
            className="w-7 h-7 rounded-full hover:bg-white/12 flex items-center justify-center text-white/65 hover:text-white cursor-pointer shrink-0"
            aria-label="Chiudi avviso annulla"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Smooth 5-second shrinking progress bar */}
        <div className="h-[3px] w-full bg-white/10">
          <div className="h-full w-full bg-[#28b28d] animate-undo-countdown" />
        </div>
      </div>
    </div>
  );
};
