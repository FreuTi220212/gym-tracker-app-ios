import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as f from '../src/format.ts';
import * as k from '../src/keypad.ts';
import * as m from '../src/model.ts';

/** Starts a workout and types the lowest target reps where the app leaves them empty. */
const begin = (...args: Parameters<typeof m.startWorkout>): m.AppData => {
  const d = m.startWorkout(...args);
  const fill = (e: m.WorkoutEntry) => ({ ...e, sets: e.sets.map(s => (e.cardio || s.reps ? s : { ...s, reps: parseInt(e.target) })) });
  return { ...d, active: d.active && { ...d.active, entries: d.active.entries.map(fill) } };
};

const library: m.LibraryItem[] = JSON.parse(readFileSync(new URL('../src/exercises.json', import.meta.url), 'utf8'));
const seed = () => m.seed(library);
const at = (seconds: number) => new Date(seconds * 1000);

function finished(d: m.AppData, gym: number, weight: number, when: Date): m.AppData {
  d = begin({ ...d, selectedGymID: d.gyms[gym].id }, d.templates[0], when);
  const entry = d.active!.entries[0];
  d = m.changeSet(d, entry.id, entry.sets[0].id, { weight });
  d = m.toggleSet(d, entry.id, entry.sets[0].id, when);
  return m.finishWorkout(d, new Date(when.getTime() + 60_000));
}

test('library and seed', () => {
  const d = seed();
  assert.ok(library.length > 850);
  assert.equal(new Set(library.map(i => i.id)).size, library.length);
  assert.equal(d.exercises.length, library.length);
  assert.deepEqual(m.templatesAt(d, d.gyms[0].id).map(t => t.items.length), [5, 5, 5]);
  assert.equal(d.templates.length, 9);
  assert.equal(d.gyms.length, 3);
});

test('lifting aids go into the running and the next workout, finished ones keep theirs', () => {
  let d = finished(seed(), 0, 50, at(1000));
  const id = d.templates[0].items[0].exerciseID;
  d = begin(d, d.templates[0], at(9000));
  d = m.setAids(d, id, ['Chalk', 'Lifting straps', 'nonsense']);
  assert.deepEqual(d.active!.entries[0].aids, ['Lifting straps', 'Chalk']);
  assert.equal(d.active!.entries[1].aids, undefined);
  assert.equal(d.workouts[0].entries[0].aids, undefined);
  d = m.finishWorkout(m.toggleSet(d, d.active!.entries[0].id, d.active!.entries[0].sets[0].id, at(9000)), at(9100));
  d = m.setAids(d, id, ['Lifting belt']);
  assert.deepEqual(d.workouts[1].entries[0].aids, ['Lifting straps', 'Chalk']);
  assert.deepEqual(begin(d, d.templates[0]).active!.entries[0].aids, ['Lifting belt']);
  assert.deepEqual(m.decode(JSON.stringify(d)).exercises.find(e => e.id === id)!.aids, ['Lifting belt']);
});

test('start and end time of a workout', () => {
  const w = { start: new Date(2026, 0, 5, 9, 5).toISOString(), end: new Date(2026, 0, 5, 10, 20).toISOString() } as m.Workout;
  assert.equal(f.times(w), '09:05 - 10:20');
  assert.equal(f.times({ ...w, end: undefined }), '09:05');
});

test('search ignores order and hyphens', () => {
  const e = m.newExercise('Wide-Grip Lat Pulldown', 'Lats', 'Cable');
  assert.ok(m.matches(e, 'pulldown wide grip') && m.matches(e, 'cable lat') && m.matches(e, '') && m.matches(e, 'lat '));
  assert.ok(!m.matches(e, 'row'));
});

test('other names are found', () => {
  const found = (query: string) => {
    const names = new Map(library.map(i => [i.id, i.aliases]));
    return seed().exercises.filter(e => m.matches(e, query, names.get(e.id))).map(e => e.name);
  };
  assert.ok(found('machine reverse fly').includes('Reverse Pec Deck'));
  assert.ok(found('tricep pushdown').includes('Triceps Pushdown'));
  assert.ok(found('Hip Adductor (Machine)').includes('Machine Hip Adduction'));
  assert.ok(found("captain's chair").length === 2 && found('captains chair').length === 2);
  assert.ok(found('bayesian curl').length > 0);
});

