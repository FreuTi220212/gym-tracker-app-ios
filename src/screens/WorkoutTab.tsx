import { useEffect, useRef, useState } from 'react';
import { Pressable, View } from 'react-native';
import { ChartTile } from '../Chart';
import * as f from '../format.ts';
import * as m from '../model.ts';
import { SortableList, useDragScroll, type ViewRef } from '../SortableList';
import * as stats from '../stats.ts';
import { update, useData } from '../store';
import { space } from '../theme.ts';
import { Group, IconButton, Pill, Row, s, Screen, Segments, Sheet, SortableRows, T, Tile, Title, useAsk, Present } from '../ui';
import { ExerciseDetail } from './ExerciseDetail';
import { setFacts, TemplateEditor } from './TemplateEditor';

export function WorkoutTab({ openWorkout }: { openWorkout: (afterSheet?: boolean) => void }) {
  const d = useData();
  const ask = useAsk();
  const [editing, setEditing] = useState(() => m.openDraft(d));
  const [open, setOpen] = useState<string>();
  const scroll = useDragScroll();
  const segments = useRef<ViewRef>(null);
  const [target, setTarget] = useState<string>();
  const [copied, setCopied] = useState<string>();
  const gym = m.selectedGym(d);
  const list = m.templatesAt(d, gym.id);
  const gyms = m.gymsOf(d).map((g, i) => ({
    ...g, icon: g.id === copied ? 'check' as const : i === 0 && d.gyms.length > 1 ? 'main' as const : undefined,
  }));
  const otherGyms = gyms.filter(g => g.id !== gym.id);
  const shown = d.templates.find(t => t.id === open);

  const start = (template?: m.Template) => {
    update(x => m.startWorkout(x, template));
    setOpen(undefined);
    openWorkout(open !== undefined);
  };
  useEffect(() => {
    if (!copied) return;
    const timer = setTimeout(() => setCopied(undefined), 1500);
    return () => clearTimeout(timer);
  }, [copied]);
  const move = (id: string, to: number) => update(x => m.sortTemplate(x, id, to));
  const copy = (id: string, gymID: string) => {
    update(x => m.copyTemplate(x, id, gymID));
    setCopied(gymID);
  };
  // The same as dragging, for VoiceOver.
  const spoken = (t: m.Template) => {
    const i = list.indexOf(t);
    return [
      ...(i > 0 ? [{ name: 'up', label: 'Move up', run: () => move(t.id, i - 1) }] : []),
      ...(i < list.length - 1 ? [{ name: 'down', label: 'Move down', run: () => move(t.id, i + 1) }] : []),
      ...otherGyms.map(g => ({ name: g.id, label: `Copy to ${g.name}`, run: () => copy(t.id, g.id) })),
    ];
  };
  const create = () =>
    setEditing({ id: m.newID(), name: '', split: '', gymID: gym.id, items: [] });
  const options = (t: m.Template) => ask({
    title: t.name,
    actions: [],
    icons: [
      { label: 'Edit', icon: 'edit', run: () => setEditing(t) },
      { label: 'Duplicate', icon: 'copy', run: () => update(x => m.duplicateTemplate(x, t.id)) },
      { label: 'Delete', icon: 'trash', run: () => ask({
        title: `Delete ${t.name}?`,
        actions: [{ label: 'Delete template', run: () => update(x => m.deleteTemplate(x, t.id)) }],
      }) },
    ],
  });

  return (
    <>
      <Screen scroll={scroll.props}>
        <Title text="Workout" right={<IconButton name="add" label="New template" glass onPress={create} />} />
        <Segments ref={segments} target={target ?? copied} items={gyms} selected={gym.id} onSelect={id => update(x => ({ ...x, selectedGymID: id }))} />
        {!d.active && <Pill label="Start empty workout" icon="add" onPress={() => start()} />}
        {list.length > 0 && (
          <View style={{ gap: space.s2 }}>
            <T kind="section" style={s.heading}>Templates</T>
            <SortableList key={gym.id} items={list} gap={space.s2} scroll={scroll} onMove={move}
              targetRef={segments} targets={gyms.map(g => (g.id === gym.id ? undefined : g.id))} onTarget={setTarget} onDrop={copy}
              render={(t, { hold, press }) => (
                <Tile>
                  <View style={{ flexDirection: 'row' }}>
                    <Pressable {...hold} style={{ flex: 1, gap: 3 }} onPress={press(() => setOpen(t.id))}
                      accessibilityRole="button" accessibilityLabel={`Open ${t.name}`}
                      accessibilityActions={spoken(t).map(({ name, label }) => ({ name, label }))}
                      onAccessibilityAction={e => spoken(t).find(a => a.name === e.nativeEvent.actionName)?.run()}>
                      <T kind="title">{t.name}</T>
                      <LastTime id={t.id} />
                      <T kind="small" numberOfLines={2}>
                        {t.items.map(i => m.findExercise(d, i.exerciseID)?.name).filter(Boolean).join(', ') || 'No exercises'}
                      </T>
                    </Pressable>
                    <IconButton name="more" label={`Options for ${t.name}`} onPress={press(() => options(t))} />
                  </View>
                  {!d.active && <Pill label={`Start ${m.shortName(t.name)}`} filled hold={hold} onPress={press(() => start(t))} />}
                </Tile>
              )} />
          </View>
        )}
        {list.length === 0 && (
          <Group title={`No templates at ${gym.name} yet`}>
            {otherGyms.filter(g => m.templatesAt(d, g.id).length).map(g => (
              <Row key={g.id} title={`Copy from ${g.name}`} accent onPress={() => update(x => m.copyTemplates(x, g.id, gym.id))} />
            ))}
            <Row title="New template" accent onPress={create} />
          </Group>
        )}
      </Screen>
      <Present>{shown && <TemplateSheet template={shown} close={() => setOpen(undefined)} start={() => start(shown)} />}</Present>
      <Present>{editing && <TemplateEditor template={editing} close={() => setEditing(undefined)} />}</Present>
    </>
  );
}

