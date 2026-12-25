import { useMemo, useState } from 'react';
import { FlatList, Pressable, StyleSheet, View, type GestureResponderEvent } from 'react-native';
import Svg, { Rect } from 'react-native-svg';
import * as f from '../format.ts';
import * as m from '../model.ts';
import * as stats from '../stats.ts';
import { update, useData } from '../store';
import { color, radius, space } from '../theme.ts';
import { Group, Icon, IconButton, Row, s, Screen, Sheet, T, Tile, Title, useAsk, Present } from '../ui';

type Records = Map<string, stats.NewRecord[]>;

export function HistoryScreen({ openWorkout }: { openWorkout: (afterSheet?: boolean) => void }) {
  const d = useData();
  const workouts = useMemo(() => m.newestFirst(d.workouts), [d.workouts]);
  const records = useMemo(() => stats.newRecords(d.workouts), [d.workouts]);
  const [open, setOpen] = useState<string>();
  const workout = workouts.find(w => w.id === open);
  /** Day whose dot was touched. A day with one workout opens it directly. */
  const [day, setDay] = useState<string>();
  const ofDay = day ? workouts.filter(w => stats.dayKey(new Date(w.start)) === day) : [];
  const openDay = (key: string) => {
    const list = workouts.filter(w => stats.dayKey(new Date(w.start)) === key);
    if (list.length === 1) setOpen(list[0].id); else if (list.length) setDay(key);
  };
  const close = () => { setOpen(undefined); setDay(undefined); };
  return (
    <>
      <FlatList data={workouts} keyExtractor={w => w.id} contentContainerStyle={s.content} initialNumToRender={6}
        ListHeaderComponent={
          <View style={{ gap: space.s3 }}>
            <Title text="History" />
            <Month workouts={workouts} records={records} open={openDay} />
            <Year workouts={workouts} open={openDay} />
            <Muscles />
          </View>
        }
        renderItem={({ item, index }) => (
          <View style={{ gap: space.s2 }}>
            {(index === 0 || f.month(workouts[index - 1].start) !== f.month(item.start)) && (
              <T kind="section" style={s.heading}>{f.month(item.start)}</T>
            )}
            <Card workout={item} records={records} onPress={() => setOpen(item.id)} />
          </View>
        )} />
      <Present>
        {(workout || ofDay.length > 0) && (
          <Sheet title={workout ? workout.name : f.date(ofDay[0].start)} onClose={close}
            left={workout && ofDay.length > 1 ? <IconButton name="previous" label="Back" glass onPress={() => setOpen(undefined)} /> : undefined}>
            {workout ? <Detail workout={workout} records={records} close={close} openWorkout={openWorkout} />
              : <Screen>{ofDay.map(w => <Card key={w.id} workout={w} records={records} onPress={() => setOpen(w.id)} />)}</Screen>}
          </Sheet>
        )}
      </Present>
    </>
  );
}

const WEEK = ['M', 'T', 'W', 'T', 'F', 'S', 'S'];