test('old data gets the new exercises once', () => {
  const all = seed();
  const isNew = new Set(library.filter(i => i.since).map(i => i.id));
  const old: m.AppData = { ...all, library: undefined, exercises: all.exercises.filter(e => !isNew.has(e.id)).slice(1) };
  const next = m.addNewDefaults(old, library);
  assert.equal(next.exercises.length, all.exercises.length - 1); // the deleted one stays deleted
  assert.equal(m.addNewDefaults(next, library), next);
  const partly = { ...old, exercises: [...old.exercises, all.exercises.find(e => isNew.has(e.id))!] };
  assert.equal(m.addNewDefaults(partly, library).exercises.length, partly.exercises.length);
});

test('weights are prefilled from the same gym only', () => {
  let d = finished(finished(seed(), 0, 80, at(1000)), 1, 50, at(2000));
  const id = d.templates[0].items[0].exerciseID;
  assert.equal(m.lastResult(d, id, d.gyms[0].id)?.sets[0].weight, 80);
  assert.equal(m.lastResult(d, id, d.gyms[1].id)?.sets[0].weight, 50);
  const other = m.lastResult(d, id, d.gyms[2].id);
  assert.deepEqual([other?.sameGym, other?.gymName], [false, 'Side 1']);
  const weights = (gym: number) =>
    m.startWorkout({ ...d, selectedGymID: d.gyms[gym].id }, d.templates[0]).active!.entries[0].sets;
  assert.deepEqual(weights(0).map(s => s.weight), [80, 80, 80]);
  assert.deepEqual(weights(2).map(s => s.weight), [undefined, undefined, undefined]);
  assert.deepEqual(weights(0).map(s => s.reps), [6, 6, 6]);
  assert.deepEqual(weights(2).map(s => s.reps), [undefined, undefined, undefined], 'never done here');
});

test('finishing a set starts the rest and copies the weight', () => {
  let d = seed();
  d = begin(d, d.templates[0], at(1000));
  const { id, sets } = d.active!.entries[0];
  d = m.changeSet(d, id, sets[0].id, { weight: 62.5 });
  d = m.toggleSet(d, id, sets[0].id, at(1000));
  assert.equal(d.restEnd, at(1180).toISOString());
  assert.deepEqual(d.active!.entries[0].sets.map(s => s.weight), [62.5, 62.5, 62.5]);
  d = m.toggleSet(d, id, sets[0].id);
  assert.equal(d.active!.entries[0].sets[0].done, false);
  d = m.changeSet(d, id, sets[0].id, { reps: undefined });
  assert.equal(m.toggleSet(d, id, sets[0].id), d, 'a set without reps cannot be finished');
});

test('only finished sets are saved', () => {
  let d = finished(seed(), 0, 80, at(1000));
  assert.equal(d.active, undefined);
  assert.equal(d.workouts[0].entries.length, 1);
  assert.equal(m.doneSets(d.workouts[0]), 1);
  assert.equal(m.volume(d.workouts[0]), 480);
  d = m.finishWorkout(begin(d));
  assert.equal(d.workouts.length, 1);
});

test('sets can be added and removed, but not the only one', () => {
  let d = seed();
  d = begin(d, d.templates[0]);
  const { id } = d.active!.entries[0];
  const sets = () => d.active!.entries[0].sets;
  d = m.addSet(d, id);
  assert.equal(sets().length, 4);
  const second = sets()[1].id;
  d = m.removeSet(d, id, second);
  assert.ok(sets().length === 3 && !sets().some(s => s.id === second));
  for (const s of sets()) d = m.removeSet(d, id, s.id);
  assert.equal(sets().length, 1);
});

