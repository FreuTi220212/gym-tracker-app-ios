/** Records, progress and training days, calculated from the finished workouts. Pure functions like `model.ts`. */
import { isCardio, newestFirst, usedGroups, volume, type AppData, type SetEntry, type Workout, type WorkoutEntry } from './model.ts';

export type Metric = 'weight' | 'oneRM' | 'volume' | 'reps' | 'km' | 'time';
export type Point = { date: string; value: number };
export type Best = { value: number; set: SetEntry; date: string };
export type NewRecord = { exerciseID: string; name: string; metric: Metric; value: number; /** Only for more reps with the same weight. */ weight?: number };

export const METRICS: Record<Metric, { name: string; record: string; unit: string }> = {
  weight: { name: 'Weight', record: 'Heaviest weight', unit: 'kg' },
  oneRM: { name: '1RM', record: '1RM (estimated)', unit: 'kg' },
  volume: { name: 'Volume', record: 'Best set volume', unit: 'kg' },
  reps: { name: 'Reps', record: 'Most reps', unit: 'reps' },
  km: { name: 'Distance', record: 'Longest distance', unit: 'km' },
  time: { name: 'Time', record: 'Longest time', unit: 'min' },
};

const round = (n: number) => Math.round(n * 100) / 100;

/** Weight that would be possible once (Epley). */
export const oneRM = (weight: number, reps: number) => (reps === 1 ? weight : round(weight * (1 + reps / 30)));

/** What counts for a set: weights, only reps for body weight, or distance and time. */
export function valuesOf(s: SetEntry): [Metric, number][] {
  const { weight = 0, reps = 0, km = 0, seconds = 0 } = s;
  const all: [Metric, number][] = km || seconds ? [['km', km], ['time', round(seconds / 60)]]
    : weight ? [['weight', weight], ['oneRM', reps ? oneRM(weight, reps) : 0], ['volume', round(weight * reps)]] : [['reps', reps]];
  return all.filter(([, value]) => value > 0);
}

const counted = (e: WorkoutEntry) => e.sets.filter(s => s.done && !s.warmup);

/** Best value of each metric, for one exercise. Pass the workouts of `resultsOf`. */
export function records(results: Workout[]): Map<Metric, Best> {
  const best = new Map<Metric, Best>();
  for (const w of [...newestFirst(results)].reverse()) {
    for (const set of w.entries.flatMap(counted)) {
      for (const [metric, value] of valuesOf(set)) {
        if (value > (best.get(metric)?.value ?? 0)) best.set(metric, { value, set, date: w.start });
      }
    }
  }
  return best;
}

/** One value per workout, oldest first: the best set, for volume the sum of all sets. */
export function progress(results: Workout[], metric: Metric): Point[] {
  return [...newestFirst(results)].reverse().flatMap(w => {
    const values = w.entries.flatMap(counted).flatMap(valuesOf).filter(([m]) => m === metric).map(([, value]) => value);
    if (values.length === 0) return [];
    const value = metric === 'volume' ? values.reduce((a, b) => a + b, 0) : Math.max(...values);
    return [{ date: w.start, value: round(value) }];
  });
}

/**
 * New records per workout id, one per exercise. Compared with earlier results at the same gym; the first time counts too, and so
 * do more reps with a weight that was used before (both user requests). Those reps are no record if a heavier set had as many.
 */
