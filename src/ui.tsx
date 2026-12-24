import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { createContext, useContext, useEffect, useState, type ComponentProps, type ReactNode } from 'react';
import {
  Keyboard, KeyboardAvoidingView, Modal, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput, View,
  type StyleProp, type TextInputProps, type TextProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { color, radius, space } from './theme.ts';

/** Apple's own symbols on the iPhone. The second name is the stand-in for the browser. */
const ICONS = {
  add: ['plus', 'add'],
  back: ['xmark', 'close'],
  check: ['checkmark', 'checkmark'],
  chevron: ['chevron.right', 'chevron-forward'],
  copy: ['plus.square.on.square', 'copy-outline'],
  down: ['arrow.down', 'arrow-down'],
  edit: ['pencil', 'pencil'],
  exercises: ['figure.strengthtraining.traditional', 'body'],
  history: ['calendar', 'calendar'],
  info: ['info.circle', 'information-circle-outline'],
  less: ['minus', 'remove'],
  minimise: ['chevron.down', 'chevron-down'],
  more: ['ellipsis', 'ellipsis-horizontal'],
  note: ['note.text', 'document-text-outline'],
  picker: ['chevron.up.chevron.down', 'chevron-expand'],
  play: ['play.fill', 'play'],
  search: ['magnifyingglass', 'search'],
  settings: ['gearshape.fill', 'settings'],
  swap: ['arrow.left.arrow.right', 'swap-horizontal'],
  trash: ['trash', 'trash-outline'],
  up: ['arrow.up', 'arrow-up'],
  workout: ['dumbbell.fill', 'barbell'],
} satisfies Record<string, [SFSymbol, ComponentProps<typeof Ionicons>['name']]>;
export type IconName = keyof typeof ICONS;

export function Icon({ name, size = 20, tint = color.text }: { name: IconName; size?: number; tint?: string }) {
  const [symbol, fallback] = ICONS[name];
  if (Platform.OS !== 'ios') return <Ionicons name={fallback} size={size} color={tint} />;
  return <SymbolView name={symbol} size={size} tintColor={tint} weight="semibold" resizeMode="scaleAspectFit" />;
}

const liquid = Platform.OS === 'ios' && isLiquidGlassAvailable();

/** Liquid Glass from iOS 26 on, blur before that. */
export function Glass({ children, style, tint }: { children?: ReactNode; style?: StyleProp<ViewStyle>; tint?: string }) {
  if (liquid) return <GlassView style={style} tintColor={tint} colorScheme="dark">{children}</GlassView>;
  return (
    <BlurView intensity={50} tint="dark" style={[{ overflow: 'hidden', backgroundColor: tint ?? color.glass }, s.edge, style]}>
      {children}
    </BlurView>
  );
}

const type = StyleSheet.create({
  large: { fontSize: 34, fontWeight: '700', letterSpacing: 0.37 },
  title: { fontSize: 17, fontWeight: '600' },
  body: { fontSize: 17 },
  small: { fontSize: 15, color: color.sub, lineHeight: 20 },
  section: { fontSize: 20, fontWeight: '700' },
  caption: { fontSize: 13, fontWeight: '600', color: color.sub },
});

export function T({ kind = 'body', accent, style, ...rest }: TextProps & { kind?: keyof typeof type; accent?: boolean }) {
  return <Text {...rest} style={[{ color: color.text }, type[kind], accent && { color: color.accent }, style]} />;
}

export function Pill({ label, onPress, filled, disabled, icon, testID }: {
  label: string; onPress: () => void; filled?: boolean; disabled?: boolean; icon?: IconName; testID?: string;
}) {
  return (
    <Pressable
      onPress={onPress} disabled={disabled} testID={testID} accessibilityRole="button" hitSlop={4}
      accessibilityState={{ disabled, selected: filled }}
      style={({ pressed }) => [s.pill, filled && { backgroundColor: color.accentStrong }, { opacity: disabled ? 0.4 : pressed ? 0.6 : 1 }]}>
      <T style={s.pillText} numberOfLines={1}>{label}</T>
      {icon && <Icon name={icon} size={12} />}
    </Pressable>
  );
}

export function IconButton({ name, label, onPress, glass, filled }: {
  name: IconName; label: string; onPress: () => void; glass?: boolean; filled?: boolean;
}) {
  const icon = <Icon name={name} size={glass ? 19 : 17} tint={glass || filled ? color.text : color.sub} />;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={label} hitSlop={4}
      style={({ pressed }) => [s.icon, filled && { backgroundColor: color.accentStrong }, pressed && { opacity: 0.5 }]}>
      {glass ? <Glass style={s.icon}>{icon}</Glass> : icon}
    </Pressable>
  );
}

