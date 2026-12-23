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
      data-undo-toast="true"
      data-toast-exiting={undoToast.exiting ? 'true' : 'false'}
      className={`fixed bottom-4 left-4 z-[55] max-w-[390px] w-[min(390px,calc(100vw-2rem))] will-change-transform ${
        undoToast.exiting
          ? 'pointer-events-none animate-toast-out'
          : 'pointer-events-auto animate-toast-in'
      }`}
    >
      <div className="relative overflow-hidden rounded-[18px] bg-[#141414] text-white border border-white/10 shadow-[0_10px_28px_rgba(0,0,0,0.16)]">
        <div className="flex items-center gap-2.5 px-4 py-2.5">
          <Trash2 className="w-4 h-4 text-[#fca5a5] shrink-0" />

          <p className="text-[13.5px] font-medium text-white/95 leading-snug flex-1 min-w-0 truncate">
            {undoToast.message}
          </p>

          <button
            type="button"
            onClick={executeUndo}
            className="inline-flex items-center gap-1.5 h-7 px-3 rounded-full bg-[#28b28d] hover:bg-[#229a7a] text-white text-[12.5px] font-semibold cursor-pointer shrink-0 transition-colors"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            <span>Annulla</span>
          </button>

          <button
            type="button"
            onClick={dismissUndoToast}
            className="w-6 h-6 rounded-full hover:bg-white/12 flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer shrink-0 transition-colors"
            aria-label="Chiudi avviso annulla"
          >
            <X className="w-3.5 h-3.5" />
          </button>
        </div>

        {/* Smooth 5-second shrinking progress bar */}
        <div className="h-[2.5px] w-full bg-white/10">
          <div className="h-full w-full bg-[#28b28d] animate-undo-countdown" />
        </div>
      </div>
    </div>
  );
};
