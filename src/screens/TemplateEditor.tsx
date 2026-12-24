import { useState } from 'react';
import { View } from 'react-native';
import * as f from '../format.ts';
import * as m from '../model.ts';
import { update, useData } from '../store';
import { space } from '../theme.ts';
import { Field, Group, IconButton, Pill, Row, s, Screen, Sheet, T, useAsk } from '../ui';
import { ExercisePicker } from './ExerciseList';

export function TemplateEditor({ template, close }: { template: m.Template; close: () => void }) {
  const [draft, setDraft] = useState(template);
  const [adding, setAdding] = useState(false);
  const [open, setOpen] = useState<string>();
  const change = (part: Partial<m.Template>) => setDraft(x => ({ ...x, ...part }));
  const name = draft.name.trim();
  const save = () => {
    update(d => m.saveTemplate(d, { ...draft, name, split: draft.split.trim() }));
    close();
  };
  return (
    <Sheet title={name || 'New template'} onClose={close} locked
      left={<Pill label="Cancel" onPress={close} />} right={<Pill label="Save" filled disabled={!name} onPress={save} />}>
      <Screen>
        <Field value={draft.name} onChangeText={text => change({ name: text })} placeholder="Name, like Push A" />
        <Field value={draft.split} onChangeText={split => change({ split })} placeholder="Split, like Upper Lower" />
        <Choices draft={draft} change={change} />
        <Group title="Exercises">
          {draft.items.map((item, i) => (
            <ItemRow key={item.id} item={item} open={open === item.id}
              toggle={() => setOpen(open === item.id ? undefined : item.id)}
              change={part => change({ items: draft.items.map(x => (x.id === item.id ? { ...x, ...part } : x)) })}
              move={by => change({ items: m.moved(draft.items, i, by) })}
              remove={() => change({ items: draft.items.filter(x => x.id !== item.id) })} />
          ))}
          <Row title="Add exercise" accent onPress={() => setAdding(true)} />
        </Group>
      </Screen>
      {adding && (
        <ExercisePicker gymID={draft.gymID} close={() => setAdding(false)}
          pick={id => setDraft(x => ({ ...x, items: [...x.items, m.newItem(id)] }))} />
      )}
    </Sheet>
  );
}

function Choices({ draft, change }: { draft: m.Template; change: (part: Partial<m.Template>) => void }) {
  const d = useData();
  const ask = useAsk();
  const splits = m.splitsIn(d.templates).filter(x => x && x !== draft.split);
  return (
    <Group>
      {splits.length > 0 && (
        <Row title="Use existing split" accent onPress={() => ask({
          title: 'Split', actions: splits.map(split => ({ label: split, run: () => change({ split }) })),
        })} />
      )}
      <Row title="Gym" value={d.gyms.find(g => g.id === draft.gymID)?.name ?? 'All gyms'} icon="picker" onPress={() => ask({
        title: 'Gym',
        actions: [
          { label: 'All gyms', run: () => change({ gymID: undefined }) },
          ...d.gyms.map(g => ({ label: g.name, run: () => change({ gymID: g.id }) })),
        ],
      })} />
    </Group>
  );
}

function ItemRow({ item, open, toggle, change, move, remove }: {
  item: m.TemplateItem; open: boolean; toggle: () => void; change: (part: Partial<m.TemplateItem>) => void;
  move: (by: number) => void; remove: () => void;
}) {
  const d = useData();
  return (
    <View>
      <Row title={m.findExercise(d, item.exerciseID)?.name ?? 'Deleted exercise'} onPress={toggle}
        icon="picker" sub={`${item.sets} sets · ${item.repsMin}-${item.repsMax} reps · ${f.rest(item.rest)} rest`} />
      {open && (
        <View style={{ paddingBottom: space.s2 }}>
          <Stepper label="Sets" value={item.sets} min={1} max={20} set={sets => change({ sets })} />
          <Stepper label="Reps from" value={item.repsMin} min={1} max={100}
            set={n => change({ repsMin: n, repsMax: Math.max(n, item.repsMax) })} />
          <Stepper label="Reps to" value={item.repsMax} min={1} max={100}
            set={n => change({ repsMax: n, repsMin: Math.min(n, item.repsMin) })} />
          <Stepper label="Rest" value={item.rest} min={0} max={600} step={15} show={f.rest} set={rest => change({ rest })} />
          <View style={[s.inline, { justifyContent: 'flex-end' }]}>
            <IconButton name="up" label="Move up" onPress={() => move(-1)} />
            <IconButton name="down" label="Move down" onPress={() => move(1)} />
            <IconButton name="trash" label="Remove" onPress={remove} />
          </View>
        </View>
      )}
    </View>
  );
}

function Stepper({ label, value, min, max, step = 1, show = String, set }: {
  label: string; value: number; min: number; max: number; step?: number; show?: (n: number) => string; set: (n: number) => void;
}) {
  const to = (n: number) => set(Math.min(max, Math.max(min, n)));
  return (
    <View style={s.inline}>
      <T style={{ flex: 1 }}>{label}</T>
      <IconButton name="less" label={`${label} less`} onPress={() => to(value - step)} />
      <T style={{ minWidth: 44, textAlign: 'center', fontWeight: '600', fontVariant: ['tabular-nums'] }}>{show(value)}</T>
      <IconButton name="add" label={`${label} more`} onPress={() => to(value + step)} />
    </View>
  );
}
