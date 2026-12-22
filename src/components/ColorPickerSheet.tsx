import { useContext, useMemo, useRef, useState, type ReactNode, type RefObject } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { Gesture, GestureDetector, type GestureType } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';

import { BottomSheet, SheetDragContext } from '@/components/BottomSheet';
import { Button, FsText } from '@/components/ui';
import { TextField } from '@/components/ui/form';
import { contrast, HEX_RE, hexToHsv, hsvToHex, type Hsv } from '@/lib/color';
import { colors, hueBar, hueSquare, pageGlow, radius, readableOn, space, themedStyles } from '@/theme/tokens';

const KNOB = 32;
const BAR = 26;

/**
 * Pick any color: a square (white top left, the full color top right, black along the bottom) over a
 * rainbow slider, or a typed code. The little screen on top shows it in use before it's chosen.
 */
export function ColorPickerSheet({ visible, start, onPick, onClose }: { visible: boolean; start: string; onPick: (hex: string) => void; onClose: () => void }) {
  return (
    <BottomSheet visible={visible} onClose={onClose}>
      <Picker start={start} onPick={onPick} />
    </BottomSheet>
  );
}

function Picker({ start, onPick }: { start: string; onPick: (hex: string) => void }) {
  const { height } = useWindowDimensions();
  const [hsv, setHsv] = useState<Hsv>(() => hexToHsv(start));
  const [text, setText] = useState(start);
  // The keyboard needs the room, so the rest steps aside while a code is typed.
  const [typing, setTyping] = useState(false);
  const hex = hsvToHex(hsv);
  const pure = hsvToHex({ h: hsv.h, s: 1, v: 1 });

  const move = (part: Partial<Hsv>) => {
    const next = { ...hsv, ...part };
    setHsv(next);
    setText(hsvToHex(next));
  };
  const type = (t: string) => {
    setText(t);
    if (HEX_RE.test(t.trim())) setHsv(hexToHsv(t.trim(), hsv.h));
  };

  return (
    <View style={{ gap: space[4] }}>
      <FsText variant="h2">Your color</FsText>
      {!typing && (
        <>
          <Preview hex={hex} />
          <Touch
            style={{ height: Math.min(230, height * 0.27) }}
            label="Shade"
            value={`${Math.round(hsv.v * 100)}% bright`}
            onStep={(d) => move({ v: Math.max(0, Math.min(1, hsv.v + d * 0.05)) })}
            onMove={(x, y) => move({ s: x, v: 1 - y })}
          >
            <View style={[StyleSheet.absoluteFill, { borderRadius: 18, backgroundColor: pure }, hueSquare()]} />
            <Knob x={hsv.s} y={1 - hsv.v} color={hex} />
          </Touch>
          <Touch
            style={{ height: BAR }}
            inset={BAR / 2}
            label="Color"
            value={`${Math.round(hsv.h)} of 360`}
            onStep={(d) => move({ h: (hsv.h + d * 10 + 360) % 360 })}
            onMove={(x) => move({ h: x * 360 })}
          >
            <View style={[StyleSheet.absoluteFill, { borderRadius: BAR / 2, backgroundColor: '#ff0000' }]} />
            <View style={[StyleSheet.absoluteFill, { left: BAR / 2, right: BAR / 2 }, hueBar()]} />
            <View style={{ position: 'absolute', left: BAR / 2, right: BAR / 2, top: 0, bottom: 0 }}><Knob x={hsv.h / 360} y={0.5} color={pure} /></View>
          </Touch>
        </>
      )}
      <View style={styles.row}>
        <View style={[styles.swatch, { backgroundColor: hex }]} />
        <View style={{ flex: 1 }}>
          <TextField value={text} onChangeText={type} onFocus={() => setTyping(true)} onBlur={() => setTimeout(() => setTyping(false), 150)} autoCapitalize="none" autoCorrect={false} maxLength={7} accessibilityLabel="Color code" style={{ backgroundColor: colors.surfaceHigh }} />
        </View>
        <Button title="Use" disabled={!HEX_RE.test(text.trim())} onPress={() => onPick(hex)} />
      </View>
      {/* Always takes its line: the sheet must not move under a finger that's dragging. */}
      <FsText variant="caption" style={{ marginTop: -space[1] }}>{contrast(hex, colors.bg) < 3 ? 'This one is hard to see on your background.' : ' '}</FsText>
    </View>
  );
}