test('warm-ups do not count and are compared with warm-ups', () => {
  let d = seed();
  const first = { ...d.templates[0].items[0], warmups: 1 };
  d = m.saveTemplate(d, { ...d.templates[0], items: [first] });
  d = begin(d, d.templates[0], at(1000));
  const entry = () => d.active!.entries[0];
  assert.deepEqual(entry().sets.map(s => !!s.warmup), [true, false, false, false]);
  d = m.changeSet(d, entry().id, entry().sets[0].id, { weight: 20, reps: 10 });
  d = m.toggleSet(d, entry().id, entry().sets[0].id);
  assert.equal(entry().sets[1].weight, undefined, 'a warm-up weight is not copied to normal sets');
  assert.ok(m.hasDone(d.active!) && m.doneSets(d.active!) === 0 && m.volume(d.active!) === 0);
  d = m.changeSet(d, entry().id, entry().sets[1].id, { weight: 80 });
  d = m.finishWorkout(m.toggleSet(d, entry().id, entry().sets[1].id));
  assert.equal(m.volume(d.workouts[0]), 480);
  assert.equal(f.sets(d.workouts[0].entries[0].sets), 'W 20 × 10, 80 × 6');
  d = begin(d, d.templates[0]);
  assert.deepEqual(entry().sets.map(s => s.weight), [20, 80, 80, 80]);
  const before = m.lastResult(d, first.exerciseID, d.gyms[0].id)!.sets;
  assert.deepEqual([0, 1, 2].map(i => m.previousSet(before, entry().sets, i)?.weight), [20, 80, undefined]);
  d = m.addWarmup(d, entry().id);
  assert.deepEqual(entry().sets.map(s => !!s.warmup), [true, true, false, false, false]);
});

test('cardio is logged as distance and time', () => {
  let d = seed();
  const run = d.exercises.find(e => e.name === 'Running, Treadmill')!;
  assert.ok(m.isCardio(run) && !m.isCardio(d.exercises.find(e => e.name === 'Barbell Squat')!));
  assert.ok(m.isCardio({ ...m.newExercise('My bike', 'Quadriceps', 'Machine'), cardio: true }));
  d = m.addToWorkout(begin(d), run.id);
  const entry = () => d.active!.entries[0];
  assert.ok(entry().cardio && entry().sets.length === 1);
  assert.equal(m.toggleSet(d, entry().id, entry().sets[0].id), d, 'empty');
  d = m.changeSet(d, entry().id, entry().sets[0].id, { km: 5, seconds: 1530 });
  d = m.finishWorkout(m.toggleSet(d, entry().id, entry().sets[0].id));
  assert.equal(f.sets(d.workouts[0].entries[0].sets), '5 km in 25:30');
  assert.equal(m.volume(d.workouts[0]), 0);
  assert.equal(m.decode(JSON.stringify(d)).workouts[0].entries[0].sets[0].seconds, 1530);
  d = m.addToWorkout(begin(d), run.id);
  assert.equal(entry().sets[0].km, 5);
  const squat = d.exercises.find(e => e.name === 'Barbell Squat')!;
  d = m.swapEntry(d, entry().id, squat.id);
  assert.ok(!entry().cardio && entry().target === '8-12');
});

test('a finished workout is named after the template or the muscles', () => {
  const base = seed();
  const train = (names: string[], template?: m.Template) => {
    let d = begin(base, template);
    for (const name of names) {
      const id = base.exercises.find(e => e.name === name)!.id;
      if (!d.active!.entries.some(e => e.exerciseID === id)) d = m.addToWorkout(d, id);
      const entry = d.active!.entries.find(e => e.exerciseID === id)!;
      d = m.toggleSet(m.changeSet(d, entry.id, entry.sets[0].id, { seconds: 60, reps: 8 }), entry.id, entry.sets[0].id);
    }
    return m.finishWorkout(d).workouts[0].name;
  };
  const [push, , legs] = base.templates;
  assert.equal(train(['Barbell Bench Press - Medium Grip', 'Side Lateral Raise', 'Triceps Pushdown'], push), 'Push');
  assert.equal(train(['Side Lateral Raise'], push), 'Push', 'the template name stays');
  assert.equal(train(['Leg Press'], legs), 'Legs');
  assert.equal(train(['Side Lateral Raise']), 'Shoulders');
  assert.equal(train(['Hammer Curls', 'Triceps Pushdown', 'Seated Cable Rows']), 'Biceps + Triceps + Back');
  assert.equal(train(['Running, Treadmill']), 'Cardio');
});

