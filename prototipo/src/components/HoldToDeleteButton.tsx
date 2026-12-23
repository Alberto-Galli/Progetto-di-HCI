import React, { useCallback, useEffect, useRef, useState } from 'react';
import { Trash2 } from 'lucide-react';

interface HoldToDeleteButtonProps {
  durationMs?: number;
  idleLabel?: string;
  onComplete: () => void;
  variant?: 'menu' | 'modal' | 'compact';
  ariaLabel?: string;
  title?: string;
}

export const HoldToDeleteButton: React.FC<HoldToDeleteButtonProps> = ({
  durationMs = 3000,
  idleLabel = 'Elimina (tieni 3s)',
  onComplete,
  variant = 'menu',
  ariaLabel = 'Tieni premuto 3 secondi per eliminare',
  title = 'Tieni premuto 3 secondi per eliminare',
}) => {
  const [progress, setProgress] = useState(0); // 0..1
  const [isHolding, setIsHolding] = useState(false);

  const rafRef = useRef<number | null>(null);
  const startTimeRef = useRef<number>(0);
  const completedRef = useRef<boolean>(false);
  const onCompleteRef = useRef(onComplete);
  onCompleteRef.current = onComplete;

  const cancelHold = useCallback(() => {
    if (rafRef.current !== null) {
      window.cancelAnimationFrame(rafRef.current);
      rafRef.current = null;
    }
    setIsHolding(false);
    setProgress(0);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
    };
  }, []);

  const startHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    // Only primary mouse button or touch/pen
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    cancelHold();
    completedRef.current = false;
    setIsHolding(true);
    startTimeRef.current = performance.now();

    const tick = (now: number) => {
      const elapsed = now - startTimeRef.current;
      const ratio = Math.min(1, elapsed / durationMs);
      setProgress(ratio);

      if (ratio >= 1) {
        rafRef.current = null;
        completedRef.current = true;
        setIsHolding(false);
        setProgress(0);
        onCompleteRef.current();
        return;
      }

      rafRef.current = window.requestAnimationFrame(tick);
    };

    rafRef.current = window.requestAnimationFrame(tick);
  };

  const handleRelease = (e: React.PointerEvent<HTMLButtonElement>) => {
    e.stopPropagation();
    if (!completedRef.current) {
      cancelHold();
    }
  };

  const remainingSeconds = Math.max(1, Math.ceil(((1 - progress) * durationMs) / 1000));
  const label = isHolding ? `Tieni premuto (${remainingSeconds}s)...` : idleLabel;

  const baseClass =
    variant === 'modal'
      ? 'relative overflow-hidden h-9 px-4 rounded-full border border-red-200 bg-red-50 hover:bg-red-100 text-red-600 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer select-none touch-none'
      : variant === 'compact'
        ? 'relative overflow-hidden h-8 px-3.5 rounded-full border border-red-200/80 bg-red-50 hover:bg-red-100 text-red-600 text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer select-none touch-none'
        : 'relative overflow-hidden w-full flex items-center gap-2 px-2.5 py-2 rounded-[9px] text-[13px] font-medium text-red-600 hover:bg-red-50 cursor-pointer select-none touch-none text-left';

  return (
    <button
      type="button"
      draggable={false}
      onDragStart={(e) => {
        e.preventDefault();
        e.stopPropagation();
      }}
      onPointerDown={startHold}
      onPointerUp={handleRelease}
      onPointerLeave={handleRelease}
      onPointerCancel={handleRelease}
      onClick={(e) => {
        // Prevent single click from bubbling or triggering anything
        e.preventDefault();
        e.stopPropagation();
      }}
      aria-label={ariaLabel}
      title={title}
      className={baseClass}
    >
      {/* Progressive Red Fill Bar (0% -> 100%) */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 bg-red-600/85 transition-none"
        style={{ width: `${progress * 100}%` }}
      />

      <span
        className={`relative z-10 inline-flex items-center gap-2 transition-colors ${
          progress > 0.35 ? 'text-white' : ''
        }`}
      >
        <Trash2 className="w-3.5 h-3.5 shrink-0" />
        <span className="truncate">{label}</span>
      </span>
    </button>
  );
};
