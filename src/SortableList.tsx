import * as Haptics from 'expo-haptics';
import { useEffect, useLayoutEffect, useRef, useState, type ComponentRef, type ReactNode, type RefObject } from 'react';
import {
  Animated, Platform, ScrollView, StyleSheet, useWindowDimensions, View, type GestureResponderEvent, type ScrollViewProps, type ViewStyle,
} from 'react-native';
import { color, radius } from './theme.ts';
import { dropIndex, slide } from './sort.ts';

type ScrollRef = ComponentRef<typeof ScrollView>;
export type ViewRef = ComponentRef<typeof View>;

const web = Platform.OS === 'web';
const tick = () => { if (!web) Haptics.selectionAsync().catch(() => {}); };
const EDGE = 130, SETTLE = 160;

/** Spread `hold` on the pressable parts of a row and wrap their action in `press`, so that a drag never counts as a tap. */
export type Hold = {
  hold: { onLongPress: () => void; onPressOut: () => void; delayLongPress: number };
  press: (action: () => void) => () => void;
};
type Drag = { from: number; to: number; dy: number; target?: string; dropped?: boolean };
type Finger = { id: string; i: number; x: number; y: number; startY: number; startScroll: number; on: boolean; grabbed: boolean };

/** The page around a `SortableList`: it stands still while a row is held and scrolls when the row is near an edge. */
export function useDragScroll() {
  const ref = useRef<ScrollRef>(null);
  const at = useRef({ y: 0, height: 0, content: 0 }).current;
  const [locked, lock] = useState(false);
  const props: ScrollViewProps & { ref: RefObject<ScrollRef | null> } = {
    ref, scrollEnabled: !locked, scrollEventThrottle: 16,
    onScroll: e => { at.y = e.nativeEvent.contentOffset.y; },
    onLayout: e => { at.height = e.nativeEvent.layout.height; },
    onContentSizeChange: (_, height) => { at.content = height; },
  };
  return { props, at, lock, to: (y: number) => { at.y = y; ref.current?.scrollTo({ y, animated: false }); } };
}

/**
 * Rows sorted by holding and dragging them; with the mouse without holding. A row can also be dropped on one of `targets`,
 * equally wide fields side by side in the view `targetRef`. An undefined id is a field that takes nothing.
 */
