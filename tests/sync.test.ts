import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { test } from 'node:test';
import * as m from '../src/model.ts';
import { applyAnswer, changesOf, join, parseCode, type Answer, type Change, type SyncState } from '../src/syncRules.ts';

const library: m.LibraryItem[] = JSON.parse(readFileSync(new URL('../src/exercises.json', import.meta.url), 'utf8'));
const isDefault = (id: string) => library.some(i => i.id === id);

/** Behaves like /api/gym of daily-sync-server. */
class Server {
  rev = 0;
  all = new Map<string, { rev: number; at: number; v: object }>();
  post(since: number, changes: Change[]): Answer {
    for (const { k, v } of changes) {
      const old = this.all.get(k);
      if (JSON.stringify(old?.v ?? null) === JSON.stringify(v)) continue;
      this.rev++;
      if (v) this.all.set(k, { rev: this.rev, at: old?.at ?? this.rev, v: JSON.parse(JSON.stringify(v)) }); else this.all.delete(k);
    }
    if (since === this.rev) return { rev: this.rev, changes: [] };
    const all = [...this.all].map(([k, x]) => ({ k, ...x })).sort((a, b) => a.at - b.at);
    return { rev: this.rev, keys: all.map(x => x.k), changes: all.filter(x => x.rev > since).map(({ k, v }) => ({ k, v })) };
  }
}
class Phone {
  d = m.seed(library);
  state?: SyncState;
  server: Server;
  constructor(server: Server) { this.server = server; }
  sync(meanwhile?: () => void) {
    if (!this.state) {
      const answer = this.server.post(0, []);
      if (answer.rev === 0) this.state = { rev: 0, base: {} };
      else ({ data: this.d, state: this.state } = join(this.d, answer, isDefault));
    }
    const sent = this.d;
    const answer = this.server.post(this.state.rev, changesOf(sent, this.state));
    meanwhile?.();
    ({ data: this.d, state: this.state } = applyAnswer(this.d, sent, this.state, answer));
  }
}
function pair() {
  const server = new Server();
  const a = new Phone(server), b = new Phone(server);
  a.sync(); b.sync();
  return { server, a, b };
}
const names = (p: Phone) => m.templatesAt(p.d, p.d.gyms[0].id).map(t => t.name).join();
const shared = ({ d }: Phone) => JSON.stringify([d.gyms, d.templates, d.exercises, d.workouts]);
function train(d: m.AppData) {
  d = m.startWorkout(d, d.templates[0]);
  const entry = d.active!.entries[0];
  return m.finishWorkout(m.toggleSet(m.changeSet(d, entry.id, entry.sets[0].id, { reps: 8 }), entry.id, entry.sets[0].id));
}

test('a second device gets everything, without doubled defaults', () => {
  const { a, b } = pair();
  assert.equal(shared(a), shared(b));
  assert.equal(names(b), 'Push,Pull,Legs');
  assert.equal(changesOf(b.d, b.state!).length, 0);
});

test('deleting a default template deletes it everywhere, also on a new device', () => {
  const { server, a, b } = pair();
  const id = a.d.templates[0].id;
  a.d = m.deleteTemplate(a.d, id);
  a.sync(); b.sync(); a.sync();
  assert.equal(names(b), 'Pull,Legs');
  assert.equal(names(a), 'Pull,Legs');
  assert.ok(!server.all.has(`templates/${id}`));
  const c = new Phone(server);
  c.sync();
  assert.equal(names(c), 'Pull,Legs');
});

test('a deleted default exercise stays deleted', () => {
  const { server, a, b } = pair();
  const id = a.d.exercises[0].id;
  a.d = m.deleteExercise(a.d, id);
  a.sync(); b.sync();
  const c = new Phone(server);
  c.sync();
  for (const p of [a, b, c]) assert.equal(p.d.exercises.length, library.length - 1);
});

