import React, { useMemo } from 'react';
import { ArrowLeft, Plus, Trash2 } from 'lucide-react';
import { useAppState } from '../context/AppStateContext';

const MONTH_NAMES = [
  'Gennaio',
  'Febbraio',
  'Marzo',
  'Aprile',
  'Maggio',
  'Giugno',
  'Luglio',
  'Agosto',
  'Settembre',
  'Ottobre',
  'Novembre',
  'Dicembre',
];

const SHORT_MONTHS = [
  'GEN',
  'FEB',
  'MAR',
  'APR',
  'MAG',
  'GIU',
  'LUG',
  'AGO',
  'SET',
  'OTT',
  'NOV',
  'DIC',
];

const WEEKDAYS = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'];

function toIsoDate(year: number, month: number, day: number): string {
  const m = String(month + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

function formatAgendaDate(iso: string, time?: string): string {
  const parts = iso.split('-');
  if (parts.length !== 3) return iso;
  const day = parseInt(parts[2], 10);
  const monthIdx = parseInt(parts[1], 10) - 1;
  const base = `${day} ${SHORT_MONTHS[monthIdx] ?? ''}`;
  return time ? `${base} · ${time.split('–')[0].trim()}` : base;
}

export const CalendarPage: React.FC = () => {
  const {
    calendarYear,
    calendarMonth,
    events,
    selectedCalendarDay,
    goToPreviousMonth,
    goToNextMonth,
    goToTodayMonth,
    goToDateMonth,
    selectCalendarDay,
    openEventModal,
    deleteCalendarEvent,
    navigateTo,
  } = useAppState();

  const prevMonthName = MONTH_NAMES[(calendarMonth + 11) % 12];
  const nextMonthName = MONTH_NAMES[(calendarMonth + 1) % 12];
  const isCurrentMonth = calendarYear === 2026 && calendarMonth === 10;

  const calendarCells = useMemo(() => {
    const firstOfMonth = new Date(calendarYear, calendarMonth, 1);
    const startWeekday = (firstOfMonth.getDay() + 6) % 7; // Monday = 0
    const daysInMonth = new Date(calendarYear, calendarMonth + 1, 0).getDate();
    const daysInPrevMonth = new Date(calendarYear, calendarMonth, 0).getDate();

    const cells: { day: number; iso: string; inCurrentMonth: boolean }[] = [];

    for (let i = startWeekday - 1; i >= 0; i--) {
      const d = daysInPrevMonth - i;
      const prevM = calendarMonth === 0 ? 11 : calendarMonth - 1;
      const prevY = calendarMonth === 0 ? calendarYear - 1 : calendarYear;
      cells.push({ day: d, iso: toIsoDate(prevY, prevM, d), inCurrentMonth: false });
    }

    for (let d = 1; d <= daysInMonth; d++) {
      cells.push({
        day: d,
        iso: toIsoDate(calendarYear, calendarMonth, d),
        inCurrentMonth: true,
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
      });
      nextDay++;
    }

    return cells;
  }, [calendarYear, calendarMonth]);

  return (
    <div className="flex-1 flex flex-col px-6 sm:px-10 lg:px-14 pt-5 pb-8 overflow-y-auto">
      {/* Back arrow */}
      <div className="mb-3">
        <button
          type="button"
          onClick={() => navigateTo('/', 'Home', 'home')}
          className="w-8 h-7 rounded-full border border-[#616161] flex items-center justify-center text-[#616161] hover:bg-[#f5f5f5] transition-colors cursor-pointer"
          title="Torna alla Home"
        >
          <ArrowLeft className="w-4 h-4" />
        </button>
      </div>

      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-4 mb-5">
        <div>
          <h1 className="text-[40px] sm:text-[48px] font-semibold text-[#141414] leading-tight">
            Calendario
          </h1>
          <p className="text-[18px] text-[#616161]">
            Appuntamenti e scadenze, in un unico posto.
          </p>
        </div>

        <div className="flex items-center gap-3">
          <button
            type="button"
            onClick={goToTodayMonth}
            className="h-12 px-7 rounded-full bg-white border border-[#e0e0e0] hover:bg-[#f7f7f7] text-[16px] font-semibold text-[#141414] transition-colors cursor-pointer"
          >
            Oggi
          </button>
          <button
            type="button"
            onClick={() => openEventModal('appuntamento', selectedCalendarDay ?? '2026-11-20')}
            className="inline-flex items-center gap-2 h-12 px-7 rounded-full bg-[#0f6b52] hover:bg-[#0c5944] text-[16px] font-semibold text-white transition-colors cursor-pointer"
          >
            <Plus className="w-4 h-4" />
            Nuovo evento
          </button>
        </div>
      </div>

      {/* Month Navigation Bar */}
      <div className="flex items-center justify-between gap-4 mb-6">
        <button
          type="button"
          onClick={goToPreviousMonth}
          className="h-11 px-6 rounded-full bg-white border border-[#e6e6e6] hover:bg-[#f7f7f7] text-[15px] font-semibold text-[#141414] transition-colors cursor-pointer min-w-[140px]"
        >
          ← {prevMonthName}
        </button>

        <div className="flex items-baseline gap-2.5 text-center">
          <span className="text-[24px] sm:text-[28px] font-semibold text-[#141414]">
            {MONTH_NAMES[calendarMonth]} {calendarYear}
          </span>
          {isCurrentMonth && (
            <span className="text-[14px] font-semibold text-[#13a10e]">Mese attuale</span>
          )}
        </div>

        <button
          type="button"
          onClick={goToNextMonth}
          className="h-11 px-6 rounded-full bg-white border border-[#e6e6e6] hover:bg-[#f7f7f7] text-[15px] font-semibold text-[#141414] transition-colors cursor-pointer min-w-[140px]"
        >
          {nextMonthName} →
        </button>
      </div>

      {/* Main Content: Calendar Grid + Agenda Sidebar */}
      <div className="grid grid-cols-1 xl:grid-cols-[1fr_360px] gap-6 flex-1 min-h-0">
        {/* Monthly Grid */}
        <div className="border border-[#ebebeb] rounded-[20px] overflow-hidden flex flex-col bg-white">
          {/* Weekday Headers */}
          <div className="grid grid-cols-7 bg-[#f5f5f5] border-b border-[#ebebeb]">
            {WEEKDAYS.map((day) => (
              <div
                key={day}
                className="py-2.5 text-center text-[14px] font-medium text-[#616161]"
              >
                {day}
              </div>
            ))}
          </div>

          {/* Days Grid */}
          <div className="grid grid-cols-7 flex-1">
            {calendarCells.map((cell) => {
              const isToday = cell.iso === '2026-11-14';
              const isSelected = cell.iso === selectedCalendarDay;
              const dayEvents = events.filter((e) => e.date === cell.iso);

              return (
                <div
                  key={cell.iso}
                  onClick={() => selectCalendarDay(cell.iso)}
                  onDoubleClick={() => openEventModal('appuntamento', cell.iso)}
                  className={`group min-h-[88px] p-2 border-r border-b border-[#f0f0f0] last:border-r-0 cursor-pointer transition-colors ${
                    isToday
                      ? 'bg-[#def0e5]/75'
                      : isSelected
                        ? 'bg-[#f0f7f4] ring-1 ring-inset ring-[#0f6b52]/30'
                        : 'hover:bg-[#fafafa]'
                  }`}
                >
                  <div className="flex items-center justify-between mb-1">
                    <span
                      className={`text-[14px] font-medium ${
                        isToday || isSelected
                          ? 'text-[#0f6b52] font-semibold'
                          : cell.inCurrentMonth
                            ? 'text-[#141414]'
                            : 'text-[#a3a3a3]'
                      }`}
                    >
                      {cell.day}
                    </span>
                    <button
                      type="button"
                      onClick={(e) => {
                        e.stopPropagation();
                        openEventModal('appuntamento', cell.iso);
                      }}
                      className="opacity-0 group-hover:opacity-100 w-5 h-5 rounded-full bg-[#def0e5] hover:bg-[#0f6b52] text-[#0f6b52] hover:text-white flex items-center justify-center transition-all cursor-pointer"
                      title={`Aggiungi evento il ${cell.iso}`}
                      aria-label={`Aggiungi evento il ${cell.iso}`}
                    >
                      <Plus className="w-3 h-3" />
                    </button>
                  </div>

                  <div className="space-y-1">
                    {dayEvents.map((ev) => (
                      <div
                        key={ev.id}
                        className={`text-[11px] font-medium px-2 py-1 rounded-[6px] leading-tight truncate ${
                          ev.type === 'scadenza'
                            ? 'bg-[#fff2c9] text-[#5c4300]'
                            : 'bg-[#def0e5] text-[#0f6b52]'
                        }`}
                        title={ev.title}
                      >
                        {ev.shortTitle}
                      </div>
                    ))}
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Right Agenda Sidebar ("In programma") */}
        <aside className="bg-[#f7f7f7] rounded-[24px] p-6 flex flex-col">
          <h2 className="text-[22px] font-semibold text-[#141414] mb-5">In programma</h2>

          <div className="space-y-2.5 overflow-y-auto flex-1 pr-1">
            {events.map((ev) => {
              const isHighlighted = ev.date === selectedCalendarDay;
              return (
                <div
                  key={ev.id}
                  onClick={() => goToDateMonth(ev.date)}
                  role="button"
                  tabIndex={0}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') goToDateMonth(ev.date);
                  }}
                  className={`group flex items-start justify-between gap-2 p-3 rounded-[14px] cursor-pointer transition-colors ${
                    isHighlighted
                      ? 'bg-white shadow-xs ring-1 ring-[#0f6b52]/25'
                      : 'hover:bg-white/70'
                  }`}
                >
                  <div className="min-w-0">
                    <p
                      className={`text-[12px] font-semibold uppercase tracking-wide ${
                        ev.type === 'scadenza' ? 'text-[#7c5c00]' : 'text-[#0f6b52]'
                      }`}
                    >
                      {formatAgendaDate(ev.date, ev.time)}
                    </p>
                    <p className="text-[16px] font-medium text-[#141414] mt-0.5 leading-snug">
                      {ev.title}
                    </p>
                    <p className="text-[13px] text-[#616161] mt-0.5">{ev.subtitle}</p>
                  </div>

                  <button
                    type="button"
                    onClick={(e) => {
                      e.stopPropagation();
                      deleteCalendarEvent(ev.id);
                    }}
                    className="opacity-0 group-hover:opacity-100 p-1.5 rounded-full hover:bg-[#e5e5e5] text-[#616161] hover:text-[#c53030] transition-all cursor-pointer shrink-0"
                    title="Elimina evento"
                  >
                    <Trash2 className="w-3.5 h-3.5" />
                  </button>
                </div>
              );
            })}

            {events.length === 0 && (
              <p className="text-[14px] text-[#616161]">Nessun evento in programma.</p>
            )}
          </div>
        </aside>
      </div>
    </div>
  );
};
