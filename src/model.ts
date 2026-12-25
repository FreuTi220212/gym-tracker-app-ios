/** Data types and all rules, as pure functions `AppData -> AppData`. The JSON format is the one of the old Swift app. */

import { CARDIO } from './cardio.ts';

/** Read `main` only through `mainGym`: two devices can mark two gyms, or the marked one was deleted. */
export type Gym = { id: string; name: string; main?: boolean };

export type Reps = { min: number; max: number };

export type Exercise = {
  id: string;
  name: string;
  muscle: string;
  equipment: string;
  /** Gyms where this exercise is possible. Empty means everywhere. */
  gymIDs: string[];
  /** Note per gym (seat position, handle, ...). Key: gym id. */
  notes: Record<string, string>;
  /** Rest in seconds per gym, set by the user. Key: gym id. Goes before the rest in templates. */
  rests?: Record<string, number>;
  /** Preferred reps, for all gyms. New items start with it, a template can still differ. */
  reps?: Reps;
  /** Lifting aids the user always takes for it, for all gyms. See `AIDS`. */
  aids?: string[];
  /** Logged as distance and time. Only set for own exercises, the library ones are in `cardio.ts`. */
  cardio?: boolean;
};

export type TemplateItem = {
  id: string; exerciseID: string; sets: number; repsMin: number; repsMax: number; rest: number;
  /** Warm-up sets, in addition to `sets`. */
  warmups?: number;
};

/** Belongs to one gym. Only old data has templates without `gymID`, see `perGym`. `split` is not shown any more, only kept for the file format.
 * `order` is the place in the list of its gym, set by the first sorting (the sync does not keep the order of the array). */
export type Template = { id: string; name: string; split: string; gymID?: string; items: TemplateItem[]; order?: number };

/** Weight and reps, or km and seconds for cardio. Warm-ups do not count for volume and set count. */
export type SetEntry = {
  id: string; weight?: number; reps?: number; km?: number; seconds?: number; warmup?: boolean; done: boolean;
};

/** `name` is a snapshot, so history survives deleting the exercise. */
export type WorkoutEntry = {
  id: string; exerciseID: string; name: string; target: string; rest: number; sets: SetEntry[]; cardio?: boolean;
  /** Lifting aids used in this workout. */
  aids?: string[];
};

/** Dates are ISO strings. `gymName` is a snapshot, so history survives deleting the gym. */
export type Workout = {
  id: string; name: string; gymID: string; gymName: string; start: string; end?: string; entries: WorkoutEntry[];
  /** Template it was started from. */
  templateID?: string;
  /** Muscle groups that were really trained, most sets first. Saved when it is finished, shown in the opened workout of History. */
  muscles?: string[];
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
  /** Template that is being edited, so a restart does not lose it. `rests` by exercise. Stays on the device. */
  draft?: { template: Template; rests: Record<string, number> };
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

export const mainGym = (d: AppData): Gym => d.gyms.filter(g => g.main).sort((a, b) => (a.id < b.id ? -1 : 1))[0] ?? d.gyms[0];
/** All gyms, the main one first. */
export const gymsOf = (d: AppData): Gym[] => { const main = mainGym(d); return [main, ...d.gyms.filter(g => g !== main)]; };
export const selectedGym = (d: AppData): Gym => d.gyms.find(g => g.id === d.selectedGymID) ?? mainGym(d);
/** The name of today, so a renamed gym is not shown with its old name. The snapshot is only for deleted gyms. */
export const gymNameOf = (d: AppData, w: Workout) => d.gyms.find(g => g.id === w.gymID)?.name ?? w.gymName;
export const findExercise = (d: AppData, id: string) => d.exercises.find(e => e.id === id);
export const isAvailable = (e: Exercise, gymID: string) => e.gymIDs.length === 0 || e.gymIDs.includes(gymID);
/** In the order of the user, new ones last. */
export const templatesAt = (d: AppData, gymID: string) =>
  d.templates.filter(t => t.gymID === gymID).sort((a, b) => (a.order ?? 1e9) - (b.order ?? 1e9));
export const newestFirst = (list: Workout[]) => [...list].sort((a, b) => Date.parse(b.start) - Date.parse(a.start));

export const isCardio = (e: Exercise) => e.cardio ?? CARDIO.has(e.id);

const doneSetsOf = (w: Workout) => w.entries.flatMap(e => e.sets).filter(s => s.done && !s.warmup);
/** Also true if only warm-ups are done. */
export const hasDone = (w: Workout) => w.entries.some(e => e.sets.some(s => s.done));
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
    const result = { sets, date: w.start, gymName: gymNameOf(d, w), sameGym: w.gymID === gymID };
    if (result.sameGym) return result;
    other ??= result;
  }
  return other;
}

