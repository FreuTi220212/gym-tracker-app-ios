import { useEffect, useRef, useState } from 'react';
import { View } from 'react-native';
import * as f from '../format.ts';
import * as m from '../model.ts';
import { useDragScroll, type Hold } from '../SortableList';
import { getData, update, useData } from '../store';
import { space } from '../theme.ts';
import { Field, Group, IconButton, Pill, Row, Screen, Sheet, SortableRows, T, useAsk, Present } from '../ui';
import { ExerciseDetail } from './ExerciseDetail';
import { ExercisePicker } from './ExerciseList';
import { RepsSteppers, RestStepper, Stepper } from './Steppers';

export function TemplateEditor({ template, close: closeSheet }: { template: m.Template; close: () => void }) {
  const [draft, setDraft] = useState(template);
  /** Rests changed here, by exercise. They count for the whole gym. */
  const [rests, setRests] = useState<Record<string, number>>(() => {
    const saved = getData().draft;
    return saved?.template.id === template.id ? saved.rests : {};
  });
  // Each change is saved, so the draft is still there after a restart. The first run is no change.
  const changed = useRef(false);
  useEffect(() => {
    if (changed.current) update(d => ({ ...d, draft: { template: draft, rests } }));
    changed.current = true;
  }, [draft, rests]);
  const close = () => { update(d => (d.draft ? { ...d, draft: undefined } : d)); closeSheet(); };
  const [adding, setAdding] = useState(false);
  /** Item that gets another exercise. */
  const [swapping, setSwapping] = useState<string>();
  const [open, setOpen] = useState<string>();
  /** Exercise whose page is open. */
  const [info, setInfo] = useState<m.Exercise>();
  /** Reps and rest changed on that page also count for this draft, otherwise Save would bring the old ones back. */
  const closeInfo = () => {
    const before = info!, now = m.findExercise(getData(), before.id), gym = draft.gymID ?? '';
    setInfo(undefined);
    if (!now) return;
    const reps = now.reps !== before.reps && now.reps, rest = now.rests?.[gym];
    const part = { ...(reps ? { repsMin: reps.min, repsMax: reps.max } : {}), ...(rest !== undefined && rest !== before.rests?.[gym] ? { rest } : {}) };
    if ('rest' in part) setRests(({ [before.id]: _, ...others }) => others);
    setDraft(x => ({ ...x, items: x.items.map(i => (i.exerciseID === before.id ? { ...i, ...part } : i)) }));
  };
  const change = (part: Partial<m.Template>) => setDraft(x => ({ ...x, ...part }));
  const name = draft.name.trim();
  const scroll = useDragScroll();
  const save = () => {
    update(d => m.saveTemplate(
      Object.entries(rests).reduce((x, [id, rest]) => m.setRest(x, id, draft.gymID ?? m.selectedGym(x).id, rest), d), { ...draft, name },
    ));
    close();
  };
  return (
    <Sheet title={name || 'New template'} onClose={close} locked sortable
      left={<Pill label="Cancel" onPress={close} />} right={<Pill label="Save" filled disabled={!name} onPress={save} />}>
      <Screen scroll={scroll.props}>
        <Field value={draft.name} onChangeText={text => change({ name: text })} placeholder="Name" />
        <GymChoice draft={draft} change={change} />
        <Group title="Exercises">
          {draft.items.length > 0 && <SortableRows items={draft.items} scroll={scroll}
            onMove={(from, by) => setDraft(x => ({ ...x, items: m.moved(x.items, from, by) }))} render={(item, hold, move) => (
            <ItemRow item={item} hold={hold} move={move} open={open === item.id}
              toggle={() => setOpen(open === item.id ? undefined : item.id)}
              change={part => {
                if (part.rest !== undefined) setRests({ ...rests, [item.exerciseID]: part.rest });
                change({ items: draft.items.map(x => (x.id === item.id ? { ...x, ...part } : x)) });
              }}
              info={() => setInfo(m.findExercise(getData(), item.exerciseID))} swap={() => setSwapping(item.id)}
              remove={() => change({ items: draft.items.filter(x => x.id !== item.id) })} />
          )} />}
          <Row title="Add exercise" accent onPress={() => setAdding(true)} />
        </Group>
      </Screen>
      <Present>
        {adding && (
          <ExercisePicker gymID={draft.gymID} close={() => setAdding(false)}
            pick={id => {
              const exercise = m.findExercise(getData(), id);
              if (exercise) setDraft(x => ({ ...x, items: [...x.items, m.newItem(exercise, x.gymID)] }));
            }} />
        )}
      </Present>
      <Present>{info && <ExerciseDetail id={info.id} start="about" close={closeInfo} />}</Present>
      <Present>
        {swapping && (
          <ExercisePicker gymID={draft.gymID} close={() => setSwapping(undefined)}
            pick={id => {
              const d = getData(), exercise = m.findExercise(d, id);
              if (exercise) setDraft(x => ({ ...x, items: x.items.map(i => (i.id === swapping ? m.swapItem(d, i, exercise, x.gymID) : i)) }));
            }} />
        )}
      </Present>
    </Sheet>
  );
}

