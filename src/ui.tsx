import Ionicons from '@expo/vector-icons/Ionicons';
import { BlurView } from 'expo-blur';
import { GlassView, isLiquidGlassAvailable } from 'expo-glass-effect';
import { SymbolView, type SFSymbol } from 'expo-symbols';
import { createContext, useContext, useEffect, useMemo, useRef, useState, type ComponentProps, type ReactNode, type Ref, type RefObject } from 'react';
import {
  Animated, Keyboard, KeyboardAvoidingView, Modal, PanResponder, Platform, Pressable, ScrollView, StyleSheet, Text, TextInput,
  useWindowDimensions, View,
  type AccessibilityActionEvent, type StyleProp, type ScrollViewProps, type TextInputProps, type TextProps, type ViewStyle,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { SortableList, type Hold, type useDragScroll, type ViewRef } from './SortableList';
import { color, radius, space } from './theme.ts';

/** Apple's own symbols on the iPhone. The second name is the stand-in for the browser. */
const ICONS = {
  add: ['plus', 'add'],
  check: ['checkmark', 'checkmark'],
  chevron: ['chevron.right', 'chevron-forward'],
  copy: ['plus.square.on.square', 'copy-outline'],
  delete: ['delete.left', 'backspace-outline'],
  edit: ['pencil', 'pencil'],
  forward: ['chevron.right', 'chevron-forward'],
  previous: ['chevron.left', 'chevron-back'],
  record: ['trophy.fill', 'trophy'],
  repeat: ['arrow.counterclockwise', 'refresh'],
  history: ['calendar', 'calendar'],
  info: ['info.circle', 'information-circle-outline'],
  less: ['minus', 'remove'],
  minimise: ['chevron.down', 'chevron-down'],
  more: ['ellipsis', 'ellipsis-horizontal'],
  note: ['note.text', 'document-text-outline'],
  aids: ['hand.raised.fill', 'hand-left'],
  picker: ['chevron.up.chevron.down', 'chevron-expand'],
  play: ['play.fill', 'play'],
  rest: ['timer', 'timer-outline'],
  search: ['magnifyingglass', 'search'],
  settings: ['slider.horizontal.3', 'options'],
  swap: ['arrow.left.arrow.right', 'swap-horizontal'],
  trash: ['trash', 'trash-outline'],
  workout: ['dumbbell.fill', 'barbell'],
} satisfies Record<string, [SFSymbol, ComponentProps<typeof Ionicons>['name']]>;
/** Someone doing a bench press (picked by the user). Drawn here on a 24 x 24 grid, because Apple has no bench. */
const BENCH = 'M6.1 12a1.6 1.6 0 1 1-3.2 0a1.6 1.6 0 1 1 3.2 0M8.5 12.5h7l3 2.5v4.5M2.5 16h13M5 16v4M13 16v4M10 12V5M12.6 5a2.6 2.6 0 1 1-5.2 0a2.6 2.6 0 1 1 5.2 0';
/** Ionicons has no line chart with axes, so the browser gets a copy of Apple's symbol. */
const CHART = 'M3 3v18h18M7 16l4-5 3 3 6-8M15.5 6H20v4.5';
export type IconName = keyof typeof ICONS | 'exercises' | 'progress' | 'main';

export function Icon({ name, size = 20, tint = color.text }: { name: IconName; size?: number; tint?: string }) {
  const ios = Platform.OS === 'ios';
  // A square standing on its corner marks the main gym (user request).
  if (name === 'main') return <View style={{ width: size * 0.7, height: size * 0.7, margin: size * 0.15, borderRadius: 1.5, backgroundColor: tint, transform: [{ rotate: '45deg' }] }} />;
  if (name === 'exercises' || (name === 'progress' && !ios)) {
    return (
      <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={tint} strokeWidth={2} strokeLinecap="round" strokeLinejoin="round">
        <Path d={name === 'exercises' ? BENCH : CHART} />
      </Svg>
    );
  }
  const [symbol, fallback]: [SFSymbol, ComponentProps<typeof Ionicons>['name']] =
    name === 'progress' ? ['chart.line.uptrend.xyaxis', 'trending-up'] : ICONS[name];
  const icon = ios
    ? <SymbolView name={symbol} size={size} tintColor={tint} weight="semibold" resizeMode="scaleAspectFit" />
    : <Ionicons name={fallback} size={size} color={tint} />;
  // The dumbbell is tilted (user request).
  return name === 'workout' ? <View style={{ transform: [{ rotate: '-45deg' }] }}>{icon}</View> : icon;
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

export function Pill({ label, onPress, filled, disabled, icon, testID, hold }: {
  hold?: Hold['hold']; label: string; onPress: () => void; filled?: boolean; disabled?: boolean; icon?: IconName; testID?: string;
}) {
  return (
    <Pressable
      {...hold} onPress={onPress} disabled={disabled} testID={testID} accessibilityRole="button" hitSlop={4}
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

/** Titled group of rows with hairlines between them. `note` is small text at the right of the title, `roomy` gives title and footer more space, in line with the rows. */
export function Group({ title, note, footer, roomy, children }: { title?: string; note?: string; footer?: string; roomy?: boolean; children: ReactNode }) {
  const rows = (Array.isArray(children) ? children.flat() : [children]).filter(Boolean);
  return (
    <View style={{ gap: roomy ? space.s2 : space.s1 }}>
      {title && (
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: space.s2 }}>
          <T kind="section" style={[s.heading, { flex: 1 }, roomy && { marginLeft: space.s3 }]}>{title}</T>
          {note && <T kind="small" style={{ marginRight: space.s3 }}>{note}</T>}
        </View>
      )}
      <View style={s.group}>
        {rows.map((row, i) => <View key={i} style={i > 0 && s.line}>{row}</View>)}
      </View>
      {footer && <T kind="caption" style={{ marginHorizontal: space.s3, fontWeight: '400', lineHeight: 18 }}>{footer}</T>}
    </View>
  );
}

/** VoiceOver actions for something that is sorted by dragging. */
export const moveActions = (move?: (by: number) => void) => (move ? {
  accessibilityActions: [{ name: 'up', label: 'Move up' }, { name: 'down', label: 'Move down' }],
  onAccessibilityAction: (e: AccessibilityActionEvent) => move(e.nativeEvent.actionName === 'up' ? -1 : 1),
} : {});

/** The sorted rows inside a `Group`. */
export function SortableRows<Item extends { id: string }>({ items, scroll, onMove, render }: {
  items: Item[]; scroll: ReturnType<typeof useDragScroll>; onMove: (from: number, by: number) => void;
  render: (item: Item, hold: Hold, move: (by: number) => void) => ReactNode;
}) {
  return (
    <View style={{ marginHorizontal: -space.s3 }}>
      <SortableList items={items} gap={0} scroll={scroll}
        onMove={(id, to) => { const from = items.findIndex(x => x.id === id); onMove(from, to - from); }}
        render={(item, hold, i) => (
          <View style={{ paddingHorizontal: space.s3 }}><View style={i > 0 && s.line}>{render(item, hold, by => onMove(i, by))}</View></View>
        )} />
    </View>
  );
}

/** `icon` at the end: chevron for "opens a page", picker for "choose a value". */
export function Row({ title, sub, value, onPress, right, accent, icon, hold, move }: {
  title: string; sub?: string; value?: string; onPress?: () => void; right?: ReactNode; accent?: boolean; icon?: IconName;
  /** In a `SortableList`. `move` does the same as dragging, for VoiceOver. */
  hold?: Hold; move?: (by: number) => void;
}) {
  return (
    <Pressable {...hold?.hold} {...moveActions(move)} onPress={hold && onPress ? hold.press(onPress) : onPress} disabled={!onPress && !hold} accessibilityRole={onPress ? 'button' : undefined}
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

export const Screen = ({ children, scroll }: { children: ReactNode; scroll?: ScrollViewProps }) => (
  <ScrollView contentContainerStyle={s.content} keyboardShouldPersistTaps="handled" keyboardDismissMode="on-drag"
    automaticallyAdjustKeyboardInsets {...scroll}>{children}</ScrollView>
);

export const Title = ({ text, right }: { text: string; right?: ReactNode }) =>
  <View style={s.title}><T kind="large" accessibilityRole="header">{text}</T>{right}</View>;

/** iOS segmented control. `target` is the item something is dragged over. */
export function Segments({ items, selected, onSelect, target, ref }: {
  target?: string; ref?: Ref<ViewRef>;
  items: { id: string; name: string; icon?: IconName }[]; selected: string; onSelect: (id: string) => void;
}) {
  return (
    <View ref={ref} style={s.segments}>
      {items.map(({ id, name, icon }) => (
        <Pressable key={id} onPress={() => onSelect(id)} accessibilityRole="button" accessibilityState={{ selected: id === selected }}
          style={[s.segment, id === selected && { backgroundColor: color.thumb }, id === target && { backgroundColor: color.accentStrong }]}>
          {icon && <Icon name={icon} size={11} tint={id === target ? color.text : color.accent} />}
          <T numberOfLines={1} style={{ flexShrink: 1, fontSize: 15, fontWeight: id === selected ? '600' : '500' }}>{name}</T>
        </Pressable>
      ))}
    </View>
  );
}

/** Round buttons, several can be on. */
export function Chips({ items, picked, change }: { items: string[]; picked: string[]; change: (picked: string[]) => void }) {
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', gap: space.s2 }}>
      {items.map(item => {
        const on = picked.includes(item);
        return (
          <Pressable key={item} accessibilityRole="checkbox" accessibilityState={{ checked: on }} accessibilityLabel={item}
            onPress={() => change(on ? picked.filter(x => x !== item) : [...picked, item])}
            style={({ pressed }) => [s.chip, on && { backgroundColor: color.accentStrong }, pressed && { opacity: 0.6 }]}>
            <T style={{ fontSize: 15, fontWeight: '600' }}>{item}</T>
          </Pressable>
        );
      })}
    </View>
  );
}

// ---- Dialogs: menus, questions and short text input. Drawn inside the current sheet, so they never fight with a Modal.

export type Action = { label: string; icon?: IconName; run: (text: string) => void };
type Question = { title: string; message?: string; input?: { value: string; placeholder?: string }; actions: Action[]; dismiss?: string;
  /** Side by side below the actions, shown only as symbols. */
  icons?: (Action & { icon: IconName })[];
  /** Several can be on. Each touch counts at once, the dialog stays open. */
  choices?: { items: string[]; picked: string[]; change: (picked: string[]) => void };
};

const Ask = createContext<(q: Question) => void>(() => {});
export const useAsk = () => useContext(Ask);

export function DialogHost({ children }: { children: ReactNode }) {
  const [question, setQuestion] = useState<Question>();
  /** A question asked by another one needs its own text field. */
  const count = useRef(0);
  return (
    <Ask.Provider value={q => { Keyboard.dismiss(); count.current++; setQuestion(q); }}>
      <View style={{ flex: 1 }}>
        {children}
        {question && <Dialog key={count.current} question={question} close={() => setQuestion(undefined)} />}
      </View>
    </Ask.Provider>
  );
}

function Dialog({ question, close }: { question: Question; close: () => void }) {
  const [text, setText] = useState(question.input?.value ?? '');
  const [picked, setPicked] = useState(question.choices?.picked ?? []);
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
          {question.choices && (
            <View style={{ paddingVertical: space.s2 }}>
              <Chips items={question.choices.items} picked={picked} change={list => { setPicked(list); question.choices?.change(list); }} />
            </View>
          )}
          {question.actions.map((a, i) => (
            <Pressable key={i} accessibilityRole="button" onPress={() => { close(); a.run(text); }}
              style={({ pressed }) => [s.action, pressed && { opacity: 0.6 }]}>
              {a.icon && <Icon name={a.icon} size={18} />}
              <T style={{ fontWeight: '600' }}>{a.label}</T>
            </Pressable>
          ))}
          {question.icons && (
            <View style={{ flexDirection: 'row', gap: space.s1 }}>
              {question.icons.map(a => (
                <Pressable key={a.label} accessibilityRole="button" accessibilityLabel={a.label} onPress={() => { close(); a.run(text); }}
                  style={({ pressed }) => [s.action, { flex: 1 }, pressed && { opacity: 0.6 }]}>
                  <Icon name={a.icon} size={20} />
                </Pressable>
              ))}
            </View>
          )}
        </ScrollView>
        <Pressable accessibilityRole="button" onPress={close} style={{ padding: space.s2, alignItems: 'center' }}>
          <T style={{ color: color.sub }}>{question.dismiss ?? 'Cancel'}</T>
        </Pressable>
      </View>
    </KeyboardAvoidingView>
  );
}

// ---- Sheets

const Showing = createContext(true);

/**
 * Put every sheet that can be open or not in here: `<Present>{open && <MySheet />}</Present>`. When it goes away,
 * the last content stays until the sheet has moved down.
 */
export function Present({ children }: { children: ReactNode }) {
  const [kept, setKept] = useState<ReactNode>(null);
  const open = !!children;
  useEffect(() => {
    if (children) { setKept(children); return; }
    const timer = setTimeout(() => setKept(null), 650);
    return () => clearTimeout(timer);
  }, [children]);
  return <Showing.Provider value={open}>{open ? children : kept}</Showing.Provider>;
}

/** The last value that was there, for a sheet whose data is deleted while it closes. */
export function useKept<T>(value: T | undefined): T | undefined {
  const [kept, setKept] = useState(value);
  if (value !== undefined && value !== kept) setKept(value);
  return value ?? kept;
}

/** What moves with the finger, if it is not simply the sheet. */
type Drive = { move: (dy: number) => void; back: () => void; release: (speed: number) => void };

/** Pulling a sheet down by its top. */
function usePullDown(onClose: () => void, showing: boolean, off?: boolean, drive?: Drive) {
  const y = useRef(new Animated.Value(0)).current;
  const top = useRef<ViewRef>(null);
  const now = useRef({ onClose, showing, drive, pulled: false }).current;
  Object.assign(now, { onClose, showing, drive });
  const [pan] = useState(() => {
    const back = () => (now.drive ? now.drive.back() : Animated.spring(y, { toValue: 0, bounciness: 0, useNativeDriver: false }).start());
    const end = () => setTimeout(() => { now.pulled = false; }, 0);
    return PanResponder.create({
      // The browser only reports moves of the mouse to a view that took the press.
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponderCapture: (_, g) => g.dy > 6 && g.dy > Math.abs(g.dx),
      onPanResponderMove: (_, g) => { if (g.dy > 6) now.pulled = true; const dy = Math.max(0, g.dy); if (now.drive) now.drive.move(dy); else y.setValue(dy); },
      onPanResponderTerminationRequest: () => false,
      onPanResponderTerminate: () => { end(); back(); },
      onPanResponderRelease: (_, g) => {
        end();
        if (g.dy < 120 && (g.dy < 50 || g.vy < 0.6)) return back();
        now.drive?.release(g.vy);
        now.onClose();
        // Still open, for example because of a question.
        setTimeout(() => { if (now.showing) back(); }, 100);
      },
    });
  });
  useEffect(() => { if (showing) y.setValue(0); }, [showing, y]);
  // The end of a pull is not a tap on the button below the finger.
  useEffect(() => {
    if (Platform.OS !== 'web' || !showing) return;
    const node = top.current as unknown as HTMLElement | null;
    const stop = (e: Event) => { if (now.pulled) { e.stopPropagation(); e.preventDefault(); } };
    node?.addEventListener('click', stop, true);
    return () => node?.removeEventListener('click', stop, true);
  }, [showing, now]);
  return { y, props: { ref: top, ...(off ? {} : pan.panHandlers) } };
}

/** No close button: a sheet is closed by pulling it down (user request). */
type SheetProps = {
  title: string; /** Title at the left edge instead of in the middle, without `left`. */ titleLeft?: boolean; onClose: () => void; left?: ReactNode; right?: ReactNode; bottom?: ReactNode;
  /** Fixed part below the title. The sheet can be pulled down by it, too. */
  header?: ReactNode;
  /** Cannot be pulled down, so it needs its own button to close. */
  locked?: boolean; children: ReactNode;
  /** Needed if rows are dragged inside: the native pull of iOS would take the finger away from them. */
  sortable?: boolean;
};

function SheetBody({ title, titleLeft, onClose, left, right, header, bottom, locked, children, pull }: SheetProps & { pull: ReturnType<typeof usePullDown>['props'] }) {
  return (
    <DialogHost>
      <View {...pull} style={Platform.OS === 'web' && (PULL as ViewStyle)} onAccessibilityEscape={onClose}>
        {!locked && <View style={s.grabber} />}
        <View style={s.bar}>
          {!titleLeft && <View style={s.side}>{left}</View>}
          <T kind="title" numberOfLines={1} style={titleLeft ? { flex: 1, paddingLeft: space.s1 } : { flexShrink: 1 }}>{title}</T>
          <View style={titleLeft ? undefined : [s.side, { alignItems: 'flex-end' }]}>{right}</View>
        </View>
        {header}
      </View>
      <View style={{ flex: 1 }}>{children}</View>
      {bottom && <View style={s.floating} pointerEvents="box-none">{bottom}</View>}
    </DialogHost>
  );
}

export function Sheet(props: SheetProps) {
  const { onClose, locked } = props;
  const web = Platform.OS === 'web';
  const showing = useContext(Showing);
  const { top } = useSafeAreaInsets();
  // iOS pulls a `pageSheet` down by itself.
  const own = web || !!props.sortable;
  const pull = usePullDown(onClose, showing, !own || locked);
  return (
    <Modal visible={showing} animationType="slide" presentationStyle={web ? undefined : own ? 'overFullScreen' : 'pageSheet'} onRequestClose={onClose}
      allowSwipeDismissal={!locked} transparent={own}>
      <Animated.View style={[{ flex: 1, backgroundColor: color.ground, transform: [{ translateY: pull.y }] }, own && !web && [s.card, { marginTop: top }]]} pointerEvents={showing ? 'auto' : 'none'}>
        <SheetBody {...props} pull={pull.props} />
      </Animated.View>
    </Modal>
  );
}

const native = Platform.OS !== 'web';
const STEPS = Array.from({ length: 13 }, (_, i) => i / 12);

/**
 * A full screen sheet that grows out of a small bar and shrinks back into it (user request). Without the bar it moves down.
 * One value drives everything, the finger as well as the spring after it. Only transforms and opacity are animated, so the iPhone
 * does it without JavaScript and without a new layout: two clipping boxes that move apart cut the sheet down to the bar.
 * Not a Modal, so it must be the last child of the root view, inside `<Present>`.
 */
export function Panel({ bar, mini, ...props }: SheetProps & {
  bar: RefObject<ViewRef | null>;
  /** The content of the bar. The sheet fades into it. Missing if there is no bar to shrink into. */
  mini?: ReactNode;
}) {
  const showing = useContext(Showing);
  const { width, height } = useWindowDimensions();
  const { top } = useSafeAreaInsets();
  /** 0 = open, 1 = in the bar. */
  const p = useRef(new Animated.Value(1)).current;
  /** The finger already started the way into the bar. */
  const thrown = useRef(false);
  const [spot, setSpot] = useState<{ x: number; y: number; width: number; height: number }>();
  const small = mini && spot?.width ? spot : undefined;
  const way = small?.y ?? height;
  /** Without overshoot. `velocity` is the one of the finger, in ways per second. */
  const spring = (toValue: number, velocity = 0) =>
    Animated.spring(p, { toValue, velocity, stiffness: 300, damping: 34.6, mass: 1, overshootClamping: true, useNativeDriver: native }).start();
  const pull = usePullDown(props.onClose, showing, false, {
    move: dy => p.setValue(Math.min(1, dy / way)),
    back: () => { thrown.current = false; spring(0); },
    // At once, waiting for the next render would be a short stop between finger and spring.
    release: vy => { thrown.current = true; spring(1, Math.max(0, vy) * 1000 / way); },
  });
  // Measured once and before the first move: a render while the iPhone animates can make the sheet jump back for a frame.
  useEffect(() => {
    let current = true;
    const set = (x: number, y: number, w: number, h: number) => { if (current) setSpot({ x, y, width: w, height: h }); };
    if (bar.current) bar.current.measureInWindow(set); else set(0, height, 0, 0);
    return () => { current = false; };
  }, [width, height]);
  const ready = !!spot;
  useEffect(() => {
    if (ready && (showing || !thrown.current)) spring(showing ? 0 : 1);
    thrown.current = false;
  }, [showing, ready]);

  const last = small ? small.width / width : 1;
  // Kept between renders, or the iPhone would have to connect all of it again in the middle of a move.
  const look = useMemo(() => {
    const scale = (at: number) => 1 - (1 - last) * at;
    const curve = (value: (at: number) => number) => p.interpolate({ inputRange: STEPS, outputRange: STEPS.map(value) });
    const fade = (from: number, to: number, start: number, end: number) =>
      p.interpolate({ inputRange: [start, end], outputRange: [from, to], extrapolate: 'clamp' });
    /** Where the edges are on the screen, seen from inside the scaled box. */
    const upper = (at: number) => (way * at) / scale(at);
    const lower = (at: number) => (small ? height - (height + (small.y + small.height - height) * at) / scale(at) : 0);
    // One fixed radius for all corners: the iPhone clips that for free. Different or moving radii are a new mask in every frame.
    // Open, it hides in the round corners of the screen. The corners of a box that must not show lie outside the other box.
    const borderRadius = small ? small.height / 2 / last : 0;
    return {
      dim: { opacity: fade(0.7, 0, 0, 1) },
      // Not 0: Liquid Glass inside a view with opacity 0 can stay blank.
      whole: { opacity: small ? fade(1, 0.01, 0.94, 0.99) : 1, transform: [{ scale: curve(scale) }] },
      below: { borderRadius, transform: [{ translateY: curve(at => -lower(at)) }] },
      above: { borderRadius, transform: [{ translateY: curve(at => lower(at) + upper(at)) }] },
      edge: { borderRadius, opacity: fade(0, 1, 0, 0.1) },
      // Late, so that the workout itself moves and not an empty box.
      cover: { opacity: fade(0, 1, 0.45, 0.68) },
      row: { opacity: fade(0, 1, 0.68, 0.86) },
    };
  }, [small, last, way, height, p]);
  const box = { width, height, overflow: 'hidden' } as const;
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents={showing ? 'auto' : 'none'} accessibilityViewIsModal={showing} onAccessibilityEscape={props.onClose}>
      <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color.ground }, spot ? look.dim : { opacity: 0 }]} />
      <Animated.View style={[{ width, height, transformOrigin: 'top' }, look.whole, !spot && { opacity: 0.01 }]}>
        <Animated.View style={[box, look.below]}>
          <Animated.View style={[box, { backgroundColor: color.ground }, look.above]}>
            <View style={{ width, height, paddingTop: top }}>
              <SheetBody {...props} pull={pull.props} />
            </View>
            {/* Covers the content instead of fading it, which is cheap and leaves its glass alone. */}
            {small && (
              <Animated.View style={[StyleSheet.absoluteFill, { backgroundColor: color.surface }, look.cover]} pointerEvents="none"
                accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                <Animated.View style={[{
                  width: small.width, height: small.height, justifyContent: 'center', transformOrigin: 'top left', transform: [{ scale: 1 / last }],
                }, look.row]}>{mini}</Animated.View>
              </Animated.View>
            )}
            {small && <Animated.View style={[StyleSheet.absoluteFill, { borderWidth: 1, borderColor: color.hairline }, look.edge]} pointerEvents="none" />}
          </Animated.View>
        </Animated.View>
      </Animated.View>
    </View>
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

/** Browser only: a finger here neither scrolls the page nor selects text. */
const PULL = { touchAction: 'none', userSelect: 'none' };

export const s = StyleSheet.create({
  chip: { minHeight: 40, justifyContent: 'center', paddingHorizontal: space.s3, borderRadius: radius.pill, backgroundColor: color.fill },
  card: { borderTopLeftRadius: 34, borderTopRightRadius: 34, overflow: 'hidden' },
  grabber: { alignSelf: 'center', width: 36, height: 5, marginTop: 6, marginBottom: -3, borderRadius: radius.pill, backgroundColor: color.raised },
  content: { paddingHorizontal: space.s3, paddingTop: space.s1, gap: space.s3, paddingBottom: 200 },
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
    flex: 1, minHeight: 36, flexDirection: 'row', gap: space.s1, alignItems: 'center', justifyContent: 'center',
    borderRadius: radius.pill, paddingHorizontal: space.s2,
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
