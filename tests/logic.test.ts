import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as f from '../src/format.ts';
import * as m from '../src/model.ts';

const library: m.LibraryItem[] = JSON.parse(readFileSync(new URL('../src/exercises.json', import.meta.url), 'utf8'));
const seed = () => m.seed(library);
const at = (seconds: number) => new Date(seconds * 1000);

function finished(d: m.AppData, gym: number, weight: number, when: Date): m.AppData {
  d = m.startWorkout({ ...d, selectedGymID: d.gyms[gym].id }, d.templates[0], when);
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
  assert.deepEqual(d.templates.map(t => t.items.length), [5, 5, 5]);
  assert.equal(d.gyms.length, 3);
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
  assert.equal(weights(2)[0].reps, 6);
});

test('finishing a set starts the rest and copies the weight', () => {
  let d = seed();
  d = m.startWorkout(d, d.templates[0], at(1000));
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
  d = m.finishWorkout(m.startWorkout(d));
  assert.equal(d.workouts.length, 1);
});

test('sets can be added and removed, but not finished ones', () => {
  let d = seed();
  d = m.startWorkout(d, d.templates[0]);
  const id = d.active!.entries[0].id;
  const count = () => d.active!.entries[0].sets.length;
  d = m.addSet(d, id);
  assert.equal(count(), 4);
  d = m.toggleSet(d, id, d.active!.entries[0].sets[3].id);
  d = m.removeSet(d, id);
  assert.equal(count(), 4);
});

test('swap keeps finished sets', () => {
  let d = seed();
  d = m.startWorkout(d, d.templates[0]);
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

test('deleting a gym keeps templates and history', () => {
  let d = finished(seed(), 1, 50, at(1000));
  const id = d.gyms[1].id;
  const exercise = d.exercises[0].id;
  d = m.setNote({ ...d, templates: d.templates.map(t => ({ ...t, gymID: id })) }, exercise, id, ' Seat 4 ');
  assert.equal(d.exercises[0].notes[id], 'Seat 4');
  d = m.deleteGym(d, id);
  assert.equal(d.templates[0].gymID, undefined);
  assert.deepEqual(d.exercises[0].notes, {});
  assert.equal(d.workouts[0].gymName, 'Side 1');
  assert.equal(d.selectedGymID, d.gyms[0].id);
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