/** The set of last time in the same position. Warm-ups are compared with warm-ups. */
export function previousSet(before: SetEntry[], sets: SetEntry[], index: number): SetEntry | undefined {
  const same = (s: SetEntry) => !s.warmup === !sets[index].warmup;
  return before.filter(same)[sets.slice(0, index).filter(same).length];
}

/** Exercises in any template or workout. They are listed first. */
export function usedExerciseIDs(d: AppData): Set<string> {
  const workouts = d.active ? [...d.workouts, d.active] : d.workouts;
  return new Set([
    ...d.templates.flatMap(t => t.items.map(i => i.exerciseID)),
    ...workouts.flatMap(w => w.entries.map(e => e.exerciseID)),
  ]);
}

/** Exercises with at least one finished set, at any gym. */
export const doneExerciseIDs = (d: AppData): Set<string> =>
  new Set(d.workouts.flatMap(w => w.entries.filter(e => e.sets.some(s => s.done)).map(e => e.exerciseID)));

/** Finished workouts with this exercise, newest first, reduced to this exercise. */
export const resultsOf = (d: AppData, exerciseID: string): Workout[] =>
  newestFirst(d.workouts)
    .map(w => ({ ...w, entries: w.entries.filter(e => e.exerciseID === exerciseID) }))
    .filter(w => w.entries.length > 0);

// ---- Workout

export const newItem = (e: Exercise, gymID = ''): TemplateItem =>
  ({ id: newID(), exerciseID: e.id, sets: isCardio(e) ? 1 : 3, repsMin: e.reps?.min ?? 8, repsMax: e.reps?.max ?? 12, rest: e.rests?.[gymID] ?? (isCardio(e) ? 0 : 120) });

/** Another exercise in a template item. Keeps the sets, and the reps if the new one has no preferred ones (not between weights and cardio). */
export function swapItem(d: AppData, item: TemplateItem, e: Exercise, gymID?: string): TemplateItem {
  const old = findExercise(d, item.exerciseID), plain = { ...newItem(e, gymID), id: item.id };
  if (!old || isCardio(old) !== isCardio(e)) return plain;
  const { sets, warmups, repsMin, repsMax } = item;
  return { ...plain, sets, warmups, ...(e.reps ? {} : { repsMin, repsMax }), rest: e.rests?.[gymID ?? ''] ?? item.rest };
}

/** "8-12", or "8". */
export const range = (min: number, max: number) => (min === max ? `${min}` : `${min}-${max}`);

/** Values are only prefilled from the same gym. */
function makeEntry(d: AppData, item: TemplateItem, gymID: string): WorkoutEntry | undefined {
  const exercise = findExercise(d, item.exerciseID);
  if (!exercise) return undefined;
  const result = lastResult(d, item.exerciseID, gymID);
  const previous = result?.sameGym ? result.sets : [];
  const cardio = isCardio(exercise);
  const make = (length: number, warmup: boolean) => {
    const before = previous.filter(s => !s.warmup === !warmup);
    return Array.from({ length }, (_, i): SetEntry => {
      const old = before[i] ?? before.at(-1);
      const values = cardio ? { km: old?.km, seconds: old?.seconds } : { weight: old?.weight, reps: old?.reps ?? (previous.length ? item.repsMin : undefined) };
      return { id: newID(), ...values, ...(warmup ? { warmup } : {}), done: false };
    });
  };
  const sets = [...make(item.warmups ?? 0, true), ...make(Math.max(1, item.sets), false)];
  const base = { id: newID(), exerciseID: exercise.id, name: exercise.name, rest: exercise.rests?.[gymID] ?? item.rest, sets, ...(exercise.aids?.length ? { aids: exercise.aids } : {}) };
  if (cardio) return { ...base, target: '', cardio };
  return { ...base, target: range(item.repsMin, item.repsMax) };
}

