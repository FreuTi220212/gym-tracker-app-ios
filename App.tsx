import { StatusBar } from 'expo-status-bar';
import { useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { ExercisesScreen } from './src/screens/Exercises';
import { HistoryScreen } from './src/screens/History';
import { MoreScreen } from './src/screens/More';
import { WorkoutTab } from './src/screens/WorkoutTab';
import { onSaveError, startProblem } from './src/store';
import './src/sync';
import { color, radius, space } from './src/theme.ts';
import { DialogHost, Glass, Icon, s, T, useAsk, type IconName } from './src/ui';

const TABS: { name: string; icon: IconName; Screen: () => React.JSX.Element }[] = [
  { name: 'Workout', icon: 'workout', Screen: WorkoutTab },
  { name: 'History', icon: 'history', Screen: HistoryScreen },
  { name: 'Exercises', icon: 'exercises', Screen: ExercisesScreen },
  { name: 'More', icon: 'settings', Screen: MoreScreen },
];

function Main() {
  const [tab, setTab] = useState(0);
  const { top, bottom } = useSafeAreaInsets();
  const ask = useAsk();
  useEffect(() => {
    const tell = (message: string) => ask({ title: 'Note', message, actions: [], dismiss: 'OK' });
    onSaveError(tell);
    if (startProblem) tell(startProblem);
  }, []);
  const { Screen } = TABS[tab];
  return (
    <View style={{ flex: 1 }}>
      <View style={{ flex: 1, paddingTop: top }}><Screen /></View>
      <View style={[s.floating, { padding: space.s4, paddingBottom: Math.max(bottom - 8, space.s3) }]} pointerEvents="box-none">
        <Glass style={styles.tabs}>
        {TABS.map(({ name, icon }, i) => {
          const tint = i === tab ? color.accent : color.text;
          return (
            <Pressable key={name} style={[styles.tab, i === tab && { backgroundColor: color.fill }]} onPress={() => setTab(i)} accessibilityRole="tab"
              accessibilityState={{ selected: i === tab }}>
              <Icon name={icon} size={22} tint={tint} />
              <T style={{ fontSize: 10.5, fontWeight: '600', color: tint }}>{name}</T>
            </Pressable>
          );
        })}
        </Glass>
      </View>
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
  tab: { flex: 1, height: 54, alignItems: 'center', justifyContent: 'center', gap: 3, borderRadius: radius.pill },
});
