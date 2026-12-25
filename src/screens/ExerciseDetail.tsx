import { useState } from 'react';
import { Switch, View } from 'react-native';
import { ChartTile } from '../Chart';
import * as f from '../format.ts';
import * as m from '../model.ts';
import * as stats from '../stats.ts';
import { libraryItem, update, useData } from '../store';
import { color, space } from '../theme.ts';
import { Chips, Group, Row, Screen, Segments, Sheet, T, Tile, useAsk, useKept } from '../ui';
import { RepsSteppers, RestStepper } from './Steppers';

const PAGES = [{ id: 'progress', name: 'Progress' }, { id: 'history', name: 'History' }, { id: 'about', name: 'About' }];

export function ExerciseDetail({ id, start, close }: { id: string; start?: 'progress' | 'about'; close: () => void }) {
  const d = useData();
  const exercise = useKept(m.findExercise(d, id));
  const all = m.resultsOf(d, id);
  const [page, setPage] = useState<string>(start ?? (all.length ? 'progress' : 'about'));
  /** Machines differ, so progress is per gym. */
  const gyms = [...new Map(all.map(w => [w.gymID, { id: w.gymID, name: m.gymNameOf(d, w) }])).values()];
  const here = d.active?.gymID ?? d.selectedGymID;
  const [gymID, setGym] = useState(gyms.some(g => g.id === here) ? here : gyms[0]?.id);
  if (!exercise) return null;
  const results = all.filter(w => w.gymID === gymID);
  return (
    <Sheet title={exercise.name} onClose={close}>
      <Screen>
        <Muscles exercise={exercise} />
        <Segments items={PAGES} selected={page} onSelect={setPage} />
        {page !== 'about' && gyms.length > 1 && <Segments items={gyms} selected={gymID!} onSelect={setGym} />}
        {page === 'about' ? <About exercise={exercise} close={close} />
          : all.length === 0 ? <T kind="small" style={{ textAlign: 'center' }}>Not trained yet</T>
          : page === 'progress' ? <Progress key={gymID} results={results} />
          : (
            <Group>
              {results.map(w => <Row key={w.id} title={f.sets(w.entries.flatMap(e => e.sets))} sub={`${f.day(w.start)}, ${w.name}`} />)}
            </Group>
          )}
      </Screen>
    </Sheet>
  );
}

/** Above the pages, so it is seen at once (user request). */
function Muscles({ exercise }: { exercise: m.Exercise }) {
  const secondary = libraryItem.get(exercise.id)?.secondary ?? [];
  return (
    <Tile style={{ flexDirection: 'row', gap: space.s3 }}>
      {[['Primary', exercise.muscle], ['Secondary', secondary.join(', ')]].map(([title, value]) => !!value && (
        <View key={title} style={{ flex: 1, gap: 2 }}>
          <T kind="caption">{title}</T>
          <T style={{ fontWeight: '600' }}>{value}</T>
        </View>
      ))}
    </Tile>
  );
}

function Progress({ results }: { results: m.Workout[] }) {
  const best = stats.records(results);
  if (best.size === 0) return <T kind="small" style={{ textAlign: 'center' }}>Only warm-ups so far</T>;
  return (
    <>
      <ChartTile kinds={[...best.keys()].map(id => ({ id, ...stats.METRICS[id] }))} points={metric => stats.progress(results, metric)} />
      <Group title="Records">
        {[...best].map(([metric, { value, set, date }]) => (
          <Row key={metric} title={stats.METRICS[metric].record} sub={`${f.set(set)}, ${f.date(date)}`}
            value={`${f.number(value)} ${stats.METRICS[metric].unit}`} />
        ))}
      </Group>
    </>
  );
}

function About({ exercise, close }: { exercise: m.Exercise; close: () => void }) {
  const d = useData();
  const ask = useAsk();
  const { id } = exercise;
  const item = libraryItem.get(id);
  const gyms = m.gymsOf(d);
  return (
    <>
      {!m.isCardio(exercise) && (
        <Group title="Preferred reps" footer="Also changes your templates">
          <View style={{ paddingVertical: space.s1 }}><RepsSteppers reps={m.repsOf(d, exercise)} set={reps => update(x => m.setReps(x, id, reps))} /></View>
        </Group>
      )}
      {!m.isCardio(exercise) && (
        <Group title="Lifting aids">
          <View style={{ paddingVertical: space.s3 }}><Chips items={m.AIDS} picked={exercise.aids ?? []} change={aids => update(x => m.setAids(x, id, aids))} /></View>
        </Group>
      )}
      <Group title="Rest timer">
        <View style={{ paddingVertical: space.s1 }}>
          {gyms.map(g => (
            <RestStepper key={g.id} label={gyms.length > 1 ? g.name : 'Rest'} value={m.restOf(d, exercise, g.id)} set={rest => update(x => m.setRest(x, id, g.id, rest))} />
          ))}
        </View>
      </Group>
      <Group>
        <Row title="Equipment" value={exercise.equipment} />
        {!!item?.aliases && <Row title="Other names" sub={item.aliases.join(', ')} />}
      </Group>
      {!!item?.steps.length && (
        <Group title="How to">
          {item.steps.map((step, i) => <T key={i} style={{ paddingVertical: 12, lineHeight: 22 }}>{i + 1}. {step}</T>)}
        </Group>
      )}
      <Group title="Possible at">
        {gyms.map(g => (
          <Row key={g.id} title={g.name} right={
            <Switch value={m.isAvailable(exercise, g.id)} trackColor={{ true: color.accentStrong, false: color.fill }}
              thumbColor={color.text} accessibilityLabel={g.name}
              onValueChange={on => update(x => m.setAvailable(x, id, g.id, on))} />
          } />
        ))}
      </Group>
      {!d.active && (
        <Group>
          <Row title="Delete exercise" accent onPress={() => ask({
            title: `Delete ${exercise.name}?`, message: 'It is also removed from your templates. History stays',
            actions: [{ label: 'Delete exercise', run: () => { close(); update(x => m.deleteExercise(x, id)); } }],
          })} />
        </Group>
      )}
    </>
  );
}
