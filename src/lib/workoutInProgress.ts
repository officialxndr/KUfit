import { Alert } from 'react-native';
import { router } from 'expo-router';

import { useSessionStore } from '@/stores/sessionStore';

/** Call before starting a workout. If one is already going it offers to open that one, and returns true. */
export function workoutInProgress(): boolean {
  const { active, name } = useSessionStore.getState();
  if (!active) return false;
  Alert.alert('You have a workout going', `Finish or discard “${name || 'Workout'}” before you start another.`, [
    { text: 'Not now', style: 'cancel' },
    { text: 'Open it', onPress: () => router.push('/session') },
  ]);
  return true;
}