function LastTime({ id }: { id: string }) {
  const last = stats.workoutsOf(useData(), id)[0];
  return last ? <T kind="small" accent>Last {f.ago(last.start)}</T> : null;
}

/** Everything about a template before it is started. */
function TemplateSheet({ template, close, start }: { template: m.Template; close: () => void; start: () => void }) {
  const d = useData();
  const [editing, setEditing] = useState(false);
  const [info, setInfo] = useState<string>();
  const workouts = stats.workoutsOf(d, template.id);
  const scroll = useDragScroll();
  return (
    <Sheet title={template.name} onClose={close} right={<Pill label="Edit" onPress={() => setEditing(true)} />} sortable>
      <Screen scroll={scroll.props}>
        {!d.active && <Pill label="Start workout" filled onPress={start} />}
        {workouts.length > 0 && (
          <ChartTile kinds={[{ id: 'volume', name: 'Volume', unit: 'kg' }, { id: 'time', name: 'Duration', unit: 'min' }]}
            points={kind => stats.templateProgress(workouts, kind)} />
        )}
        <Group title="Exercises" note={template.items.length ? setFacts(template.items) : undefined} footer={workouts.length ? `Done ${f.count(workouts.length, 'time')}, last ${f.ago(workouts[0].start)}` : undefined}>
          {template.items.length === 0 ? <Row title="No exercises" /> : <SortableRows items={template.items} scroll={scroll}
            onMove={(from, by) => update(x => m.saveTemplate(x, { ...template, items: m.moved(template.items, from, by) }))} render={(item, hold, move) => {
            const exercise = m.findExercise(d, item.exerciseID);
            return (
              <Row title={exercise?.name ?? 'Deleted exercise'} sub={setFacts([item])} hold={hold} move={move}
                onPress={exercise && (() => setInfo(exercise.id))} icon="chevron" />
            );
          }} />}
        </Group>
      </Screen>
      <Present>{editing && <TemplateEditor template={template} close={() => setEditing(false)} />}</Present>
      <Present>{info && <ExerciseDetail id={info} close={() => setInfo(undefined)} />}</Present>
    </Sheet>
  );
}