/** Names of a running workout without template, by the hour it starts (local time). The first one is from older versions. */
const FREE = ['Quick workout', 'Morning workout', 'Afternoon workout', 'Evening workout', 'Night workout'];
export const freeName = (now: Date): string => {
  const h = now.getHours();
  return FREE[h < 5 ? 4 : h < 12 ? 1 : h < 17 ? 2 : h < 22 ? 3 : 4];
};

/** "Pull (Back Biceps)" is "Pull" on the start button only. Everything else shows the full name (user request). */
export const shortName = (name: string) => name.replace(/\s*\([^)]*\)?/g, ' ').replace(/\s+/g, ' ').trim() || name;

export function startWorkout(d: AppData, template?: Template, now = new Date()): AppData {
  if (d.active) return d;
  const gym = selectedGym(d);
  const entries = (template?.items ?? []).map(i => makeEntry(d, i, gym.id)).filter(e => e !== undefined);
  const active: Workout = {
    id: newID(), name: template?.name ?? freeName(now), gymID: gym.id, gymName: gym.name,
    start: now.toISOString(), entries,
    ...(d.templates.some(t => t.id === template?.id && t.gymID === gym.id) ? { templateID: template!.id } : {}),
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
    const { weight, reps, km, seconds }: Partial<SetEntry> = e.sets.filter(s => !s.warmup).at(-1) ?? {};
    return { ...e, sets: [...e.sets, { id: newID(), weight, reps, km, seconds, done: false }] };
  });

/** The only set stays. */
export const removeSet = (d: AppData, entryID: string, setID: string): AppData =>
  changeEntry(d, entryID, e => (e.sets.length > 1 ? { ...e, sets: e.sets.filter(s => s.id !== setID) } : e));

/** Adds an empty warm-up set after the other warm-ups. */
export const addWarmup = (d: AppData, entryID: string): AppData =>
  changeEntry(d, entryID, e => {
    const at = e.sets.findLastIndex(s => s.warmup) + 1;
    return { ...e, sets: [...e.sets.slice(0, at), { id: newID(), warmup: true, done: false }, ...e.sets.slice(at)] };
  });

export const removeEntry = (d: AppData, entryID: string): AppData =>
  withEntries(d, list => list.filter(e => e.id !== entryID));

/** Moves an exercise of the running workout to the place `to`. */
export const moveEntry = (d: AppData, entryID: string, to: number): AppData =>
  withEntries(d, list => { const from = list.findIndex(e => e.id === entryID); return moved(list, from, to - from); });

export function moved<T>(list: T[], index: number, offset: number): T[] {
  const to = index + offset;
  if (index < 0 || to < 0 || to >= list.length) return list;
  const copy = [...list];
  copy.splice(to, 0, ...copy.splice(index, 1));
  return copy;
}

export function addToWorkout(d: AppData, exerciseID: string): AppData {
  const exercise = findExercise(d, exerciseID);
  const entry = d.active && exercise && makeEntry(d, newItem(exercise), d.active.gymID);
  return entry ? withEntries(d, list => [...list, entry]) : d;
}

/** Replaces an exercise and keeps set count, rest (not between weights and cardio) and target (if the new one has no preferred reps). Finished sets stay as their own entry. */
export function swapEntry(d: AppData, entryID: string, exerciseID: string): AppData {
  const old = d.active?.entries.find(e => e.id === entryID);
  const exercise = findExercise(d, exerciseID);
  if (!d.active || !old || !exercise) return d;
  const done = old.sets.filter(s => s.done);
  const open = old.sets.filter(s => !s.done);
  const plain = newItem(exercise), alike = !old.cardio === !isCardio(exercise);
  const item = {
    ...plain, sets: Math.max(1, open.filter(s => !s.warmup).length), warmups: alike ? open.filter(s => s.warmup).length : 0,
    rest: alike ? old.rest : plain.rest,
  };
  const made = makeEntry(d, item, d.active.gymID);
  if (!made) return d;
  const next = made.cardio ? made : { ...made, target: exercise.reps ? made.target : old.target || made.target };
  return withEntries(d, list =>
    list.flatMap(e => (e.id !== entryID ? [e] : done.length ? [{ ...old, sets: done }, next] : [next])));
}

