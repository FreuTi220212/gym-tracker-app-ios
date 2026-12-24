import * as Clipboard from 'expo-clipboard';
import Constants from 'expo-constants';
import * as m from '../model.ts';
import { getData, restore, update, useData } from '../store';
import * as storage from '../storage';
import { connect, disconnect, syncNow, useSyncStatus } from '../sync';
import { Group, IconButton, Row, Screen, Title, useAsk } from '../ui';

export function MoreScreen() {
  const d = useData();
  const ask = useAsk();
  const sync = useSyncStatus();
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
    <Screen>
      <Title text="More" />
      <Group title="Gyms">
        {d.gyms.map(g => (
          <Row key={g.id} title={g.name}
            right={<IconButton name="more" label={`Options for ${g.name}`} onPress={() => options(g)} />} />
        ))}
        <Row title="Add gym" accent onPress={() => nameDialog('New gym', '', 'Add', name => update(x => m.addGym(x, name)))} />
      </Group>
      <Group title="Sync" footer={sync.on ? sync.problem : 'Off. Everything stays on this iPhone'}>
        {sync.on
          ? [<Row key="now" title="Sync now" accent value={time ? `Last ${time}` : undefined} onPress={() => { syncNow(); }} />,
            <Row key="off" title="Turn off" accent onPress={turnOff} />]
          : <Row title="Turn on" accent onPress={turnOn} />}
      </Group>
      <Group title="Data">
        <Row title="Export backup" accent onPress={exportBackup} />
        <Row title="Import backup" accent onPress={importBackup} />
      </Group>
      <Group footer="Exercise data by free-exercise-db (public domain) and MoveKit (movekit.com), licensed under CC BY 4.0, adapted">
        <Row title="Version" value={Constants.expoConfig?.version ?? ''} />
      </Group>
    </Screen>
  );
}
