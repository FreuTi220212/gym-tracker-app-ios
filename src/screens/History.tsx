import { useState } from 'react';
import * as f from '../format.ts';
import * as m from '../model.ts';
import { update, useData } from '../store';
import { Group, Row, Screen, Sheet, T, Title, useAsk } from '../ui';

export function HistoryScreen() {
  const workouts = m.newestFirst(useData().workouts);
  const [open, setOpen] = useState<string>();
  const workout = workouts.find(w => w.id === open);
  return (
    <>
      <Screen>
        <Title text="History" />
        {workouts.length === 0 ? <T kind="small">No workouts yet</T> : (
          <Group>
            {workouts.map(w => (
              <Row key={w.id} title={w.name} sub={`${f.day(w.start)} · ${w.gymName} · ${f.duration(w)}`} onPress={() => setOpen(w.id)} icon="chevron" />
            ))}
          </Group>
        )}
      </Screen>
      {workout && (
        <Sheet title={workout.name} onClose={() => setOpen(undefined)}>
          <Detail workout={workout} close={() => setOpen(undefined)} />
        </Sheet>
      )}
    </>
  );
}

function Detail({ workout, close }: { workout: m.Workout; close: () => void }) {
  const ask = useAsk();
  return (
    <Screen>
      <Group>
        <Row title="Date" value={f.day(workout.start)} />
        <Row title="Gym" value={workout.gymName} />
        <Row title="Duration" value={f.duration(workout)} />
        <Row title="Sets" value={`${m.doneSets(workout)}`} />
        <Row title="Volume" value={`${f.number(m.volume(workout))} kg`} />
      </Group>
      <Group title="Exercises">
        {workout.entries.map(e => <Row key={e.id} title={e.name} sub={f.sets(e.sets)} />)}
      </Group>
      <Group>
        <Row title="Delete workout" accent onPress={() => ask({
          title: 'Delete this workout?',
          actions: [{ label: 'Delete workout', run: () => { close(); update(d => m.deleteWorkout(d, workout.id)); } }],
        })} />
      </Group>
    </Screen>
  );
}
