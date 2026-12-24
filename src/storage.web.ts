/** Browser version, only for checking the app on the laptop. */
export const read = (name: string) => localStorage.getItem(name) ?? undefined;
export const write = (name: string, raw: string) => localStorage.setItem(name, raw);

export async function share(name: string, raw: string) {
  const link = document.createElement('a');
  link.href = URL.createObjectURL(new Blob([raw], { type: 'application/json' }));
  link.download = name;
  link.click();
}

export const pick = () => new Promise<string | undefined>(done => {
  const input = document.createElement('input');
  input.type = 'file';
  input.accept = 'application/json';
  input.onchange = () => done(input.files?.[0]?.text());
  input.click();
});
