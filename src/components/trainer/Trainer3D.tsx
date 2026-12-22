import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { Asset } from 'expo-asset';
import { Gesture, GestureDetector, type GestureTouchEvent } from 'react-native-gesture-handler';
import { runOnJS } from 'react-native-reanimated';
import { WebView } from 'react-native-webview';

import { TRAINER_PAGE, loadMessage, playMessage, readMessage, touchMessage, type Finger, type TrainerProps } from './page';

/** The 3D figure doing the exercise. See `Trainer3D.web.tsx` for the browser version. */
export default function Trainer3D({ exercise, playing, onReady, onUnavailable }: TrainerProps) {
  const view = useRef<WebView>(null);
  const [uri, setUri] = useState<string | null>(null);
  const [up, setUp] = useState(false);
  const cb = useRef({ onReady, onUnavailable });
  cb.current = { onReady, onUnavailable };

  useEffect(() => {
    let live = true;
    Asset.fromModule(TRAINER_PAGE).downloadAsync()
      .then((a) => { if (!live) return; if (a.localUri) setUri(a.localUri); else cb.current.onUnavailable(); })
      .catch(() => { if (live) cb.current.onUnavailable(); });
    return () => { live = false; };
  }, []);

  useEffect(() => {
    if (up) view.current?.postMessage(loadMessage(exercise, playing));
    // `playing` has its own message below; reloading for it would restart the rep.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [up, exercise.id]);
  useEffect(() => { if (up) view.current?.postMessage(playMessage(playing)); }, [up, playing]);

  // Sent once per frame at most, but never late when a finger lands or lifts.
  const held = useRef({ ids: '', fingers: [] as Finger[], frame: 0 });
  const turn = useCallback((fingers: Finger[]) => {
    const h = held.current;
    const send = () => { h.frame = 0; view.current?.postMessage(touchMessage(h.fingers)); };
    const ids = fingers.map((f) => f[0]).join();
    if (ids !== h.ids && h.frame) { cancelAnimationFrame(h.frame); send(); }
    h.fingers = fingers;
    if (ids !== h.ids) { h.ids = ids; send(); } else if (!h.frame) h.frame = requestAnimationFrame(send);
  }, []);
  useEffect(() => () => cancelAnimationFrame(held.current.frame), []);

  // The figure claims a touch the moment it lands. Waiting to see where the finger goes let the
  // page, the bottom sheet or iOS's own pull-to-close take the drag first.
  const drag = useMemo(() => {
    const down = (e: GestureTouchEvent, lifted: boolean): Finger[] => {
      'worklet';
      const gone = lifted ? e.changedTouches.map((t) => t.id) : [];
      return e.allTouches.filter((t) => !gone.includes(t.id)).map((t) => [t.id, t.x, t.y]);
    };
    return Gesture.Manual()
      .shouldCancelWhenOutside(false)
      .onTouchesDown((e, state) => { state.activate(); runOnJS(turn)(down(e, false)); })
      .onTouchesMove((e) => { runOnJS(turn)(down(e, false)); })
      .onTouchesUp((e, state) => { const left = down(e, true); runOnJS(turn)(left); if (!left.length) state.end(); })
      .onTouchesCancelled((_, state) => { runOnJS(turn)([]); state.end(); })
      .onFinalize(() => { runOnJS(turn)([]); });
  }, [turn]);

  if (!uri) return null;
  return (
    <View style={styles.view}>
    <WebView
      ref={view}
      source={{ uri }}
      originWhitelist={['file://*']}
      allowFileAccess
      allowingReadAccessToURL={uri}
      onMessage={(e) => readMessage(e.nativeEvent.data, { ready: () => setUp(true), shown: () => cb.current.onReady(), missing: () => cb.current.onUnavailable() })}
      onError={() => cb.current.onUnavailable()}
      // The system can drop a background page to save memory; start it again when that happens.
      onContentProcessDidTerminate={() => { setUp(false); view.current?.reload(); }}
      onRenderProcessGone={() => cb.current.onUnavailable()}
      style={styles.view}
      containerStyle={styles.view}
      scrollEnabled={false}
      bounces={false}
      overScrollMode="never"
      showsHorizontalScrollIndicator={false}
      showsVerticalScrollIndicator={false}
      setSupportMultipleWindows={false}
      textInteractionEnabled={false}
      accessibilityLabel={`3D demonstration of ${exercise.name}`}
    />
    <GestureDetector gesture={drag}><View style={StyleSheet.absoluteFill} collapsable={false} /></GestureDetector>
    </View>
  );
}

const styles = StyleSheet.create({ view: { flex: 1, backgroundColor: 'transparent' } });
