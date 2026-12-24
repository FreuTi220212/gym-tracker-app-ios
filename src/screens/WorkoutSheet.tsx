import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { Keyboard, Platform, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as f from '../format.ts';
import * as m from '../model.ts';
import { scheduleRest } from '../rest';
import { getData, save, update, useData } from '../store';
import { color, radius, space } from '../theme.ts';
import { Field, Glass, Icon, IconButton, Pill, s, Screen, Sheet, T, Tile, useAsk, useNow } from '../ui';
import { ExerciseDetail } from './ExerciseDetail';
import { ExercisePicker } from './ExerciseList';

const planRest = () => { scheduleRest(getData().restEnd).catch(() => {}); };

export function WorkoutSheet({ close }: { close: () => void }) {
  useEffect(() => {
    activateKeepAwakeAsync('workout').catch(() => {});
    return () => { deactivateKeepAwake('workout').catch(() => {}); };
  }, []);
  const workout = useData().active;
  /** 'add' or the id of the entry to swap. */
  const [picking, setPicking] = useState<string>();
  const [info, setInfo] = useState<string>();
  if (!workout) return null;
  return (
    <Sheet title={workout.name} onClose={close} left={<IconButton name="minimise" label="Minimise" onPress={close} glass />}
      right={<FinishButton close={close} />} bottom={<RestBar />}>
      <Screen>
        <View style={{ alignItems: 'center' }}>
          <Clock start={workout.start} /><T kind="small">{workout.gymName}</T>
        </View>
        {workout.entries.map((e, i) => (
          <EntryTile key={e.id} entry={e} index={i} workout={workout} swap={() => setPicking(e.id)} info={setInfo} />
        ))}
        <Pill label="Add exercise" icon="add" onPress={() => setPicking('add')} />
      </Screen>
      {picking && (
        <ExercisePicker gymID={workout.gymID} close={() => setPicking(undefined)}
          pick={id => update(d => (picking === 'add' ? m.addToWorkout(d, id) : m.swapEntry(d, picking, id)))} />
      )}
      {info && <ExerciseDetail id={info} close={() => setInfo(undefined)} />}
    </Sheet>
  );
}

function Clock({ start }: { start: string }) {
  return <T style={[styles.digits, styles.clock]}>{f.clock((useNow() - Date.parse(start)) / 1000)}</T>;
}

function FinishButton({ close }: { close: () => void }) {
  const ask = useAsk();
  const end = (change: (d: m.AppData) => m.AppData) => {
    update(change);
    save();
    planRest();
    close();
  };
  return (
    <Pill label="Finish" filled onPress={() => ask({
      title: 'Finish workout?', message: 'Only ticked sets are saved', dismiss: 'Keep going',
      actions: [
        ...(m.doneSets(getData().active!) > 0 ? [{ label: 'Save workout', run: () => end(d => m.finishWorkout(d)) }] : []),
        { label: 'Discard workout', run: () => end(m.discardWorkout) },
      ],
    })} />
  );
}

function EntryTile({ entry, index, workout, swap, info }: {
  entry: m.WorkoutEntry; index: number; workout: m.Workout; swap: () => void; info: (id: string) => void;
}) {
  const d = useData();
  const ask = useAsk();
  const exercise = m.findExercise(d, entry.exerciseID);
  const last = m.lastResult(d, entry.exerciseID, workout.gymID);
  const note = exercise?.notes[workout.gymID];

  const editNote = () => ask({
    title: 'Note for this gym', input: { value: note ?? '', placeholder: 'Seat 4, narrow grip' },
    actions: [{ label: 'Save', run: text => update(x => m.setNote(x, entry.exerciseID, workout.gymID, text)) }],
  });
  const options = () => ask({
    title: entry.name,
    actions: [
      ...(exercise ? [
        { label: 'How to and history', icon: 'info' as const, run: () => info(exercise.id) },
        { label: 'Note for this gym', icon: 'note' as const, run: editNote },
      ] : []),
      { label: 'Swap exercise', icon: 'swap', run: swap },
      ...(index > 0 ? [{ label: 'Move up', icon: 'up' as const, run: () => update(x => m.moveEntry(x, entry.id, -1)) }] : []),
      ...(index < workout.entries.length - 1
        ? [{ label: 'Move down', icon: 'down' as const, run: () => update(x => m.moveEntry(x, entry.id, 1)) }] : []),
      { label: 'Remove', icon: 'trash', run: () => update(x => m.removeEntry(x, entry.id)) },
    ],
  });

  return (
    <Tile>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1, gap: 3 }}>
          <T kind="title">{entry.name}</T>
          {last && <T kind="small">{last.sameGym ? 'Last' : `At ${last.gymName}`}: {f.sets(last.sets)}</T>}
          {note && <T kind="small">Note: {note}</T>}
          {exercise && !m.isAvailable(exercise, workout.gymID) && <T kind="small" accent>Not at this gym</T>}
        </View>
        <IconButton name="more" label={`Options for ${entry.name}`} onPress={options} />
      </View>
      <View style={s.inline}>
        <T kind="caption" style={styles.number}>Set</T>
        <T kind="caption" style={styles.head}>kg</T>
        <T kind="caption" style={styles.head}>{entry.target ? `Reps (${entry.target})` : 'Reps'}</T>
        <View style={{ width: 44 }} />
      </View>
      {entry.sets.map((set, i) => <SetRow key={set.id} entryID={entry.id} set={set} index={i} />)}
      <View style={s.inline}>
        <Pill label="Add set" onPress={() => update(x => m.addSet(x, entry.id))} />
        {entry.sets.length > 1 && !entry.sets.at(-1)!.done && (
          <Pill label="Remove set" onPress={() => update(x => m.removeSet(x, entry.id))} />
        )}
      </View>
    </Tile>
  );
}

