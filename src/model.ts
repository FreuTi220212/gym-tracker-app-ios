/** Data types and all rules, as pure functions `AppData -> AppData`. The JSON format is the one of the old Swift app. */

export type Gym = { id: string; name: string };

export type Exercise = {
  id: string;
  name: string;
  muscle: string;
  equipment: string;
  /** Gyms where this exercise is possible. Empty means everywhere. */
  gymIDs: string[];
  /** Note per gym (seat position, handle, ...). Key: gym id. */
  notes: Record<string, string>;
};

export type TemplateItem = {
  id: string; exerciseID: string; sets: number; repsMin: number; repsMax: number; rest: number;
};

/** Without a gymID the template is shown at every gym. */
export type Template = { id: string; name: string; split: string; gymID?: string; items: TemplateItem[] };

export type SetEntry = { id: string; weight?: number; reps?: number; done: boolean };

/** `name` is a snapshot, so history survives deleting the exercise. */
export type WorkoutEntry = {
  id: string; exerciseID: string; name: string; target: string; rest: number; sets: SetEntry[];
};

/** Dates are ISO strings. `gymName` is a snapshot, so history survives deleting the gym. */
export type Workout = {
  id: string; name: string; gymID: string; gymName: string; start: string; end?: string; entries: WorkoutEntry[];
};

export type AppData = {
  version: number;
  gyms: Gym[];
  exercises: Exercise[];
  templates: Template[];
  workouts: Workout[];
  active?: Workout;
  selectedGymID: string;
  restEnd?: string;
  /** Version of the exercise library whose exercises were already added. Missing = 1. Stays on the device. */
  library?: number;
};

export type LibraryItem = {
  id: string; name: string; muscle: string; secondary: string[]; equipment: string; steps: string[];
  /** Other names, only for the search. */
  aliases?: string[];
  /** Library version that brought this exercise. Missing = 1. */
  since?: number;
};

export type LastResult = { sets: SetEntry[]; date: string; gymName: string; sameGym: boolean };

/** Random v4 UUID in upper case. Only has to be unique on this phone, not unguessable. */
export function newID(): string {
  return 'xxxxxxxx-xxxx-4xxx-yxxx-xxxxxxxxxxxx'.replace(/[xy]/g, c => {
    const r = Math.floor(Math.random() * 16);
    return (c === 'x' ? r : (r & 3) | 8).toString(16);
  }).toUpperCase();
}

// ---- Reading

export const selectedGym = (d: AppData): Gym => d.gyms.find(g => g.id === d.selectedGymID) ?? d.gyms[0];
export const findExercise = (d: AppData, id: string) => d.exercises.find(e => e.id === id);
export const isAvailable = (e: Exercise, gymID: string) => e.gymIDs.length === 0 || e.gymIDs.includes(gymID);
export const templatesAt = (d: AppData, gymID: string) => d.templates.filter(t => !t.gymID || t.gymID === gymID);
export const splitsIn = (list: Template[]) => [...new Set(list.map(t => t.split))];
export const newestFirst = (list: Workout[]) => [...list].sort((a, b) => Date.parse(b.start) - Date.parse(a.start));

const doneSetsOf = (w: Workout) => w.entries.flatMap(e => e.sets).filter(s => s.done);
export const doneSets = (w: Workout) => doneSetsOf(w).length;
export const volume = (w: Workout) => doneSetsOf(w).reduce((sum, s) => sum + (s.weight ?? 0) * (s.reps ?? 0), 0);

