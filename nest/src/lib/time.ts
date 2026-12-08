export const SEC = 1000;
export const MIN = 60 * SEC;
export const HOUR = 60 * MIN;
export const DAY = 24 * HOUR;

/** Local midnight for the day containing `ms`. */
export function startOfDay(ms: number): number {
  const d = new Date(ms);
  d.setHours(0, 0, 0, 0);
  return d.getTime();
}

/** Calendar-day arithmetic (DST-safe). */
export function addDays(ms: number, n: number): number {
  const d = new Date(ms);
  d.setDate(d.getDate() + n);
  return d.getTime();
}

export function isSameDay(a: number, b: number): boolean {
  return startOfDay(a) === startOfDay(b);
}

export function fmtClock(ms: number): string {
  return new Date(ms).toLocaleTimeString([], { hour: 'numeric', minute: '2-digit' });
}

export function fmtDayLong(ms: number): string {
  return new Date(ms).toLocaleDateString([], { weekday: 'long', month: 'long', day: 'numeric' });
}

export function fmtDayShort(ms: number): string {
  return new Date(ms).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' });
}

export function fmtWeekday(ms: number): string {
  return new Date(ms).toLocaleDateString([], { weekday: 'narrow' });
}

/** Live timer display: 4:05, 1:04:05 */
export function fmtTimer(ms: number): string {
  const total = Math.max(0, Math.floor(ms / 1000));
  const h = Math.floor(total / 3600);
  const m = Math.floor((total % 3600) / 60);
  const s = total % 60;
  const ss = String(s).padStart(2, '0');
  return h > 0 ? `${h}:${String(m).padStart(2, '0')}:${ss}` : `${m}:${ss}`;
}

/** Human duration: 45m, 2h 10m */
export function fmtDuration(ms: number): string {
  const mins = Math.round(ms / MIN);
  if (ms > 0 && mins < 1) return '<1m';
  const h = Math.floor(mins / 60);
  const m = mins % 60;
  if (h === 0) return `${m}m`;
  return m === 0 ? `${h}h` : `${h}h ${m}m`;
}

export function fmtAgo(ms: number, now: number): string {
  const diff = Math.max(0, now - ms);
  if (diff < MIN) return 'just now';
  if (diff < HOUR) return `${Math.floor(diff / MIN)}m ago`;
  if (diff < DAY) {
    const h = Math.floor(diff / HOUR);
    const m = Math.floor((diff % HOUR) / MIN);
    return m ? `${h}h ${m}m ago` : `${h}h ago`;
  }
  const days = Math.round((startOfDay(now) - startOfDay(ms)) / DAY);
  return days === 1 ? 'yesterday' : `${days} days ago`;
}

export function greeting(now: number): string {
  const h = new Date(now).getHours();
  if (h < 5) return 'Good night';
  if (h < 12) return 'Good morning';
  if (h < 17) return 'Good afternoon';
  return 'Good evening';
}

/** Parse yyyy-mm-dd as a LOCAL date. */
export function parseDateKey(key: string): number {
  const [y, m, d] = key.split('-').map(Number);
  return new Date(y, m - 1, d).getTime();
}

export function dateKey(ms: number): string {
  const d = new Date(ms);
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
}

/** Value for <input type="datetime-local"> */
export function toLocalInput(ms: number): string {
  const d = new Date(ms);
  return `${dateKey(ms)}T${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
}

export function fromLocalInput(v: string): number {
  const [date, time] = v.split('T');
  const [hh, mm] = (time ?? '00:00').split(':').map(Number);
  const base = new Date(parseDateKey(date));
  base.setHours(hh, mm, 0, 0);
  return base.getTime();
}

export interface Age { days: number; dayNumber: number; label: string; born: boolean }

/** Age label in the most natural unit. Before birth, counts down to due date. */
export function babyAge(birthDate: string | null, dueDate: string | null, now: number): Age | null {
  const today = startOfDay(now);
  if (!birthDate) {
    if (!dueDate) return null;
    const left = Math.round((parseDateKey(dueDate) - today) / DAY);
    const label = left > 0 ? `${left} day${left === 1 ? '' : 's'} to go` : left === 0 ? 'Due today' : `${-left} days past due date`;
    return { days: -left, dayNumber: 0, label, born: false };
  }
  const birth = parseDateKey(birthDate);
  const days = Math.round((today - birth) / DAY);
  if (days < 0) return { days, dayNumber: 0, label: 'Not born yet', born: false };
  const plural = (n: number, w: string) => `${n} ${w}${n === 1 ? '' : 's'}`;
  let label: string;
  if (days < 14) label = plural(days, 'day');
  else if (days < 8 * 7) {
    const w = Math.floor(days / 7), d = days % 7;
    label = d ? `${plural(w, 'week')}, ${plural(d, 'day')}` : plural(w, 'week');
  } else {
    const b = new Date(birth), t = new Date(today);
    let months = (t.getFullYear() - b.getFullYear()) * 12 + (t.getMonth() - b.getMonth());
    if (t.getDate() < b.getDate()) months -= 1;
    if (months < 24) {
      const anchor = new Date(b); anchor.setMonth(b.getMonth() + months);
      const w = Math.floor((today - anchor.getTime()) / (7 * DAY));
      label = w ? `${plural(months, 'month')}, ${plural(w, 'week')}` : plural(months, 'month');
    } else {
      const y = Math.floor(months / 12), m = months % 12;
      label = m ? `${plural(y, 'year')}, ${plural(m, 'month')}` : plural(y, 'year');
    }
  }
  return { days, dayNumber: days + 1, label, born: true };
}

/** ms of [start,end) that falls inside [from,to) */
export function overlap(start: number, end: number, from: number, to: number): number {
  return Math.max(0, Math.min(end, to) - Math.max(start, from));
}
