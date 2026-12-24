import type { SetEntry, Workout } from './model.ts';

export const number = (value?: number | null) => (value == null ? '' : String(Math.round(value * 100) / 100));

/** Accepts comma and dot. Rejects negative, huge and non-numeric input. */
export function parse(text: string): number | undefined {
  const clean = text.trim().replace(',', '.');
  if (!/^(\d+\.?\d*|\.\d+)$/.test(clean)) return undefined;
  const value = Number(clean);
  return value < 10_000 ? value : undefined;
}

export const set = (s: SetEntry) => (s.weight ? `${number(s.weight)} × ${s.reps ?? 0}` : `${s.reps ?? 0} reps`);
export const sets = (list: SetEntry[]) => list.map(set).join(', ');

export const count = (n: number, word: string) => `${n} ${word}${n === 1 ? '' : 's'}`;

const two = (n: number) => String(n).padStart(2, '0');
export const rest = (seconds: number) => `${Math.floor(seconds / 60)}:${two(seconds % 60)}`;

/** Running time, h:mm:ss or m:ss. */
export function clock(seconds: number): string {
  const s = Math.max(0, Math.floor(seconds));
  const h = Math.floor(s / 3600);
  return h ? `${h}:${two(Math.floor((s % 3600) / 60))}:${two(s % 60)}` : rest(s);
}

export function duration(w: Workout): string {
  const minutes = Math.floor((Date.parse(w.end ?? new Date().toISOString()) - Date.parse(w.start)) / 60_000);
  return minutes < 60 ? `${minutes} min` : `${Math.floor(minutes / 60)} h ${minutes % 60} min`;
}

const DAYS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const MONTHS = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
export function day(iso: string): string {
  const d = new Date(iso);
  return `${DAYS[d.getDay()]} ${d.getDate()} ${MONTHS[d.getMonth()]}`;
}
