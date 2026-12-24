import { useState } from 'react';
import { Pressable, View } from 'react-native';
import * as f from '../format.ts';
import * as m from '../model.ts';
import { update, useData } from '../store';
import { color, space } from '../theme.ts';
import { Icon, IconButton, Pill, s, Screen, Segments, T, Tile, Title, useAsk } from '../ui';
import { TemplateEditor } from './TemplateEditor';
import { WorkoutSheet } from './WorkoutSheet';

export function WorkoutTab() {
  const d = useData();
  const ask = useAsk();
  const [open, setOpen] = useState(false);
  const [editing, setEditing] = useState<m.Template>();
  const list = m.templatesAt(d, m.selectedGym(d).id);

  const start = (template?: m.Template) => {
    update(x => m.startWorkout(x, template));
    setOpen(true);
  };
  const create = () =>
    setEditing({ id: m.newID(), name: '', split: list.at(-1)?.split ?? '', gymID: d.selectedGymID, items: [] });
  const options = (t: m.Template) => ask({
    title: t.name,
    actions: [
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
      <Screen>
        <Title text="Workout" right={<IconButton name="add" label="New template" glass onPress={create} />} />
        <Segments items={d.gyms} selected={d.selectedGymID} onSelect={id => update(x => ({ ...x, selectedGymID: id }))} />
        {d.active && (
          <Pressable onPress={() => setOpen(true)} accessibilityRole="button">
            <Tile style={[s.inline, { backgroundColor: color.accentStrong }]}>
              <Icon name="workout" size={26} />
              <View style={{ flex: 1, gap: 3 }}>
                <T kind="title">{d.active.name}</T>
                <T kind="small" style={{ color: color.text }}>{d.active.gymName} · {f.count(m.doneSets(d.active), 'set')} done</T>
              </View>
              <T style={{ fontWeight: '600' }}>Continue</T>
            </Tile>
          </Pressable>
        )}
        {m.splitsIn(list).map(split => (
          <View key={split} style={{ gap: space.s2 }}>
            <T kind="section" style={s.heading}>{split || 'Other'}</T>
            {list.filter(t => t.split === split).map(t => (
              <Tile key={t.id} style={s.inline}>
                <View style={{ flex: 1, gap: 3 }}>
                  <T kind="title">{t.name}</T>
                  <T kind="small" numberOfLines={2}>
                    {t.items.map(i => m.findExercise(d, i.exerciseID)?.name).filter(Boolean).join(', ') || 'No exercises'}
                  </T>
                </View>
                <IconButton name="more" label={`Options for ${t.name}`} onPress={() => options(t)} />
                {!d.active && <IconButton name="play" label={`Start ${t.name}`} filled onPress={() => start(t)} />}
              </Tile>
            ))}
          </View>
        ))}
        {list.length === 0 && <T kind="small">No templates for this gym yet</T>}
        {!d.active && <Pill label="Start empty workout" onPress={() => start()} />}
      </Screen>
      {open && d.active && <WorkoutSheet close={() => setOpen(false)} />}
      {editing && <TemplateEditor template={editing} close={() => setEditing(undefined)} />}
    </>
  );
}
