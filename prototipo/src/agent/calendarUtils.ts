/**
 * Calendar formatting (24-hour Italian format), contrast calculation,
 * date arithmetic, Italian long/short dates, and recurrence expansion utilities.
 */
import type { CalendarRecurrenceRule } from '../types/app';

export const MONTH_SHORT_IT = [
  'Gen',
  'Feb',
  'Mar',
  'Apr',
  'Mag',
  'Giu',
  'Lug',
  'Ago',
  'Set',
  'Ott',
  'Nov',
  'Dic',
] as const;

export const MONTH_FULL_IT = [
  'gennaio',
  'febbraio',
  'marzo',
  'aprile',
  'maggio',
  'giugno',
  'luglio',
  'agosto',
  'settembre',
  'ottobre',
  'novembre',
  'dicembre',
] as const;

export const WEEKDAYS_SHORT_IT = ['Lun', 'Mar', 'Mer', 'Gio', 'Ven', 'Sab', 'Dom'] as const;

export const CALENDAR_COLOR_PALETTE = [
  { hex: '#0f6b52', label: 'Verde bosco' },
  { hex: '#28b28d', label: 'Teal' },
  { hex: '#2563eb', label: 'Blu' },
  { hex: '#7c3aed', label: 'Viola' },
  { hex: '#e11d48', label: 'Lampone' },
  { hex: '#ea580c', label: 'Arancio' },
  { hex: '#eab308', label: 'Ambra' },
  { hex: '#475569', label: 'Ardesia' },
] as const;

export const REMINDER_OPTIONS = [
  'Nessuno',
  '15 minuti prima',
  '1 ora prima',
  '1 giorno prima',
  '3 giorni prima',
  '1 settimana prima',
] as const;

/**
 * Automatically returns white or dark text depending on background luminance (WCAG contrast).
 */
export function getContrastTextColor(hexColor: string): '#ffffff' | '#141414' {
  const clean = hexColor.replace('#', '').trim();
  if (clean.length !== 6) return '#ffffff';
  const r = parseInt(clean.slice(0, 2), 16);
  const g = parseInt(clean.slice(2, 4), 16);
  const b = parseInt(clean.slice(4, 6), 16);
  if (Number.isNaN(r) || Number.isNaN(g) || Number.isNaN(b)) return '#ffffff';
  const yiq = (r * 299 + g * 587 + b * 114) / 1000;
  return yiq >= 152 ? '#141414' : '#ffffff';
}

export function toIsoDate(year: number, monthIndex: number, day: number): string {
  const m = String(monthIndex + 1).padStart(2, '0');
  const d = String(day).padStart(2, '0');
  return `${year}-${m}-${d}`;
}

export function isValidIsoDate(iso: string): boolean {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) return false;
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  const dt = new Date(y, m - 1, d);
  return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
}

export function isValidTime24(hhmm: string): boolean {
  return /^([01]\d|2[0-3]):[0-5]\d$/.test(hhmm);
}

export function getTodayIso(): string {
  const now = new Date();
  return toIsoDate(now.getFullYear(), now.getMonth(), now.getDate());
}

export function parseIsoDate(iso: string): Date {
  const [y, m, d] = iso.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return new Date();
  return new Date(y, m - 1, d);
}

