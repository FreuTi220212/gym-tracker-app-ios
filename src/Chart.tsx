import { useState } from 'react';
import { Platform, View } from 'react-native';
import Svg, { Circle, Line, Path, Text as Label } from 'react-native-svg';
import * as f from './format.ts';
import { ticks, type Point } from './stats.ts';
import { color, space } from './theme.ts';
import { s, Segments, T, Tile } from './ui';

const PERIODS = [{ id: '90', name: '3 months' }, { id: '365', name: 'Year' }, { id: '0', name: 'All' }];
const FONT = Platform.OS === 'web' ? 'system-ui' : undefined;
const HEIGHT = 170, TOP = 10, BOTTOM = 24, RIGHT = 44, SIDE = 8;

/** Line over time for one series. Touch it to read a value. `kinds` are the values to choose from. */
export function ChartTile<K extends string>({ kinds, points }: {
  kinds: { id: K; name: string; unit: string }[]; points: (kind: K) => Point[];
}) {
  const [kindID, setKind] = useState<string>(kinds[0].id);
  const [period, setPeriod] = useState('90');
  const kind = kinds.find(k => k.id === kindID) ?? kinds[0];
  const from = period === '0' ? 0 : Date.now() - Number(period) * 86_400_000;
  const shown = points(kind.id).filter(p => Date.parse(p.date) >= from);
  return (
    <Tile>
      {kinds.length > 1 && <Segments items={kinds} selected={kind.id} onSelect={setKind} />}
      {shown.length ? <Plot key={kind.id + period} points={shown} unit={kind.unit} />
        : <T kind="small" style={{ paddingVertical: space.s4, textAlign: 'center' }}>No workouts in this period</T>}
      <Segments items={PERIODS} selected={period} onSelect={setPeriod} />
    </Tile>
  );
}

function Plot({ points, unit }: { points: Point[]; unit: string }) {
  const [width, setWidth] = useState(0);
  const [touched, setTouched] = useState<number>();
  const marks = ticks(points.map(p => p.value));
  const [low, high] = [marks[0], marks.at(-1)!];
  const times = points.map(p => Date.parse(p.date));
  const span = times.at(-1)! - times[0];
  const right = width - RIGHT;
  const x = (i: number) => (span ? SIDE + ((times[i] - times[0]) / span) * (right - 2 * SIDE) : right / 2);
  const y = (value: number) => TOP + (1 - (value - low) / (high - low)) * (HEIGHT - TOP - BOTTOM);
  const chosen = touched ?? points.length - 1;
  const touch = (at: number) =>
    setTouched(points.reduce((best, _, i) => (Math.abs(x(i) - at) < Math.abs(x(best) - at) ? i : best), 0));
  const last = points[chosen];
  return (
    <View accessible accessibilityLabel={`${f.number(last.value)} ${unit}, ${f.date(last.date)}. ${f.count(points.length, 'workout')}`}>
      <View style={[s.inline, { alignItems: 'baseline' }]}>
        <T style={{ fontSize: 28, fontWeight: '700', fontVariant: ['tabular-nums'] }}>{f.number(last.value)} {unit}</T>
        <T kind="small">{f.date(last.date)}</T>
      </View>
      <View style={{ height: HEIGHT }} onLayout={e => setWidth(e.nativeEvent.layout.width)} onStartShouldSetResponder={() => true}
        onResponderGrant={e => touch(e.nativeEvent.locationX)} onResponderMove={e => touch(e.nativeEvent.locationX)}>
        {width > 0 && (
          <Svg width={width} height={HEIGHT} pointerEvents="none">
            {marks.map(value => <Line key={value} x1={0} x2={right} y1={y(value)} y2={y(value)} stroke={color.hairline} strokeWidth={1} />)}
            {marks.map(value => <Label key={value} x={width} y={y(value) + 4} fill={color.sub} fontSize={12} fontFamily={FONT} textAnchor="end">{f.number(value)}</Label>)}
            {touched !== undefined && <Line x1={x(chosen)} x2={x(chosen)} y1={TOP} y2={HEIGHT - BOTTOM} stroke={color.ring} strokeWidth={1} />}
            <Path d={points.map((p, i) => `${i ? 'L' : 'M'}${x(i)} ${y(p.value)}`).join('')} stroke={color.accent} strokeWidth={2}
              strokeLinejoin="round" strokeLinecap="round" fill="none" />
            {points.map((p, i) => (i === chosen || points.length <= 20) && (
              <Circle key={p.date} cx={x(i)} cy={y(p.value)} r={i === chosen ? 6 : 4} fill={color.accent} stroke={color.surface} strokeWidth={2} />
            ))}
            {span > 0 && <Label x={0} y={HEIGHT - 4} fill={color.sub} fontSize={12} fontFamily={FONT}>{f.date(points[0].date)}</Label>}
            <Label x={span ? right : right / 2} y={HEIGHT - 4} fill={color.sub} fontSize={12} fontFamily={FONT} textAnchor={span ? 'end' : 'middle'}>
              {f.date(points.at(-1)!.date)}
            </Label>
          </Svg>
        )}
      </View>
    </View>
  );
}
