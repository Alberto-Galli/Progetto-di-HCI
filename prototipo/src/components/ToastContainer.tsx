import React from 'react';
import { CheckCircle2, Info, AlertTriangle, X } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import type { ToastTone } from '../types/app';

const TONE_STYLES: Record<ToastTone, { container: string; icon: React.ReactNode }> = {
  success: {
    container: 'bg-[#0f6b52] text-white border-[#0c5944]',
    icon: <CheckCircle2 className="w-4 h-4 text-[#89f58b] shrink-0" />,
  },
  info: {
    container: 'bg-[#141414] text-white border-white/10',
    icon: <Info className="w-4 h-4 text-[#5eead4] shrink-0" />,
  },
  warning: {
    container: 'bg-[#fff2c9] text-[#5c4300] border-[#e8d28d]',
    icon: <AlertTriangle className="w-4 h-4 text-[#b47b00] shrink-0" />,
  },
};

export const ToastContainer: React.FC = () => {
  const { toasts, dismissToast, undoToast } = useAppState();

  return (
    <div
      className={`fixed left-4 z-50 flex flex-col items-start gap-2 max-w-[390px] pointer-events-none transition-[bottom] duration-200 ease-out ${
        undoToast && !undoToast.exiting ? 'bottom-[74px]' : 'bottom-4'
      }`}
      aria-live="polite"
      aria-atomic="false"
    >
      {toasts.map((toast) => {
        const style = TONE_STYLES[toast.tone];
        const isWarning = toast.tone === 'warning';
        return (
          <div
            key={toast.id}
            role={isWarning ? 'alert' : 'status'}
            aria-atomic="true"
            data-toast-group={toast.groupKey || undefined}
            data-toast-exiting={toast.exiting ? 'true' : 'false'}
            className={`flex items-center gap-2.5 px-4 py-2.5 rounded-[18px] border shadow-[0_10px_28px_rgba(0,0,0,0.16)] text-[13.5px] font-medium will-change-transform ${
              toast.exiting
                ? 'pointer-events-none animate-toast-out'
                : 'pointer-events-auto animate-toast-in'
            } ${style.container}`}
          >
            {style.icon}
            <span className="leading-snug flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className={`w-6 h-6 rounded-full flex items-center justify-center opacity-75 hover:opacity-100 cursor-pointer shrink-0 transition-colors ${
                isWarning ? 'hover:bg-black/10' : 'hover:bg-white/15'
              }`}
              aria-label="Chiudi notifica"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        );
      })}
    </div>
  );
};