test('keypad', () => {
  const type = (field: k.FieldName, keys: string) =>
    [...keys].reduce<string | undefined>((typed, key) => k.press(field, typed, key as k.Key), undefined)!;
  assert.equal(k.valueOf('weight', type('weight', '62.5')), 62.5);
  assert.equal(type('weight', '6..255'), '6.25');
  assert.equal(type('reps', '1.2'), '12');
  assert.equal(k.press('weight', undefined, '<'), '');
  assert.equal(k.valueOf('weight', ''), undefined);
  assert.equal(k.valueOf('seconds', type('seconds', '2530')), 1530);
  assert.equal(k.valueOf('seconds', '12530'), 5130);
  assert.deepEqual(['', '5', '530', '2530', '12530'].map(t => k.show('seconds', 0, t)), ['', '0:05', '5:30', '25:30', '1:25:30']);
  assert.equal(k.step('weight', 60, 1), 62.5);
  assert.equal(k.step('km', 0.2, 1), 0.3);
  assert.equal(k.step('reps', 0, -1), 0);
});

test('swap keeps finished sets', () => {
  let d = seed();
  d = begin(d, d.templates[0]);
  const entry = d.active!.entries[0];
  const squat = d.templates[2].items[0].exerciseID;
  d = m.swapEntry(m.toggleSet(d, entry.id, entry.sets[0].id), entry.id, squat);
  assert.equal(d.active!.entries.length, 6);
  assert.equal(d.active!.entries[0].sets.length, 1);
  assert.equal(d.active!.entries[1].exerciseID, squat);
  assert.equal(d.active!.entries[1].sets.length, 2);
  assert.equal(d.active!.entries[1].target, '6-10');
});

test('order', () => {
  assert.deepEqual(m.moved([1, 2, 3], 0, 1), [2, 1, 3]);
  assert.deepEqual(m.moved([1, 2, 3], 2, -1), [1, 3, 2]);
  assert.deepEqual(m.moved([1, 2, 3], 0, -1), [1, 2, 3]);
});

test('availability per gym', () => {
  let d = seed();
  const id = d.exercises[0].id;
  const [a, b, c] = d.gyms.map(g => g.id);
  const change = (gym: string, on: boolean) => { d = m.setAvailable(d, id, gym, on); return d.exercises[0].gymIDs; };
  assert.deepEqual(change(b, false), [a, c]);
  change(a, false);
  assert.deepEqual(change(c, false), [c], 'the last gym cannot be switched off');
  change(a, true);
  assert.deepEqual(change(b, true), []);
});

test('a workout without template is named after the time of day', () => {
  assert.equal(m.shortName('Pull (Back Biceps Forearms)'), 'Pull');
  assert.equal(m.shortName('Push (A) heavy'), 'Push heavy');
  assert.equal(m.shortName('(Abs)'), '(Abs)', 'never empty');
  const name = (h: number) => begin(seed(), undefined, new Date(2026, 11, 24, h)).active!.name;
  assert.deepEqual([4, 5, 11, 12, 16, 17, 21, 22].map(h => name(h).split(' ')[0]),
    ['Night', 'Morning', 'Morning', 'Afternoon', 'Afternoon', 'Evening', 'Evening', 'Night']);
});

test('a changed rest stays for this exercise at this gym only', () => {
  let d = begin(seed());
  const [a, b] = d.gyms.map(g => g.id);
  const id = m.templatesAt(d, a)[0].items[0].exerciseID;
  const other = m.templatesAt(d, b)[0].items[0].rest;
  d = m.setRest(m.addToWorkout(d, id), id, a, 45);
  assert.equal(d.active!.entries[0].rest, 45);
  d = m.discardWorkout(d);
  assert.equal(begin(d, m.templatesAt(d, a)[0]).active!.entries[0].rest, 45);
  assert.equal(m.addToWorkout(begin(d), id).active!.entries[0].rest, 45, 'also without a template');
  assert.equal(m.templatesAt(d, b)[0].items[0].rest, other);
  d = m.copyTemplate(d, m.templatesAt(d, b)[0].id, a);
  assert.equal(m.templatesAt(d, a).at(-1)!.items[0].rest, 45, 'a copy takes the rest of its new gym');
  assert.deepEqual(m.deleteGym({ ...d, selectedGymID: b }, a).exercises.find(e => e.id === id)!.rests, {});
});

