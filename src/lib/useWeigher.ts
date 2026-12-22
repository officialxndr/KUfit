import { useEffect, useRef, useState } from 'react';

import { getMeta, setMeta } from '@/lib/db';
import { useScale, type UseScale } from '@/lib/scales/useScale';

export interface Weigher {
  scale: UseScale;
  /** Typing the weight instead of using a scale. */
  typing: boolean;
  setTyping: (on: boolean) => void;
  typed: string;
  type: (text: string) => void;
  /** What's on the scale, or what was typed. Null when there is no weight yet. */
  grams: number | null;
  /** Start again from nothing: zeroes the scale and empties the typed number. */
  zero: () => void;
  demo: boolean;
  startDemo: () => void;
}

/** After zeroing, a scale can send the old weight once or twice more. Ignore it for at least this long… */
const LAG_MS = 500;
/** …and until it reads about zero, but never longer than this. */
const HOLD_MS = 1600;

/**
 * One weight, from a Bluetooth scale or typed in. After `zero()` the old weight is ignored until the
 * scale has caught up, so the next ingredient never flashes "over" with the last one's grams.
 * `pour` is what the demo scale pours to.
 */
export function useWeigher(active: boolean, pour: number): Weigher {
  const [demo, setDemo] = useState(false);
  const [typing, setTypingState] = useState(() => getMeta('weighTyping') === '1');
  const [typed, setTyped] = useState('');
  const [hold, setHold] = useState<'no' | 'lag' | 'settle'>('no');
  const scale = useScale({ simulate: demo, pour });
  const on = active && !typing;

  useEffect(() => {
    if (!on) return;
    scale.start();
    return () => scale.stop();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [on, demo]);

  const raw = scale.reading?.grams ?? null;
  const timers = useRef<ReturnType<typeof setTimeout>[]>([]);
  useEffect(() => { if (hold === 'settle' && raw != null && Math.abs(raw) < 5) setHold('no'); }, [hold, raw]);
  useEffect(() => () => timers.current.forEach(clearTimeout), []);

  const zero = () => {
    setTyped('');
    if (typing) return;
    scale.tare();
    setHold('lag');
    timers.current.forEach(clearTimeout);
    timers.current = [setTimeout(() => setHold('settle'), LAG_MS), setTimeout(() => setHold('no'), HOLD_MS)];
  };
  const setTyping = (next: boolean) => {
    setMeta('weighTyping', next ? '1' : '0');
    setTyped('');
    setTypingState(next);
  };

  const n = Number(typed);
  const grams = typing ? (typed && n >= 0 ? n : null) : scale.status !== 'connected' || raw == null ? null : hold !== 'no' ? 0 : raw;
  return {
    scale, typing, setTyping, typed, grams, zero, demo,
    type: (t) => setTyped(t.replace(',', '.').replace(/[^0-9.]/g, '').replace(/(\..*)\./g, '$1')),
    startDemo: () => setDemo(true),
  };
}
