import { Switch } from 'react-native';
import * as f from '../format.ts';
import * as m from '../model.ts';
import { libraryItem, update, useData } from '../store';
import { color } from '../theme.ts';
import { Group, Row, Screen, Sheet, T, useAsk } from '../ui';

export function ExerciseDetail({ id, close }: { id: string; close: () => void }) {
  const d = useData();
  const exercise = m.findExercise(d, id);
  if (!exercise) return null;
  const item = libraryItem.get(id);
  const results = m.resultsOf(d, id);
  return (
    <Sheet title={exercise.name} onClose={close}>
      <Screen>
        <Group>
          <Row title="Muscle" value={exercise.muscle} />
          {!!item?.secondary.length && <Row title="Also" value={item.secondary.join(', ')} />}
          <Row title="Equipment" value={exercise.equipment} />
          {!!item?.aliases && <Row title="Other names" sub={item.aliases.join(', ')} />}
        </Group>
        <Group title="Possible at">
          {d.gyms.map(g => (
            <Row key={g.id} title={g.name} right={
              <Switch value={m.isAvailable(exercise, g.id)} trackColor={{ true: color.accentStrong, false: color.fill }}
                thumbColor={color.text} accessibilityLabel={g.name}
                onValueChange={on => update(x => m.setAvailable(x, id, g.id, on))} />
            } />
          ))}
        </Group>
        {results.length > 0 && (
          <Group title="History">
            {results.map(w => (
              <Row key={w.id} title={f.sets(w.entries.flatMap(e => e.sets))} sub={`${f.day(w.start)} · ${w.gymName}`} />
            ))}
          </Group>
        )}
        {!!item?.steps.length && (
          <Group title="How to">
            {item.steps.map((step, i) => <T key={i} style={{ paddingVertical: 12, lineHeight: 22 }}>{i + 1}. {step}</T>)}
          </Group>
        )}
        {!d.active && <DeleteRow exercise={exercise} close={close} />}
      </Screen>
    </Sheet>
  );
}

function DeleteRow({ exercise, close }: { exercise: m.Exercise; close: () => void }) {
  const ask = useAsk();
  return (
    <Group>
      <Row title="Delete exercise" accent onPress={() => ask({
        title: `Delete ${exercise.name}?`, message: 'It is also removed from your templates. History stays',
        actions: [{ label: 'Delete exercise', run: () => { close(); update(x => m.deleteExercise(x, exercise.id)); } }],
      })} />
    </Group>
  );
}