test('preferred reps change all templates, the running workout and new items', () => {
  let d = seed();
  d = begin(d, d.templates[0]);
  const { exerciseID: id } = d.templates[0].items[0], next = d.templates[0].items[1];
  const find = (exerciseID: string) => m.findExercise(d, exerciseID)!;
  assert.deepEqual([m.repsOf(d, find(id)), m.restOf(d, find(id), d.gyms[0].id)], [{ min: 6, max: 10 }, 180]);
  d = m.setReps(d, id, { min: 5, max: 5 });
  assert.equal(d.active!.entries[0].target, '5');
  assert.ok(d.templates.flatMap(t => t.items).filter(i => i.exerciseID === id).every(i => i.repsMin === 5 && i.repsMax === 5));
  assert.deepEqual([m.newItem(find(id)).repsMax, m.repsOf(d, find(id))], [5, { min: 5, max: 5 }]);
  assert.equal(m.swapEntry(d, d.active!.entries[1].id, id).active!.entries[1].target, '5');
  assert.equal(d.templates[0].items[1], next);
  assert.deepEqual(m.repsOf(m.decode(JSON.stringify(d)), find(id)), { min: 5, max: 5 });
});

test('a template draft survives a restart, a broken one is dropped', () => {
  const d = seed(), template = { ...d.templates[0], id: 'new', name: '' };
  const again = m.decode(JSON.stringify({ ...d, draft: { template, rests: { x: 30 } } }));
  assert.deepEqual(m.openDraft(again), template);
  assert.equal(m.openDraft({ ...again, draft: { template: { ...template, gymID: 'gone' }, rests: {} } })!.gymID, d.selectedGymID);
  assert.equal(m.openDraft(m.decode(JSON.stringify({ ...d, draft: { template: 5 } }))), undefined);
  assert.equal(m.openDraft(d), undefined);
});

test('swapping an exercise in a template keeps the sets', () => {
  const d = seed(), item = { ...d.templates[0].items[0], sets: 5, warmups: 2 };
  const [run, other] = [d.exercises.find(m.isCardio)!, d.exercises.find(e => !m.isCardio(e) && e.id !== item.exerciseID)!];
  assert.deepEqual(m.swapItem(d, item, other, d.gyms[0].id), { ...item, exerciseID: other.id });
  assert.equal(m.swapItem(d, item, { ...other, reps: { min: 3, max: 4 } }).repsMax, 4);
  const cardio = m.swapItem(d, item, run);
  assert.deepEqual([cardio.id, cardio.sets, cardio.rest], [item.id, 1, 0]);
});

test('deleting a gym deletes its templates and keeps history', () => {
  let d = finished(seed(), 1, 50, at(1000));
  const id = d.gyms[1].id;
  const exercise = d.exercises[0].id;
  d = m.setNote(d, exercise, id, ' Seat 4 ');
  assert.equal(d.exercises[0].notes[id], 'Seat 4');
  d = m.deleteGym(d, id);
  assert.equal(d.templates.length, 6);
  assert.ok(d.templates.every(t => t.gymID !== id));
  assert.deepEqual(d.exercises[0].notes, {});
  assert.equal(d.workouts[0].gymName, 'Side 1');
  assert.equal(d.selectedGymID, d.gyms[0].id);
});

test('each gym has its own templates and values', () => {
  let d = seed();
  const [a, b] = d.gyms.map(g => g.id);
  const bench = d.templates[0].items[0].exerciseID;
  d = finished(finished(d, 0, 50, at(1000)), 1, 70, at(5000)); // last visit was the other gym
  const weight = (gymID: string) => {
    const x = { ...d, selectedGymID: gymID };
    return begin(x, m.templatesAt(x, gymID)[0]).active!.entries[0].sets[0].weight;
  };
  assert.deepEqual([weight(a), weight(b)], [50, 70]);
  assert.equal(m.lastResult(d, bench, a)!.sameGym, true);
  assert.deepEqual([...m.doneExerciseIDs(d)], [bench]);
  d = m.saveTemplate(d, { ...m.templatesAt(d, a)[0], name: 'Push A' });
  assert.equal(m.templatesAt(d, b)[0].name, 'Push');

  d = m.addGym(d, 'New');
  const added = d.gyms.at(-1)!.id;
  assert.equal(m.templatesAt(d, added).length, 0);
  d = m.copyTemplate(m.copyTemplates(d, a, added), d.templates[1].id, added);
  assert.deepEqual(m.templatesAt(d, added).map(t => t.name), ['Push A', 'Pull', 'Legs', 'Pull']);
  assert.equal(new Set(d.templates.map(t => t.id)).size, d.templates.length);
});

