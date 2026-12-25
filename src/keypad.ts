import { number, parse, clock } from './format.ts';

/** Rules of the own number pad. `typed` is the text while typing, undefined right after a field is chosen. */
export type FieldName = 'weight' | 'reps' | 'km' | 'seconds';
export const KEYS = ['1', '2', '3', '4', '5', '6', '7', '8', '9', '.', '0', '<'] as const;
export type Key = (typeof KEYS)[number];

const STEP: Record<FieldName, number> = { weight: 2.5, reps: 1, km: 0.1, seconds: 30 };
const VALID: Record<FieldName, RegExp> = {
  weight: /^\d{0,4}(\.\d{0,2})?$/, reps: /^\d{0,3}$/, km: /^\d{0,3}(\.\d{0,2})?$/, seconds: /^\d{0,6}$/,
};
export const hasPoint = (field: FieldName) => field === 'weight' || field === 'km';

/** The first key replaces the old value, "<" then clears it. */
export function press(field: FieldName, typed: string | undefined, key: Key): string {
  if (key === '<') return (typed ?? '').slice(0, -1);
  const next = (typed ?? '') + key;
  return VALID[field].test(next) ? next : typed ?? '';
}

/** Times are typed without colon: 2530 is 25:30. */
export function valueOf(field: FieldName, typed: string): number | undefined {
  if (field !== 'seconds') return parse(typed);
  if (!typed) return undefined;
  const n = Number(typed);
  return Math.floor(n / 10000) * 3600 + (Math.floor(n / 100) % 100) * 60 + (n % 100);
}

export function step(field: FieldName, value: number | undefined, direction: 1 | -1): number {
  return Math.max(0, Math.round(((value ?? 0) + direction * STEP[field]) * 100) / 100);
}

export function show(field: FieldName, value: number | undefined, typed?: string): string {
  if (field !== 'seconds') return typed ?? number(value);
  if (typed === undefined) return value ? clock(value) : '';
  const digits = typed.padStart(3, '0');
  return typed && [digits.slice(0, -4), digits.slice(-4, -2), digits.slice(-2)].filter(Boolean).join(':');
}
