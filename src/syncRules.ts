/**
 * Rules of the sync between devices, without network. The data is split into records "<kind>/<id>". The app remembers a hash of
 * every record as the server has it (`base`), so changes and deletions are found by comparing. No screen has to know about the sync.
 * The app's default templates and exercises are records like all others. The running workout and the chosen gym stay on the device.
 */
import { byName, decode, mainGym, perGym, type AppData } from './model.ts';

const KINDS = ['gyms', 'templates', 'exercises', 'workouts'] as const;
type Kind = (typeof KINDS)[number];
type Item = { id: string };

export type Change = { k: string; v: object | null };
export type Answer = { rev: number; keys?: string[]; changes: { k: string; v: object }[] };
/** `rev` is the last state of the server that this device knows. */
export type SyncState = { rev: number; base: Record<string, string> };

// Records are never changed in place, so a hash can be kept per object.
const hashes = new WeakMap<object, string>();
function hash(value: object): string {
  let result = hashes.get(value);
  if (result === undefined) {
    const text = JSON.stringify(value);
    let a = 0xdeadbeef, b = 0x41c6ce57;
    for (let i = 0; i < text.length; i++) {
      const c = text.charCodeAt(i);
      a = Math.imul(a ^ c, 2654435761);
      b = Math.imul(b ^ c, 1597334677);
    }
    result = `${(a >>> 0).toString(36)}.${(b >>> 0).toString(36)}.${text.length}`;
    hashes.set(value, result);
  }
  return result;
}

function records(d: AppData): Map<string, object> {
  const all = new Map<string, object>();
  for (const kind of KINDS) for (const item of d[kind]) all.set(`${kind}/${item.id}`, item);
  return all;
}

/** What this device changed since the last sync. */
export function changesOf(d: AppData, { base }: SyncState): Change[] {
  const all = records(d);
  const changed = [...all].filter(([k, v]) => base[k] !== hash(v)).map(([k, v]): Change => ({ k, v }));
  const deleted = Object.keys(base).filter(k => !all.has(k)).map((k): Change => ({ k, v: null }));
  return [...changed, ...deleted];
}

/** Takes over the answer of the server. `sent` is the data at the time of the request: what changed since then stays and is sent next. */
export function applyAnswer(d: AppData, sent: AppData, state: SyncState, answer: Answer): { data: AppData; state: SyncState } {
  if (!answer.keys) return { data: d, state: { ...state, rev: answer.rev } };
  const before = records(sent);
  const now = records(d);
  const untouched = (k: string) => now.get(k) === before.get(k);
  const base = { ...state.base };
  // Everything that was sent has arrived.
  for (const { k, v } of changesOf(sent, state)) if (v) base[k] = hash(v);

  const incoming = new Map<string, object>();
  for (const { k, v } of answer.changes) {
    base[k] = hash(v);
    if (untouched(k) && (!now.has(k) || hash(now.get(k)!) !== base[k])) incoming.set(k, v);
  }
  const existing = new Set(answer.keys);
  const removed = new Set<string>();
  for (const k of Object.keys(base)) {
    if (existing.has(k)) continue;
    delete base[k];
    if (untouched(k)) removed.add(k);
  }
  const next = { rev: answer.rev, base };
  if (![...removed].some(k => now.has(k)) && incoming.size === 0) return { data: d, state: next };

  const merge = (kind: Kind) => {
    const list = (d[kind] as Item[]).filter(x => !removed.has(`${kind}/${x.id}`)).map(x => (incoming.get(`${kind}/${x.id}`) as Item) ?? x);
    const known = new Set(list.map(x => x.id));
    const added = [...incoming].filter(([k]) => k.startsWith(`${kind}/`)).map(([, v]) => v as Item).filter(x => !known.has(x.id));
    return [...list, ...added];
  };
  return { data: checked(d, Object.fromEntries(KINDS.map(kind => [kind, merge(kind)]))), state: next };
}

/**
 * First connection to a server that already has data: gyms, templates and exercises come from there, finished workouts and own
 * exercises of this device are added. Gyms with the same name count as the same gym.
 */
export function join(d: AppData, answer: Answer, isDefault: (exerciseID: string) => boolean): { data: AppData; state: SyncState } {
  const pick = (kind: Kind) => answer.changes.filter(c => c.k.startsWith(`${kind}/`)).map(c => c.v as any);
  const plain = (name: string) => name.trim().toLowerCase();
  const gyms = pick('gyms') as AppData['gyms'];
  const gymID = (id: string) => {
    const name = d.gyms.find(g => g.id === id)?.name;
    return (gyms.find(g => g.id === id) ?? gyms.find(g => name !== undefined && plain(g.name) === plain(name)))?.id;
  };
  const move = <T extends { gymID: string }>(w: T): T => ({ ...w, gymID: gymID(w.gymID) ?? w.gymID });
  const add = <T extends Item>(remote: T[], local: T[]): T[] => [...remote, ...local.filter(x => !remote.some(r => r.id === x.id))];
  const byGym = <V>(all: Record<string, V>): Record<string, V> =>
    Object.fromEntries(Object.entries(all).flatMap(([id, value]) => { const to = gymID(id); return to ? [[to, value]] : []; }));
  const own = d.exercises.filter(e => !isDefault(e.id)).map(e => ({
    ...e,
    gymIDs: e.gymIDs.map(gymID).filter(id => id !== undefined),
    notes: byGym(e.notes),
    ...(e.rests ? { rests: byGym(e.rests) } : {}),
  }));
  // The exercises of the server may be from an older library, so `library` starts again.
  const data = checked({ ...d, library: undefined, active: d.active && move(d.active), selectedGymID: gymID(d.selectedGymID) ?? '' }, {
    gyms, templates: pick('templates'), exercises: add(pick('exercises'), own), workouts: add(pick('workouts'), d.workouts.map(move)),
  });
  return { data, state: { rev: answer.rev, base: Object.fromEntries(answer.changes.map(c => [c.k, hash(c.v)])) } };
}

/** Repairs what two devices can break together. Throws if the server sent something that is not gym data. */
function checked(d: AppData, lists: Partial<AppData>): AppData {
  const next = { ...d, ...lists };
  if (next.gyms.length === 0) next.gyms = d.gyms;
  const known = new Set(next.gyms.map(g => g.id));
  if (!known.has(next.selectedGymID)) next.selectedGymID = mainGym(next)?.id ?? '';
  // Another device deleted the gym while this one changed its template: keep it at the main gym.
  next.templates = next.templates.map(t => (!t.gymID || known.has(t.gymID) ? t : { ...t, gymID: mainGym(next).id }));
  next.exercises = byName(next.exercises);
  decode(JSON.stringify(next));
  return perGym(next);
}

/** The code from the laptop: "<https address>#<key>". */
export function parseCode(code: string): { url: string; key: string } | undefined {
  const match = /^(https:\/\/[^\s#]+?|http:\/\/localhost:\d+)\/?#([\w-]{20,})$/.exec(code.trim());
  return match ? { url: match[1], key: match[2] } : undefined;
}