test('templates are sorted per gym, new ones come last', () => {
  let d = seed();
  const [a, b] = d.gyms.map(g => g.id);
  const names = (gymID: string) => m.templatesAt(d, gymID).map(t => t.name).join();
  d = m.sortTemplate(d, m.templatesAt(d, a)[2].id, 0);
  assert.deepEqual([names(a), names(b)], ['Legs,Push,Pull', 'Push,Pull,Legs']);
  d = m.sortTemplate(d, m.templatesAt(d, a)[0].id, 1);
  assert.equal(names(a), 'Push,Legs,Pull');
  d = m.copyTemplate(m.duplicateTemplate(d, m.templatesAt(d, a)[0].id), m.templatesAt(d, b)[1].id, a);
  assert.equal(names(a), 'Push,Push copy,Legs,Pull,Pull');
});

test('main gym: the first one until another is marked', () => {
  let d = seed();
  const [a, b, c] = d.gyms.map(g => g.id);
  assert.equal(m.mainGym(d).id, a);
  d = m.setMainGym(m.setMainGym(d, b), c);
  assert.deepEqual(m.gymsOf(d).map(g => g.id), [c, a, b]);
  assert.equal(d.gyms.filter(g => g.main).length, 1);
  d = m.deleteGym({ ...d, selectedGymID: c }, c);
  assert.deepEqual([m.mainGym(d).id, d.selectedGymID], [a, a]);
});

test('old templates for all gyms are split, workouts keep their link', () => {
  const d = seed();
  const [a, b] = d.gyms.map(g => g.id);
  const { gymID: _, ...shared } = d.templates[0];
  const own = { ...d.templates[1], gymID: b };
  const workout = (gymID: string): m.Workout =>
    ({ id: gymID, name: 'Push', gymID, gymName: '', start: at(1000).toISOString(), entries: [], templateID: shared.id });
  const split = m.perGym({ ...d, templates: [shared, own], workouts: [workout(a), workout(b)] });
  assert.equal(split.templates.length, 4);
  assert.deepEqual(m.templatesAt(split, b).map(t => t.name).sort(), ['Pull', 'Push']);
  for (const w of split.workouts) assert.equal(split.templates.find(t => t.id === w.templateID)!.gymID, w.gymID);
  assert.equal(m.perGym(split), split);
});

test('deleting an exercise removes it from templates, not from history', () => {
  let d = finished(seed(), 0, 80, at(1000));
  d = m.deleteExercise(d, d.templates[0].items[0].exerciseID);
  assert.equal(d.templates[0].items.length, 4);
  assert.equal(d.workouts[0].entries[0].name, 'Barbell Bench Press - Medium Grip');
});

test('numbers', () => {
  assert.equal(f.parse('62,5'), 62.5);
  assert.equal(f.parse('62.'), 62);
  for (const bad of ['', '-5', 'nan', '1e3', '99999', '1.2.3']) assert.equal(f.parse(bad), undefined, bad);
  assert.equal(f.number(62.5), '62.5');
  assert.equal(f.rest(95), '1:35');
  assert.equal(f.clock(3725), '1:02:05');
  assert.equal(f.set({ id: '', weight: 60, reps: 8, done: true }), '60 × 8');
});

