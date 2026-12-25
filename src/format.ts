import type { SetEntry, Workout } from './model.ts';

export const number = (value?: number | null) => (value == null ? '' : String(Math.round(value * 100) / 100));

/** Accepts comma and dot. Rejects negative, huge and non-numeric input. */
export function parse(text: string): number | undefined {
  const clean = text.trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return undefined;
  const value = Number(clean);
  return value < 10_000 ? value : undefined;
}

export function set(s: SetEntry): string {
  if (s.km || s.seconds) return [s.km && `${number(s.km)} km`, s.seconds && clock(s.seconds)].filter(Boolean).join(' in ');
  return s.weight ? `${number(s.weight)} × ${s.reps ?? 0}` : `${s.reps ?? 0} reps`;
}
export const sets = (list: SetEntry[]) => list.map(s => (s.warmup ? `W ${set(s)}` : set(s))).join(', ');

export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const two = (n: number) => String(n).padStart(2, '0');
export const rest = (seconds: number) => `${Math.floor(seconds / 60)}:${two(seconds % 60)}`;

/** Running time, h:mm:ss or m:ss. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : rest(s);
}

export const hours = (minutes: number) => (minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`);
export const duration = (w: Workout) =>
  hours(Math.max(0, Math.floor((Date.parse(w.end ?? new Date().toISOString()) - Date.parse(w.start)) / 60_000)));

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function day(iso: string): string {
  const d = new Date(iso);
  return `${DAYS[d.getDay()]} ${date(iso)}`;
}

/** Start and end of a workout, "17:05 - 18:20". */
export function times(w: Workout): string {
  const time = (iso: string) => { const d = new Date(iso); return `${two(d.getHours())}:${two(d.getMinutes())}`; };
  return w.end ? `${time(w.start)} - ${time(w.end)}` : time(w.start);
}

/** The year only if it is not this one. */
export function date(iso: string, now = new Date()): string {
  const d = new Date(iso);
  return `${d.getDate()} ${MONTHS[d.getMonth()]}${d.getFullYear() === now.getFullYear() ? '' : ` ${d.getFullYear()}`}`;
}

export const month = (iso: string) => `${MONTHS[new Date(iso).getMonth()]} ${new Date(iso).getFullYear()}`;

export function ago(iso: string, now = new Date()): string {
  const midnight = (d: Date) => Date.UTC(d.getFullYear(), d.getMonth(), d.getDate());
  const days = Math.round((midnight(now) - midnight(new Date(iso))) / 86_400_000);
  return days <= 0 ? 'today' : days === 1 ? 'yesterday' : `${days} days ago`;
}
