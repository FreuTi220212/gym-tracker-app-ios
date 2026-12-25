import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as f from '../src/format.ts';
import * as m from '../src/model.ts';
import * as stats from '../src/stats.ts';

/** Starts a workout and types the lowest target reps where the app leaves them empty. */
const start = (...args: Parameters<typeof m.startWorkout>): m.AppData => {
  const d = m.startWorkout(...args);
  const fill = (e: m.WorkoutEntry) => ({ ...e, sets: e.sets.map(s => (e.cardio || s.reps ? s : { ...s, reps: parseInt(e.target) })) });
  return { ...d, active: d.active && { ...d.active, entries: d.active.entries.map(fill) } };
};

const library: m.LibraryItem[] = JSON.parse(readFileSync(new URL('../src/exercises.json', import.meta.url), 'utf8'));
const set = (values: Partial<m.SetEntry>): m.SetEntry => ({ id: m.newID(), done: true, ...values });
const workout = (day: string, gymID: string, sets: m.SetEntry[], exerciseID = 'bench'): m.Workout => ({
  id: day + gymID, name: 'Push', gymID, gymName: gymID, start: new Date(`${day}T10:00:00`).toISOString(), end: new Date(`${day}T11:00:00`).toISOString(),
  entries: [{ id: m.newID(), exerciseID, name: 'Bench', target: '', rest: 90, sets }],
});
const list = [
  workout('2026-12-07', 'A', [set({ weight: 100, reps: 10, warmup: true }), set({ weight: 60, reps: 10 }), set({ weight: 70, reps: 5 })]),
  workout('2026-12-14', 'A', [set({ weight: 72.5, reps: 5 })]),
  workout('2026-12-15', 'B', [set({ weight: 90, reps: 5 })]),
  workout('2026-12-21', 'A', [set({ weight: 72.5, reps: 5 }), set({ weight: 200, reps: 1, done: false })]),
];

test('recap of a month', () => {
  const muscle = { ...m.seed(library).exercises[0], id: 'bench', muscle: 'Chest' };
  const d = { ...m.seed(library), exercises: [muscle], workouts: [...list, workout('2026-11-30', 'A', [set({ weight: 50, reps: 5 })])] };
  const found = stats.newRecords(d.workouts);
  const records = list.reduce((n, w) => n + (found.get(w.id)?.length ?? 0), 0);
  assert.deepEqual(stats.monthRecap(d, new Date(2026, 11, 1), found),
    { workouts: 4, minutes: 240, volume: Math.round(600 + 350 + 362.5 + 450 + 362.5), records, sets: 5, muscle: 'Chest' });
  assert.equal(stats.monthRecap(d, new Date(2026, 9, 1), found), undefined);
  assert.deepEqual([f.hours(59), f.hours(240)], ['59 min', '4 h 0 min']);
});

test('records ignore warm-ups and unfinished sets', () => {
  const best = stats.records(list.filter(w => w.gymID === 'A'));
  assert.deepEqual([...best].map(([k, b]) => [k, b.value]), [['weight', 72.5], ['oneRM', 84.58], ['volume', 600]]);
  assert.equal(f.set(best.get('volume')!.set), '60 × 10');
  assert.equal(stats.oneRM(100, 1), 100);
});

test('new records: per gym, the first time counts, a tie does not', () => {
  const found = stats.newRecords([...list].reverse());
  assert.deepEqual([...found.keys()], ['2026-12-07A', '2026-12-14A', '2026-12-15B']);
  assert.deepEqual(found.get('2026-12-14A')!.map(r => [r.metric, r.value]), [['weight', 72.5]]);
});

test('new records: more reps with the same weight', () => {
  const day = (n: number, ...sets: m.SetEntry[]) => workout(`2026-12-0${n}`, 'A', sets);
  const found = stats.newRecords([
    day(1, set({ weight: 100, reps: 1 }), set({ weight: 60, reps: 8 })),
    day(2, set({ weight: 60, reps: 9 })),
    day(3, set({ weight: 60, reps: 9 })),
    day(4, set({ weight: 80, reps: 11 })),
    day(5, set({ weight: 60, reps: 10 })),
  ]);
  assert.deepEqual([...found].map(([id, [r]]) => [id, r.metric, r.value, r.weight]), [
    ['2026-12-01A', 'weight', 100, undefined], ['2026-12-02A', 'reps', 9, 60], ['2026-12-04A', 'oneRM', stats.oneRM(80, 11), undefined],
  ]);
});

test('set numbers of a workout: working sets, warm-ups and reps', () => {
  const d = m.seed(library);
  const w = { ...workout('2026-12-01', 'A', [set({ reps: 10, warmup: true }), set({ reps: 8 }), set({ reps: 8, done: false })]) };
  w.entries[0].exerciseID = d.templates[0].items[0].exerciseID;
  const facts = stats.setFacts(d, w);
  assert.deepEqual([facts.work, facts.warmups, facts.reps], [{ done: 1, all: 2 }, { done: 1, all: 1 }, 8]);
  assert.deepEqual(facts.muscles.map(x => [x.done, x.all]), [[1, 2]]);
});