/** Every word must appear in the name, another name, muscle or equipment, in any order ("press dumbbell"). */
export function matches(e: Exercise, query: string, aliases: string[] = []): boolean {
  const plain = (text: string) => text.toLowerCase().replace(/['’]/g, '').replace(/[^\p{L}\p{N}/]+/gu, ' ').trim();
  const text = plain(`${e.name} ${e.muscle} ${e.equipment} ${aliases.join(' ')}`);
  return plain(query).split(/\s+/).every(word => text.includes(word));
}

/** Newest result at this gym. Machines differ, so another gym is only a fallback. */
export function lastResult(d: AppData, exerciseID: string, gymID: string): LastResult | undefined {
  let other: LastResult | undefined;
  for (const w of newestFirst(d.workouts)) {
    const sets = w.entries.filter(e => e.exerciseID === exerciseID).flatMap(e => e.sets);
    if (sets.length === 0) continue;
    const result = { sets, date: w.start, gymName: w.gymName, sameGym: w.gymID === gymID };
    if (result.sameGym) return result;
    other ??= result;
  }
  return other;
}

/** Exercises in any template or workout. They are listed first. */
export function usedExerciseIDs(d: AppData): Set<string> {
  const workouts = d.active ? [...d.workouts, d.active] : d.workouts;
  return new Set([
    ...d.templates.flatMap(t => t.items.map(i => i.exerciseID)),
    ...workouts.flatMap(w => w.entries.map(e => e.exerciseID)),
  ]);
}

/** Finished workouts with this exercise, newest first, reduced to this exercise. */
export const resultsOf = (d: AppData, exerciseID: string): Workout[] =>
  newestFirst(d.workouts)
    .map(w => ({ ...w, entries: w.entries.filter(e => e.exerciseID === exerciseID) }))
    .filter(w => w.entries.length > 0);

// ---- Workout

export const newItem = (exerciseID: string): TemplateItem =>
  ({ id: newID(), exerciseID, sets: 3, repsMin: 8, repsMax: 12, rest: 120 });

/** Weights are only prefilled from the same gym. */
function makeEntry(d: AppData, item: TemplateItem, gymID: string): WorkoutEntry | undefined {
  const exercise = findExercise(d, item.exerciseID);
  if (!exercise) return undefined;
  const result = lastResult(d, item.exerciseID, gymID);
  const previous = result?.sameGym ? result.sets : [];
  const sets = Array.from({ length: Math.max(1, item.sets) }, (_, i): SetEntry => {
    const old = previous[i] ?? previous.at(-1);
    return { id: newID(), weight: old?.weight, reps: old?.reps ?? item.repsMin, done: false };
  });
  const target = item.repsMin === item.repsMax ? `${item.repsMin}` : `${item.repsMin}-${item.repsMax}`;
  return { id: newID(), exerciseID: exercise.id, name: exercise.name, target, rest: item.rest, sets };
}

export function startWorkout(d: AppData, template?: Template, now = new Date()): AppData {
  if (d.active) return d;
  const gym = selectedGym(d);
  const entries = (template?.items ?? []).map(i => makeEntry(d, i, gym.id)).filter(e => e !== undefined);
  const active: Workout = {
    id: newID(), name: template?.name ?? 'Quick workout', gymID: gym.id, gymName: gym.name,
    start: now.toISOString(), entries,
  };
  return { ...d, active, restEnd: undefined };
}

const withEntries = (d: AppData, change: (list: WorkoutEntry[]) => WorkoutEntry[]): AppData =>
  d.active ? { ...d, active: { ...d.active, entries: change(d.active.entries) } } : d;

export const changeEntry = (d: AppData, entryID: string, change: (e: WorkoutEntry) => WorkoutEntry): AppData =>
  withEntries(d, list => list.map(e => (e.id === entryID ? change(e) : e)));

export const changeSet = (d: AppData, entryID: string, setID: string, change: Partial<SetEntry>): AppData =>
  changeEntry(d, entryID, e => ({ ...e, sets: e.sets.map(s => (s.id === setID ? { ...s, ...change } : s)) }));

export const addSet = (d: AppData, entryID: string): AppData =>
  changeEntry(d, entryID, e => {
    const last = e.sets.at(-1);
    return { ...e, sets: [...e.sets, { id: newID(), weight: last?.weight, reps: last?.reps, done: false }] };
  });

/** Removes the last set, but never a finished one or the only one. */
export const removeSet = (d: AppData, entryID: string): AppData =>
  changeEntry(d, entryID, e => (e.sets.length > 1 && !e.sets.at(-1)!.done ? { ...e, sets: e.sets.slice(0, -1) } : e));

export const removeEntry = (d: AppData, entryID: string): AppData =>
  withEntries(d, list => list.filter(e => e.id !== entryID));

export const moveEntry = (d: AppData, entryID: string, offset: number): AppData =>
  withEntries(d, list => moved(list, list.findIndex(e => e.id === entryID), offset));

export function moved<T>(list: T[], index: number, offset: number): T[] {
  const to = index + offset;
  if (index < 0 || to < 0 || to >= list.length) return list;
  const copy = [...list];
  copy.splice(to, 0, ...copy.splice(index, 1));
  return copy;
}

export function addToWorkout(d: AppData, exerciseID: string): AppData {
  const entry = d.active && makeEntry(d, newItem(exerciseID), d.active.gymID);
  return entry ? withEntries(d, list => [...list, entry]) : d;
}

/** Replaces an exercise and keeps set count, target and rest. Finished sets stay as their own entry. */
export function swapEntry(d: AppData, entryID: string, exerciseID: string): AppData {
  const old = d.active?.entries.find(e => e.id === entryID);
  if (!d.active || !old) return d;
  const done = old.sets.filter(s => s.done);
  const item = { ...newItem(exerciseID), sets: Math.max(1, old.sets.length - done.length), rest: old.rest };
  const made = makeEntry(d, item, d.active.gymID);
  if (!made) return d;
  const next = { ...made, target: old.target };
  return withEntries(d, list =>
    list.flatMap(e => (e.id !== entryID ? [e] : done.length ? [{ ...old, sets: done }, next] : [next])));
}

/** Toggles a set. Finishing one starts the rest and copies its weight to the empty sets after it. */
export function toggleSet(d: AppData, entryID: string, setID: string, now = new Date()): AppData {
  const entry = d.active?.entries.find(e => e.id === entryID);
  const index = entry?.sets.findIndex(s => s.id === setID) ?? -1;
  if (!entry || index < 0) return d;
  const set = entry.sets[index];
  if (set.done) return changeSet(d, entryID, setID, { done: false });
  if (!set.reps) return d;
  const next = changeEntry(d, entryID, e => ({
    ...e,
    sets: e.sets.map((s, i) => {
      if (i === index) return { ...s, done: true };
      return i > index && !s.done && s.weight === undefined ? { ...s, weight: set.weight } : s;
    }),
  }));
  const restEnd = entry.rest > 0 ? new Date(now.getTime() + entry.rest * 1000).toISOString() : undefined;
  return { ...next, restEnd };
}

/** Saves finished sets only. A workout without any finished set is dropped. */
export function finishWorkout(d: AppData, now = new Date()): AppData {
  if (!d.active) return d;
  const entries = d.active.entries
    .map(e => ({ ...e, sets: e.sets.filter(s => s.done) }))
    .filter(e => e.sets.length > 0);
  const workouts = entries.length ? [...d.workouts, { ...d.active, end: now.toISOString(), entries }] : d.workouts;
  return { ...d, workouts, active: undefined, restEnd: undefined };
}

export const discardWorkout = (d: AppData): AppData => ({ ...d, active: undefined, restEnd: undefined });
export const deleteWorkout = (d: AppData, id: string): AppData =>
  ({ ...d, workouts: d.workouts.filter(w => w.id !== id) });

// ---- Gyms

export const addGym = (d: AppData, name: string): AppData => ({ ...d, gyms: [...d.gyms, { id: newID(), name }] });
export const renameGym = (d: AppData, id: string, name: string): AppData =>
  ({ ...d, gyms: d.gyms.map(g => (g.id === id ? { ...g, name } : g)) });

/** Templates of a deleted gym are kept and become visible everywhere. History is untouched. */
export function deleteGym(d: AppData, id: string): AppData {
  if (d.gyms.length < 2 || d.active?.gymID === id) return d;
  const gyms = d.gyms.filter(g => g.id !== id);
  return {
    ...d,
    gyms,
    templates: d.templates.map(t => (t.gymID === id ? { ...t, gymID: undefined } : t)),
    exercises: d.exercises.map(e => {
      if (!e.gymIDs.includes(id) && !(id in e.notes)) return e;
      const { [id]: _, ...notes } = e.notes;
      return { ...e, notes, gymIDs: e.gymIDs.filter(g => g !== id) };
    }),
    selectedGymID: d.selectedGymID === id ? gyms[0].id : d.selectedGymID,
  };
}

// ---- Exercises

const changeExercise = (d: AppData, id: string, change: (e: Exercise) => Exercise): AppData =>
  ({ ...d, exercises: d.exercises.map(e => (e.id === id ? change(e) : e)) });

/** The last remaining gym cannot be switched off. All gyms is stored as an empty list. */
export const setAvailable = (d: AppData, id: string, gymID: string, available: boolean): AppData =>
  changeExercise(d, id, e => {
    const on = d.gyms.map(g => g.id).filter(g => (g === gymID ? available : isAvailable(e, g)));
    if (on.length === 0) return e;
    return { ...e, gymIDs: on.length === d.gyms.length ? [] : on };
  });

export const setNote = (d: AppData, id: string, gymID: string, text: string): AppData =>
  changeExercise(d, id, e => {
    const { [gymID]: _, ...notes } = e.notes;
    return { ...e, notes: text.trim() ? { ...notes, [gymID]: text.trim() } : notes };
  });

export const newExercise = (name: string, muscle: string, equipment: string, id = newID()): Exercise =>
  ({ id, name, muscle, equipment, gymIDs: [], notes: {} });

export const addExercise = (d: AppData, exercise: Exercise): AppData => ({
  ...d,
  exercises: [...d.exercises, exercise].sort((a, b) => {
    const x = a.name.toLowerCase(), y = b.name.toLowerCase();
    return x < y ? -1 : x > y ? 1 : 0;
  }),
});

export const deleteExercise = (d: AppData, id: string): AppData => ({
  ...d,
  exercises: d.exercises.filter(e => e.id !== id),
  templates: d.templates.map(t => ({ ...t, items: t.items.filter(i => i.exerciseID !== id) })),
});

// ---- Templates

export const saveTemplate = (d: AppData, t: Template): AppData => ({
  ...d,
  templates: d.templates.some(x => x.id === t.id) ? d.templates.map(x => (x.id === t.id ? t : x)) : [...d.templates, t],
});

export const deleteTemplate = (d: AppData, id: string): AppData =>
  ({ ...d, templates: d.templates.filter(t => t.id !== id) });

export const duplicateTemplate = (d: AppData, id: string): AppData => ({
  ...d,
  templates: d.templates.flatMap(t => (t.id !== id ? [t] : [t, {
    ...t, id: newID(), name: `${t.name} copy`, items: t.items.map(i => ({ ...i, id: newID() })),
  }])),
});

// ---- First start and files

const PPL: [string, [string, number, number, number, number][]][] = [
  ['Push', [
    ['Barbell Bench Press - Medium Grip', 3, 6, 10, 180], ['Incline Dumbbell Press', 3, 8, 12, 120],
    ['Machine Shoulder (Military) Press', 3, 8, 12, 120], ['Side Lateral Raise', 3, 12, 15, 90],
    ['Triceps Pushdown', 3, 10, 15, 90]]],
  ['Pull', [
    ['Wide-Grip Lat Pulldown', 3, 8, 12, 120], ['Seated Cable Rows', 3, 8, 12, 120],
    ['Reverse Machine Flyes', 3, 12, 15, 90], ['Dumbbell Bicep Curl', 3, 8, 12, 90], ['Hammer Curls', 3, 8, 12, 90]]],
  ['Legs', [
    ['Barbell Squat', 3, 6, 10, 180], ['Leg Press', 3, 8, 12, 150], ['Lying Leg Curls', 3, 10, 15, 90],
    ['Leg Extensions', 3, 10, 15, 90], ['Standing Calf Raises', 3, 10, 15, 90]]],
];

export function seed(library: LibraryItem[]): AppData {
  const gyms = ['Main', 'Side 1', 'Side 2'].map(name => ({ id: newID(), name }));
  const exercises = library.map(i => newExercise(i.name, i.muscle, i.equipment, i.id));
  const templates = PPL.map(([name, items]): Template => ({
    id: newID(), name, split: 'Push Pull Legs',
    items: items.flatMap(([title, sets, repsMin, repsMax, rest]) => {
      const exercise = exercises.find(e => e.name === title);
      return exercise ? [{ id: newID(), exerciseID: exercise.id, sets, repsMin, repsMax, rest }] : [];
    }),
  }));
  return { version: 1, gyms, exercises, templates, workouts: [], selectedGymID: gyms[0].id, library: LIBRARY };
}

/** Raise it when `tools/make-library.py` adds exercises, and give those the new number as `since`. */
export const LIBRARY = 3;

/**
 * Adds the exercises of a newer library to existing data, once. If another device already brought some of them over the sync,
 * nothing is added, so exercises deleted there do not come back.
 */
export function addNewDefaults(d: AppData, library: LibraryItem[]): AppData {
  const from = d.library ?? 1;
  if (from >= LIBRARY) return d;
  const fresh = library.filter(i => (i.since ?? 1) > from);
  const known = new Set(d.exercises.map(e => e.id));
  if (fresh.some(i => known.has(i.id))) return { ...d, library: LIBRARY };
  const added = fresh.map(i => newExercise(i.name, i.muscle, i.equipment, i.id));
  return { ...d, library: LIBRARY, exercises: byName([...d.exercises, ...added]) };
}

export function byName(list: Exercise[]): Exercise[] {
  const name = (e: Exercise) => e.name.toLowerCase();
  return [...list].sort((a, b) => (name(a) < name(b) ? -1 : name(a) > name(b) ? 1 : 0));
}

/** Reads saved data or a backup, also one from the old Swift app. Throws if it is something else. */
export function decode(raw: string): AppData {
  const fail = (): never => { throw new Error('This file is not a gym backup'); };
  let d: any;
  try { d = JSON.parse(raw); } catch { fail(); }
  const text = (...values: unknown[]) => values.every(v => typeof v === 'string');
  const list = (value: unknown, ok: (x: any) => boolean) =>
    Array.isArray(value) && value.every(x => x !== null && typeof x === 'object' && ok(x));
  const number = (v: unknown) => v === undefined || v === null || typeof v === 'number';
  const workout = (w: any) => text(w.id, w.name, w.gymID, w.gymName, w.start) && !Number.isNaN(Date.parse(w.start))
    && list(w.entries, e => text(e.id, e.exerciseID, e.name)
      && list(e.sets, s => text(s.id) && number(s.weight) && number(s.reps)));
  const valid = d !== null && typeof d === 'object' && text(d.selectedGymID)
    && list(d.gyms, g => text(g.id, g.name)) && d.gyms.length > 0
    && list(d.exercises, e => text(e.id, e.name, e.muscle, e.equipment) && Array.isArray(e.gymIDs)
      && e.notes !== null && typeof e.notes === 'object')
    && list(d.templates, t => text(t.id, t.name, t.split)
      && list(t.items, i => text(i.id, i.exerciseID)
        && [i.sets, i.repsMin, i.repsMax, i.rest].every(n => typeof n === 'number')))
    && list(d.workouts, workout) && (d.active == null || (typeof d.active === 'object' && workout(d.active)));
  return valid ? d : fail();
}
