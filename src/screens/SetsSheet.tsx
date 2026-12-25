import * as f from '../format.ts';
import * as m from '../model.ts';
import { setFacts } from '../stats.ts';
import { useData } from '../store';
import { Group, Row, Screen, Sheet } from '../ui';

const of = (x: { done: number; all: number }) => `${x.done} / ${x.all}`;

/** All set numbers of the running workout: in total, per muscle group and per exercise. */
export function SetsSheet({ workout, close }: { workout: m.Workout; close: () => void }) {
  const facts = setFacts(useData(), workout);
  return (
    <Sheet title="Sets" onClose={close}>
      <Screen>
        <Group title="Total">
          <Row title="Working sets" value={of(facts.work)} />
          <Row title="Warm-ups" value={of(facts.warmups)} />
          <Row title="Reps" value={`${facts.reps}`} />
          <Row title="Volume" value={`${f.number(m.volume(workout))} kg`} />
        </Group>
        {facts.muscles.length > 0 && (
          <Group title="Muscles">
            {facts.muscles.map(x => <Row key={x.name} title={x.name} value={of(x)} />)}
          </Group>
        )}
        {facts.exercises.length > 0 && (
          <Group title="Exercises">
            {facts.exercises.map(x => (
              <Row key={x.id} title={x.name} value={of(x.work)} sub={x.warmups.all ? `${f.count(x.warmups.all, 'warm-up')}, ${x.warmups.done} done` : undefined} />
            ))}
          </Group>
        )}
      </Screen>
    </Sheet>
  );
}
