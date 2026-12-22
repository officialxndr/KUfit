import { useLocalSearchParams, useRouter } from 'expo-router';

import { GoalsEditor, type GoalTab } from '@/components/GoalsEditor';
import { FormPage } from '@/components/ui/form';

/** All goals. `?tab=` picks where it opens. */
export default function Goals() {
  const router = useRouter();
  const { tab } = useLocalSearchParams<{ tab?: GoalTab }>();
  return (
    <FormPage title="Goals" onClose={() => router.back()}>
      <GoalsEditor initialTab={tab} />
    </FormPage>
  );
}
