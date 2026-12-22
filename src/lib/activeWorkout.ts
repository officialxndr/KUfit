import { AppState } from 'react-native';

import { db, getMeta, setMeta } from '@/lib/db';
import { useSessionStore } from '@/stores/sessionStore';

/**
 * Keeps a copy of the workout in progress on disk, so it survives the phone closing the app.
 * `restoreActiveWorkout()` runs once at launch, right after the database opens, and from then on
 * every change is written back (at most every `EVERY` ms, and always when the app is left).
 */
const KEY = 'activeWorkout';
const EVERY = 400;
/** Left alone this long, a workout is taken to have ended at its last change, not when it's finished. */
const IDLE = 2 * 60 * 60 * 1000;

const FIELDS = ['sessionLocalId', 'name', 'startedAt', 'exercises', 'counter'] as const;
type Session = ReturnType<typeof useSessionStore.getState>;
type Saved = Pick<Session, (typeof FIELDS)[number]> & { savedAt: number };

let touchedAt = 0;
let wroteAt = 0;
let timer: ReturnType<typeof setTimeout> | null = null;
let watching = false;

function write(): void {
  if (timer) { clearTimeout(timer); timer = null; }
  wroteAt = Date.now();
  const s = useSessionStore.getState();
  try {
    if (!s.active) { setMeta(KEY, ''); return; }
    const saved: Saved = { sessionLocalId: s.sessionLocalId, name: s.name, startedAt: s.startedAt, exercises: s.exercises, counter: s.counter, savedAt: touchedAt };
    setMeta(KEY, JSON.stringify(saved));
  } catch (e) {
    if (__DEV__) console.warn('[activeWorkout] save failed:', e);
  }
}

/** When the workout ended: now, unless it sat untouched for hours (the phone closed the app, or it was forgotten). */
export function workoutEndedAt(): Date {
  const now = Date.now();
  return new Date(touchedAt > 0 && now - touchedAt > IDLE ? touchedAt : now);
}

/** Bring back a workout that was in progress when the app closed, then keep saving. True if there was one. */
export function restoreActiveWorkout(): boolean {
  let restored = false;
  try {
    const saved = JSON.parse(getMeta(KEY) || 'null') as Saved | null;
    if (saved?.sessionLocalId && Array.isArray(saved.exercises) && !useSessionStore.getState().active) {
      // Already finished, or its data was wiped or replaced since: nothing to pick up.
      const row = db.getFirstSync(`SELECT 1 FROM workout_sessions WHERE localId = ? AND finishedAt IS NULL`, [saved.sessionLocalId]);
      if (row) {
        const { savedAt, ...session } = saved;
        useSessionStore.setState({ ...session, active: true, pendingSuperset: null });
        touchedAt = savedAt;
        restored = true;
      } else setMeta(KEY, '');
    }
  } catch (e) {
    if (__DEV__) console.warn('[activeWorkout] restore failed:', e);
  }
  if (!watching) {
    watching = true;
    useSessionStore.subscribe((s, before) => {
      if (s.active === before.active && FIELDS.every((k) => s[k] === before[k])) return;
      touchedAt = Date.now();
      // Starting, finishing and discarding must stick right away.
      if (s.active !== before.active || touchedAt - wroteAt >= EVERY) write();
      else timer ??= setTimeout(write, EVERY);
    });
    AppState.addEventListener('change', (state) => { if (state !== 'active' && timer) write(); });
  }
  return restored;
}