test('files: round trip, old Swift backup, broken input', () => {
  const d = finished(seed(), 0, 80, at(1000));
  assert.equal(m.decode(JSON.stringify(d)).workouts[0].entries[0].sets[0].weight, 80);
  // Swift writes dates without fractions and leaves out empty values.
  const swift = {
    version: 1, gyms: [{ id: 'G', name: 'Main' }], exercises: [], templates: [], selectedGymID: 'G',
    workouts: [{ id: 'W', name: 'Push', gymID: 'G', gymName: 'Main', start: '2026-12-24T10:00:00Z', end: '2026-12-24T11:05:00Z',
      entries: [{ id: 'E', exerciseID: 'X', name: 'Bench', target: '', rest: 90, sets: [{ id: 'S', reps: 8, done: true }] }] }],
  };
  assert.equal(f.duration(m.decode(JSON.stringify(swift)).workouts[0]), '1 h 5 min');
  for (const bad of ['', '{}', 'null', '[]', '{"gyms":[]}', JSON.stringify({ ...swift, workouts: [{}] })]) {
    assert.throws(() => m.decode(bad), bad);
  }
});

test('a template changed during the workout: update it or keep it', () => {
  const start = () => { const d = seed(); return begin(d, d.templates[0]); };
  const other = seed().exercises.find(e => e.muscle === 'Calves')!.id;
  const plan = (list: { exerciseID: string; sets: number | unknown[] }[]) => list.map(x => [x.exerciseID, typeof x.sets === 'number' ? x.sets : x.sets.length]);
  const first = (d: m.AppData) => d.active!.entries[0];
  const edit = (d: m.AppData, change: (list: m.WorkoutEntry[]) => m.WorkoutEntry[]) => ({ ...d, active: { ...d.active!, entries: change(d.active!.entries) } });
  assert.equal(m.templateChanged(start()), false);
  const cases: Record<string, (d: m.AppData) => m.AppData> = {
    'exercise added': d => m.addToWorkout(d, other),
    'exercise removed': d => edit(d, list => list.slice(0, -1)),
    'order changed': d => edit(d, list => [...list.slice(1), list[0]]),
    'set added': d => m.addSet(d, first(d).id),
    'warm-up instead of a set': d => m.changeSet(d, first(d).id, first(d).sets[0].id, { warmup: true }),
  };
  for (const [name, change] of Object.entries(cases)) {
    let d = change(start());
    d = m.changeSet(d, d.active!.entries[0].id, d.active!.entries[0].sets[1].id, { weight: 50, reps: 8, done: true });
    assert.ok(m.templateChanged(d), name);
    const keep = m.finishWorkout(d), next = m.finishWorkout(d, new Date(), true);
    assert.deepEqual(keep.templates, d.templates, `${name}: kept`);
    assert.deepEqual(next.workouts, keep.workouts.map((w, i) => ({ ...w, end: next.workouts[i].end })), `${name}: same history`);
    assert.equal(next.templates[0].name, d.templates[0].name);
    const again = begin(next, next.templates[0]);
    assert.deepEqual(plan(again.active!.entries), plan(d.active!.entries), `${name}: next start has the new plan`);
    assert.equal(m.templateChanged(again), false, name);
  }
  // Only the chest exercises are left of the push template: same name, the muscles tell it.
  let d = start();
  d = edit(d, list => list.filter(e => d.exercises.find(x => x.id === e.exerciseID)!.muscle === 'Chest'));
  d = m.changeSet(d, first(d).id, first(d).sets[0].id, { weight: 50, reps: 8, done: true });
  assert.deepEqual(m.finishWorkout(d).workouts[0].muscles, ['Chest']);
  assert.equal(m.finishWorkout(d, new Date(), true).workouts[0].name, d.templates[0].name);
  // The template was deleted meanwhile: the workout is saved, nothing comes back.
  const gone = m.finishWorkout(m.deleteTemplate(d, d.active!.templateID!), new Date(), true);
  assert.equal(gone.workouts.length, 1);
  assert.equal(gone.templates.length, d.templates.length - 1);
});