export function newRecords(workouts: Workout[]): Map<string, NewRecord[]> {
  const best = new Map<string, number>();
  const earlier = new Map<string, SetEntry[]>();
  const found = new Map<string, NewRecord[]>();
  for (const w of [...newestFirst(workouts)].reverse()) {
    const list: NewRecord[] = [];
    for (const exerciseID of new Set(w.entries.map(e => e.exerciseID))) {
      const entries = w.entries.filter(e => e.exerciseID === exerciseID);
      const place = `${w.gymID}/${exerciseID}`;
      const sets = entries.flatMap(counted), before = earlier.get(place) ?? [];
      const today = new Map<Metric, number>();
      for (const [metric, value] of sets.flatMap(valuesOf)) today.set(metric, Math.max(today.get(metric) ?? 0, value));
      const base = { exerciseID, name: entries[0].name };
      const higher = (metric: Metric): NewRecord[] => {
        const value = today.get(metric) ?? 0;
        return value > (best.get(`${place}/${metric}`) ?? 0) ? [{ ...base, metric, value }] : [];
      };
      const moreReps = sets
        .filter(s => s.weight && s.reps && before.some(b => b.weight === s.weight)
          && !before.some(b => (b.weight ?? 0) >= s.weight! && (b.reps ?? 0) >= s.reps!))
        .sort((a, b) => b.weight! - a.weight! || b.reps! - a.reps!)
        .map((s): NewRecord => ({ ...base, metric: 'reps', value: s.reps!, weight: s.weight }));
      const record = [...higher('weight'), ...moreReps, ...(['oneRM', 'volume', 'reps', 'km', 'time'] as const).flatMap(higher)][0];
      if (record) list.push(record);
      for (const [metric, value] of today) best.set(`${place}/${metric}`, Math.max(best.get(`${place}/${metric}`) ?? 0, value));
      earlier.set(place, [...before, ...sets]);
    }
    if (list.length) found.set(w.id, list);
  }
  return found;
}

export const bestSet = (sets: SetEntry[]): SetEntry | undefined => {
  const score = (s: SetEntry) => { const v = new Map(valuesOf(s)); return v.get('oneRM') ?? v.get('km') ?? v.get('time') ?? v.get('reps') ?? 0; };
  return sets.filter(s => !s.warmup).reduce<SetEntry | undefined>((a, b) => (a && score(a) >= score(b) ? a : b), undefined);
};

// ---- Templates

/** Finished workouts of a template, newest first. */
export const workoutsOf = (d: AppData, templateID: string): Workout[] =>
  newestFirst(d.workouts.filter(w => w.templateID === templateID));

export const minutes = (w: Workout) => Math.max(0, Math.floor((Date.parse(w.end ?? w.start) - Date.parse(w.start)) / 60_000));

export const templateProgress = (list: Workout[], what: 'volume' | 'time'): Point[] =>
  [...newestFirst(list)].reverse().map(w => ({ date: w.start, value: what === 'volume' ? round(volume(w)) : minutes(w) }));

// ---- Days

const two = (n: number) => String(n).padStart(2, '0');
/** Local day, like 2026-12-24. */
export const dayKey = (date: Date) => `${date.getFullYear()}-${two(date.getMonth() + 1)}-${two(date.getDate())}`;
export const trainedDays = (list: Workout[]) => new Set(list.map(w => dayKey(new Date(w.start))));

/** The trained day nearest to a touch on the year calendar, at most 2.5 dots away. `x` and `y` are counted in dots. */
export function nearestDay(columns: (string | undefined)[][], days: Set<string>, x: number, y: number): string | undefined {
  let best: string | undefined, least = 2.5;
  columns.forEach((column, i) => column.forEach((day, j) => {
    const away = Math.hypot(i + 0.5 - x, j + 0.5 - y);
    if (day && days.has(day) && away <= least) { best = day; least = away; }
  }));
  return best;
}

/** Monday, 0:00 local time. `add` moves by whole weeks and stays right when the clock changes. */
export const monday = (date: Date, add = 0) =>
  new Date(date.getFullYear(), date.getMonth(), date.getDate() - ((date.getDay() + 6) % 7) + add * 7);

/** Columns of weeks (Monday first) for the year calendar. Days of other years are undefined. */
export function yearGrid(year: number): (string | undefined)[][] {
  const first = monday(new Date(year, 0, 1));
  const columns: (string | undefined)[][] = [];
  for (let start = first; start.getFullYear() <= year; start = monday(start, 1)) {
    columns.push(Array.from({ length: 7 }, (_, i) => {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      return day.getFullYear() === year ? dayKey(day) : undefined;
    }));
  }
  return columns;
}