export function addDaysIso(iso: string, deltaDays: number): string {
  const dt = parseIsoDate(iso);
  dt.setDate(dt.getDate() + deltaDays);
  return toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

export function addMonthsIso(iso: string, deltaMonths: number): string {
  const dt = parseIsoDate(iso);
  const day = dt.getDate();
  dt.setDate(1);
  dt.setMonth(dt.getMonth() + deltaMonths);
  const maxDay = new Date(dt.getFullYear(), dt.getMonth() + 1, 0).getDate();
  dt.setDate(Math.min(day, maxDay));
  return toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

/**
 * Returns the Monday ISO date for the week containing `iso`.
 */
export function getMondayOfWeek(iso: string): string {
  const dt = parseIsoDate(iso);
  const mondayOffset = (dt.getDay() + 6) % 7; // Monday = 0, Sunday = 6
  dt.setDate(dt.getDate() - mondayOffset);
  return toIsoDate(dt.getFullYear(), dt.getMonth(), dt.getDate());
}

/**
 * Returns 7 days (Monday -> Sunday) for the week containing `iso`.
 */
export function getWeekDays(iso: string): Array<{
  iso: string;
  dayNum: number;
  weekdayShort: string;
  isSunday: boolean;
  monthIndex: number;
  year: number;
}> {
  const monday = getMondayOfWeek(iso);
  return Array.from({ length: 7 }, (_, idx) => {
    const dayIso = addDaysIso(monday, idx);
    const dt = parseIsoDate(dayIso);
    return {
      iso: dayIso,
      dayNum: dt.getDate(),
      weekdayShort: WEEKDAYS_SHORT_IT[idx],
      isSunday: idx === 6,
      monthIndex: dt.getMonth(),
      year: dt.getFullYear(),
    };
  });
}

export function formatShortMonthYear(year: number, monthIndex: number): string {
  return `${MONTH_SHORT_IT[monthIndex] ?? 'Gen'} ${year}`;
}

export function formatItalianLongDate(iso?: string | null): string {
  if (!iso) return '';
  const clean = iso.slice(0, 10);
  const [y, m, d] = clean.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return iso;
  return `${d} ${MONTH_FULL_IT[m - 1] ?? ''} ${y}`.trim();
}

export function formatItalianShortDate(iso?: string | null): string {
  if (!iso) return '';
  const clean = iso.slice(0, 10);
  const [y, m, d] = clean.split('-').map((n) => parseInt(n, 10));
  if (!y || !m || !d) return iso;
  return `${String(d).padStart(2, '0')} ${(MONTH_SHORT_IT[m - 1] ?? '').toLowerCase()} ${y}`.trim();
}

export function formatHour24(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  return `${String(h).padStart(2, '0')}:00`;
}

export function formatTime24(hhmm?: string): string {
  if (!hhmm) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr ?? '0', 10);
  if (Number.isNaN(h)) return hhmm;
  return `${String(((h % 24) + 24) % 24).padStart(2, '0')}:${String(Number.isNaN(m) ? 0 : m).padStart(2, '0')}`;
}

export function formatTimeRange24(startTime?: string, endTime?: string, isAllDay?: boolean): string {
  if (isAllDay || !startTime) return 'Tutto il giorno';
  const start = formatTime24(startTime);
  if (!endTime) return start;
  return `${start} – ${formatTime24(endTime)}`;
}

// Compatibility aliases delegating to 24-hour Italian formatting
export function formatHourAmPm(hour24: number): string {
  return formatHour24(hour24);
}

export function formatTimeAmPm(hhmm?: string): string {
  return formatTime24(hhmm);
}

export function formatTimeRangeAmPm(startTime?: string, endTime?: string, isAllDay?: boolean): string {
  return formatTimeRange24(startTime, endTime, isAllDay);
}

export function formatRecurrenceLabel(rule?: CalendarRecurrenceRule): string {
  if (!rule || rule.frequency === 'none') return 'Non si ripete';
  const base =
    rule.frequency === 'weekly'
      ? 'Ogni settimana'
      : rule.frequency === 'monthly'
        ? 'Ogni mese'
        : 'Ogni anno';
  if (rule.until) return `${base} fino al ${formatItalianShortDate(rule.until)}`;
  if (rule.count && rule.count > 1) return `${base} (${rule.count} volte)`;
  return base;
}

export function expandRecurringDates(
  startIso: string,
  rule?: CalendarRecurrenceRule
): string[] {
  if (!rule || rule.frequency === 'none') return [startIso];

  const defaultMax =
    rule.frequency === 'weekly' ? 12 : rule.frequency === 'monthly' ? 12 : 5;
  const maxOccurrences = Math.min(36, Math.max(1, rule.count ?? (rule.until ? 36 : defaultMax)));
  const untilIso = rule.until && /^\d{4}-\d{2}-\d{2}$/.test(rule.until) ? rule.until : null;

  const dates: string[] = [];
  for (let i = 0; i < maxOccurrences; i++) {
    const nextIso =
      rule.frequency === 'weekly'
        ? addDaysIso(startIso, i * 7)
        : rule.frequency === 'monthly'
          ? addMonthsIso(startIso, i)
          : addMonthsIso(startIso, i * 12);

    if (untilIso && nextIso > untilIso) break;
    dates.push(nextIso);
  }
  return dates.length > 0 ? dates : [startIso];
}

export function timeToMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map((n) => parseInt(n, 10));
  return (Number.isNaN(h) ? 0 : h) * 60 + (Number.isNaN(m) ? 0 : m);
}

export function minutesToTime(totalMinutes: number): string {
  const clamped = Math.max(0, Math.min(23 * 60 + 30, totalMinutes));
  const h = Math.floor(clamped / 60);
  const m = clamped % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * Default end time: exactly 1 hour after startTime (clamped to 23:59 so endTime > startTime always holds).
 */
export function getDefaultEndTime(startTime: string): string {
  const startMin = timeToMinutes(startTime);
  const endMin = Math.min(23 * 60 + 59, startMin + 60);
  const h = Math.floor(endMin / 60);
  const m = endMin % 60;
  return `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
}

/**
 * 48 half-hour time slots in 24-hour Italian format ("00:00" .. "23:30").
 */
export const TIME_SLOTS_24H: Array<{ value: string; label: string }> = Array.from(
  { length: 48 },
  (_, idx) => {
    const h = Math.floor(idx / 2);
    const m = (idx % 2) * 30;
    const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    return { value, label: value };
  }
);

export const TIME_SLOTS_AMPM = TIME_SLOTS_24H;
