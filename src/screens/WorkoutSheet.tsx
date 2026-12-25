import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState, type RefObject } from 'react';
import { Animated, Platform, Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as f from '../format.ts';
import * as k from '../keypad.ts';
import * as m from '../model.ts';
import { scheduleRest } from '../rest';
import { SortableList, useDragScroll, type Hold, type ViewRef } from '../SortableList';
import { getData, save, update, useData } from '../store';
import { color, radius, space } from '../theme.ts';
import { Glass, Icon, IconButton, Pill, s, Panel, T, Tile, useAsk, useNow, moveActions, Present, useKept } from '../ui';
import { ExerciseDetail } from './ExerciseDetail';
import { ExercisePicker } from './ExerciseList';
import { WorkoutSummary } from './History';
import { Keypad } from './Keypad';
import { SetsSheet } from './SetsSheet';

const planRest = () => { scheduleRest(getData().restEnd).catch(() => {}); };

/** The number that the keypad changes. `typed` is missing until the first key. */
type Focus = { entryID: string; setID: string; field: k.FieldName; typed?: string };
type Row = React.ComponentRef<typeof View>;
type Editing = { focus?: Focus; setFocus: (focus?: Focus) => void; reveal: (row: Row) => void };

const fieldsOf = (entry: m.WorkoutEntry): k.FieldName[] => (entry.cardio ? ['km', 'seconds'] : ['weight', 'reps']);
const HEAD: Record<k.FieldName, string> = { weight: 'kg', reps: 'Reps', km: 'km', seconds: 'Time' };

/** Ticks or unticks a set. False if it is still empty. */
function toggleSet(entryID: string, set: m.SetEntry): boolean {
  const before = getData();
  update(d => m.toggleSet(d, entryID, set.id));
  if (getData() === before) return false;
  if (set.done) return true;
  if (Platform.OS !== 'web') Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
  planRest();
  return true;
}

export function WorkoutSheet({ close, bar }: { close: () => void; bar: RefObject<ViewRef | null> }) {
  useEffect(() => {
    activateKeepAwakeAsync('workout').catch(() => {});
    return () => { deactivateKeepAwake('workout').catch(() => {}); };
  }, []);
  const { active } = useData();
  const workout = useKept(active);
  /** 'add' or the id of the entry to swap. */
  const [picking, setPicking] = useState<string>();
  const [info, setInfo] = useState<{ id: string; start?: 'progress' }>();
  const [sets, setSets] = useState(false);
  const [chosen, setFocus] = useState<Focus>();
  // Its set can be removed while the keypad is open.
  const focus = workout?.entries.some(e => e.id === chosen?.entryID && e.sets.some(x => x.id === chosen.setID)) ? chosen : undefined;
  /** Id of the workout that was just saved. */
  const [saved, setSaved] = useState<string>();
  const scroll = useDragScroll();
  const area = useRef<React.ComponentRef<typeof View>>(null);
  // A new workout can start while the summary of the last one still moves away.
  if (saved && !active) return <Panel title="Well done" onClose={close} bar={bar}><WorkoutSummary id={saved} /></Panel>;
  if (!workout) return null;

  /** Scrolls a row above the keypad. */
  const reveal = (row: Row) => area.current?.measureInWindow((_x, top, _w, height) =>
    row.measureInWindow((_rx, y, _rw, rowHeight) => {
      const hidden = y + rowHeight + space.s4 - (top + height);
      if (hidden > 0) scroll.props.ref.current?.scrollTo({ y: scroll.at.y + hidden });
    }));
  const moveTo = (id: string, to: number) => update(d => m.moveEntry(d, id, to));
  const pick = (action: () => void) => { setFocus(undefined); action(); };

  return (
    <Panel title={workout.name} titleLeft onClose={close} bar={bar} mini={active && <MiniRow />}
      right={<FinishButton close={close} saved={setSaved} />} bottom={!focus && <RestBar />}
      header={<Header workout={workout} close={close} openSets={() => pick(() => setSets(true))} />}>
      <View ref={area} collapsable={false} style={{ flex: 1 }}>
        <ScrollView {...scroll.props} contentContainerStyle={[s.content, { paddingTop: space.s3 }]}>
          <SortableList items={workout.entries} gap={space.s3} scroll={scroll} onMove={moveTo} render={(e, hold, i) => (
            <EntryTile entry={e} hold={hold} move={by => moveTo(e.id, i + by)} workout={workout} editing={{ focus, setFocus, reveal }}
              swap={() => pick(() => setPicking(e.id))} info={(id, start) => pick(() => setInfo({ id, start }))} />
          )} />
          <Pill label="Add exercise" icon="add" onPress={() => pick(() => setPicking('add'))} />
        </ScrollView>
      </View>
      {focus && <Editor focus={focus} setFocus={setFocus} workout={workout} />}
      <Present>
        {picking && (
          <ExercisePicker gymID={workout.gymID} close={() => setPicking(undefined)}
            pick={id => update(d => (picking === 'add' ? m.addToWorkout(d, id) : m.swapEntry(d, picking, id)))} />
        )}
      </Present>
      <Present>{sets && <SetsSheet workout={workout} close={() => setSets(false)} />}</Present>
      <Present>{info && <ExerciseDetail {...info} close={() => setInfo(undefined)} />}</Present>
    </Panel>
  );
}

/** Rest timer and keypad below the list while a number is edited. */
function Editor({ focus, setFocus, workout }: { focus: Focus; setFocus: (focus?: Focus) => void; workout: m.Workout }) {
  const entry = workout.entries.find(e => e.id === focus.entryID);
  const set = entry?.sets.find(x => x.id === focus.setID);
  if (!entry || !set) return null;
  const fields = fieldsOf(entry);
  const last = focus.field === fields[1];
  const change = (value: number | undefined, typed?: string) => {
    update(d => m.changeSet(d, entry.id, set.id, { [focus.field]: value }));
    setFocus({ ...focus, typed });
  };
  return (
    <View>
      <RestBar above />
      <Keypad field={focus.field} last={last} hide={() => setFocus(undefined)}
        press={key => {
          const typed = k.press(focus.field, focus.typed, key);
          change(k.valueOf(focus.field, typed), typed);
        }}
        step={by => change(k.step(focus.field, set[focus.field], by))}
        next={() => {
          if (!last) setFocus({ ...focus, field: fields[1], typed: undefined });
          else if (toggleSet(entry.id, set)) setFocus(undefined);
        }} />
    </View>
  );
}

/** Time, volume and sets, with a line for the finished part. */
function Header({ workout, close, openSets }: { workout: m.Workout; close: () => void; openSets: () => void }) {
  const all = workout.entries.flatMap(e => e.sets).filter(x => !x.warmup).length;
  const done = m.doneSets(workout);
  return (
    <View style={{ paddingHorizontal: space.s4, gap: space.s2 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <Fact title="Duration"><Clock start={workout.start} /></Fact>
        <Fact title="Volume"><T style={styles.fact}>{f.number(m.volume(workout))} kg</T></Fact>
        <Pressable onPress={openSets} accessibilityRole="button" accessibilityLabel={`Sets ${done} of ${all}, details`} hitSlop={8}
          style={({ pressed }) => [{ flex: 1 }, pressed && { opacity: 0.5 }]}>
          <View style={{ gap: 2 }}>
            <View style={[s.inline, { gap: 4 }]}><T kind="caption">Sets</T><Icon name="forward" size={10} tint={color.sub} /></View>
            <T style={styles.fact}>{done} / {all}</T>
          </View>
        </Pressable>
        {/* In line with the dots of the exercises below. */}
        <View style={{ marginRight: 2 * space.s3 - space.s4 }}><OptionsButton name={workout.name} close={close} /></View>
      </View>
      <View style={styles.track}>
        <View style={[styles.progress, { width: `${all ? (done / all) * 100 : 0}%` }]} />
      </View>
    </View>
  );
}

const Fact = ({ title, children }: { title: string; children: React.ReactNode }) =>
  <View style={{ flex: 1, gap: 2 }}><T kind="caption">{title}</T>{children}</View>;

function Clock({ start }: { start: string }) {
  return <T accent style={styles.fact}>{f.clock((useNow() - Date.parse(start)) / 1000)}</T>;
}

/** The minimised workout above the tab bar. */
export function MiniBar({ open }: { open: () => void }) {
  return (
    <Pressable onPress={open} accessibilityRole="button" accessibilityLabel="Open workout"><Glass style={{ borderRadius: radius.pill }}><MiniRow /></Glass></Pressable>
  );
}

/** Its content. The big sheet turns into the same row while it shrinks. */
function MiniRow() {
  const d = useData();
  const { active, restEnd } = d;
  const now = useNow();
  if (!active) return null;
  const left = restEnd ? Math.ceil((Date.parse(restEnd) - now) / 1000) : 0;
  return (
    <View style={styles.mini}>
      <View style={{ flex: 1 }}>
        <T style={{ fontWeight: '600' }} numberOfLines={1}>{active.name}</T>
        <T kind="caption" numberOfLines={1}>{m.gymNameOf(d, active)}, {f.count(m.doneSets(active), 'set')}</T>
      </View>
      <T accent style={styles.fact}>{left > 0 ? `Rest ${f.rest(left)}` : f.clock((now - Date.parse(active.start)) / 1000)}</T>
    </View>
  );
}

/** Saves at once and plans the rest again, for the end of a workout. */
function end(change: (d: m.AppData) => m.AppData) {
  update(change);
  save();
  planRest();
}

function FinishButton({ close, saved }: { close: () => void; saved: (id: string) => void }) {
  const ask = useAsk();
  const finish = (change: (d: m.AppData) => m.AppData, updateTemplate = false) => {
    const { id } = getData().active!;
    end(d => m.finishWorkout(change(d), new Date(), updateTemplate));
    saved(id);
  };
  /** Asks about the template only if the plan was changed. */
  const done = (sets: (d: m.AppData) => m.AppData) => {
    if (!m.templateChanged(getData())) return finish(sets);
    ask({
      title: 'Update the template?', message: 'You changed exercises or sets',
      actions: [
        { label: 'Update template', run: () => finish(sets, true) },
        { label: 'Keep template', run: () => finish(sets) },
      ],
    });
  };
  const start = () => {
    const workout = getData().active!;
    const open = m.openSets(workout).length;
    const ticked = m.hasDone(workout);
    ask({
      title: 'Finish workout?', dismiss: 'Keep going',
      message: open ? `${f.count(open, 'set')} not ticked` : ticked ? undefined : 'No set is ticked',
      actions: [
        ...(open ? [{ label: `Complete ${open === 1 ? 'it' : 'them'} and save`, run: () => done(m.tickOpen) }] : []),
        ...(ticked ? [{ label: open ? `Save without ${open === 1 ? 'it' : 'them'}` : 'Save workout', run: () => done(d => d) }] : []),
        { label: 'Discard workout', run: () => { end(m.discardWorkout); close(); } },
      ],
    });
  };
  return <Pill label="Finish" filled onPress={start} />;
}

function OptionsButton({ name, close }: { name: string; close: () => void }) {
  const ask = useAsk();
  return (
    <IconButton name="more" label="Workout options" onPress={() => ask({
      title: name,
      actions: [{ label: 'Discard workout', icon: 'trash', run: () => ask({
        title: 'Discard this workout?', message: 'Nothing of it is saved', dismiss: 'Keep going',
        actions: [{ label: 'Discard workout', run: () => { end(m.discardWorkout); close(); } }],
      }) }],
    })} />
  );
}

function EntryTile({ entry, hold, move, workout, editing, swap, info }: {
  entry: m.WorkoutEntry; hold: Hold; move: (by: number) => void; workout: m.Workout; editing: Editing; swap: () => void; info: (id: string, start?: 'progress') => void;
}) {
  const d = useData();
  const ask = useAsk();
  const exercise = m.findExercise(d, entry.exerciseID);
  const last = m.lastResult(d, entry.exerciseID, workout.gymID);
  const note = exercise?.notes[workout.gymID];

  const before = last?.sameGym ? last.sets : [];

  const editNote = () => ask({
    title: 'Note for this gym', input: { value: note ?? '' },
    actions: [{ label: 'Save', run: text => update(x => m.setNote(x, entry.exerciseID, workout.gymID, text)) }],
  });
  const chooseAids = () => ask({
    title: 'Lifting aids', message: 'Kept for the next time', actions: [], dismiss: 'Done',
    choices: { items: m.AIDS, picked: entry.aids ?? [], change: aids => update(x => m.setAids(x, entry.exerciseID, aids)) },
  });
  const chooseRest = () => ask({
    title: 'Rest for this gym',
    actions: [0, 30, 60, 90, 120, 150, 180, 240, 300].map(rest => ({
      label: rest ? f.rest(rest) : 'Off', run: () => update(x => m.setRest(x, entry.exerciseID, workout.gymID, rest)),
    })),
  });
  const options = () => ask({
    title: entry.name,
    actions: [],
    icons: [
      ...(exercise ? [{ label: 'Progress', icon: 'progress' as const, run: () => info(exercise.id, 'progress') }] : []),
      ...(exercise ? [{ label: 'Note', icon: 'note' as const, run: editNote }] : []),
      ...(exercise && !entry.cardio ? [{ label: 'Lifting aids', icon: 'aids' as const, run: chooseAids }] : []),
      { label: 'Swap exercise', icon: 'swap', run: swap },
      { label: 'Remove exercise', icon: 'trash', run: () => update(x => m.removeEntry(x, entry.id)) },
    ],
  });

  return (
    <Tile>
      <View style={{ flexDirection: 'row' }}>
        <View style={{ flex: 1, gap: 3 }}>
          <Pressable {...hold.hold} {...moveActions(move)} style={{ gap: 3 }} onPress={hold.press(() => { if (exercise) info(exercise.id); })} accessibilityRole="button">
            <T kind="title" accent>{entry.name}</T>
            {last && !last.sameGym && <T kind="small">At {last.gymName}: {f.sets(last.sets)}</T>}
            {!!entry.aids?.length && <T kind="small">{entry.aids.join(', ')}</T>}
            {exercise && !m.isAvailable(exercise, workout.gymID) && <T kind="small">Not at this gym</T>}
          </Pressable>
        <View style={s.inline}>
          {!!entry.target && <T kind="small">Target {entry.target} reps</T>}
          <Pressable onPress={chooseRest} accessibilityRole="button" accessibilityLabel={entry.rest ? `Rest ${f.rest(entry.rest)}` : 'Rest off'} hitSlop={12}
            style={({ pressed }) => [s.inline, { gap: 5 }, pressed && { opacity: 0.6 }]}>
            <Icon name="rest" size={14} tint={entry.rest ? color.accent : color.sub} />
            <T kind="small" accent={entry.rest > 0} style={styles.digits}>{entry.rest ? f.rest(entry.rest) : 'Off'}</T>
          </Pressable>
        </View>
          {!!note && (
            <Pressable onPress={editNote} accessibilityRole="button" accessibilityLabel={`Note: ${note}`} hitSlop={4}
              style={({ pressed }) => [s.inline, { gap: 5, alignItems: 'flex-start', marginTop: 3 }, pressed && { opacity: 0.6 }]}>
              <View style={{ paddingTop: 2 }}><Icon name="note" size={14} tint={color.sub} /></View>
              <T kind="small" style={{ flex: 1, color: color.text }}>{note}</T>
            </Pressable>
          )}
        </View>
        <IconButton name="more" label={`Options for ${entry.name}`} onPress={options} />
      </View>
      <View>
        <View style={[styles.set, { minHeight: 28 }]}>
          <T kind="caption" style={styles.number}>Set</T>
          <T kind="caption" style={styles.before}>Previous</T>
          {fieldsOf(entry).map(field => <T key={field} kind="caption" style={styles.head}>{HEAD[field]}</T>)}
          <View style={{ width: 44 }} />
        </View>
        {entry.sets.map((set, i) => (
          <SetRow key={set.id} entry={entry} set={set} editing={editing} previous={m.previousSet(before, entry.sets, i)}
            name={set.warmup ? 'W' : `${entry.sets.slice(0, i + 1).filter(x => !x.warmup).length}`} />
        ))}
      </View>
      <Pressable onPress={() => update(x => m.addSet(x, entry.id))} accessibilityRole="button" accessibilityLabel="Add set" hitSlop={4}
        style={({ pressed }) => [s.pill, pressed && { opacity: 0.6 }]}>
        <Icon name="add" size={18} />
      </Pressable>
    </Tile>
  );
}

function SetRow({ entry, set, name, previous, editing }: {
  entry: m.WorkoutEntry; set: m.SetEntry; name: string; previous?: m.SetEntry; editing: Editing;
}) {
  const ask = useAsk();
  const row = useRef<React.ComponentRef<typeof View>>(null);
  const { focus, setFocus, reveal } = editing;
  const active = focus?.setID === set.id;
  // Waits until the keypad has taken its space.
  useEffect(() => {
    if (!active) return;
    const timer = setTimeout(() => row.current && reveal(row.current), 60);
    return () => clearTimeout(timer);
  }, [active]);

  /** An empty set cannot be ticked: opens the field that is missing. */
  const tick = () => setFocus(toggleSet(entry.id, set) ? undefined : { entryID: entry.id, setID: set.id, field: entry.cardio ? 'km' : 'reps' });
  const options = () => ask({
    title: set.warmup ? 'Warm-up set' : `Set ${name}`,
    actions: [
      ...(entry.cardio ? [] : [{
        label: set.warmup ? 'Make it a normal set' : 'Make it a warm-up set',
        run: () => update(d => m.changeSet(d, entry.id, set.id, { warmup: !set.warmup || undefined })),
      }]),
      ...(entry.sets.length > 1
        ? [{ label: 'Remove set', icon: 'trash' as const, run: () => update(d => m.removeSet(d, entry.id, set.id)) }] : []),
    ],
  });

  return (
    <View ref={row} collapsable={false} style={[styles.set, set.done && { backgroundColor: color.done }]}>
      {/* A finished set is read-only until it is unticked (user request). */}
      <Pressable onPress={options} disabled={set.done || (entry.cardio && entry.sets.length < 2)} accessibilityRole="button" accessibilityLabel={`Options for set ${name}`} hitSlop={6}
        style={({ pressed }) => [styles.number, styles.badge, pressed && { opacity: 0.5 }]}>
        <T style={[styles.digits, { fontWeight: '600' }, set.warmup && { color: color.warmup }]}>{name}</T>
      </Pressable>
      <T style={[styles.before, styles.digits, { color: color.sub, fontSize: 15 }]} numberOfLines={1} adjustsFontSizeToFit>
        {previous ? f.set(previous) : '-'}
      </T>
      {fieldsOf(entry).map(field => {
        const on = active && focus?.field === field;
        const text = k.show(field, set[field], on ? focus?.typed : undefined);
        const old = !set.done && !on && previous !== undefined && previous[field] === set[field];
        return (
          <Pressable key={field} disabled={set.done} accessibilityRole="button" accessibilityLabel={`${HEAD[field]} set ${name}: ${text || 'empty'}`}
            onPress={() => setFocus({ entryID: entry.id, setID: set.id, field })}
            style={[styles.input, set.done && { backgroundColor: 'transparent' }, on && { borderColor: color.accent }]}>
            <T style={[styles.digits, styles.value, (old || !text) && { color: color.sub }]} numberOfLines={1} adjustsFontSizeToFit>
              {text || (field === 'seconds' ? '0:00' : '0')}
            </T>
          </Pressable>
        );
      })}
      <Pressable onPress={tick} style={s.icon} accessibilityRole="checkbox"
        accessibilityState={{ checked: set.done }} accessibilityLabel={`Set ${name} done`}>
        <View style={[styles.check, set.done && styles.checked]}>
          {set.done && <Icon name="check" size={16} />}
        </View>
      </Pressable>
    </View>
  );
}

/** `above` the keypad it needs no space for the home indicator. */
function RestBar({ above }: { above?: boolean }) {
  const { restEnd } = useData();
  return restEnd ? <Countdown key={restEnd} end={restEnd} above={above} /> : null;
}

/** Milliseconds the bar stays after the rest, then it fades away by itself (user request). */
const STAY = 5000;

function Countdown({ end, above }: { end: string; above?: boolean }) {
  const { bottom } = useSafeAreaInsets();
  const left = Math.ceil((Date.parse(end) - useNow()) / 1000);
  const set = (restEnd?: string) => { update(d => ({ ...d, restEnd })); planRest(); };
  const shift = (seconds: number) => set(new Date(Date.parse(end) + seconds * 1000).toISOString());
  const opacity = useRef(new Animated.Value(1)).current;
  const over = left <= 0;
  useEffect(() => {
    if (!over) return;
    const fade = Animated.timing(opacity, { toValue: 0, duration: 300, delay: Math.max(0, Date.parse(end) + STAY - 300 - Date.now()), useNativeDriver: Platform.OS !== 'web' });
    fade.start();
    return () => fade.stop();
  }, [over, end, opacity]);
  if (left <= -STAY / 1000) return null;
  return (
    <Animated.View style={[styles.rest, s.edge, { opacity }, over && { backgroundColor: color.accentStrong }, { marginBottom: above ? space.s2 : Math.max(bottom, space.s3) }]}>
      <View style={{ flex: 1 }}>
        {!over ? <T kind="small">Rest</T> : <T kind="title">Rest is over</T>}
        {!over && <T style={[styles.digits, { fontSize: 28, fontWeight: '600' }]}>{f.rest(left)}</T>}
      </View>
      {!over && <Pill label="-15" onPress={() => shift(-15)} />}
      {!over && <Pill label="+15" onPress={() => shift(15)} />}
      {!over && <Pill label="Skip" onPress={() => set(undefined)} />}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  digits: { fontVariant: ['tabular-nums'] },
  fact: { fontVariant: ['tabular-nums'], fontWeight: '600' },
  track: { height: 3, borderRadius: radius.pill, backgroundColor: color.fill, overflow: 'hidden' },
  progress: { height: 3, backgroundColor: color.accent },
  mini: {
    flexDirection: 'row', alignItems: 'center', gap: space.s3, minHeight: 58, paddingHorizontal: space.s4, borderRadius: radius.pill,
  },
  /** Full width of the tile, so a finished row is one colored stripe. */
  set: { flexDirection: 'row', alignItems: 'center', gap: space.s1, minHeight: 50, marginHorizontal: -space.s3, paddingHorizontal: space.s3 },
  number: { width: 34, textAlign: 'center' },
  badge: { height: 34, borderRadius: radius.pill, backgroundColor: color.raised, alignItems: 'center', justifyContent: 'center' },
  before: { flex: 1.3, textAlign: 'center' },
  /** The same padding as `input` with its border, or the column gets narrower than the field below. */
  head: { flex: 1, minWidth: 0, paddingHorizontal: 5.5, textAlign: 'center' },
  input: {
    flex: 1, minWidth: 0, height: 40, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 4,
    backgroundColor: color.raised, borderRadius: radius.md, borderWidth: 1.5, borderColor: 'transparent',
  },
  value: { fontWeight: '600', fontSize: 18 },
  check: {
    width: 32, height: 32, borderRadius: radius.pill, borderWidth: 1.5, borderColor: color.ring,
    alignItems: 'center', justifyContent: 'center',
  },
  checked: { backgroundColor: color.accentStrong, borderColor: color.accentStrong },
  rest: {
    flexDirection: 'row', alignItems: 'center', gap: space.s2, marginHorizontal: space.s3,
    paddingLeft: space.s4, paddingRight: space.s3, minHeight: 72, borderRadius: radius.pill,
    backgroundColor: color.raised,
  },
});
