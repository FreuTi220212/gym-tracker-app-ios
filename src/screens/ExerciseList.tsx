import { useMemo, useState, type ReactNode } from 'react';
import { FlatList, ScrollView, View } from 'react-native';
import * as f from '../format.ts';
import * as m from '../model.ts';
import { libraryItem, update, useData } from '../store';
import { space } from '../theme.ts';
import { Field, Group, IconButton, Pill, Row, s, Screen, Segments, Sheet, T, useAsk } from '../ui';

const DONE = 'Done', NOT_DONE = 'Not done';

const names = (list: string[]) => [...new Set(list)].sort();

/** Searchable list with filters for muscle, equipment and done or not. Shared by the picker and the Exercises tab. */
export function ExerciseList({ gymID, query, setQuery, onPress, header }: {
  gymID?: string; query: string; setQuery: (text: string) => void; onPress: (id: string) => void; header?: ReactNode;
}) {
  const d = useData();
  const ask = useAsk();
  const [muscle, setMuscle] = useState<string>();
  const [equipment, setEquipment] = useState<string>();
  const [done, setDone] = useState<string>();

  const rows = useMemo(() => {
    const trained = m.doneExerciseIDs(d);
    const hits = d.exercises.filter(e =>
      (!muscle || e.muscle === muscle) && (!equipment || e.equipment === equipment)
      && (!done || trained.has(e.id) === (done === DONE))
      && (!gymID || m.isAvailable(e, gymID)) && m.matches(e, query, libraryItem.get(e.id)?.aliases));
    const used = m.usedExerciseIDs(d);
    const mine = hits.filter(e => used.has(e.id));
    const others = hits.filter(e => !used.has(e.id));
    return [...(mine.length ? ['Yours', ...mine] : []), ...(others.length || !mine.length ? [f.count(others.length, 'exercise'), ...others] : [])];
  }, [d, muscle, equipment, done, gymID, query]);

  const filter = (title: string, value: string | undefined, options: string[], set: (v?: string) => void) => (
    <Pill label={value ?? title} filled={!!value} icon="picker" onPress={() => ask({
      title,
      actions: [{ label: 'All', run: () => set(undefined) }, ...options.map(o => ({ label: o, run: () => set(o) }))],
    })} />
  );

  return (
    <FlatList
      data={rows} keyExtractor={r => (typeof r === 'string' ? r : r.id)} contentContainerStyle={[s.content, { gap: 0 }]}
      keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag" initialNumToRender={16}
      ListHeaderComponent={
        <View style={{ gap: space.s2 }}>
          {header}
          <Field value={query} onChangeText={setQuery} placeholder="Search" clearButtonMode="while-editing" returnKeyType="search" />
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="handled"
            style={{ marginHorizontal: -space.s3 }} contentContainerStyle={[s.inline, { paddingHorizontal: space.s3 }]}>
            {filter('Muscle', muscle, names(d.exercises.map(e => e.muscle)), setMuscle)}
            {filter('Equipment', equipment, names(d.exercises.map(e => e.equipment)), setEquipment)}
            {filter('Status', done, [DONE, NOT_DONE], setDone)}
          </ScrollView>
        </View>
      }
      renderItem={({ item }) => typeof item === 'string'
        ? <T kind="section" style={{ marginTop: space.s4, marginBottom: space.s1 }}>{item}</T>
        : <View style={s.line}><Row title={item.name} sub={`${item.muscle}, ${item.equipment}`} onPress={() => onPress(item.id)} icon="chevron" /></View>}
    />
  );
}

/** One Sheet for both steps: iOS cannot open a new sheet while another one is closing. */
export function ExercisePicker({ gymID, pick, close }: { gymID?: string; pick: (id: string) => void; close: () => void }) {
  const [query, setQuery] = useState('');
  const [creating, setCreating] = useState(false);
  const choose = (id: string) => { pick(id); close(); };
  const form = useExerciseForm(choose);
  // Locked: a native swipe would close the sheet, but this only goes back to the list.
  if (creating) return <Sheet locked title="New exercise" onClose={() => setCreating(false)}
    left={<Pill label="Cancel" onPress={() => setCreating(false)} />} right={form.button}>{form.body}</Sheet>;
  return (
    <Sheet title="Choose exercise" onClose={close} right={
      <IconButton name="add" label="New exercise" glass onPress={() => { form.setName(query); setCreating(true); }} />
    }>
      <ExerciseList gymID={gymID} query={query} setQuery={setQuery} onPress={choose} />
    </Sheet>
  );
}

export function NewExercise({ name, close }: { name: string; close: () => void }) {
  const form = useExerciseForm(close, name);
  return <Sheet title="New exercise" onClose={close} right={form.button}>{form.body}</Sheet>;
}

function useExerciseForm(created: (id: string) => void, start = '') {
  const [name, setName] = useState(start);
  const [muscle, setMuscle] = useState('Chest');
  const [equipment, setEquipment] = useState('Machine');
  const [log, setLog] = useState('reps');
  const clean = name.trim();
  const save = () => {
    const exercise = { ...m.newExercise(clean, muscle, equipment), ...(log === 'cardio' ? { cardio: true } : {}) };
    update(d => m.addExercise(d, exercise));
    created(exercise.id);
  };
  return {
    setName,
    button: <Pill label="Save" filled disabled={!clean} onPress={save} />,
    body: (
      <Screen>
        <Field value={name} onChangeText={setName} placeholder="Name" autoFocus />
        <Segments selected={log} onSelect={setLog}
          items={[{ id: 'reps', name: 'Weight and reps' }, { id: 'cardio', name: 'Distance and time' }]} />
        <Group>
          <Choice title="Muscle" value={muscle} set={setMuscle} of={e => e.muscle} />
          <Choice title="Equipment" value={equipment} set={setEquipment} of={e => e.equipment} />
        </Group>
      </Screen>
    ),
  };
}

function Choice({ title, value, set, of }: { title: string; value: string; set: (v: string) => void; of: (e: m.Exercise) => string }) {
  const d = useData();
  const ask = useAsk();
  const actions = names([...d.exercises.map(of), value]).map(o => ({ label: o, run: () => set(o) }));
  return <Row title={title} value={value} icon="picker" onPress={() => ask({ title, actions })} />;
}
