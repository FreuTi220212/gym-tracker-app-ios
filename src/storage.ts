import * as DocumentPicker from 'expo-document-picker';
import { File, Paths } from 'expo-file-system';
import * as Sharing from 'expo-sharing';

const file = (name: string) => new File(Paths.document, name);

export const read = (name: string): string | undefined => {
  const f = file(name);
  return f.exists ? f.textSync() : undefined;
};

/** Writes a new file first and then replaces the old one, so a crash never leaves half a file. */
export function write(name: string, raw: string) {
  const temp = file(`${name}.tmp`);
  temp.writeSync(raw);
  temp.moveSync(file(name), { overwrite: true });
}

export async function share(name: string, raw: string) {
  const f = new File(Paths.cache, name);
  f.writeSync(raw);
  await Sharing.shareAsync(f.uri, { mimeType: 'application/json', UTI: 'public.json' });
}

export async function pick(): Promise<string | undefined> {
  const result = await DocumentPicker.getDocumentAsync({ type: 'application/json', copyToCacheDirectory: true });
  return result.canceled ? undefined : new File(result.assets[0].uri).text();
}
