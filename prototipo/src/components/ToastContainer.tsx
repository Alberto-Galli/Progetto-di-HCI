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

  if (toasts.length === 0) return null;

  return (
    <div
      className={`fixed left-4 z-50 flex flex-col gap-2 max-w-[360px] pointer-events-none transition-all ${
        undoToast ? 'bottom-[78px]' : 'bottom-4'
      }`}
      aria-live="polite"
    >
      {toasts.map((toast) => {
        const style = TONE_STYLES[toast.tone];
        return (
          <div
            key={toast.id}
            className={`pointer-events-auto animate-toast-in flex items-center gap-2.5 px-4 py-2.5 rounded-full border shadow-[0_10px_28px_rgba(0,0,0,0.14)] text-[13.5px] font-medium ${style.container}`}
          >
            {style.icon}
            <span className="leading-snug flex-1">{toast.message}</span>
            <button
              type="button"
              onClick={() => dismissToast(toast.id)}
              className="w-5 h-5 rounded-full flex items-center justify-center opacity-70 hover:opacity-100 cursor-pointer shrink-0"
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
