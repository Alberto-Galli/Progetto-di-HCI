import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowLeft,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Plus,
  Paperclip,
  MapPin,
  Loader2,
  Sparkles,
  Repeat,
} from 'lucide-react';
import { useAppState } from '../context/AppStateContext';
import { FloatingHousePrompt } from '../components/FloatingHousePrompt';
import {
  formatHour24,
  formatItalianLongDate,
  formatItalianShortDate,
  formatRecurrenceLabel,
  formatShortMonthYear,
  formatTime24,
  formatTimeRange24,
  getContrastTextColor,
  getDefaultEndTime,
  getTodayIso,
  getWeekDays,
  minutesToTime,
  timeToMinutes,
  toIsoDate,
  WEEKDAYS_SHORT_IT,
} from '../agent/calendarUtils';
import type { CalendarEvent } from '../types/app';

function isRecurringEvent(ev: CalendarEvent): boolean {
  return Boolean((ev.recurrence && ev.recurrence.frequency !== 'none') || ev.recurrenceGroupId);
}

const HOURS_24 = Array.from({ length: 24 }, (_, h) => h);
const WEEK_HOUR_HEIGHT = 64; // px per hour row so events span their true full duration
const AGENDA_CHUNK_SIZE = 12;

interface PositionedWeekEvent {
  event: CalendarEvent;
  topPx: number;
  heightPx: number;
  colIndex: number;
  colCount: number;
  zIndex: number;
}

/**
 * Computes full-duration vertical geometry + true multi-column overlap lanes:
 * - Each event spans its exact temporal duration (startTime -> endTime).
 * - Concurrent events (2, 3, or more) sit side-by-side in equal lanes without occlusion.
 */
function layoutDayTimedEvents(dayEvents: CalendarEvent[]): PositionedWeekEvent[] {
  const items = dayEvents
    .filter((e) => !e.isAllDay && e.startTime)
    .map((event) => {
      const startMin = timeToMinutes(event.startTime || '09:00');
      const endMin = event.endTime
        ? Math.max(startMin + 30, timeToMinutes(event.endTime))
        : startMin + 60;
      const duration = endMin - startMin;
      const startHour = Math.floor(startMin / 60);
      return { event, startMin, endMin, duration, startHour };
    })
    .sort((a, b) => a.startMin - b.startMin || b.duration - a.duration);

  const visited = new Set<number>();
  const clusters: Array<typeof items> = [];

  const overlaps = (a: (typeof items)[number], b: (typeof items)[number]) =>
    a.startMin < b.endMin && b.startMin < a.endMin;

  for (let i = 0; i < items.length; i++) {
    if (visited.has(i)) continue;
    const clusterIndices: number[] = [];
    const queue = [i];
    visited.add(i);
    while (queue.length > 0) {
      const curr = queue.shift()!;
      clusterIndices.push(curr);
      for (let j = 0; j < items.length; j++) {
        if (!visited.has(j) && overlaps(items[curr], items[j])) {
          visited.add(j);
          queue.push(j);
        }
      }
    }
    clusters.push(clusterIndices.map((idx) => items[idx]));
  }

  const positioned: PositionedWeekEvent[] = [];

  for (const cluster of clusters) {
    const sorted = [...cluster].sort(
      (a, b) => a.startMin - b.startMin || b.duration - a.duration
    );
    const laneEnds: number[] = [];
    const assigned = sorted.map((it) => {
      let colIndex = laneEnds.findIndex((end) => end <= it.startMin);
      if (colIndex === -1) {
        colIndex = laneEnds.length;
        laneEnds.push(it.endMin);
      } else {
        laneEnds[colIndex] = it.endMin;
      }
      return { it, colIndex };
    });
    const colCount = Math.max(1, laneEnds.length);

    assigned.forEach(({ it, colIndex }, idx) => {
      positioned.push({
        event: it.event,
        topPx: (it.startMin / 60) * WEEK_HOUR_HEIGHT,
        heightPx: Math.max(28, (it.duration / 60) * WEEK_HOUR_HEIGHT - 2),
        colIndex,
        colCount,
        zIndex: 10 + idx,
      });
    });
  }

  return positioned;
}

/**
 * Sorts events within a single day strictly by chronological start time
 * (all-day events at 00:00 first, then ascending by startTime, then endTime).
 */
function sortDayEventsChronologically(dayEvents: CalendarEvent[]): CalendarEvent[] {
  return [...dayEvents].sort((a, b) => {
    const aMin = a.isAllDay || !a.startTime ? -1 : timeToMinutes(a.startTime);
    const bMin = b.isAllDay || !b.startTime ? -1 : timeToMinutes(b.startTime);
    if (aMin !== bMin) return aMin - bMin;
    const aEnd = a.endTime ? timeToMinutes(a.endTime) : aMin + 60;
    const bEnd = b.endTime ? timeToMinutes(b.endTime) : bMin + 60;
    if (aEnd !== bEnd) return aEnd - bEnd;
    return a.title.localeCompare(b.title, 'it');
  });
}

function formatAgendaDateLabel(ev: CalendarEvent): string {
  const base = formatItalianShortDate(ev.date);
  if (ev.isAllDay || !ev.startTime) return `${base} · Tutto il giorno`;
  return `${base} · ${formatTime24(ev.startTime)}`;
}

/**
 * Independently scrollable "In programma" list with progressive chunk loading
 * triggered via IntersectionObserver only when the user scrolls to the bottom.
 */