/** A set without reps, or without km and time, has nothing to save. */
const isEmpty = (e: WorkoutEntry, s: SetEntry) => (e.cardio ? !s.km && !s.seconds : !s.reps);
/** Sets with values that are not ticked. */
export const openSets = (w: Workout) => w.entries.flatMap(e => e.sets.filter(s => !s.done && !isEmpty(e, s)).map(s => ({ entryID: e.id, setID: s.id })));
/** Ticks all of them, for the end of a workout. */
export const tickOpen = (d: AppData): AppData =>
  (d.active ? openSets(d.active).reduce((x, { entryID, setID }) => toggleSet(x, entryID, setID), d) : d);

/** Toggles a set. Finishing one starts the rest and copies its weight to the empty sets after it. */
export function toggleSet(d: AppData, entryID: string, setID: string, now = new Date()): AppData {
  const entry = d.active?.entries.find(e => e.id === entryID);
  const index = entry?.sets.findIndex(s => s.id === setID) ?? -1;
  if (!entry || index < 0) return d;
  const set = entry.sets[index];
  if (set.done) return changeSet(d, entryID, setID, { done: false });
  if (isEmpty(entry, set)) return d;
  const next = changeEntry(d, entryID, e => ({
    ...e,
    sets: e.sets.map((s, i) => {
      if (i === index) return { ...s, done: true };
      return i > index && !s.done && !s.warmup === !set.warmup && s.weight === undefined ? { ...s, weight: set.weight } : s;
    }),
  }));
  const restEnd = entry.rest > 0 ? new Date(now.getTime() + entry.rest * 1000).toISOString() : undefined;
  return { ...next, restEnd };
}

const GROUPS: Record<string, string[]> = {
  Back: ['Lats', 'Middle back', 'Lower back', 'Traps'],
  Legs: ['Quadriceps', 'Hamstrings', 'Glutes', 'Calves', 'Adductors', 'Abductors'],
  Arms: ['Biceps', 'Triceps', 'Forearms'],
  Abs: ['Abdominals'],
};

/** Muscle groups with their number of sets, most first. `arms` names biceps, triceps and forearms on their own. */
export function usedGroups(d: AppData, entries: WorkoutEntry[], arms = false): [string, number][] {
  const sets = new Map<string, number>();
  for (const e of entries) {
    const muscle = findExercise(d, e.exerciseID)?.muscle;
    const group = e.cardio ? 'Cardio' : Object.keys(GROUPS).find(g => muscle && GROUPS[g].includes(muscle) && !(arms && g === 'Arms')) ?? muscle;
    if (group && e.sets.length) sets.set(group, (sets.get(group) ?? 0) + e.sets.length);
  }
  return [...sets].sort((a, b) => b[1] - a[1]);
}
/**
 * Saves finished sets only. A workout without any finished set is dropped. `update` also takes over the changed plan into the template.
 */
export function finishWorkout(d: AppData, now = new Date(), update = false): AppData {
  if (!d.active) return d;
  const entries = d.active.entries
    .map(e => ({ ...e, sets: e.sets.filter(s => s.done) }))
    .filter(e => e.sets.length > 0);
  // The template name stays, whatever was trained (user request). It also becomes the training of the day on the server.
  const muscles = usedGroups(d, entries, true).map(([group]) => group);
  const name = FREE.includes(d.active.name) && muscles.length ? muscles.join(' + ') : d.active.name;
  const workouts = entries.length ? [...d.workouts, { ...d.active, name, muscles, end: now.toISOString(), entries }] : d.workouts;
  return { ...(update ? updateTemplate(d) : d), workouts, active: undefined, restEnd: undefined };
}