/** This month with a dot below each day with a workout, and a small recap. Touch such a day to open its workouts. */
function Month({ workouts, records, open }: { workouts: m.Workout[]; records: Records; open: (day: string) => void }) {
  const now = new Date();
  const [back, setBack] = useState(0);
  const month = new Date(now.getFullYear(), now.getMonth() - back, 1);
  const byDay = useMemo(() => {
    const map = new Map<string, string[]>();
    for (const w of workouts) { const key = stats.dayKey(new Date(w.start)); map.set(key, [w.name, ...(map.get(key) ?? [])]); }
    return map;
  }, [workouts]);
  const first = new Date(workouts.at(-1)?.start ?? now);
  const today = stats.dayKey(now);
  const d = useData();
  const recap = useMemo(() => stats.monthRecap(d, month, records), [d.workouts, d.exercises, records, stats.dayKey(month)]);
  return (
    <Tile>
      <View style={s.inline}>
        <T kind="title" style={{ flex: 1 }}>{f.month(month.toISOString())}</T>
        {month > first && <IconButton name="previous" label="Month before" onPress={() => setBack(back + 1)} />}
        {back > 0 && <IconButton name="forward" label="Next month" onPress={() => setBack(back - 1)} />}
      </View>
      <View>
        <View style={{ flexDirection: 'row' }}>
          {WEEK.map((name, i) => <T key={i} kind="caption" style={{ flex: 1, textAlign: 'center' }}>{name}</T>)}
        </View>
        {stats.monthGrid(month).map((row, y) => (
          <View key={y} style={{ flexDirection: 'row' }}>
            {row.map((day, x) => {
              if (!day) return <View key={x} style={styles.day} />;
              const key = stats.dayKey(day);
              const names = byDay.get(key);
              return (
                <Pressable key={x} style={styles.day} disabled={!names} onPress={() => open(key)}
                  accessibilityRole={names ? 'button' : undefined}
                  accessibilityLabel={`${f.date(day.toISOString())}${names ? `, ${names.join(', ')}` : ''}`}>
                  <T accent={key === today} style={[{ fontVariant: ['tabular-nums'] }, key === today && { fontWeight: '700' }]}>{day.getDate()}</T>
                  <View style={[styles.dot, names && { backgroundColor: color.accent }]} />
                </Pressable>
              );
            })}
          </View>
        ))}
      </View>
      {recap && (
        <View style={[s.line, { paddingTop: space.s3, gap: space.s3 }]}>
          <View style={{ flexDirection: 'row' }}>
            <Fact title="Workouts" value={`${recap.workouts}`} />
            <Fact title="Time" value={f.hours(recap.minutes)} />
            <Fact title="Volume" value={`${f.number(recap.volume)} kg`} />
          </View>
          <View style={{ flexDirection: 'row' }}>
            <Fact title="Sets" value={`${recap.sets}`} />
            <Fact title="Records" value={`${recap.records}`} trophy={recap.records > 0} />
            <Fact title="Most trained" value={recap.muscle ?? '-'} />
          </View>
        </View>
      )}
    </Tile>
  );
}

/** One dot per day of the year. The dots are small, so a touch opens the nearest trained day. */
function Year({ workouts, open }: { workouts: m.Workout[]; open: (day: string) => void }) {
  const now = new Date().getFullYear();
  const [year, setYear] = useState(now);
  const [width, setWidth] = useState(0);
  const days = useMemo(() => stats.trainedDays(workouts), [workouts]);
  const first = new Date(workouts.at(-1)?.start ?? Date.now()).getFullYear();
  const columns = stats.yearGrid(year);
  const cell = width / columns.length;
  const count = [...days].filter(day => day.startsWith(`${year}-`)).length;
  const touch = (e: GestureResponderEvent) => {
    // The browser has offsetX instead of locationX.
    const at = e.nativeEvent as unknown as Partial<Record<'locationX' | 'locationY' | 'offsetX' | 'offsetY', number>>;
    const day = stats.nearestDay(columns, days, (at.locationX ?? at.offsetX ?? NaN) / cell, (at.locationY ?? at.offsetY ?? NaN) / cell);
    if (day) open(day);
  };
  return (
    <Tile>
      <View style={s.inline}>
        <T kind="title" style={{ flex: 1 }}>{year}, {f.count(count, 'training day')}</T>
        {year > first && <IconButton name="previous" label="Year before" onPress={() => setYear(year - 1)} />}
        {year < now && <IconButton name="forward" label="Next year" onPress={() => setYear(year + 1)} />}
      </View>
      <Pressable onPress={touch} onLayout={e => setWidth(e.nativeEvent.layout.width)} style={{ height: cell * 7 }}
        accessibilityLabel={`${f.count(count, 'training day')} in ${year}`}>
        {width > 0 && (
          <View pointerEvents="none"><Svg width={width} height={cell * 7}>
            {columns.flatMap((column, x) => column.map((day, y) => day && (
              <Rect key={day} x={x * cell + 0.75} y={y * cell + 0.75} width={cell - 1.5} height={cell - 1.5} rx={cell / 2}
                fill={days.has(day) ? color.accent : color.fill} />
            )))}
          </Svg></View>
        )}
      </Pressable>
    </Tile>
  );
}