/** Rows of weeks (Monday first) for one month. Days of other months are undefined. */
export function monthGrid(month: Date): (Date | undefined)[][] {
  const rows: (Date | undefined)[][] = [];
  const [year, index] = [month.getFullYear(), month.getMonth()];
  for (let start = monday(new Date(year, index, 1)); start <= new Date(year, index + 1, 0); start = monday(start, 1)) {
    rows.push(Array.from({ length: 7 }, (_, i) => {
      const day = new Date(start.getFullYear(), start.getMonth(), start.getDate() + i);
      return day.getMonth() === index ? day : undefined;
    }));
  }
  return rows;
}

/** Finished sets per muscle in the last days, most first. Every muscle of the exercise list is there, also with 0 (user request). */
export function muscleSets(d: AppData, days: number, now = new Date()): [string, number][] {
  const from = now.getTime() - days * 86_400_000;
  const muscles = new Map(d.exercises.map(e => [e.id, e.muscle]));
  const sets = new Map(d.exercises.filter(e => !isCardio(e)).map(e => [e.muscle, 0]));
  for (const e of d.workouts.filter(w => Date.parse(w.start) >= from).flatMap(w => w.entries)) {
    const muscle = e.cardio ? 'Cardio' : muscles.get(e.exerciseID);
    const count = counted(e).length;
    if (muscle && count) sets.set(muscle, (sets.get(muscle) ?? 0) + count);
  }
  return [...sets].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
}

/** Sums of one month for the recap below the calendar. Undefined without a workout. `muscle` is the group with the most sets. */
export function monthRecap(d: AppData, month: Date, found: Map<string, NewRecord[]>) {
  const key = dayKey(month).slice(0, 7);
  const list = d.workouts.filter(w => dayKey(new Date(w.start)).startsWith(key));
  if (!list.length) return undefined;
  const sum = (of: (w: Workout) => number) => list.reduce((n, w) => n + of(w), 0);
  const entries = list.flatMap(w => w.entries).map(e => ({ ...e, sets: counted(e) }));
  return {
    workouts: list.length, minutes: sum(minutes), volume: Math.round(sum(volume)), records: sum(w => found.get(w.id)?.length ?? 0),
    sets: entries.reduce((n, e) => n + e.sets.length, 0), muscle: usedGroups(d, entries)[0]?.[0],
  };
}

/** Set numbers of a workout. Reps count finished working sets only, like the volume. */
export function setFacts(d: AppData, w: Workout) {
  const count = (list: SetEntry[]) => ({ done: list.filter(s => s.done).length, all: list.length });
  const work = (e: WorkoutEntry) => e.sets.filter(s => !s.warmup), warm = (e: WorkoutEntry) => e.sets.filter(s => s.warmup);
  const groups = (pick: (e: WorkoutEntry) => SetEntry[]) => usedGroups(d, w.entries.map(e => ({ ...e, sets: pick(e) })));
  const done = new Map(groups(counted));
  return {
    work: count(w.entries.flatMap(work)),
    warmups: count(w.entries.flatMap(warm)),
    reps: w.entries.flatMap(counted).reduce((sum, s) => sum + (s.reps ?? 0), 0),
    muscles: groups(work).map(([name, all]) => ({ name, all, done: done.get(name) ?? 0 })),
    exercises: w.entries.map(e => ({ id: e.id, name: e.name, work: count(work(e)), warmups: count(warm(e)) })),
  };
}

// ---- Charts

/** Two to five round values that enclose the data. Never closer than 0.01, or two would look the same. */
export function ticks(values: number[]): number[] {
  let low = Math.min(...values), high = Math.max(...values);
  if (low === high) { low = Math.max(0, low - Math.max(1, low * 0.1)); high += Math.max(1, high * 0.1); }
  const raw = Math.max(0.01, (high - low) / 3);
  const power = 10 ** Math.floor(Math.log10(raw));
  const size = [1, 2, 2.5, 5, 10].map(n => n * power).find(n => n >= raw)!;
  const start = Math.floor(low / size), end = Math.ceil(high / size);
  return Array.from({ length: end - start + 1 }, (_, i) => round((start + i) * size));
}