/** A piece of the Food page in that color. */
function Preview({ hex }: { hex: string }) {
  return (
    <View style={[styles.preview, pageGlow(hex)]} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.blocks}>
        <View style={[styles.block, { flex: 3, backgroundColor: colors.block1, borderTopLeftRadius: radius.md, borderBottomLeftRadius: radius.md }]}><FsText variant="body" style={{ color: colors.onBlock1 }}>396</FsText></View>
        <View style={[styles.block, { flex: 4, backgroundColor: colors.block2 }]}><FsText variant="body" style={{ color: colors.onBlock2 }}>516</FsText></View>
        <View style={[styles.block, { flex: 5, backgroundColor: hex, borderTopRightRadius: radius.md, borderBottomRightRadius: radius.md }]}><FsText variant="body" style={{ color: readableOn(hex) }}>1,240 left</FsText></View>
      </View>
      <View style={styles.track}><View style={{ width: '64%', height: 5, borderRadius: 3, backgroundColor: hex }} /></View>
    </View>
  );
}

function Knob({ x, y, color }: { x: number; y: number; color: string }) {
  return <View pointerEvents="none" style={[styles.knob, { left: `${x * 100}%`, top: `${y * 100}%`, backgroundColor: color }]} />;
}

/** Owns every touch that starts on it, so dragging down never pulls the sheet. Reports 0-1 each way. */
function Touch({ onMove, onStep, label, value, inset = 0, style, children }: {
  onMove: (x: number, y: number) => void; onStep: (dir: 1 | -1) => void; label: string; value: string;
  /** Room at each end the knob doesn't travel into. */
  inset?: number; style?: StyleProp<ViewStyle>; children: ReactNode;
}) {
  const sheet = useContext(SheetDragContext);
  const live = useRef({ onMove, w: 1, h: 1 });
  live.current.onMove = onMove;
  const gesture = useMemo(() => {
    const at = (x: number, y: number) => {
      const { w, h, onMove: report } = live.current;
      report(Math.max(0, Math.min(1, (x - inset) / (w - inset * 2))), Math.max(0, Math.min(1, y / h)));
    };
    const g = Gesture.Pan()
      .minDistance(0)
      .maxPointers(1)
      .hitSlop(10)
      .shouldCancelWhenOutside(false)
      .onBegin((e) => { runOnJS(at)(e.x, e.y); })
      .onUpdate((e) => { runOnJS(at)(e.x, e.y); });
    // The sheet's own pull waits for this one, and this one always takes the touch.
    if (sheet) g.blocksExternalGesture(sheet.pan as RefObject<GestureType>);
    return g;
  }, [inset, sheet]);
  return (
    <GestureDetector gesture={gesture} touchAction="none">
      <View
        collapsable={false}
        style={style}
        onLayout={(e) => { live.current.w = e.nativeEvent.layout.width; live.current.h = e.nativeEvent.layout.height; }}
        accessible
        accessibilityRole="adjustable"
        accessibilityLabel={label}
        accessibilityValue={{ text: value }}
        accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
        onAccessibilityAction={(e) => onStep(e.nativeEvent.actionName === 'increment' ? 1 : -1)}
      >
        {children}
      </View>
    </GestureDetector>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: space[3] },
  swatch: { width: 46, height: 46, borderRadius: radius.full },
  knob: { position: 'absolute', width: KNOB, height: KNOB, marginLeft: -KNOB / 2, marginTop: -KNOB / 2, borderRadius: KNOB / 2, borderWidth: 4, borderColor: '#fff', boxShadow: '0 2px 8px rgba(0,0,0,0.5)' },
  preview: { backgroundColor: colors.bg, borderRadius: radius.lg, padding: 14, gap: 12, overflow: 'hidden' },
  blocks: { flexDirection: 'row', gap: 3 },
  block: { height: 48, borderRadius: 6, paddingHorizontal: 9, paddingTop: 7 },
  track: { height: 5, borderRadius: 3, backgroundColor: colors.ringTrack },
}));
