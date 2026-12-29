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
  ariaLabel = 'Tieni premuto 3 secondi per eliminare, oppure premi Invio due volte da tastiera',
  title = 'Tieni premuto 3 secondi (o premi Invio due volte da tastiera) per eliminare',
}) => {
  const [progress, setProgress] = useState(0); // 0..1
  const [isHolding, setIsHolding] = useState(false);
  const [isKeyboardArmed, setIsKeyboardArmed] = useState(false);

  const rafRef = useRef<number | null>(null);
  const armTimerRef = useRef<number | null>(null);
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

  const disarmKeyboard = useCallback(() => {
    if (armTimerRef.current !== null) {
      window.clearTimeout(armTimerRef.current);
      armTimerRef.current = null;
    }
    setIsKeyboardArmed(false);
  }, []);

  useEffect(() => {
    return () => {
      if (rafRef.current !== null) {
        window.cancelAnimationFrame(rafRef.current);
      }
      if (armTimerRef.current !== null) {
        window.clearTimeout(armTimerRef.current);
      }
    };
  }, []);

  const startHold = (e: React.PointerEvent<HTMLButtonElement>) => {
    if (e.pointerType === 'mouse' && e.button !== 0) return;
    e.preventDefault();
    e.stopPropagation();

    disarmKeyboard();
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

  const handleKeyDown = (e: React.KeyboardEvent<HTMLButtonElement>) => {
    if (e.key === 'Escape' && isKeyboardArmed) {
      e.preventDefault();
      e.stopPropagation();
      disarmKeyboard();
      return;
    }
    if (e.key === 'Enter' || e.key === ' ') {
      e.preventDefault();
      e.stopPropagation();
      if (!isKeyboardArmed) {
        setIsKeyboardArmed(true);
        if (armTimerRef.current !== null) window.clearTimeout(armTimerRef.current);
        armTimerRef.current = window.setTimeout(() => {
          armTimerRef.current = null;
          setIsKeyboardArmed(false);
        }, 4000);
      } else {
        disarmKeyboard();
        onCompleteRef.current();
      }
    }
  };

  const remainingSeconds = Math.max(1, Math.ceil(((1 - progress) * durationMs) / 1000));
  const label = isKeyboardArmed
    ? 'Premi ancora per eliminare'
    : isHolding
      ? `Tieni premuto (${remainingSeconds}s)...`
      : idleLabel;

  const armedColors = isKeyboardArmed
    ? 'border-red-700 bg-red-700 hover:bg-red-800 text-white'
    : 'border-red-400 bg-red-50 hover:bg-red-100 text-red-700';

  const baseClass =
    variant === 'modal'
      ? `relative overflow-hidden h-9 px-4 rounded-full border ${armedColors} text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer select-none touch-none`
      : variant === 'compact'
        ? `relative overflow-hidden h-8 px-3.5 rounded-full border ${armedColors} text-[13px] font-semibold inline-flex items-center justify-center gap-1.5 cursor-pointer select-none touch-none`
        : `relative overflow-hidden w-full flex items-center gap-2 px-2.5 py-2 rounded-[9px] text-[13px] font-medium ${
            isKeyboardArmed
              ? 'bg-red-700 text-white'
              : 'text-red-700 hover:bg-red-50'
          } cursor-pointer select-none touch-none text-left`;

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
      onKeyDown={handleKeyDown}
      onBlur={disarmKeyboard}
      onClick={(e) => {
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
        className="pointer-events-none absolute inset-y-0 left-0 bg-red-700/90 transition-none"
        style={{ width: `${progress * 100}%` }}
      />

      <span
        className={`relative z-10 inline-flex items-center gap-2 transition-colors ${
          progress > 0.35 || isKeyboardArmed ? 'text-white' : ''
        }`}
      >
        <Trash2 className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
        <span className="truncate">{label}</span>
      </span>

      <span className="sr-only" role="status" aria-live="polite">
        {isKeyboardArmed
          ? 'Premi di nuovo Invio o Spazio per confermare eliminazione, oppure Escape per annullare.'
          : ''}
      </span>
    </button>
  );
};
