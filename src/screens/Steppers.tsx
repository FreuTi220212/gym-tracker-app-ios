import { View } from 'react-native';
import * as f from '../format.ts';
import type { Reps } from '../model.ts';
import { IconButton, s, T } from '../ui';

export const RepsSteppers = ({ reps: { min, max }, set }: { reps: Reps; set: (reps: Reps) => void }) => (
  <View>
    <Stepper label="Reps from" value={min} min={1} max={100} set={n => set({ min: n, max: Math.max(n, max) })} />
    <Stepper label="Reps to" value={max} min={1} max={100} set={n => set({ max: n, min: Math.min(n, min) })} />
  </View>
);

export const RestStepper = ({ label = 'Rest', value, set }: { label?: string; value: number; set: (rest: number) => void }) =>
  <Stepper label={label} value={value} min={0} max={600} step={15} show={n => (n ? f.rest(n) : 'Off')} set={set} />;

export function Stepper({ label, value, min, max, step = 1, show = String, set }: {
  label: string; value: number; min: number; max: number; step?: number; show?: (n: number) => string; set: (n: number) => void;
}) {
  const to = (n: number) => set(Math.min(max, Math.max(min, n)));
  return (
    <View style={s.inline}>
      <T style={{ flex: 1 }}>{label}</T>
      <IconButton name="less" label={`${label} less`} onPress={() => to(value - step)} />
      <T style={{ minWidth: 44, textAlign: 'center', fontWeight: '600', fontVariant: ['tabular-nums'] }}>{show(value)}</T>
      <IconButton name="add" label={`${label} more`} onPress={() => to(value + step)} />
    </View>
  );
}