/** The muscles trained in the last days. Touch it to see all of them, also those without a set (user request). */
function Muscles() {
  const d = useData();
  const [open, setOpen] = useState(false);
  const list = useMemo(() => stats.muscleSets(d, 30), [d.workouts, d.exercises]);
  const trained = list.filter(([, sets]) => sets > 0);
  return (
    <>
      <Pressable onPress={() => setOpen(true)} accessibilityRole="button" accessibilityLabel="Sets in the last 30 days, all muscles"
        style={({ pressed }) => pressed && { opacity: 0.6 }}>
        <Tile>
          <View style={s.inline}>
            <T kind="title" style={{ flex: 1 }}>Sets in the last 30 days</T>
            <Icon name="chevron" size={13} tint={color.faint} />
          </View>
          {trained.length ? <Bars list={trained} /> : <T kind="small">No sets yet</T>}
        </Tile>
      </Pressable>
      <Present>
        {open && <Sheet title="Last 30 days" onClose={() => setOpen(false)}><Screen><Tile><Bars list={list} /></Tile></Screen></Sheet>}
      </Present>
    </>
  );
}

function Bars({ list }: { list: [string, number][] }) {
  const most = Math.max(1, list[0]?.[1] ?? 0);
  return list.map(([name, sets]) => (
    <View key={name} style={s.inline}>
      <T kind="small" numberOfLines={1} style={{ width: 92 }}>{name}</T>
      <View style={styles.track}><View style={[styles.bar, { width: `${(sets / most) * 100}%` }]} /></View>
      <T kind="small" style={{ width: 34, textAlign: 'right', fontVariant: ['tabular-nums'] }}>{sets}</T>
    </View>
  ));
}

function Facts({ workout, records }: { workout: m.Workout; records: number }) {
  return (
    <View style={{ flexDirection: 'row' }}>
      <Fact title="Duration" value={f.duration(workout)} />
      <Fact title="Volume" value={`${f.number(Math.round(m.volume(workout)))} kg`} />
      <Fact title="Records" value={`${records}`} trophy={records > 0} />
    </View>
  );
}

const Fact = ({ title, value, trophy }: { title: string; value: string; trophy?: boolean }) => (
  <View style={{ flex: 1, gap: 2 }}>
    <T kind="caption">{title}</T>
    <View style={[s.inline, { gap: space.s1 }]}>
      {trophy && <Icon name="record" size={14} tint={color.gold} />}
      <T style={{ fontWeight: '600', fontVariant: ['tabular-nums'] }}>{value}</T>
    </View>
  </View>
);

const PREVIEW = 4;

function Card({ workout, records, onPress }: { workout: m.Workout; records: Records; onPress: () => void }) {
  const d = useData();
  const more = workout.entries.length - PREVIEW;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" style={({ pressed }) => pressed && { opacity: 0.6 }}>
      <Tile>
        <View style={{ gap: 3 }}>
          <T kind="title">{workout.name}</T>
          <T kind="small">{f.day(workout.start)}, {f.times(workout)}, {m.gymNameOf(d, workout)}</T>
        </View>
        <Facts workout={workout} records={records.get(workout.id)?.length ?? 0} />
        <View style={[s.line, { paddingTop: space.s2, gap: space.s1 }]}>
          {workout.entries.slice(0, PREVIEW).map(e => {
            const best = stats.bestSet(e.sets);
            return (
              <View key={e.id} style={s.inline}>
                <T kind="small" numberOfLines={1} style={{ flex: 1 }}>{e.sets.filter(x => !x.warmup).length} × {e.name}</T>
                {best && <T kind="small" style={{ color: color.text }}>{f.set(best)}</T>}
              </View>
            );
          })}
          {more > 0 && <T kind="small" accent>{more} more</T>}
        </View>
      </Tile>
    </Pressable>
  );
}

