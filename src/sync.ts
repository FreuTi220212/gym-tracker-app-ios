import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import * as secret from './secret';
import * as storage from './storage';
import { addDefaults, getData, libraryItem, loadedFromFile, onSaved, save, update } from './store';
import { applyAnswer, changesOf, join, parseCode, type Answer, type Change, type SyncState } from './syncRules.ts';

const FILE = 'gym-sync.json';
const EVERY = 20_000;

export type SyncStatus = { on: boolean; last?: Date; problem?: string };
let status: SyncStatus = { on: false };
const listeners = new Set<() => void>();
function show(next: Partial<SyncStatus>) {
  status = { ...status, ...next };
  listeners.forEach(listener => listener());
}
export const useSyncStatus = () => useSyncExternalStore(listener => {
  listeners.add(listener);
  return () => { listeners.delete(listener); };
}, () => status, () => status);

let target: { url: string; key: string } | undefined;
let state: SyncState | undefined;
let running: Promise<void> | undefined;

try {
  target = parseCode(secret.readCode() ?? '');
  // Without the data file the sync state is worthless: everything would look deleted. Then the server fills this device again.
  const raw = loadedFromFile ? storage.read(FILE) : undefined;
  if (raw) state = JSON.parse(raw);
  if (!loadedFromFile) forget();
} catch (error) { status = { on: false, problem: String(error) }; }
if (target) status = { ...status, on: true };

function remember(next: SyncState) {
  state = next;
  storage.write(FILE, JSON.stringify(next));
}

/** Also on disk, or the next start would compare new data with an old state. */
function forget() {
  state = undefined;
  storage.write(FILE, '');
}

async function send(to: { url: string; key: string }, since: number, changes: Change[]): Promise<Answer> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), 20_000);
  try {
    const answer = await fetch(`${to.url}/api/gym`, {
      method: 'POST', signal: abort.signal, body: JSON.stringify({ since, changes }),
      headers: { authorization: `Bearer ${to.key}`, 'content-type': 'application/json' },
    });
    if (answer.status === 401) throw new Error('The server does not accept this code');
    if (!answer.ok) throw new Error(`Server error ${answer.status}`);
    return await answer.json();
  } catch (error) {
    // Everything without an answer from the server counts as offline.
    if (error instanceof TypeError || abort.signal.aborted) throw new Error('Offline, will try again');
    throw error;
  } finally { clearTimeout(timer); }
}

async function run(to: { url: string; key: string }) {
  const stopped = () => target !== to;
  if (!state) {
    const answer = await send(to, 0, []);
    if (stopped()) return;
    if (answer.changes.length === 0) state = { rev: answer.rev, base: {} }; // empty server: this device fills it
    else {
      if (loadedFromFile || getData().workouts.length) storage.write('gym-data-before-sync.json', JSON.stringify(getData()));
      const joined = join(getData(), answer, id => libraryItem.has(id));
      update(() => joined.data);
      save();
      remember(joined.state);
    }
  }
  const known = state as SyncState;
  const sent = getData();
  const answer = await send(to, known.rev, changesOf(sent, known));
  if (stopped()) return;
  const next = applyAnswer(getData(), sent, known, answer);
  // Data first: if the app dies in between, the same answer is simply applied again.
  if (next.data !== getData()) { update(() => next.data); save(); }
  if (answer.keys || answer.rev !== known.rev) remember(next.state);
  addDefaults(); // only now it is known what the other devices have
}

/** One sync at a time. Changes made meanwhile are sent right after. */
export function syncNow(): Promise<void> {
  const to = target;
  if (!to) return Promise.resolve();
  running ??= run(to)
    .then(() => { if (target === to) show({ last: new Date(), problem: undefined }); })
    .catch(error => { if (target === to) show({ problem: error instanceof Error ? error.message : String(error) }); })
    .finally(() => {
      running = undefined;
      if (target && !status.problem && state && changesOf(getData(), state).length) syncNow();
    });
  return running;
}

/** Throws a readable message if the code is wrong. */
export async function connect(code: string) {
  const to = parseCode(code);
  if (!to) throw new Error('This is not a sync code');
  await send(to, 0, []);
  secret.writeCode(code.trim());
  forget();
  target = to;
  show({ on: true, last: undefined, problem: undefined });
  await syncNow();
}

/** The data stays on this device and on the server. */
export async function disconnect() {
  target = undefined;
  forget();
  show({ on: false, last: undefined, problem: undefined });
  await secret.removeCode();
}

// Also after importing an old backup.
onSaved(() => { if (!target) addDefaults(); else if (state && changesOf(getData(), state).length) syncNow(); });
AppState.addEventListener('change', now => { if (now === 'active') syncNow(); });
setInterval(() => { if (AppState.currentState === 'active') syncNow(); }, EVERY);
if (target) syncNow(); else addDefaults();
