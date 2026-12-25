import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import * as f from '../format.ts';
import * as m from '../model.ts';
import { getData, restore, update, useData } from '../store';
import * as storage from '../storage';
import { connect, disconnect, syncNow, useSyncStatus } from '../sync';
import { StyleSheet, View } from 'react-native';
import { space } from '../theme.ts';
import { Group, IconButton, Row, s, Screen, Title, useAsk } from '../ui';

export function MoreScreen() {
  const d = useData();
  const ask = useAsk();
  const sync = useSyncStatus();
  const tell = (error: unknown) =>
    ask({ title: 'Note', message: error instanceof Error ? error.message : String(error), actions: [], dismiss: 'OK' });

  const nameDialog = (title: string, value: string, label: string, run: (name: string) => void) =>
    ask({ title, input: { value, placeholder: 'Name' }, actions: [{ label, run: text => { if (text.trim()) run(text.trim()); } }] });

  const main = m.mainGym(d).id;
  const options = (g: m.Gym) => ask({
    title: g.name,
    actions: [
      { label: 'Rename', icon: 'edit', run: () => nameDialog('Rename gym', g.name, 'Save', name => update(x => m.renameGym(x, g.id, name))) },
      ...(g.id !== main ? [{ label: 'Set as main gym', icon: 'check' as const, run: () => update(x => m.setMainGym(x, g.id)) }] : []),
      ...(d.gyms.length > 1 && d.active?.gymID !== g.id ? [{
        label: 'Delete', icon: 'trash' as const, run: () => ask({
          title: `Delete ${g.name}?`, message: `Its ${f.count(m.templatesAt(d, g.id).length, 'template')} will be deleted too. History stays`,
          actions: [{ label: 'Delete gym', run: () => update(x => m.deleteGym(x, g.id)) }],
        }),
      }] : []),
    ],
  });

  const exportBackup = () =>
    storage.share(`gym-backup-${new Date().toISOString().slice(0, 10)}.json`, JSON.stringify(getData())).catch(tell);

  const importBackup = async () => {
    try {
      const raw = await storage.pick();
      if (raw === undefined) return;
      const next = m.decode(raw);
      ask({
        title: 'Replace all data?', message: `The current data is kept as a file in the Files app${sync.on ? '. The backup also replaces the data on the server' : ''}`,
        actions: [{ label: 'Replace', run: () => { try { restore(next); } catch (error) { tell(error); } } }],
      });
    } catch (error) { tell(error); }
  };

  const turnOn = () => ask({
    title: 'Paste sync code?',
    message: 'If the server already has data, its gyms, templates and exercises replace the ones here. Workouts and own exercises from both are kept',
    actions: [{ label: 'Paste and connect', run: async () => {
      try { await connect(await Clipboard.getStringAsync()); } catch (error) { tell(error); }
    } }],
  });
  const turnOff = () => ask({
    title: 'Turn off sync?', message: 'The data stays here and on the server',
    actions: [{ label: 'Turn off', run: () => { disconnect().catch(tell); } }],
  });
  const time = sync.last?.toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });

  return (
    <Screen scroll={{ contentContainerStyle: [s.content, { gap: space.s4 }] }}>
      <Title text="More" />
      <Group roomy title="Gyms">
        {m.gymsOf(d).map(g => (
          <Row key={g.id} title={g.name} value={g.id === main ? 'Main' : undefined}
            right={<View style={styles.dots}><IconButton name="more" label={`Options for ${g.name}`} onPress={() => options(g)} /></View>} />
        ))}
        <Row title="Add gym" accent onPress={() => nameDialog('New gym', '', 'Add', name => update(x => m.addGym(x, name)))} />
      </Group>
      <Group roomy title="Sync" footer={sync.on ? sync.problem : 'Off. Everything stays on this iPhone'}>
        {sync.on
          ? [<Row key="now" title="Sync now" accent value={time ? `Last ${time}` : undefined} onPress={() => { syncNow(); }} />,
            <Row key="off" title="Turn off" accent onPress={turnOff} />]
          : <Row title="Turn on" accent onPress={turnOn} />}
      </Group>
      <Group roomy title="Data">
        <Row title="Export backup" accent onPress={exportBackup} />
        <Row title="Import backup" accent onPress={importBackup} />
      </Group>
      <Group roomy footer="Exercise data by free-exercise-db (public domain) and MoveKit (movekit.com), licensed under CC BY 4.0, adapted">
        <Row title="Version" value={Constants.expoConfig?.version ?? ''} />
      </Group>
    </Screen>
  );
}

/** The dots end in line with the values of the other rows, without making the row higher. */
const styles = StyleSheet.create({ dots: { marginRight: -13, marginVertical: -space.s2 } });