function Result({ workout, records }: { workout: m.Workout; records: stats.NewRecord[] }) {
  return (
    <>
      <Tile><Facts workout={workout} records={records.length} /></Tile>
      {records.length > 0 && (
        <Group title="New records">
          {records.map(r => {
            const { record, unit } = stats.METRICS[r.metric];
            return <Row key={`${r.exerciseID}${r.metric}`} title={r.name} sub={r.weight ? `${record} at ${f.number(r.weight)} kg` : record} value={`${f.number(r.value)} ${unit}`} />;
          })}
        </Group>
      )}
      <Group title="Exercises">
        {workout.entries.map(e => <Row key={e.id} title={e.name} sub={[f.sets(e.sets), e.aids?.length && `With ${e.aids.join(', ').toLowerCase()}`].filter(Boolean).join('\n')} />)}
      </Group>
    </>
  );
}

/** Shown right after finishing. */
export function WorkoutSummary({ id }: { id: string }) {
  const d = useData();
  const { workouts } = d;
  const workout = workouts.find(w => w.id === id);
  if (!workout) return null;
  return (
    <Screen>
      <View style={{ alignItems: 'center', gap: 3 }}>
        <Icon name="record" size={44} tint={color.gold} />
        <T kind="large">{workout.name}</T>
        <T kind="small">Workout {workouts.length}, {m.gymNameOf(d, workout)}</T>
      </View>
      <Result workout={workout} records={stats.newRecords(workouts).get(id) ?? []} />
    </Screen>
  );
}

/** The muscle groups that were really trained. Older workouts have none stored, there they come from the sets. */
function Trained({ workout }: { workout: m.Workout }) {
  const d = useData();
  const groups = workout.muscles ?? m.usedGroups(d, workout.entries, true).map(([group]) => group);
  return groups.length > 0 && (
    <View style={styles.chips}>
      {groups.map(group => <View key={group} style={styles.chip}><T kind="small" style={{ color: color.text }}>{group}</T></View>)}
    </View>
  );
}

function Detail({ workout, records, close, openWorkout }: {
  workout: m.Workout; records: Records; close: () => void; openWorkout: (afterSheet?: boolean) => void;
}) {
  const ask = useAsk();
  const d = useData();
  const { active, exercises } = d;
  const known = workout.entries.some(e => exercises.some(x => x.id === e.exerciseID));
  const template = m.templateFrom(workout);
  const again = () => {
    update(d => m.startWorkout(d, { ...template, id: workout.templateID ?? template.id }));
    close();
    openWorkout(true);
  };
  return (
    <Screen>
      <T kind="small" style={{ textAlign: 'center' }}>{f.day(workout.start)}, {f.times(workout)}, {m.gymNameOf(d, workout)}</T>
      <Trained workout={workout} />
      <Result workout={workout} records={records.get(workout.id) ?? []} />
      <Group>
        {!active && known && <Row title="Start again" accent onPress={again} />}
        {known && <Row title="Save as template" accent onPress={() => ask({
          title: 'Save as template', input: { value: workout.name, placeholder: 'Name' },
          actions: [{ label: 'Save', run: text => update(d => m.saveTemplate(d, { ...template, name: text.trim() || workout.name })) }],
        })} />}
        <Row title="Delete workout" accent onPress={() => ask({
          title: 'Delete this workout?',
          actions: [{ label: 'Delete workout', run: () => { close(); update(d => m.deleteWorkout(d, workout.id)); } }],
        })} />
      </Group>
    </Screen>
  );
}

const styles = StyleSheet.create({
  day: { flex: 1, height: 44, alignItems: 'center', justifyContent: 'center', gap: 3 },
  dot: { width: 8, height: 8, borderRadius: 4 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s1 },
  chip: { paddingHorizontal: 12, paddingVertical: 6, borderRadius: radius.pill, backgroundColor: color.raised },
  track: { flex: 1, height: 10, borderRadius: 4, backgroundColor: color.fill, overflow: 'hidden' },
  bar: { height: 10, borderRadius: 4, backgroundColor: color.accent },
});