test('a workout keeps the template name and stores the muscle groups that were really trained', () => {
  const base = seed();
  const id = (muscle: string) => base.exercises.find(e => e.muscle === muscle)!.id;
  const muscles = ['Lats', 'Biceps', 'Forearms'];
  const full = 'Pull (Back Biceps Forearms)';
  const items = muscles.map((x, i): m.TemplateItem => ({ id: `i${i}`, exerciseID: id(x), sets: 3 - i, repsMin: 8, repsMax: 12, rest: 60 }));
  const d = m.saveTemplate(base, { ...base.templates[0], name: full, items });
  const trained = (...done: string[]) => {
    const x = begin(d, d.templates[0]);
    const entries = x.active!.entries.map((e, i) => ({ ...e, sets: e.sets.map(s => ({ ...s, weight: 20, reps: 8, done: done.includes(muscles[i]) })) }));
    const w = m.finishWorkout({ ...x, active: { ...x.active!, entries } }).workouts[0];
    assert.equal(w.name, full);
    return w.muscles;
  };
  assert.deepEqual(trained(...muscles), ['Back', 'Biceps', 'Forearms']);
  assert.deepEqual(trained('Lats', 'Biceps'), ['Back', 'Biceps']);
  assert.deepEqual(trained('Lats'), ['Back']);
});

test('an exercise twice in a workout does not get the same template item twice', () => {
  let d = seed();
  d = begin(d, d.templates[0]);
  d = m.addToWorkout(d, d.active!.entries[0].exerciseID);
  const ids = m.updateTemplate(d).templates[0].items.map(i => i.id);
  assert.equal(ids.length, 6);
  assert.equal(new Set(ids).size, 6);
});

test('swapping keeps open warm-ups, but no rest or warm-ups between weights and cardio', () => {
  let d = seed();
  const bike = d.exercises.find(m.isCardio)!, press = d.exercises.find(e => e.name === 'Leg Press')!;
  d = begin(d, d.templates[0]);
  d = m.addWarmup(d, d.active!.entries[0].id);
  const first = () => d.active!.entries[0];
  d = m.swapEntry(d, first().id, press.id);
  assert.deepEqual([first().sets.length, first().sets.filter(s => s.warmup).length, first().rest], [4, 1, 180]);
  d = m.swapEntry(d, first().id, bike.id);
  assert.deepEqual([first().sets.some(s => s.warmup), first().rest], [false, 0]);
  d = m.swapEntry(d, first().id, press.id);
  assert.equal(first().rest, 120);
});

test('a renamed gym has its new name everywhere, a deleted one its last', () => {
  let d = finished(seed(), 1, 50, at(1000));
  const w = d.workouts[0];
  d = m.renameGym(d, w.gymID, 'New');
  assert.equal(m.gymNameOf(d, w), 'New');
  assert.equal(m.lastResult(d, w.entries[0].exerciseID, d.gyms[0].id)?.gymName, 'New');
  assert.equal(m.gymNameOf(m.deleteGym(d, w.gymID), w), 'Side 1');
});

test('saving a template drops deleted exercises, at another gym it comes last', () => {
  let d = seed();
  const [t] = d.templates;
  d = m.sortTemplate(d, t.id, 0);
  d = m.saveTemplate(m.deleteExercise(d, t.items[0].exerciseID), { ...t, order: 0, gymID: d.gyms[1].id });
  const saved = d.templates.find(x => x.id === t.id)!;
  assert.equal(saved.items.length, 4);
  assert.equal(m.templatesAt(m.sortTemplate(d, m.templatesAt(d, d.gyms[1].id)[0].id, 0), d.gyms[1].id).length, 4);
  assert.equal(saved.order, undefined);
});

test('open sets can be completed at the end, empty ones never', () => {
  let d = seed();
  d = begin(d, d.templates[0]);
  const [first, second] = d.active!.entries;
  const all = d.active!.entries.reduce((sum, e) => sum + e.sets.length, 0);
  d = m.changeSet(d, first.id, first.sets[0].id, { weight: 60 });
  d = m.toggleSet(d, first.id, first.sets[0].id);
  d = m.changeSet(d, second.id, second.sets[0].id, { reps: undefined });
  assert.equal(m.openSets(d.active!).length, all - 2);
  assert.equal(m.finishWorkout(d).workouts[0].entries.length, 1);
  const done = m.finishWorkout(m.tickOpen(d)).workouts[0].entries;
  assert.deepEqual(done[0].sets.map(s => s.weight), first.sets.map(() => 60));
  assert.equal(done.reduce((sum, e) => sum + e.sets.length, 0), all - 1);
});
