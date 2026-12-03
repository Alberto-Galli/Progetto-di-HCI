/**
 * Calendar formatting, AM-PM time slot generation, contrast calculation,
 * and date arithmetic utilities (Monday-first European week).
 */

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

export function formatHourAmPm(hour24: number): string {
  const h = ((hour24 % 24) + 24) % 24;
  if (h === 0) return '12 AM';
  if (h < 12) return `${h} AM`;
  if (h === 12) return '12 PM';
  return `${h - 12} PM`;
}

export function formatTimeAmPm(hhmm?: string): string {
  if (!hhmm) return '';
  const [hStr, mStr] = hhmm.split(':');
  const h = parseInt(hStr, 10);
  const m = parseInt(mStr ?? '0', 10);
  if (Number.isNaN(h)) return hhmm;
  const suffix = h >= 12 ? 'PM' : 'AM';
  const h12 = h % 12 === 0 ? 12 : h % 12;
  const mm = String(Number.isNaN(m) ? 0 : m).padStart(2, '0');
  return `${h12}:${mm} ${suffix}`;
}

export function formatTimeRangeAmPm(startTime?: string, endTime?: string, isAllDay?: boolean): string {
  if (isAllDay || !startTime) return 'Tutto il giorno';
  const start = formatTimeAmPm(startTime);
  if (!endTime) return start;
  return `${start} – ${formatTimeAmPm(endTime)}`;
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
 * 48 half-hour time slots in 24h value + AM-PM display label (12:00 AM .. 11:30 PM).
 */
export const TIME_SLOTS_AMPM: Array<{ value: string; label: string }> = Array.from(
  { length: 48 },
  (_, idx) => {
    const h = Math.floor(idx / 2);
    const m = (idx % 2) * 30;
    const value = `${String(h).padStart(2, '0')}:${String(m).padStart(2, '0')}`;
    return { value, label: formatTimeAmPm(value) };
  }
);
