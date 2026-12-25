import { useSyncExternalStore } from 'react';
import { AppState } from 'react-native';
import library from './exercises.json';
import { addNewDefaults, decode, perGym, seed, type AppData, type LibraryItem } from './model.ts';
import * as storage from './storage';

const FILE = 'gym-data.json';
export const libraryItem = new Map((library as LibraryItem[]).map(i => [i.id, i]));

/** Shown once after the start if something was wrong with the saved data. */
export let startProblem: string | undefined;
/** False on the first start and after unreadable data. */
export let loadedFromFile = false;
let data = load();
let timer: ReturnType<typeof setTimeout> | undefined;
let saved: (() => void) | undefined;
let failed: ((message: string) => void) | undefined;
const listeners = new Set<() => void>();

function load(): AppData {
  const raw = storage.read(FILE);
  if (raw === undefined) return fresh();
  try {
    const saved = perGym(decode(raw));
    loadedFromFile = true;
    return saved;
  } catch {
    // Never overwrite data that could not be read: keep a copy first.
    const name = `gym-data-unreadable-${Date.now()}.json`;
    storage.write(name, raw);
    startProblem = `Your data could not be read. The old file is kept as ${name} in the Files app`;
    return fresh();
  }
}

/** Saved at once, because its ids are random and must stay the same after a restart. */
function fresh(): AppData {
  const d = seed(library as LibraryItem[]);
  try { storage.write(FILE, JSON.stringify(d)); } catch { /* the next save reports it */ }
  return d;
}

export const getData = () => data;
export const onSaved = (handler: () => void) => { saved = handler; };
export const onSaveError = (handler: (message: string) => void) => { failed = handler; };

export function useData(): AppData {
  return useSyncExternalStore(listener => {
    listeners.add(listener);
    return () => { listeners.delete(listener); };
  }, getData, getData);
}

/** Changes the data. It is saved 0.4 s later, or at once when the app leaves the foreground. */
export function update(change: (d: AppData) => AppData) {
  const next = change(data);
  if (next === data) return;
  data = next;
  clearTimeout(timer);
  timer = setTimeout(save, 400);
  listeners.forEach(listener => listener());
}

export function save() {
  if (timer === undefined) return;
  clearTimeout(timer);
  timer = undefined;
  try { storage.write(FILE, JSON.stringify(data)); }
  catch (error) { failed?.(`Saving failed: ${error instanceof Error ? error.message : error}`); return; }
  saved?.();
}

/** Does nothing if the data already has the newest exercise library. */
export const addDefaults = () => update(d => addNewDefaults(d, library as LibraryItem[]));

/** Replaces everything. The current state is kept in a separate file first. */
export function restore(next: AppData) {
  storage.write('gym-data-before-import.json', JSON.stringify(data));
  update(() => perGym({ ...next, draft: undefined }));
  save();
}

AppState.addEventListener('change', state => { if (state !== 'active') save(); });