const ChunkedAgendaList: React.FC<{
  events: CalendarEvent[];
  selectedDay: string | null;
  highlightedEventIds?: string[];
  onSelectEvent: (ev: CalendarEvent) => void;
}> = ({ events, selectedDay, highlightedEventIds = [], onSelectEvent }) => {
  const scrollContainerRef = useRef<HTMLDivElement | null>(null);
  const sentinelRef = useRef<HTMLDivElement | null>(null);
  const [visibleCount, setVisibleCount] = useState(AGENDA_CHUNK_SIZE);
  const [isLoadingMore, setIsLoadingMore] = useState(false);
  const loadingLockRef = useRef(false);

  const hasMore = visibleCount < events.length;
  const visibleEvents = useMemo(
    () => events.slice(0, visibleCount),
    [events, visibleCount]
  );

  // Trigger next chunk load only when sentinel enters the bottom of the scroll container
  useEffect(() => {
    const root = scrollContainerRef.current;
    const sentinel = sentinelRef.current;
    if (!root || !sentinel || !hasMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        const entry = entries[0];
        if (entry?.isIntersecting && !loadingLockRef.current) {
          loadingLockRef.current = true;
          setVisibleCount((prev) => Math.min(events.length, prev + AGENDA_CHUNK_SIZE));
          setIsLoadingMore(false);
          loadingLockRef.current = false;
        }
      },
      {
        root,
        rootMargin: '0px 0px 24px 0px',
        threshold: 0.1,
      }
    );

    observer.observe(sentinel);
    return () => observer.disconnect();
  }, [hasMore, events.length, visibleCount]);

  if (events.length === 0) {
    return (
      <div className="flex-1 min-h-0 calendar-always-scroll flex items-center justify-center text-center px-4">
        <p className="text-[14px] text-[#616161]">Nessun evento futuro in programma.</p>
      </div>
    );
  }

  return (
    <div
      ref={scrollContainerRef}
      className="flex-1 min-h-0 calendar-always-scroll pr-1.5 pb-16 space-y-2.5"
    >
      {visibleEvents.map((ev) => {
        const isAiHighlighted = highlightedEventIds.includes(ev.id);
        const isHighlighted = ev.date === selectedDay || isAiHighlighted;
        return (
          <div
            key={ev.id}
            data-agenda-event-id={ev.id}
            data-highlighted={isAiHighlighted ? 'true' : 'false'}
            onClick={() => onSelectEvent(ev)}
            role="button"
            tabIndex={0}
            onKeyDown={(e) => {
              if (e.key === 'Enter' || e.key === ' ') onSelectEvent(ev);
            }}
            className={`flex items-start gap-3 p-3 rounded-[16px] cursor-pointer transition-all border ${
              isAiHighlighted
                ? 'bg-[#e3f4ec] border-[#0f6b52] ring-2 ring-[#0f6b52]/35 shadow-[0_4px_16px_rgba(15,107,82,0.14)]'
                : isHighlighted
                  ? 'bg-white border-[#0f6b52]/30 shadow-xs'
                  : 'bg-white/80 hover:bg-white border-transparent hover:border-[#e6e6e6]'
            }`}
          >
            <span
              className="w-1.5 self-stretch rounded-full shrink-0"
              style={{ backgroundColor: ev.color }}
            />
            <div className="min-w-0 flex-1">
              <div className="flex items-center justify-between gap-2">
                <p
                  className="text-[11.5px] font-semibold uppercase tracking-wide text-[#0f6b52] truncate"
                  title={`${formatItalianLongDate(ev.date)} · ${formatTimeRange24(ev.startTime, ev.endTime, ev.isAllDay)}`}
                >
                  {formatAgendaDateLabel(ev)}
                </p>
                <div className="flex items-center gap-1 shrink-0">
                  {isRecurringEvent(ev) && (
                    <span
                      className="inline-flex items-center justify-center w-4 h-4 rounded-full bg-[#f0f4f2] text-[#0f6b52]"
                      title={formatRecurrenceLabel(ev.recurrence)}
                      aria-label="Evento ricorrente"
                    >
                      <Repeat className="w-2.5 h-2.5" />
                    </span>
                  )}
                  {ev.isAutoGenerated && (
                    <span
                      className="inline-flex items-center gap-0.5 px-1.5 py-0.5 rounded-full bg-[#edf5f1] text-[#0f6b52] text-[10px] font-semibold shrink-0"
                      title="Evento creato automaticamente dal documento caricato"
                    >
                      <Sparkles className="w-2.5 h-2.5 shrink-0" />
                      <span>Auto</span>
                    </span>
                  )}
                </div>
              </div>
              <p
                lang="it"
                className="text-[14px] font-semibold text-[#141414] mt-0.5 leading-snug event-title-wrap"
              >
                {ev.title}
              </p>
              <div className="flex items-center gap-2 mt-1 text-[12px] text-[#616161] truncate">
                {ev.location ? (
                  <span className="inline-flex items-center gap-1 truncate">
                    <MapPin className="w-3 h-3 shrink-0" />
                    <span className="truncate">{ev.location}</span>
                  </span>
                ) : (
                  <span className="truncate">{ev.subtitle}</span>
                )}
                {ev.attachments && ev.attachments.length > 0 && (
                  <span className="inline-flex items-center gap-0.5 text-[#0f6b52] shrink-0">
                    <Paperclip className="w-3 h-3" />
                    {ev.attachments.length}
                  </span>
                )}
              </div>
            </div>
          </div>
        );
      })}

      {/* Sentinel for progressive chunk loading */}
      {hasMore ? (
        <div
          ref={sentinelRef}
          className="py-3 flex items-center justify-center gap-2 text-[12.5px] font-medium text-[#616161]"
        >
          {isLoadingMore ? (
            <>
              <Loader2 className="w-3.5 h-3.5 animate-spin text-[#0f6b52]" />
              Caricamento altri eventi...
            </>
          ) : (
            <span>Scorri per caricare altri eventi ({events.length - visibleCount} rimanenti)</span>
          )}
        </div>
      ) : (
        <p className="py-2 text-center text-[11.5px] text-[#888]">
          Tutti gli eventi in programma caricati ({events.length})
        </p>
      )}
    </div>
  );
};

