import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Platform, Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useRestChime } from './src/chime';
import { ExercisesScreen } from './src/screens/Exercises';
import { HistoryScreen } from './src/screens/History';
import { MoreScreen } from './src/screens/More';
import { MiniBar, WorkoutSheet } from './src/screens/WorkoutSheet';
import { WorkoutTab } from './src/screens/WorkoutTab';
import type { ViewRef } from './src/SortableList';
import { onSaveError, startProblem, useData } from './src/store';
import './src/sync';
import { color, radius, space } from './src/theme.ts';
import { DialogHost, Glass, Icon, s, useAsk, type IconName, Present } from './src/ui';

const TABS: { name: string; icon: IconName; Screen: (props: { openWorkout: (afterSheet?: boolean) => void }) => React.JSX.Element }[] = [
  { name: 'Workout', icon: 'workout', Screen: WorkoutTab },
  { name: 'History', icon: 'history', Screen: HistoryScreen },
  { name: 'Exercises', icon: 'exercises', Screen: ExercisesScreen },
  { name: 'More', icon: 'settings', Screen: MoreScreen },
];

function Main() {
  const [tab, setTab] = useState(0);
  const [open, setOpen] = useState(false);
  const bar = useRef<ViewRef>(null);
  const d = useData();
  const active = d.active !== undefined;
  useRestChime(active ? d.restEnd : undefined);
  // Starting from a template or history sheet: iOS can only open the next sheet once that one is closed.
  const openWorkout = useCallback((afterSheet = false) => { setTimeout(() => setOpen(true), afterSheet && Platform.OS === 'ios' ? 600 : 0); }, []);
  const { top, bottom } = useSafeAreaInsets();
  const ask = useAsk();
  useEffect(() => {
    const tell = (message: string) => ask({ title: 'Note', message, actions: [], dismiss: 'OK' });
    onSaveError(tell);
    if (startProblem) tell(startProblem);
  }, []);
  // Kept, so that minimising the workout does not first render the whole tab again.
  const page = useMemo(() => { const { Screen } = TABS[tab]; return <Screen openWorkout={openWorkout} />; }, [tab, openWorkout]);
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, paddingTop: top }}>{page}</View>
      <View style={[s.floating, { gap: space.s2, padding: space.s4, paddingBottom: Math.max(bottom - 8, space.s3) }]} pointerEvents="box-none">
        {active && <View ref={bar} collapsable={false}><MiniBar open={() => openWorkout()} /></View>}
        <Glass style={styles.tabs}>
        {TABS.map(({ name, icon }, i) => {
          const tint = i === tab ? color.accent : color.text;
          return (
            <Pressable key={name} style={[styles.tab, i === tab && { backgroundColor: color.fill }]} onPress={() => setTab(i)} accessibilityRole="tab" accessibilityLabel={name}
              accessibilityState={{ selected: i === tab }}>
              <Icon name={icon} size={26} tint={tint} />
            </Pressable>
          );
        })}
        </Glass>
      </View>
      <Present>{open && <WorkoutSheet close={() => setOpen(false)} bar={bar} />}</Present>
    </View>
  );
}

export default function App() {
  return (
    <SafeAreaProvider style={{ backgroundColor: color.ground }}>
      <StatusBar style="light" />
      <DialogHost><Main /></DialogHost>
    </SafeAreaProvider>
  );
}

const styles = StyleSheet.create({
  tabs: { flexDirection: 'row', borderRadius: radius.pill, padding: 4 },
  tab: { flex: 1, height: 50, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill },
});
