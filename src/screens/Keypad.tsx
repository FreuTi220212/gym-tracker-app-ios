import { Pressable, StyleSheet, View, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as k from '../keypad.ts';
import { color, radius, space } from '../theme.ts';
import { Icon, T, type IconName } from '../ui';

/** Own number pad: digits on the left, hide, minus, plus and next on the right. `last` turns next into "set done". */
export function Keypad({ field, last, press, step, next, hide }: {
  field: k.FieldName; last: boolean; press: (key: k.Key) => void; step: (direction: 1 | -1) => void; next: () => void; hide: () => void;
}) {
  const { bottom } = useSafeAreaInsets();
  return (
    <View style={[styles.pad, { paddingBottom: Math.max(bottom, space.s2) }]}>
      <View style={styles.digits}>
        {k.KEYS.map(key => {
          const off = key === '.' && !k.hasPoint(field);
          return (
            <Key key={key} label={key === '<' ? 'Delete' : key} disabled={off} onPress={() => press(key)} style={styles.digit}>
              {key === '<' ? <Icon name="delete" size={22} /> : <T style={styles.text}>{off ? '' : key}</T>}
            </Key>
          );
        })}
      </View>
      <View style={styles.side}>
        <Side icon="minimise" label="Hide keypad" onPress={hide} />
        <Side icon="less" label="Less" onPress={() => step(-1)} />
        <Side icon="add" label="More" onPress={() => step(1)} />
        <Side icon={last ? 'check' : 'chevron'} label={last ? 'Set done' : 'Next field'} onPress={next} filled />
      </View>
    </View>
  );
}

function Side({ icon, label, onPress, filled }: { icon: IconName; label: string; onPress: () => void; filled?: boolean }) {
  return (
    <Key label={label} onPress={onPress} style={[styles.action, filled && { backgroundColor: color.accentStrong }]}>
      <Icon name={icon} size={20} />
    </Key>
  );
}

function Key({ label, style, ...rest }: Omit<PressableProps, 'style'> & { label: string; style: StyleProp<ViewStyle> }) {
  return (
    <Pressable {...rest} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [styles.key, style, pressed && { opacity: 0.5 }]} />
  );
}

const styles = StyleSheet.create({
  pad: {
    flexDirection: 'row', gap: space.s1, padding: space.s2, backgroundColor: color.surface,
    borderTopLeftRadius: radius.lg, borderTopRightRadius: radius.lg,
  },
  digits: { flex: 3, flexDirection: 'row', flexWrap: 'wrap', gap: space.s1 },
  side: { flex: 1, gap: space.s1 },
  key: { height: 50, borderRadius: radius.md, alignItems: 'center', justifyContent: 'center' },
  digit: { flexBasis: '30%', flexGrow: 1, backgroundColor: color.thumb },
  action: { backgroundColor: color.raised },
  text: { fontSize: 24 },
});