export const CalendarPage: React.FC = () => {
  const {
    calendarYear,
    calendarMonth,
    calendarView,
    calendarCursorDate,
    todayScrollTick,
    events,
    selectedCalendarDay,
    highlightedCalendarEventIds,
    clearHighlightedCalendarEvents,
    setCalendarView,
    goToPreviousPeriod,
    goToNextPeriod,
    goToTodayMonth,
    goToDateMonth,
    openEventModal,
    openViewEventModal,
    goBack,
  } = useAppState();

  const weekScrollRef = useRef<HTMLDivElement | null>(null);
  const monthScrollRef = useRef<HTMLDivElement | null>(null);
  const highlightTimerRef = useRef<number | null>(null);
  const [highlightedEventId, setHighlightedEventId] = useState<string | null>(null);
  const [todayRipples, setTodayRipples] = useState<Array<{ id: number; x: number; y: number }>>([]);
  const todayIso = useMemo(() => getTodayIso(), []);

  const triggerTodayRipple = (e?: React.MouseEvent<HTMLButtonElement>) => {
    const id = Date.now() + Math.random();
    let x = 50;
    let y = 50;
    if (e && e.currentTarget) {
      const rect = e.currentTarget.getBoundingClientRect();
      if (rect.width > 0 && rect.height > 0 && (e.clientX !== 0 || e.clientY !== 0)) {
        x = ((e.clientX - rect.left) / rect.width) * 100;
        y = ((e.clientY - rect.top) / rect.height) * 100;
      }
    }
    setTodayRipples((prev) => [...prev.slice(-3), { id, x, y }]);
    window.setTimeout(() => {
      setTodayRipples((prev) => prev.filter((r) => r.id !== id));
    }, 520);
  };

  // Clear highlight timer on unmount
  useEffect(() => {
    return () => {
      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
    };
  }, []);

  // Scroll smoothly to AI-modified calendar events and keep them highlighted until user clicks outside House bar
  useEffect(() => {
    if (highlightedCalendarEventIds.length === 0) return;
    const firstId = highlightedCalendarEventIds[0];
    const firstEv = events.find((e) => e.id === firstId);

    const scrollRaf = window.requestAnimationFrame(() => {
      if (calendarView === 'week' && weekScrollRef.current && firstEv) {
        if (firstEv.isAllDay || !firstEv.startTime) {
          weekScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
        } else {
          const targetMinutes = Math.max(0, timeToMinutes(firstEv.startTime) - 60);
          weekScrollRef.current.scrollTo({
            top: (targetMinutes / 60) * WEEK_HOUR_HEIGHT,
            behavior: 'smooth',
          });
        }
      }
      window.setTimeout(() => {
        const el = document.querySelector(`[data-calendar-event-id="${firstId}"]`);
        if (el instanceof HTMLElement) {
          el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      }, 80);
    });

    let attached = false;
    const handleClearOnInteraction = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (target?.closest('[data-floating-house-prompt="true"]')) return;
      clearHighlightedCalendarEvents();
    };
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        clearHighlightedCalendarEvents();
      }
    };

    const armTimer = window.setTimeout(() => {
      attached = true;
      window.addEventListener('pointerdown', handleClearOnInteraction, true);
      window.addEventListener('keydown', handleKeyDown, true);
    }, 250);

    return () => {
      window.cancelAnimationFrame(scrollRaf);
      window.clearTimeout(armTimer);
      if (attached) {
        window.removeEventListener('pointerdown', handleClearOnInteraction, true);
        window.removeEventListener('keydown', handleKeyDown, true);
      }
    };
  }, [highlightedCalendarEventIds, events, calendarView, clearHighlightedCalendarEvents]);

  // Position Week view scroll so 08:00 is the first visible row right under the sticky All-Day header
  useEffect(() => {
    if (calendarView !== 'week') return;
    const scrollEl = weekScrollRef.current;
    if (!scrollEl) return;

    const raf = window.requestAnimationFrame(() => {
      scrollEl.scrollTop = 8 * WEEK_HOUR_HEIGHT;
    });
    return () => window.cancelAnimationFrame(raf);
  }, [calendarView, todayScrollTick]);

  const handleAgendaEventClick = useCallback(
    (ev: CalendarEvent) => {
      goToDateMonth(ev.date);
      setHighlightedEventId(ev.id);

      if (highlightTimerRef.current !== null) {
        window.clearTimeout(highlightTimerRef.current);
      }
      highlightTimerRef.current = window.setTimeout(() => {
        setHighlightedEventId((prev) => (prev === ev.id ? null : prev));
        highlightTimerRef.current = null;
      }, 2800);

      // Scroll smoothly to show the event in the active calendar view
      window.requestAnimationFrame(() => {
        if (calendarView === 'week' && weekScrollRef.current) {
          if (ev.isAllDay || !ev.startTime) {
            weekScrollRef.current.scrollTo({ top: 0, behavior: 'smooth' });
          } else {
            const targetMinutes = Math.max(0, timeToMinutes(ev.startTime) - 60);
            weekScrollRef.current.scrollTo({
              top: (targetMinutes / 60) * WEEK_HOUR_HEIGHT,
              behavior: 'smooth',
            });
          }
        }
        window.setTimeout(() => {
          const el = document.querySelector(`[data-calendar-event-id="${ev.id}"]`);
          if (el instanceof HTMLElement) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
          }
        }, 60);
      });

      openViewEventModal(ev.id);
    },
    [calendarView, goToDateMonth, openViewEventModal]
  );

  // Week days (Mon -> Sun)
  const weekDays = useMemo(() => getWeekDays(calendarCursorDate), [calendarCursorDate]);

  // Month cells (Mon -> Sun grid)
  const monthCells = useMemo(() => {
    const firstOfMonth = new Date(calendarYear, calendarMonth, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calendarYear, calendarMonth, 0).getDate();

    const cells: Array<{
      day: number;
      iso: string;
      inCurrentMonth: boolean;
      isSunday: boolean;
    }> = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevM = calendarMonth === 0 ? 11 : calendarMonth - 1;
      const prevY = calendarMonth === 0 ? calendarYear - 1 : calendarYear;
      cells.push({
        day: d,
        iso: toIsoDate(prevY, prevM, d),
        inCurrentMonth: false,
        isSunday: cells.length % 7 === 6,
      });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        iso: toIsoDate(calendarYear, calendarMonth, d),
        inCurrentMonth: true,
        isSunday: cells.length % 7 === 6,
      });
    }

    const totalNeeded = cells.length <= 35 ? 35 : 42;
    let nextDay = 1;
    while (cells.length < totalNeeded) {
      const nextM = calendarMonth === 11 ? 0 : calendarMonth + 1;
      const nextY = calendarMonth === 11 ? calendarYear + 1 : calendarYear;
      cells.push({
        day: nextDay,
        iso: toIsoDate(nextY, nextM, nextDay),
        inCurrentMonth: false,
        isSunday: cells.length % 7 === 6,
      });
      nextDay++;
    }

    return cells;
  }, [calendarYear, calendarMonth]);

  const [agendaSearch, setAgendaSearch] = useState('');
  const [showPastAgenda, setShowPastAgenda] = useState(false);
  const agendaSearchRef = useRef<HTMLInputElement | null>(null);

  // Google Calendar-style keyboard shortcuts:
  // C (new event), T (today), W (week view), M (month view), P/K (prev), N/J (next), / or Ctrl+K (filter)
  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      const target = e.target as HTMLElement | null;
      const isEditing = Boolean(
        target &&
          (target.tagName === 'INPUT' ||
            target.tagName === 'TEXTAREA' ||
            target.tagName === 'SELECT' ||
            target.isContentEditable)
      );
      if ((e.ctrlKey || e.metaKey) && !e.altKey && !e.shiftKey && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        agendaSearchRef.current?.focus();
        agendaSearchRef.current?.select();
        return;
      }
      if (isEditing || e.ctrlKey || e.metaKey || e.altKey) return;
      // Skip if any modal dialog is open
      if (document.querySelector('[role="dialog"], [role="alertdialog"]')) return;

      const key = e.key.toLowerCase();
      if (key === '/') {
        e.preventDefault();
        agendaSearchRef.current?.focus();
      } else if (key === 'c') {
        e.preventDefault();
        openEventModal('appuntamento', selectedCalendarDay ?? todayIso, {
          date: selectedCalendarDay ?? todayIso,
          startTime: '09:00',
          endTime: '10:00',
          isAllDay: false,
        });
      } else if (key === 't') {
        e.preventDefault();
        triggerTodayRipple();
        goToTodayMonth();
      } else if (key === 'w') {
        e.preventDefault();
        setCalendarView('week');
      } else if (key === 'm') {
        e.preventDefault();
        setCalendarView('month');
      } else if (key === 'p' || key === 'k') {
        e.preventDefault();
        goToPreviousPeriod();
      } else if (key === 'n' || key === 'j') {
        e.preventDefault();
        goToNextPeriod();
      }
    };
    window.addEventListener('keydown', onKeyDown);
    return () => window.removeEventListener('keydown', onKeyDown);
  }, [
    goToNextPeriod,
    goToPreviousPeriod,
    goToTodayMonth,
    openEventModal,
    selectedCalendarDay,
    setCalendarView,
    todayIso,
  ]);

  // Upcoming (or past) events filtered by optional search query
  const upcomingEvents = useMemo(() => {
    const q = agendaSearch.trim().toLowerCase();
    return events
      .filter((ev) => (showPastAgenda ? ev.date < todayIso : ev.date >= todayIso))
      .filter((ev) => {
        if (!q) return true;
        return (
          ev.title.toLowerCase().includes(q) ||
          (ev.subtitle || '').toLowerCase().includes(q) ||
          (ev.location || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => {
        const d = showPastAgenda ? b.date.localeCompare(a.date) : a.date.localeCompare(b.date);
        if (d !== 0) return d;
        if (a.isAllDay && !b.isAllDay) return -1;
        if (!a.isAllDay && b.isAllDay) return 1;
        return (a.startTime || '').localeCompare(b.startTime || '');
      });
  }, [events, todayIso, agendaSearch, showPastAgenda]);

  const monthYearLabel = formatShortMonthYear(calendarYear, calendarMonth);

  const handleWeekCellClick = (dayIso: string, hour: number) => {
    const start = minutesToTime(hour * 60);
    const end = getDefaultEndTime(start);
    openEventModal('appuntamento', dayIso, {
      date: dayIso,
      startTime: start,
      endTime: end,
      isAllDay: false,
    });
  };

  const handleMonthCellClick = (dayIso: string) => {
    openEventModal('scadenza', dayIso, {
      date: dayIso,
      isAllDay: true,
    });
  };

  return (
    <div className="flex-1 h-full min-h-0 flex flex-col px-4 sm:px-7 pt-3 pb-3.5 overflow-y-auto xl:overflow-hidden relative">
      {/* Unified 2x2 Grid: Row 1 = Aligned Headers | Row 2 = Same-Height Containers (Left: In programma, Right: Calendario) */}
      <div className="grid grid-cols-1 xl:grid-cols-[320px_minmax(0,1fr)] xl:grid-rows-[auto_minmax(0,1fr)] gap-x-5 gap-y-3 flex-1 min-h-0 overflow-visible xl:overflow-hidden">
        {/* ROW 1, COL 1 (Left Header): Back button on left + optically centered Calendar icon & title */}
        <div className="grid grid-cols-[auto_1fr_auto] items-center gap-2">
          <button
            type="button"
            onClick={goBack}
            className="w-8 h-8 rounded-full border border-[#dce2df] flex items-center justify-center text-[#4a524f] hover:bg-[#f4f6f5] transition-colors cursor-pointer shrink-0"
            title="Indietro (Alt+←)"
            aria-label="Torna indietro"
          >
            <ArrowLeft className="w-4 h-4" />
          </button>

          <div className="flex items-center justify-center gap-2 min-w-0">
            <CalendarDays className="w-6 h-6 text-[#0f6b52] shrink-0" />
            <h1 className="text-[26px] sm:text-[28px] font-semibold text-[#141414] leading-none tracking-[-0.02em] truncate">
              Calendario
            </h1>
          </div>

          <div className="w-8 shrink-0" aria-hidden="true" />
        </div>

        {/* ROW 1, COL 2 (Right Header): Aligned exactly to Calendar container edges & vertically centered */}
        <div className="flex flex-wrap items-center justify-between gap-2.5">
          {/* Left of Calendar controls: [<] [>] [Dic 2026] */}
          <div className="flex items-center gap-2">
            <div className="inline-flex items-center rounded-full border border-[#e0e0e0] bg-white p-0.5 shadow-2xs">
              <button
                type="button"
                data-ripple="emerald"
                onClick={goToPreviousPeriod}
                className="w-8 h-8 rounded-full hover:bg-[#f3f3f3] flex items-center justify-center text-[#141414] cursor-pointer"
                title={
                  calendarView === 'week'
                    ? 'Settimana precedente (P)'
                    : 'Mese precedente (P)'
                }
                aria-label="Indietro"
              >
                <ChevronLeft className="w-4 h-4" />
              </button>
              <button
                type="button"
                data-ripple="emerald"
                onClick={goToNextPeriod}
                className="w-8 h-8 rounded-full hover:bg-[#f3f3f3] flex items-center justify-center text-[#141414] cursor-pointer"
                title={
                  calendarView === 'week'
                    ? 'Settimana successiva (N)'
                    : 'Mese successivo (N)'
                }
                aria-label="Avanti"
              >
                <ChevronRight className="w-4 h-4" />
              </button>
            </div>

            <span className="text-[19px] font-semibold text-[#141414] pl-1 select-none">
              {monthYearLabel}
            </span>
          </div>

          {/* Right of Calendar controls: [Oggi] [Settimana/Mese] [Nuovo evento] */}
          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={(e) => {
                triggerTodayRipple(e);
                goToTodayMonth();
              }}
              title="Vai a oggi (T)"
              className="relative overflow-hidden h-9 px-4 rounded-full bg-white border border-[#dcdcdc] hover:bg-[#f2f7f4] hover:border-[#c3dcd0] active:scale-[0.96] text-[13.5px] font-semibold text-[#141414] transition-all duration-150 cursor-pointer select-none"
            >
              {todayRipples.map((ripple) => (
                <span
                  key={ripple.id}
                  aria-hidden="true"
                  style={{ left: `${ripple.x}%`, top: `${ripple.y}%` }}
                  className="pointer-events-none absolute w-14 h-14 rounded-full bg-[#0f6b52]/25 animate-google-ripple"
                />
              ))}
              <span className="relative z-10">Oggi</span>
            </button>

            <div
              role="group"
              aria-label="Seleziona vista calendario"
              className="relative inline-grid grid-cols-2 items-center h-9 p-0.5 rounded-full bg-[#eef2f0] border border-[#dce4e0]"
            >
              <span
                aria-hidden="true"
                className={`pointer-events-none absolute top-0.5 bottom-0.5 left-0.5 w-[calc(50%-2px)] rounded-full bg-white shadow-xs transition-transform duration-250 ease-[cubic-bezier(0.22,1,0.36,1)] ${
                  calendarView === 'month' ? 'translate-x-full' : 'translate-x-0'
                }`}
              />
              <button
                type="button"
                onClick={() => setCalendarView('week')}
                aria-pressed={calendarView === 'week'}
                title="Vista Settimana (W)"
                className={`relative z-10 h-full px-3.5 rounded-full text-[13.5px] font-semibold bg-transparent !shadow-none transition-colors duration-200 cursor-pointer ${
                  calendarView === 'week'
                    ? 'text-[#0f6b52]'
                    : 'text-[#525b58] hover:text-[#141414]'
                }`}
              >
                Settimana
              </button>
              <button
                type="button"
                onClick={() => setCalendarView('month')}
                aria-pressed={calendarView === 'month'}
                title="Vista Mese (M)"
                className={`relative z-10 h-full px-3.5 rounded-full text-[13.5px] font-semibold bg-transparent !shadow-none transition-colors duration-200 cursor-pointer ${
                  calendarView === 'month'
                    ? 'text-[#0f6b52]'
                    : 'text-[#525b58] hover:text-[#141414]'
                }`}
              >
                Mese
              </button>
            </div>

            <button
              type="button"
              data-ripple="light"
              onClick={() =>
                openEventModal('appuntamento', selectedCalendarDay ?? todayIso, {
                  date: selectedCalendarDay ?? todayIso,
                  startTime: '09:00',
                  endTime: '10:00',
                  isAllDay: false,
                })
              }
              title="Nuovo evento (C)"
              className="inline-flex items-center gap-1.5 h-9 px-5 rounded-full bg-[#0f6b52] hover:bg-[#0b5641] text-[14px] font-semibold text-white shadow-sm transition-colors cursor-pointer"
            >
              <Plus className="w-4 h-4" />
              Nuovo evento
            </button>
          </div>
        </div>

        {/* ROW 2, COL 1 (Left Container): Independently Scrollable & Chunked "In programma" */}
        <aside className="min-h-[260px] max-h-[360px] xl:max-h-none xl:h-full bg-white/72 backdrop-blur-md border border-[#e5eae7] rounded-[22px] p-4 flex flex-col overflow-hidden">
          <div className="flex items-center justify-between gap-2 mb-2.5 shrink-0">
            <h2 className="text-[18px] font-semibold text-[#141414]">
              {showPastAgenda ? 'Passati' : 'In programma'}
            </h2>
            <div className="flex items-center gap-1.5">
              <button
                type="button"
                onClick={() => setShowPastAgenda((v) => !v)}
                aria-pressed={showPastAgenda}
                className={`text-[11.5px] font-semibold px-2.5 py-0.5 rounded-full border transition-colors cursor-pointer ${
                  showPastAgenda
                    ? 'bg-[#0f6b52] text-white border-[#0f6b52]'
                    : 'bg-white text-[#4a524f] border-[#d6dedb] hover:bg-[#eef3f1]'
                }`}
              >
                {showPastAgenda ? 'Futuri' : 'Passati'}
              </button>
              <span className="text-[12px] font-semibold px-2.5 py-0.5 rounded-full bg-white text-[#0f6b52] border border-[#e5e5e5]">
                {upcomingEvents.length}
              </span>
            </div>
          </div>

          <input
            ref={agendaSearchRef}
            type="search"
            value={agendaSearch}
            onChange={(e) => setAgendaSearch(e.target.value)}
            placeholder="Filtra eventi..."
            title="Filtra eventi (/)"
            aria-label="Filtra eventi in programma"
            className="w-full h-8 px-3 mb-2.5 rounded-full bg-white border border-[#dce3e0] text-[12.5px] text-[#141414] placeholder:text-[#6e7773] shrink-0"
          />

          <ChunkedAgendaList
            events={upcomingEvents}
            selectedDay={selectedCalendarDay}
            highlightedEventIds={highlightedCalendarEventIds}
            onSelectEvent={handleAgendaEventClick}
          />
        </aside>

        {/* ROW 2, COL 2 (Right Container): Calendar Grid (Week or Month) */}
        {calendarView === 'week' ? (
          <div className="min-h-[540px] xl:min-h-0 xl:h-full border border-[#e4eae7] rounded-[22px] overflow-hidden flex flex-col bg-white/92 backdrop-blur-xs">
            {/* Single independently scrollable Week container with horizontal scroll on narrow screens */}
            <div ref={weekScrollRef} className="flex-1 min-h-0 calendar-always-scroll overflow-x-auto relative pb-16">
              <div className="min-w-[680px]">
              {/* STICKY TOP BLOCK: Weekday Headers + Fixed "Tutto il giorno" Row */}
              <div className="sticky top-0 z-30 bg-white border-b border-[#dcdcdc] shadow-[0_2px_6px_rgba(0,0,0,0.03)]">
                {/* Weekday Column Headers (Fixed uniform width via minmax(0, 1fr)) */}
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] bg-[#fafafa] border-b border-[#ebebeb]">
                  <div className="py-2.5 border-r border-[#efefef]" />
                  {weekDays.map((day) => {
                    const isToday = day.iso === todayIso;
                    return (
                      <div
                        key={day.iso}
                        className={`min-w-0 py-2 px-1 text-center border-r border-[#efefef] last:border-r-0 ${
                          isToday ? 'bg-[#def0e5]/55' : ''
                        }`}
                      >
                        <p
                          className={`text-[12px] font-semibold uppercase tracking-wide ${
                            day.isSunday
                              ? 'text-red-600'
                              : isToday
                                ? 'text-[#0f6b52]'
                                : 'text-[#616161]'
                          }`}
                        >
                          {day.weekdayShort}
                        </p>
                        <p
                          className={`text-[17px] font-semibold mt-0.5 leading-none inline-flex items-center justify-center w-8 h-8 rounded-full ${
                            isToday
                              ? 'bg-[#0f6b52] text-white'
                              : day.isSunday
                                ? 'text-red-600'
                                : 'text-[#141414]'
                          }`}
                        >
                          {day.dayNum}
                        </p>
                      </div>
                    );
                  })}
                </div>

                {/* Fixed "Tutto il giorno" Section (does not scroll away) */}
                <div className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] bg-[#f9faf9]">
                  <div className="px-1.5 py-2 text-[10px] font-semibold text-[#757575] text-right border-r border-[#efefef] flex items-center justify-end leading-tight">
                    Tutto il giorno
                  </div>
                  {weekDays.map((day) => {
                    const allDayEvents = events.filter((e) => e.date === day.iso && e.isAllDay);
                    return (
                      <div
                        key={`allday-${day.iso}`}
                        onClick={() => handleMonthCellClick(day.iso)}
                        className="min-w-0 p-1 min-h-[38px] border-r border-[#efefef] last:border-r-0 flex flex-col gap-1 cursor-pointer hover:bg-[#eef4f1]/60"
                      >
                        {allDayEvents.map((ev) => {
                          const textColor = getContrastTextColor(ev.color);
                          const isHighlighted =
                            ev.id === highlightedEventId ||
                            highlightedCalendarEventIds.includes(ev.id);
                          const recurring = isRecurringEvent(ev);
                          return (
                            <button
                              key={ev.id}
                              data-calendar-event-id={ev.id}
                              data-highlighted={isHighlighted ? 'true' : 'false'}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openViewEventModal(ev.id);
                              }}
                              style={{ backgroundColor: ev.color, color: textColor }}
                              className={`w-full text-left text-[11px] font-semibold leading-snug px-2 py-1 rounded-[7px] shadow-2xs cursor-pointer hover:brightness-95 transition-all ${
                                isHighlighted ? 'ring-2 ring-[#0f6b52] ring-offset-2 animate-pulse shadow-md' : ''
                              }`}
                              title={`${ev.title} · ${formatItalianLongDate(ev.date)} · Tutto il giorno${
                                recurring ? ` · ${formatRecurrenceLabel(ev.recurrence)}` : ''
                              }${ev.isAutoGenerated ? ' · Creato automaticamente dal documento' : ''}`}
                            >
                              <span lang="it" className="flex items-start gap-1 event-title-wrap">
                                {ev.isAutoGenerated && (
                                  <Sparkles
                                    className="w-3 h-3 shrink-0 mt-[2px]"
                                    aria-label="Creato automaticamente"
                                  />
                                )}
                                {recurring && (
                                  <Repeat
                                    className="w-3 h-3 shrink-0 mt-[2px] opacity-85"
                                    aria-label="Evento ricorrente"
                                  />
                                )}
                                <span className="min-w-0">{ev.title}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    );
                  })}
                </div>
              </div>

              {/* 24-Hour Time Grid: Events span their exact full temporal duration; longer overlapping events take 50% on the right above shorter ones */}
              <div
                className="grid grid-cols-[64px_repeat(7,minmax(0,1fr))] relative"
                style={{ height: `${24 * WEEK_HOUR_HEIGHT}px` }}
              >
                {/* Left 24h Hour Labels */}
                <div className="border-r border-[#efefef] bg-[#fafafa]/60 select-none">
                  {HOURS_24.map((hour) => (
                    <div
                      key={`lbl-${hour}`}
                      style={{ height: `${WEEK_HOUR_HEIGHT}px` }}
                      className="pr-2 pt-1.5 text-right text-[11px] font-medium text-[#757575] border-b border-[#f0f0f0] box-border tabular-nums"
                    >
                      {formatHour24(hour)}
                    </div>
                  ))}
                </div>

                {/* 7 Fixed-Width Day Columns */}
                {weekDays.map((day) => {
                  const positionedEvents = layoutDayTimedEvents(
                    events.filter((e) => e.date === day.iso)
                  );

                  return (
                    <div
                      key={`col-${day.iso}`}
                      className="relative min-w-0 border-r border-[#efefef] last:border-r-0"
                    >
                      {/* Clickable 24-hour background slots */}
                      {HOURS_24.map((hour) => (
                        <div
                          key={`cell-${day.iso}-${hour}`}
                          style={{ height: `${WEEK_HOUR_HEIGHT}px` }}
                          onClick={() => handleWeekCellClick(day.iso, hour)}
                          className="border-b border-[#f0f0f0] hover:bg-[#def0e5]/25 cursor-pointer transition-colors box-border"
                          title={`Crea evento ${day.weekdayShort} ${day.dayNum} alle ${formatHour24(hour)}`}
                        />
                      ))}

                      {/* Full-duration positioned event blocks */}
                      {positionedEvents.map(({ event: ev, topPx, heightPx, colIndex, colCount, zIndex }) => {
                        const textColor = getContrastTextColor(ev.color);
                        const isHighlighted =
                          ev.id === highlightedEventId ||
                          highlightedCalendarEventIds.includes(ev.id);
                        const recurring = isRecurringEvent(ev);
                        return (
                          <button
                            key={ev.id}
                            data-calendar-event-id={ev.id}
                            data-highlighted={isHighlighted ? 'true' : 'false'}
                            data-overlap-col={colIndex}
                            data-overlap-cols={colCount}
                            type="button"
                            onClick={(e) => {
                              e.stopPropagation();
                              openViewEventModal(ev.id);
                            }}
                            style={{
                              top: `${topPx}px`,
                              height: `${heightPx}px`,
                              left: `calc(${(colIndex / colCount) * 100}% + 3px)`,
                              width: `calc(${100 / colCount}% - 6px)`,
                              zIndex: isHighlighted ? 29 : zIndex,
                              backgroundColor: ev.color,
                              color: textColor,
                            }}
                            className={`absolute rounded-[9px] px-2 py-1 text-left shadow-xs cursor-pointer hover:brightness-95 transition-all overflow-hidden ${
                              isHighlighted
                                ? 'ring-2 ring-[#0f6b52] ring-offset-2 animate-pulse shadow-lg'
                                : colCount > 1
                                  ? 'ring-1 ring-white/90 shadow-sm'
                                  : ''
                            }`}
                            title={`${ev.title} (${formatTimeRange24(ev.startTime, ev.endTime, ev.isAllDay)})${
                              recurring ? ` · ${formatRecurrenceLabel(ev.recurrence)}` : ''
                            }`}
                          >
                            <span
                              lang="it"
                              className="flex items-start gap-1 text-[11.5px] font-semibold leading-snug event-title-wrap"
                            >
                              {ev.isAutoGenerated && (
                                <Sparkles
                                  className="w-3 h-3 shrink-0 mt-[2px]"
                                  aria-label="Creato automaticamente"
                                />
                              )}
                              {recurring && (
                                <Repeat
                                  className="w-3 h-3 shrink-0 mt-[2px] opacity-85"
                                  aria-label="Evento ricorrente"
                                />
                              )}
                              <span className="min-w-0">{ev.title}</span>
                            </span>
                            {heightPx >= 42 && (
                              <span className="block text-[10px] opacity-85 mt-0.5 leading-tight tabular-nums">
                                {formatTimeRange24(ev.startTime, ev.endTime, ev.isAllDay)}
                              </span>
                            )}
                          </button>
                        );
                      })}
                    </div>
                  );
                })}
              </div>
              </div>
            </div>
          </div>
        ) : (
          /* MONTH VIEW: Fixed uniform columns minmax(0, 1fr), horizontal scroll on narrow screens */
          <div className="min-h-[540px] xl:min-h-0 xl:h-full border border-[#e4eae7] rounded-[22px] overflow-hidden flex flex-col bg-white/92 backdrop-blur-xs">
            <div ref={monthScrollRef} className="flex-1 min-h-0 calendar-always-scroll overflow-x-auto relative pb-16">
              <div className="min-w-[680px]">
              {/* Sticky Weekday Headers (Lun -> Dom, red Sunday) */}
              <div className="sticky top-0 z-20 grid grid-cols-[repeat(7,minmax(0,1fr))] bg-[#fafafa] border-b border-[#e5e5e5]">
                {WEEKDAYS_SHORT_IT.map((dayLabel, idx) => {
                  const isSunday = idx === 6;
                  return (
                    <div
                      key={dayLabel}
                      className={`min-w-0 py-2.5 text-center text-[13.5px] font-semibold ${
                        isSunday ? 'text-red-600' : 'text-[#616161]'
                      }`}
                    >
                      {dayLabel}
                    </div>
                  );
                })}
              </div>

              {/* Month Grid: Fixed equal column widths, each row expands selectively if needed */}
              <div className="grid grid-cols-[repeat(7,minmax(0,1fr))]">
                {monthCells.map((cell) => {
                  const isToday = cell.iso === todayIso;
                  const dayEvents = sortDayEventsChronologically(
                    events.filter((e) => e.date === cell.iso)
                  );

                  return (
                    <div
                      key={cell.iso}
                      onClick={() => handleMonthCellClick(cell.iso)}
                      className={`min-w-0 min-h-[108px] p-2 border-r border-b border-[#f0f0f0] last:border-r-0 cursor-pointer transition-colors flex flex-col ${
                        isToday ? 'bg-[#def0e5]/55' : 'hover:bg-[#fafafa]'
                      }`}
                    >
                      {/* Top-left day number (red on Sundays) */}
                      <div className="flex items-start justify-start mb-1.5">
                        <span
                          className={`text-[13.5px] leading-none inline-flex items-center justify-center ${
                            isToday
                              ? 'w-6 h-6 rounded-full bg-[#0f6b52] text-white font-semibold'
                              : cell.isSunday
                                ? cell.inCurrentMonth
                                  ? 'text-red-600 font-semibold'
                                  : 'text-red-300 font-medium'
                                : cell.inCurrentMonth
                                  ? 'text-[#141414] font-medium'
                                  : 'text-[#a8a8a8] font-normal'
                          }`}
                        >
                          {cell.day}
                        </span>
                      </div>

                      {/* Event blocks with full wrapping & Italian hyphenation (no ellipsis truncation) */}
                      <div className="flex flex-col gap-1">
                        {dayEvents.map((ev) => {
                          const textColor = getContrastTextColor(ev.color);
                          const isHighlighted =
                            ev.id === highlightedEventId ||
                            highlightedCalendarEventIds.includes(ev.id);
                          const recurring = isRecurringEvent(ev);
                          return (
                            <button
                              key={ev.id}
                              data-calendar-event-id={ev.id}
                              data-highlighted={isHighlighted ? 'true' : 'false'}
                              type="button"
                              onClick={(e) => {
                                e.stopPropagation();
                                openViewEventModal(ev.id);
                              }}
                              style={{ backgroundColor: ev.color, color: textColor }}
                              className={`w-full text-left text-[11px] font-semibold px-2 py-1 rounded-[7px] leading-snug cursor-pointer block shadow-2xs hover:brightness-95 transition-all ${
                                isHighlighted ? 'ring-2 ring-[#0f6b52] ring-offset-2 animate-pulse shadow-md' : ''
                              }`}
                              title={`${ev.title} · ${formatItalianLongDate(ev.date)} · ${formatTimeRange24(ev.startTime, ev.endTime, ev.isAllDay)}${
                                recurring ? ` · ${formatRecurrenceLabel(ev.recurrence)}` : ''
                              }${ev.isAutoGenerated ? ' · Creato automaticamente dal documento' : ''}`}
                            >
                              <span lang="it" className="flex items-start gap-1 event-title-wrap">
                                {ev.isAutoGenerated && (
                                  <Sparkles
                                    className="w-3 h-3 shrink-0 mt-[2px]"
                                    aria-label="Creato automaticamente"
                                  />
                                )}
                                {recurring && (
                                  <Repeat
                                    className="w-3 h-3 shrink-0 mt-[2px] opacity-85"
                                    aria-label="Evento ricorrente"
                                  />
                                )}
                                <span className="min-w-0">{ev.title}</span>
                              </span>
                            </button>
                          );
                        })}
                      </div>
                    </div>
                  );
                })}
              </div>
              </div>
            </div>
          </div>
        )}
      </div>

      {/* Bottom Centered "House" Pill expanding into in-place Calendar AI bar */}
      <FloatingHousePrompt mode="calendar" />
    </div>
  );
};