test('changes on both devices come together', () => {
  const { a, b } = pair();
  a.d = m.renameGym(a.d, a.d.gyms[0].id, 'Home');
  b.d = train(m.addExercise(b.d, m.newExercise('Zercher Carry', 'Quadriceps', 'Barbell')));
  a.sync(); b.sync(); a.sync();
  assert.equal(shared(a), shared(b));
  assert.equal(b.d.gyms[0].name, 'Home');
  assert.equal(a.d.workouts.length, 1);
});

test('a change during the request is kept and sent next', () => {
  const { a, b } = pair();
  const [push, pull] = a.d.templates;
  b.d = m.saveTemplate(m.deleteTemplate(b.d, pull.id), { ...b.d.templates[0], name: 'From B' });
  b.sync();
  a.sync(() => { a.d = m.saveTemplate(a.d, { ...push, name: 'From A' }); });
  assert.equal(names(a), 'From A,Legs');
  a.sync(); b.sync();
  assert.equal(names(b), 'From A,Legs');
});

test('a lost answer is repaired by the next sync', () => {
  const { server, a, b } = pair();
  a.d = m.deleteTemplate(train(a.d), a.d.templates[2].id);
  server.post(a.state!.rev, changesOf(a.d, a.state!));
  a.sync(); b.sync();
  assert.equal(shared(a), shared(b));
  assert.equal(b.d.workouts.length, 1);
});

test('joining keeps workouts and own exercises and matches gyms by name', () => {
  const server = new Server();
  const a = new Phone(server), b = new Phone(server);
  const own = m.newExercise('My Row', 'Back', 'Cable');
  b.d = m.setNote(train(m.addExercise(b.d, own)), own.id, b.d.gyms[0].id, 'Seat 4');
  a.sync(); b.sync(); a.sync();
  assert.equal(shared(a), shared(b));
  assert.equal(a.d.workouts[0].gymID, a.d.gyms[0].id);
  assert.equal(m.findExercise(a.d, own.id)!.notes[a.d.gyms[0].id], 'Seat 4');
  assert.equal(b.d.selectedGymID, a.d.gyms[0].id);
});

test('two devices deleting different gyms never end without a gym or with hidden templates', () => {
  const { a, b } = pair();
  const [g1, g2, g3] = a.d.gyms;
  a.d = m.deleteGym(m.deleteGym(a.d, g1.id), g2.id);
  b.d = m.deleteGym(m.saveTemplate(b.d, { ...b.d.templates[0], name: 'Changed' }), g3.id);
  for (let i = 0; i < 3; i++) { a.sync(); b.sync(); }
  const gyms = (p: Phone) => p.d.gyms.map(g => g.id).sort();
  assert.deepEqual(gyms(a), gyms(b));
  assert.ok(a.d.gyms.length >= 1);
  assert.ok(a.d.gyms.some(g => g.id === a.d.selectedGymID) && b.d.gyms.some(g => g.id === b.d.selectedGymID));
  assert.ok(b.d.templates.length > 0 && b.d.templates.every(t => b.d.gyms.some(g => g.id === t.gymID)));
  assert.deepEqual(a.d.templates, b.d.templates);
});

test('answers that are not gym data are refused, the running workout is not sent', () => {
  const { a } = pair();
  assert.throws(() => applyAnswer(a.d, a.d, a.state!, { rev: 9999, keys: ['gyms/x'], changes: [{ k: 'gyms/x', v: { id: 'x' } }] }));
  assert.equal(changesOf(m.startWorkout(a.d, a.d.templates[0]), a.state!).length, 0);
});

test('sync code', () => {
  assert.deepEqual(parseCode(' https://a.example/#abcdefghijklmnopqrstuvwx\n'), { url: 'https://a.example', key: 'abcdefghijklmnopqrstuvwx' });
  for (const bad of ['', 'hello', 'http://a.example/#abcdefghijklmnopqrstuvwx', 'https://a.example/#short']) assert.equal(parseCode(bad), undefined);
});
