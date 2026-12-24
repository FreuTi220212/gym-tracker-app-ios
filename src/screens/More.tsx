import Constants from 'expo-constants';
import * as m from '../model.ts';
import { getData, restore, update, useData } from '../store';
import * as storage from '../storage';
import { Group, IconButton, Row, Screen, Title, useAsk } from '../ui';

export function MoreScreen() {
  const d = useData();
  const ask = useAsk();
  const tell = (error: unknown) =>
    ask({ title: 'Note', message: error instanceof Error ? error.message : String(error), actions: [], dismiss: 'OK' });

  const nameDialog = (title: string, value: string, label: string, run: (name: string) => void) =>
    ask({ title, input: { value, placeholder: 'Name' }, actions: [{ label, run: text => { if (text.trim()) run(text.trim()); } }] });

  const options = (g: m.Gym) => ask({
    title: g.name,
    actions: [
      { label: 'Rename', icon: 'edit', run: () => nameDialog('Rename gym', g.name, 'Save', name => update(x => m.renameGym(x, g.id, name))) },
      ...(d.gyms.length > 1 && d.active?.gymID !== g.id ? [{
        label: 'Delete', icon: 'trash' as const, run: () => ask({
          title: `Delete ${g.name}?`, message: 'Its templates move to all gyms. History stays',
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
        title: 'Replace all data?', message: 'The current data is kept as a file in the Files app',
        actions: [{ label: 'Replace', run: () => { try { restore(next); } catch (error) { tell(error); } } }],
      });
    } catch (error) { tell(error); }
  };

  return (
    <Screen>
      <Title text="More" />
      <Group title="Gyms">
        {d.gyms.map(g => (
          <Row key={g.id} title={g.name}
            right={<IconButton name="more" label={`Options for ${g.name}`} onPress={() => options(g)} />} />
        ))}
        <Row title="Add gym" accent onPress={() => nameDialog('New gym', '', 'Add', name => update(x => m.addGym(x, name)))} />
      </Group>
      <Group title="Data" footer="Everything stays on this iPhone">
        <Row title="Export backup" accent onPress={exportBackup} />
        <Row title="Import backup" accent onPress={importBackup} />
      </Group>
      <Group footer="Exercise library: free-exercise-db, public domain">
        <Row title="Version" value={Constants.expoConfig?.version ?? ''} />
      </Group>
    </Screen>
  );
}