export function SortableList<Item extends { id: string }>({ items, gap, scroll, render, onMove, targetRef, targets = [], onTarget, onDrop }: {
  items: Item[]; gap: number; scroll: ReturnType<typeof useDragScroll>; render: (item: Item, hold: Hold, i: number) => ReactNode;
  onMove: (id: string, to: number) => void;
  targetRef?: RefObject<ViewRef | null>; targets?: (string | undefined)[]; onTarget?: (id?: string) => void; onDrop?: (id: string, target: string) => void;
}) {
  const [drag, setDrag] = useState<Drag>();
  const now = useRef<Drag>(undefined);
  const finger = useRef<Finger>(undefined);
  const moved = useRef(false);
  const heights = useRef<Record<string, number>>({}).current;
  const box = useRef({ x: 0, y: 0, width: 0, height: 0 });
  const timers = useRef<{ edge?: ReturnType<typeof setInterval>; settle?: ReturnType<typeof setTimeout> }>({}).current;
  const windowHeight = useWindowDimensions().height;
  const sizes = () => items.map(x => heights[x.id] ?? 0);

  const show = (next?: Drag) => {
    if (next?.target !== now.current?.target) onTarget?.(next?.target);
    now.current = next;
    setDrag(next);
  };
  // In the browser, letting go is also a click on whatever is below the mouse.
  const list = useRef<ViewRef>(null);
  useEffect(() => {
    if (!web) return;
    const node = list.current as unknown as HTMLElement | null;
    const stop = (e: Event) => { if (moved.current) { e.stopPropagation(); e.preventDefault(); } };
    node?.addEventListener('click', stop, true);
    return () => node?.removeEventListener('click', stop, true);
  }, []);
  useEffect(() => () => { clearInterval(timers.edge); clearTimeout(timers.settle); }, [timers]);

  const follow = () => {
    const f = finger.current;
    if (!f?.on) return;
    const h = sizes(), scrolled = scroll.at.y - f.startScroll;
    const dy = Math.max(slide(h, gap, f.i, 0, f.i), Math.min(slide(h, gap, f.i, h.length - 1, f.i), f.y - f.startY + scrolled));
    const b = box.current, top = b.y - scrolled;
    const over = f.y >= top - 8 && f.y <= top + b.height + 8 && f.x >= b.x && f.x < b.x + b.width;
    const target = over ? targets[Math.floor((f.x - b.x) / b.width * targets.length)] : undefined;
    const to = over ? f.i : dropIndex(h, gap, f.i, dy);
    if (to !== now.current?.to || target !== now.current?.target) tick();
    show({ from: f.i, to, dy, target });
  };
  const begin = () => {
    const f = finger.current;
    if (!f || f.on || now.current) return;
    f.on = moved.current = true;
    f.startScroll = scroll.at.y;
    targetRef?.current?.measureInWindow((x, y, width, height) => { box.current = { x, y, width, height }; });
    scroll.lock(true);
    tick();
    show({ from: f.i, to: f.i, dy: 0 });
    timers.edge = setInterval(() => {
      const { y, height, content } = scroll.at;
      const step = f.y < EDGE ? -8 : f.y > windowHeight - EDGE ? 8 : 0;
      const next = Math.max(0, Math.min(content - height, y + step));
      if (step && next !== y) { scroll.to(next); follow(); }
    }, 16);
  };
  const end = (keep: boolean) => {
    const f = finger.current, d = now.current;
    finger.current = undefined;
    if (!f?.on || !d) return;
    clearInterval(timers.edge);
    scroll.lock(false);
    const to = keep ? d.to : d.from;
    if (keep && d.target) onDrop?.(f.id, d.target);
    show({ from: d.from, to, dy: slide(sizes(), gap, d.from, to, d.from), dropped: true });
    timers.settle = setTimeout(() => {
      if (to !== d.from) onMove(f.id, to);
      show(undefined);
      moved.current = false;
    }, SETTLE);
  };

  const start = (item: Item, i: number) => (e: GestureResponderEvent) => {
    const { pageX: x, pageY: y } = e.nativeEvent;
    if (!now.current) {
      moved.current = false;
      finger.current = { id: item.id, i, x, y, startY: y, startScroll: scroll.at.y, on: false, grabbed: false };
    }
    return false;
  };
  const grab = (e: GestureResponderEvent) => {
    const f = finger.current;
    if (!f) return false;
    // A mouse does not scroll by dragging, so it needs no holding.
    const mouse = web && (e.nativeEvent as unknown as { type?: string }).type !== 'touchmove';
    if (!f.on && mouse && Math.abs(e.nativeEvent.pageY - f.startY) > 5) begin();
    if (f.on) f.grabbed = true;
    return f.on;
  };

  return (
    <View ref={list} style={{ gap }}>
      {items.map((item, i) => (
        <Slot key={item.id} held={drag?.from === i} moving={!!drag && (drag.from !== i || !!drag.dropped)} small={drag?.from === i && !!drag.target}
          offset={!drag ? 0 : drag.from === i ? drag.dy : slide(sizes(), gap, drag.from, drag.to, i)}
          lifted={drag?.from === i && !drag.dropped}>
          <View style={styles.row} onLayout={e => { heights[item.id] = e.nativeEvent.layout.height; }}
            onStartShouldSetResponderCapture={start(item, i)} onMoveShouldSetResponderCapture={grab}
            onResponderMove={e => {
              const f = finger.current;
              if (f) { f.x = e.nativeEvent.pageX; f.y = e.nativeEvent.pageY; follow(); }
            }}
            onResponderRelease={() => end(true)} onResponderTerminate={() => end(false)} onResponderTerminationRequest={() => false}>
            {render(item, {
              // Let go without having moved: the row never took over the touch.
              hold: { onLongPress: begin, onPressOut: () => { if (finger.current?.on && !finger.current.grabbed) end(false); }, delayLongPress: 250 },
              press: action => () => { if (!moved.current) action(); },
            }, i)}
          </View>
        </Slot>
      ))}
    </View>
  );
}

/** The held row follows the finger, the others slide aside. After dropping, the new order is already right, so nothing slides back. */
function Slot({ offset, moving, held, lifted, small, children }: {
  offset: number; moving: boolean; held: boolean; lifted: boolean; small: boolean; children: ReactNode;
}) {
  const y = useRef(new Animated.Value(0)).current;
  const scale = useRef(new Animated.Value(1)).current;
  useLayoutEffect(() => {
    if (moving) Animated.timing(y, { toValue: offset, duration: SETTLE - 10, useNativeDriver: false }).start();
    else y.setValue(offset);
  }, [offset, moving, y]);
  useLayoutEffect(() => {
    Animated.timing(scale, { toValue: small ? 0.9 : lifted ? 1.03 : 1, duration: SETTLE - 10, useNativeDriver: false }).start();
  }, [lifted, small, scale]);
  return (
    <Animated.View style={[held && styles.held, small && { opacity: 0.6 }, { transform: [{ translateY: y }, { scale }] }]}>
      {children}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  // Otherwise dragging with the mouse marks text.
  row: { userSelect: 'none' } as ViewStyle,
  // Rows of a group have no ground of their own.
  held: { zIndex: 1, backgroundColor: color.raised, boxShadow: '0 12px 32px rgba(0,0,0,0.6)', borderRadius: radius.lg },
});