/** A template with the exercises and sets of a workout, to repeat or to save it. */
export function templateFrom(w: Workout, old?: Template): Template {
  // Each old item is used once: the same exercise can be there twice.
  const rest = [...(old?.items ?? [])];
  const items = w.entries.map((e): TemplateItem => {
    const at = rest.findIndex(i => i.exerciseID === e.exerciseID);
    const before = at < 0 ? undefined : rest.splice(at, 1)[0];
    const work = e.sets.filter(s => !s.warmup);
    const reps = work.map(s => s.reps ?? 0).filter(n => n > 0);
    const [repsMin, repsMax] = before ? [before.repsMin, before.repsMax] : reps.length ? [Math.min(...reps), Math.max(...reps)] : [8, 12];
    const warmups = e.sets.length - work.length;
    return {
      id: before?.id ?? newID(), exerciseID: e.exerciseID, sets: Math.max(1, work.length), repsMin, repsMax, rest: e.rest,
      ...(warmups ? { warmups } : {}),
    };
  });
  return old ? { ...old, items } : { id: newID(), name: w.name, split: '', gymID: w.gymID, items };
}

const activeTemplate = (d: AppData) => d.templates.find(t => t.id === d.active?.templateID);

/** Exercises, order or set counts of the running workout differ from its template. */
export function templateChanged(d: AppData): boolean {
  const template = activeTemplate(d);
  if (!template || !d.active) return false;
  const plan = (t: Template) => JSON.stringify(t.items.map(i => [i.exerciseID, i.sets, i.warmups ?? 0]));
  return plan(template) !== plan(templateFrom(d.active, template));
}

export function updateTemplate(d: AppData): AppData {
  const template = activeTemplate(d);
  return template && d.active ? saveTemplate(d, templateFrom(d.active, template)) : d;
}

export const discardWorkout = (d: AppData): AppData => ({ ...d, active: undefined, restEnd: undefined });
export const deleteWorkout = (d: AppData, id: string): AppData =>
  ({ ...d, workouts: d.workouts.filter(w => w.id !== id) });

// ---- Gyms

export const addGym = (d: AppData, name: string): AppData => ({ ...d, gyms: [...d.gyms, { id: newID(), name }] });
export const renameGym = (d: AppData, id: string, name: string): AppData =>
  ({ ...d, gyms: d.gyms.map(g => (g.id === id ? { ...g, name } : g)) });

