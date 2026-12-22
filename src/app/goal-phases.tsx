import { useRouter } from 'expo-router';

import { GoalPhasesPanel } from '@/components/GoalPhasesPanel';

/** Standalone route wrapper around the shared Goal Phases editor. */
export default function GoalPhasesScreen() {
  const router = useRouter();
  return (
    <GoalPhasesPanel onBack={() => router.back()} />
  );
}