test('progress and best set', () => {
  const values = (metric: stats.Metric) => stats.progress(list, metric).map(p => p.value);
  assert.deepEqual(values('weight'), [70, 72.5, 90, 72.5]);
  assert.equal(values('volume')[0], 950);
  assert.deepEqual(values('km'), []);
  assert.equal(stats.bestSet(list[0].entries[0].sets)?.weight, 70);
  assert.deepEqual(stats.valuesOf(set({ reps: 12 })), [['reps', 12]]);
  assert.deepEqual(stats.valuesOf(set({ km: 5, seconds: 1530 })), [['km', 5], ['time', 25.5]]);
});

test('month and year calendar', () => {
  for (const year of [2024, 2025, 2026]) {
    const days = stats.yearGrid(year).flat().filter(Boolean);
    assert.equal(new Set(days).size, year === 2024 ? 366 : 365);
    assert.deepEqual([days[0], days.at(-1)], [`${year}-01-01`, `${year}-12-31`]);
  }
  assert.ok(stats.trainedDays(list).has('2026-12-14'));
  const grid = stats.yearGrid(2026), x = grid.findIndex(c => c.includes('2026-12-14')), y = grid[x].indexOf('2026-12-14');
  assert.equal(stats.nearestDay(grid, new Set(['2026-12-14']), x + 1.5, y + 1), '2026-12-14');
  assert.equal(stats.nearestDay(grid, new Set(['2026-12-14']), x - 5, y), undefined);
  for (let i = 0; i < 24; i++) {
    const rows = stats.monthGrid(new Date(2027, i, 1));
    const days = rows.flat().flatMap(day => (day ? [day.getDate()] : []));
    assert.deepEqual(days, Array.from({ length: new Date(2027, i + 1, 0).getDate() }, (_, n) => n + 1));
    assert.ok(rows.every(row => row.every((day, x) => !day || (day.getDay() + 6) % 7 === x)));
  }
  const now = new Date('2026-12-24T01:00:00');
  assert.deepEqual(['2026-12-24T00:30:00', '2026-12-23T23:00:00', '2026-12-14T10:00:00'].map(x => f.ago(x, now)), ['today', 'yesterday', '10 days ago']);
});

test('chart marks enclose the data', () => {
  assert.deepEqual(stats.ticks([60, 72.5]), [60, 65, 70, 75]);
  for (const values of [[0], [5], [80, 80], [0.1, 0.35], [950, 12_400]]) {
    const marks = stats.ticks(values);
    assert.ok(marks[0] <= Math.min(...values) && marks.at(-1)! >= Math.max(...values), `${values}: ${marks}`);
    assert.ok(marks.length >= 2 && marks.length <= 5 && new Set(marks).size === marks.length, `${values}: ${marks}`);
  }
});

test('a changed workout can update its template, and a workout can become one', () => {
  let d = m.seed(library);
  d = start(d, d.templates[0]);
  assert.equal(d.active!.templateID, d.templates[0].id);
  assert.ok(!m.templateChanged(d));
  const first = d.active!.entries[0];
  d = m.addWarmup(m.addSet(m.removeEntry(d, d.active!.entries[1].id), first.id), first.id);
  assert.ok(m.templateChanged(d));
  d = m.updateTemplate(d);
  assert.ok(!m.templateChanged(d));
  const item = d.templates[0].items[0];
  assert.deepEqual([d.templates[0].items.length, item.sets, item.warmups, item.repsMin, item.repsMax], [4, 4, 1, 6, 10]);
  d = m.finishWorkout(m.toggleSet(d, first.id, first.sets[0].id));
  assert.equal(stats.workoutsOf(d, d.templates[0].id).length, 1);
  const muscles = stats.muscleSets(d, 30);
  assert.deepEqual(muscles[0], ['Chest', 1]);
  assert.ok(muscles.length === 17 && muscles.slice(1).every(([, sets]) => sets === 0));
  const copy = m.templateFrom(d.workouts[0]);
  assert.deepEqual([copy.items.length, copy.items[0].sets, copy.items[0].repsMin, copy.gymID], [1, 1, 6, d.gyms[0].id]);
});

test('chart marks stay different for tiny differences', () => {
  for (const values of [[5.01, 5.02], [5, 5], [0, 0], [0.01, 0.01], [62.5, 80], [9999, 10000]]) {
    const marks = stats.ticks(values);
    assert.equal(new Set(marks).size, marks.length);
    assert.ok(marks.length >= 2 && marks[0] <= Math.min(...values) && marks.at(-1)! >= Math.max(...values), `${values}: ${marks}`);
  }
});
