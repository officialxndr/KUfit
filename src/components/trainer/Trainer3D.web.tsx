import { useEffect, useRef, useState } from 'react';
import { Asset } from 'expo-asset';

import { TRAINER_PAGE, loadMessage, playMessage, readMessage, type TrainerProps } from './page';

/** Browser version, used by the desktop preview. */
export default function Trainer3D({ exercise, playing, onReady, onUnavailable }: TrainerProps) {
  const frame = useRef<HTMLIFrameElement>(null);
  const [up, setUp] = useState(false);
  const cb = useRef({ onReady, onUnavailable });
  cb.current = { onReady, onUnavailable };

  useEffect(() => {
    const on = (e: MessageEvent) => {
      if (e.source !== frame.current?.contentWindow) return;
      readMessage(e.data, { ready: () => setUp(true), shown: () => cb.current.onReady(), missing: () => cb.current.onUnavailable() });
    };
    window.addEventListener('message', on);
    return () => window.removeEventListener('message', on);
  }, []);
  const send = (m: string) => frame.current?.contentWindow?.postMessage(m, '*');
  // eslint-disable-next-line react-hooks/exhaustive-deps
  useEffect(() => { if (up) send(loadMessage(exercise, playing)); }, [up, exercise.id]);
  useEffect(() => { if (up) send(playMessage(playing)); }, [up, playing]);

  return (
    <iframe
      ref={frame}
      src={Asset.fromModule(TRAINER_PAGE).uri}
      title={`3D demonstration of ${exercise.name}`}
      style={{ border: 0, width: '100%', height: '100%', background: 'transparent' }}
    />
  );
}