function GymChoice({ draft, change }: { draft: m.Template; change: (part: Partial<m.Template>) => void }) {
  const d = useData();
  const ask = useAsk();
  return (
    <Group>
      <Row title="Gym" value={d.gyms.find(g => g.id === draft.gymID)?.name ?? ''} icon="picker" onPress={() => ask({
        title: 'Gym',
        actions: m.gymsOf(d).map(g => ({ label: g.name, run: () => change({ gymID: g.id }) })),
      })} />
    </Group>
  );
}

/** Working sets and warm-ups, of one exercise or of a whole template. */
export function setFacts(items: m.TemplateItem[]): string {
  const sum = (of: (item: m.TemplateItem) => number) => items.reduce((n, item) => n + of(item), 0);
  const warmups = sum(item => item.warmups ?? 0);
  return [warmups > 0 && f.count(warmups, 'warm-up'), f.count(sum(item => item.sets), 'set')].filter(Boolean).join(', ');
}

export function itemFacts(item: m.TemplateItem, exercise?: m.Exercise): string {
  return [
    setFacts([item]),
    !(exercise && m.isCardio(exercise)) && `${m.range(item.repsMin, item.repsMax)} reps`, item.rest > 0 && `${f.rest(item.rest)} rest`,
  ].filter(Boolean).join(', ');
}

function ItemRow({ item, open, toggle, change, hold, move, info, swap, remove }: {
  item: m.TemplateItem; open: boolean; toggle: () => void; change: (part: Partial<m.TemplateItem>) => void;
  hold: Hold; move: (by: number) => void; info: () => void; swap: () => void; remove: () => void;
}) {
  const exercise = m.findExercise(useData(), item.exerciseID);
  const cardio = !!exercise && m.isCardio(exercise);
  const ask = useAsk();
  const name = exercise?.name ?? 'Deleted exercise';
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        <View style={{ flex: 1 }}>
          <Row title={name} onPress={toggle} sub={itemFacts(item, exercise)} hold={hold} move={move} />
        </View>
        <IconButton name="more" label={`Options for ${name}`} onPress={() => ask({
          title: name, actions: [],
          icons: [...(exercise ? [{ label: 'Info', icon: 'info' as const, run: info }] : []), { label: 'Swap exercise', icon: 'swap', run: swap }, { label: 'Remove exercise', icon: 'trash', run: remove }],
        })} />
      </View>
      {open && (
        <View style={{ paddingBottom: space.s2 }}>
          <Stepper label="Warm-up sets" value={item.warmups ?? 0} min={0} max={10} set={warmups => change({ warmups })} />
          <Stepper label="Sets" value={item.sets} min={1} max={20} set={sets => change({ sets })} />
          {!cardio && <RepsSteppers reps={{ min: item.repsMin, max: item.repsMax }} set={r => change({ repsMin: r.min, repsMax: r.max })} />}
          <RestStepper value={item.rest} set={rest => change({ rest })} />
        </View>
      )}
    </View>
  );
}