export const Tile = ({ children, style }: { children: ReactNode; style?: StyleProp<ViewStyle> }) =>
  <View style={[s.tile, style]}>{children}</View>;

/** Titled group of rows with hairlines between them. */
export function Group({ title, footer, children }: { title?: string; footer?: string; children: ReactNode }) {
  const rows = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <View style={{ gap: space.s1 }}>
      {title && <T kind="section" style={s.heading}>{title}</T>}
      <View style={s.group}>
        {rows.map((row, i) => <View key={i} style={i > 0 && s.line}>{row}</View>)}
      </View>
      {footer && <T kind="caption" style={{ marginLeft: space.s3, fontWeight: '400' }}>{footer}</T>}
    </View>
  );
}

/** `icon` at the end: chevron for "opens a page", picker for "choose a value". */
export function Row({ title, sub, value, onPress, right, accent, icon }: {
  title: string; sub?: string; value?: string; onPress?: () => void; right?: ReactNode; accent?: boolean; icon?: IconName;
}) {
  return (
    <Pressable onPress={onPress} disabled={!onPress} accessibilityRole={onPress ? 'button' : undefined}
      style={({ pressed }) => [s.row, pressed && { opacity: 0.5 }]}>
      <View style={{ flex: 1, gap: 3 }}>
        <T accent={accent}>{title}</T>
        {sub && <T kind="small">{sub}</T>}
      </View>
      {value !== undefined && <T style={{ color: color.sub, flexShrink: 1, textAlign: 'right' }}>{value}</T>}
      {right}
      {icon && <Icon name={icon} size={13} tint={color.faint} />}
    </Pressable>
  );
}

export const Field = (props: TextInputProps) =>
  <TextInput placeholderTextColor={color.sub} keyboardAppearance="dark" autoCorrect={false} {...props} style={[s.field, props.style]} />;

export const Screen = ({ children }: { children: ReactNode }) => (
  <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
    automaticallyAdjustKeyboardInsets>{children}</ScrollView>
);

export const Title = ({ text, right }: { text: string; right?: ReactNode }) =>
  <View style={s.title}><T kind="large" accessibilityRole="header">{text}</T>{right}</View>;

/** iOS segmented control. */
export function Segments({ items, selected, onSelect }: {
  items: { id: string; name: string }[]; selected: string; onSelect: (id: string) => void;
}) {
  return (
    <View style={s.segments}>
      {items.map(({ id, name }) => (
        <Pressable key={id} onPress={() => onSelect(id)} accessibilityRole="button" accessibilityState={{ selected: id === selected }}
          style={[s.segment, id === selected && { backgroundColor: color.thumb }]}>
          <T numberOfLines={1} style={{ fontSize: 15, fontWeight: id === selected ? '600' : '500' }}>{name}</T>
        </Pressable>
      ))}
    </View>
  );
}

// ---- Dialogs: menus, questions and short text input. Drawn inside the current sheet, so they never fight with a Modal.

export type Action = { label: string; icon?: IconName; run: (text: string) => void };
type Question = { title: string; message?: string; input?: { value: string; placeholder?: string }; actions: Action[]; dismiss?: string };

const Ask = createContext<(q: Question) => void>(() => {});
export const useAsk = () => useContext(Ask);

export function DialogHost({ children }: { children: ReactNode }) {
  const [question, setQuestion] = useState<Question>();
  return (
    <Ask.Provider value={q => { Keyboard.dismiss(); setQuestion(q); }}>
      <View style={{ flex: 1 }}>
        {children}
        {question && <Dialog question={question} close={() => setQuestion(undefined)} />}
      </View>
    </Ask.Provider>
  );
}