function SetRow({ entryID, set, index }: { entryID: string; set: m.SetEntry; index: number }) {
  const toggle = () => {
    Keyboard.dismiss();
    const before = getData();
    update(d => m.toggleSet(d, entryID, set.id));
    if (set.done || getData() === before) return;
    if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    planRest();
  };
  return (
    <View style={s.inline}>
      <T style={[styles.number, styles.digits, { color: color.sub }]}>{index + 1}</T>
      <NumberField label={`Weight set ${index + 1}`} value={set.weight} decimal
        change={weight => update(d => m.changeSet(d, entryID, set.id, { weight }))} />
      <NumberField label={`Reps set ${index + 1}`} value={set.reps}
        change={reps => update(d => m.changeSet(d, entryID, set.id, { reps }))} />
      <Pressable onPress={toggle} style={s.icon} accessibilityRole="checkbox" accessibilityState={{ checked: set.done }}
        accessibilityLabel={`Set ${index + 1} done`}>
        <View style={[styles.check, set.done && styles.checked]}>
          {set.done && <Icon name="check" size={16} />}
        </View>
      </Pressable>
    </View>
  );
}

/** Keeps the typed text while focused, so "62," is not cut off. */
function NumberField({ value, change, decimal, label }: {
  value?: number; change: (value?: number) => void; decimal?: boolean; label: string;
}) {
  const [text, setText] = useState<string>();
  return (
    <Field accessibilityLabel={label} value={text ?? f.number(value)} placeholder="0" selectTextOnFocus
      keyboardType={decimal ? 'decimal-pad' : 'number-pad'} inputMode={decimal ? 'decimal' : 'numeric'}
      onFocus={() => setText(f.number(value))} onBlur={() => setText(undefined)}
      onChangeText={raw => {
        const next = decimal ? raw : raw.replace(/\D/g, '');
        setText(next);
        change(f.parse(next));
      }}
      style={[styles.input, styles.digits]} />
  );
}

function RestBar() {
  const { restEnd } = useData();
  return restEnd ? <Countdown end={restEnd} /> : null;
}

function Countdown({ end }: { end: string }) {
  const { bottom } = useSafeAreaInsets();
  const left = Math.ceil((Date.parse(end) - useNow()) / 1000);
  const set = (restEnd?: string) => { update(d => ({ ...d, restEnd })); planRest(); };
  const shift = (seconds: number) => set(new Date(Date.parse(end) + seconds * 1000).toISOString());
  return (
    <Glass style={[styles.rest, { marginBottom: Math.max(bottom, space.s3) }]}>
      <View style={{ flex: 1 }}>
        <T kind="small" accent={left <= 0}>{left > 0 ? 'Rest' : 'Rest is over'}</T>
        {left > 0 && <T style={[styles.digits, { fontSize: 28, fontWeight: '600' }]}>{f.rest(left)}</T>}
      </View>
      {left > 0 && <Pill label="-15" onPress={() => shift(-15)} />}
      {left > 0 && <Pill label="+15" onPress={() => shift(15)} />}
      <Pill label={left > 0 ? 'Skip' : 'OK'} onPress={() => set(undefined)} />
    </Glass>
  );
}

const styles = StyleSheet.create({
  digits: { fontVariant: ['tabular-nums'] },
  clock: { fontSize: 48, fontWeight: '600', color: color.accent },
  number: { width: 28 },
  head: { flex: 1, textAlign: 'center' },
  input: {
    flex: 1, minWidth: 0, textAlign: 'center', fontWeight: '600', fontSize: 19, paddingHorizontal: space.s1,
    backgroundColor: color.raised, borderRadius: radius.md,
  },
  check: {
    width: 32, height: 32, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.ring,
    alignItems: 'center', justifyContent: 'center',
  },
  checked: { backgroundColor: color.accentStrong, borderColor: color.accentStrong },
  rest: {
    flexDirection: 'row', alignItems: 'center', gap: space.s2, marginHorizontal: space.s3,
    paddingLeft: space.s4, paddingRight: space.s3, minHeight: 72, borderRadius: radius.pill,
  },
});
