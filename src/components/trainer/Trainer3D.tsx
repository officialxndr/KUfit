import { useEffect, useRef, useState } from 'react';
import { StyleSheet } from 'react-native';
import { Asset } from 'expo-asset';
import { WebView } from 'react-native-webview';

import { TRAINER_PAGE, loadMessage, playMessage, readMessage, type TrainerProps } from './page';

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

  if (!uri) return null;
  return (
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
  );
}

const styles = StyleSheet.create({ view: { flex: 1, backgroundColor: 'transparent' } });