function Dialog({ question, close }: { question: Question; close: () => void }) {
  const [text, setText] = useState(question.input?.value ?? '');
  const { bottom } = useSafeAreaInsets();
  return (
    <KeyboardAvoidingView behavior="padding" style={StyleSheet.absoluteFill} accessibilityViewIsModal>
      <Pressable style={s.scrim} onPress={close} accessibilityLabel="Close" />
      <View style={[s.dialog, { marginBottom: bottom + space.s3 }]}>
        <T kind="title" style={{ textAlign: 'center' }}>{question.title}</T>
        {question.message && <T kind="small" style={{ textAlign: 'center' }}>{question.message}</T>}
        {question.input && (
          <Field autoFocus value={text} onChangeText={setText} placeholder={question.input.placeholder} selectTextOnFocus />
        )}
        <ScrollView style={{ flexGrow: 0 }} contentContainerStyle={{ gap: space.s1 }} keyboardShouldPersistTaps="handled">
          {question.actions.map(a => (
            <Pressable key={a.label} accessibilityRole="button" onPress={() => { close(); a.run(text); }}
              style={({ pressed }) => [s.action, pressed && { opacity: 0.6 }]}>
              {a.icon && <Icon name={a.icon} size={18} />}
              <T style={{ fontWeight: '600' }}>{a.label}</T>
            </Pressable>
          ))}
        </ScrollView>
        <Pressable accessibilityRole="button" onPress={close} style={{ padding: space.s2, alignItems: 'center' }}>
          <T style={{ color: color.sub }}>{question.dismiss ?? 'Cancel'}</T>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

// ---- Sheets

export function Sheet({ title, onClose, left, right, bottom, locked, children }: {
  title: string; onClose: () => void; left?: ReactNode; right?: ReactNode; bottom?: ReactNode;
  /** Cannot be swiped away. */
  locked?: boolean; children: ReactNode;
}) {
  const web = Platform.OS === 'web';
  return (
    <Modal visible animationType="slide" presentationStyle={web ? undefined : 'pageSheet'} onRequestClose={onClose}
      allowSwipeDismissal={!locked}>
      <View style={{ flex: 1, backgroundColor: color.ground }}>
        <DialogHost>
          <View style={s.bar}>
            <View style={s.side}>{left ?? <IconButton name="back" label="Close" onPress={onClose} glass />}</View>
            <T kind="title" numberOfLines={1} style={{ flexShrink: 1 }}>{title}</T>
            <View style={[s.side, { alignItems: 'flex-end' }]}>{right}</View>
          </View>
          <View style={{ flex: 1 }}>{children}</View>
          {bottom && <View style={s.floating} pointerEvents="box-none">{bottom}</View>}
        </DialogHost>
      </View>
    </Modal>
  );
}

/** Re-renders every second and returns the time in ms. */
export function useNow(): number {
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 1000);
    return () => clearInterval(timer);
  }, []);
  return now;
}

export const s = StyleSheet.create({
  content: { paddingHorizontal: space.s3, paddingTop: space.s1, gap: space.s3, paddingBottom: 130 },
  title: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: 48 },
  heading: { marginLeft: space.s1, marginTop: space.s1 },
  inline: { flexDirection: 'row', alignItems: 'center', gap: space.s2 },
  pill: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: space.s1, minHeight: 38,
    backgroundColor: color.fill, borderRadius: radius.pill, paddingHorizontal: space.s3,
  },
  pillText: { fontSize: 15, fontWeight: '600' },
  icon: { width: 44, height: 44, borderRadius: radius.pill, alignItems: 'center', justifyContent: 'center' },
  edge: { borderWidth: StyleSheet.hairlineWidth, borderColor: color.hairline },
  tile: { backgroundColor: color.surface, borderRadius: radius.lg, padding: space.s3, gap: space.s2 },
  group: { backgroundColor: color.surface, borderRadius: radius.lg, paddingHorizontal: space.s3 },
  line: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: color.hairline },
  row: { flexDirection: 'row', alignItems: 'center', gap: space.s2, minHeight: 52, paddingVertical: space.s2 },
  field: {
    backgroundColor: color.surface, borderRadius: radius.lg, color: color.text, fontSize: 17,
    paddingHorizontal: space.s3, minHeight: 48,
  },
  segments: { flexDirection: 'row', backgroundColor: color.surface, borderRadius: radius.pill, padding: 3 },
  segment: {
    flex: 1, minHeight: 36, alignItems: 'center', justifyContent: 'center', borderRadius: radius.pill, paddingHorizontal: space.s2,
  },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: color.scrim },
  dialog: {
    marginTop: 'auto', marginHorizontal: space.s3, maxHeight: '75%', padding: space.s3, gap: space.s2,
    backgroundColor: color.surface, borderRadius: 34,
  },
  action: {
    flexDirection: 'row', gap: space.s2, alignItems: 'center', justifyContent: 'center', minHeight: 50,
    backgroundColor: color.raised, borderRadius: radius.pill, paddingHorizontal: space.s3,
  },
  bar: { flexDirection: 'row', alignItems: 'center', gap: space.s1, paddingHorizontal: space.s3, paddingVertical: space.s2 },
  side: { flex: 1, minWidth: 80, alignItems: 'flex-start' },
  floating: { position: 'absolute', left: 0, right: 0, bottom: 0 },
});