export const setMainGym = (d: AppData, id: string): AppData => ({
  ...d, gyms: d.gyms.map(({ main, ...g }) => (g.id === id ? { ...g, main: true } : main ? g : d.gyms.find(x => x.id === g.id)!)),
});
/** Deletes its templates too. History is untouched. */
export function deleteGym(d: AppData, id: string): AppData {
  if (d.gyms.length < 2 || d.active?.gymID === id) return d;
  const gyms = d.gyms.filter(g => g.id !== id);
  return {
    ...d,
    gyms,
    templates: d.templates.filter(t => t.gymID !== id),
    exercises: d.exercises.map(e => {
      if (!e.gymIDs.includes(id) && !(id in e.notes) && !(e.rests && id in e.rests)) return e;
      const { [id]: _, ...notes } = e.notes;
      const { [id]: __, ...rests } = e.rests ?? {};
      return { ...e, notes, ...(e.rests ? { rests } : {}), gymIDs: e.gymIDs.filter(g => g !== id) };
    }),
    selectedGymID: d.selectedGymID === id ? mainGym({ ...d, gyms }).id : d.selectedGymID,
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

/** Leaves out exercises that were deleted. Moved to another gym it becomes the last one there. */
export function saveTemplate(d: AppData, template: Template): AppData {
  // From an old workout the gym may be gone.
  const t = d.gyms.some(g => g.id === template.gymID) ? template : { ...template, gymID: selectedGym(d).id };
  const old = d.templates.find(x => x.id === t.id);
  const next = withRests(d, {
    ...t, items: t.items.filter(i => findExercise(d, i.exerciseID)), ...(old && old.gymID !== t.gymID ? { order: undefined } : {}),
  });
  return { ...d, templates: old ? d.templates.map(x => (x.id === t.id ? next : x)) : [...d.templates, next] };
}

const withRests = (d: AppData, t: Template): Template =>
  ({ ...t, items: t.items.map(i => ({ ...i, rest: findExercise(d, i.exerciseID)?.rests?.[t.gymID ?? ''] ?? i.rest })) });

/** The rest of an exercise at one gym, for good: also in its templates and in the running workout. */
export function setRest(d: AppData, exerciseID: string, gymID: string, rest: number): AppData {
  const change = <T extends { exerciseID: string; rest: number }>(list: T[]) => list.map(x => (x.exerciseID === exerciseID ? { ...x, rest } : x));
  return {
    ...d,
    exercises: d.exercises.map(e => (e.id === exerciseID ? { ...e, rests: { ...e.rests, [gymID]: rest } } : e)),
    templates: d.templates.map(t =>
      (t.gymID === gymID && t.items.some(i => i.exerciseID === exerciseID) ? { ...t, items: change(t.items) } : t)),
    active: d.active?.gymID === gymID ? { ...d.active, entries: change(d.active.entries) } : d.active,
  };
}

export const AIDS = ['Lifting straps', 'Lifting belt', 'Wrist wraps', 'Knee sleeves', 'Elbow sleeves', 'Chalk'];

/** The lifting aids of an exercise from now on, also in the running workout. Finished workouts keep theirs. */
export function setAids(d: AppData, exerciseID: string, aids: string[]): AppData {
  const list = AIDS.filter(a => aids.includes(a));
  return {
    ...d,
    exercises: d.exercises.map(e => (e.id === exerciseID ? { ...e, aids: list } : e)),
    active: d.active && { ...d.active, entries: d.active.entries.map(e => (e.exerciseID === exerciseID ? { ...e, aids: list } : e)) },
  };
}

/** The rest shown for an exercise: set by the user, from a template of this gym, or the default. */
export const restOf = (d: AppData, e: Exercise, gymID: string): number =>
  e.rests?.[gymID] ?? d.templates.filter(t => t.gymID === gymID).flatMap(t => t.items).find(i => i.exerciseID === e.id)?.rest ?? newItem(e).rest;

/** The preferred reps, else those of a template, else the default. */
export function repsOf(d: AppData, e: Exercise): Reps {
  if (e.reps) return e.reps;
  const { repsMin: min, repsMax: max } = d.templates.flatMap(t => t.items).find(i => i.exerciseID === e.id) ?? newItem(e);
  return { min, max };
}

/** Sets the preferred reps, also in all templates and in the running workout. */
export function setReps(d: AppData, exerciseID: string, reps: Reps): AppData {
  const is = (x: { exerciseID: string }) => x.exerciseID === exerciseID;
  return {
    ...d,
    exercises: d.exercises.map(e => (e.id === exerciseID ? { ...e, reps } : e)),
    templates: d.templates.map(t =>
      (t.items.some(is) ? { ...t, items: t.items.map(i => (is(i) ? { ...i, repsMin: reps.min, repsMax: reps.max } : i)) } : t)),
    active: d.active && { ...d.active, entries: d.active.entries.map(e => (is(e) && !e.cardio ? { ...e, target: range(reps.min, reps.max) } : e)) },
  };
}

/** The template that was being edited when the app was closed or reloaded. */
export const openDraft = (d: AppData): Template | undefined =>
  d.draft && { ...d.draft.template, gymID: d.gyms.some(g => g.id === d.draft!.template.gymID) ? d.draft.template.gymID : selectedGym(d).id };

export const deleteTemplate = (d: AppData, id: string): AppData =>
  ({ ...d, templates: d.templates.filter(t => t.id !== id) });

export const duplicateTemplate = (d: AppData, id: string): AppData => ({
  ...d,
  templates: d.templates.flatMap(t => (t.id !== id ? [t] : [t, {
    ...t, id: newID(), name: `${t.name} copy`, items: t.items.map(i => ({ ...i, id: newID() })),
  }])),
});

const copyTo = (t: Template, gymID: string): Template =>
  ({ ...t, id: newID(), gymID, items: t.items.map(i => ({ ...i, id: newID() })) });

export const copyTemplate = (d: AppData, id: string, gymID: string): AppData =>
  ({ ...d, templates: [...d.templates, ...d.templates.filter(t => t.id === id).map(t => ({ ...withRests(d, copyTo(t, gymID)), order: undefined }))] });

/** Puts a template at another place in the list of its gym. */
export function sortTemplate(d: AppData, id: string, to: number): AppData {
  const list = templatesAt(d, d.templates.find(t => t.id === id)?.gymID ?? '').map(t => t.id);
  const ids = list.filter(x => x !== id);
  ids.splice(to, 0, id);
  return {
    ...d,
    templates: d.templates.map(t => {
      const order = ids.indexOf(t.id);
      return !list.includes(t.id) || t.order === order ? t : { ...t, order };
    }),
  };
}

/** For a new gym: takes over all templates of another one. */
export const copyTemplates = (d: AppData, from: string, to: string): AppData =>
  ({ ...d, templates: [...d.templates, ...templatesAt(d, from).map(t => withRests(d, copyTo(t, to)))] });

/**
 * Old data had templates shown at every gym. Each gym gets its own copy, so they can differ. One gym keeps the original.
 * Neither that choice nor the ids of the copies are random, so two devices doing this end up with the same templates.
 */
export function perGym(d: AppData): AppData {
  const shared = new Set(d.templates.filter(t => !t.gymID).map(t => t.id));
  if (shared.size === 0) return d;
  const [first, ...others] = d.gyms.map(g => g.id).sort();
  const link = <T extends Workout>(w: T): T => (
    w.templateID && shared.has(w.templateID) && w.gymID !== first ? { ...w, templateID: `${w.templateID}-${w.gymID}` } : w
  );
  const known = new Set(d.templates.map(t => t.id));
  const copies = others.flatMap(gymID => d.templates.filter(t => shared.has(t.id)).map(t => ({ ...t, id: `${t.id}-${gymID}`, gymID })));
  return {
    ...d,
    templates: [...d.templates.map(t => (t.gymID ? t : { ...t, gymID: first })), ...copies.filter(t => !known.has(t.id))],
    workouts: d.workouts.map(link),
    active: d.active && link(d.active),
  };
}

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
  const templates = gyms.flatMap(gym => PPL.map(([name, items]): Template => ({
    id: newID(), name, split: 'Push Pull Legs', gymID: gym.id,
    items: items.flatMap(([title, sets, repsMin, repsMax, rest]) => {
      const exercise = exercises.find(e => e.name === title);
      return exercise ? [{ id: newID(), exerciseID: exercise.id, sets, repsMin, repsMax, rest }] : [];
    }),
  })));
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
  const workout = (w: any) => text(w.id, w.name, w.gymID, w.gymName, w.start, ...(w.muscles ?? [])) && !Number.isNaN(Date.parse(w.start))
    && list(w.entries, e => text(e.id, e.exerciseID, e.name, ...(e.aids ?? []))
      && list(e.sets, s => text(s.id) && [s.weight, s.reps, s.km, s.seconds].every(number)));
  const template = (t: any) => text(t.id, t.name, t.split)
    && list(t.items, i => text(i.id, i.exerciseID) && [i.sets, i.repsMin, i.repsMax, i.rest].every(n => typeof n === 'number'));
  const valid = d !== null && typeof d === 'object' && text(d.selectedGymID)
    && list(d.gyms, g => text(g.id, g.name)) && d.gyms.length > 0
    && list(d.exercises, e => text(e.id, e.name, e.muscle, e.equipment, ...(e.aids ?? [])) && Array.isArray(e.gymIDs)
      && e.notes !== null && typeof e.notes === 'object' && (e.rests === undefined || (e.rests !== null && typeof e.rests === 'object'))
      && (e.reps == null || (typeof e.reps.min === 'number' && typeof e.reps.max === 'number')))
    && list(d.templates, template)
    && list(d.workouts, workout) && (d.active == null || (typeof d.active === 'object' && workout(d.active)));
  if (!valid) fail();
  // A broken draft is not worth refusing all data.
  if (d.draft !== undefined && !(list([d.draft?.template], template) && d.draft.rests !== null && typeof d.draft.rests === 'object')) delete d.draft;
  return d;
}
