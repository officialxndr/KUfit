import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';

import { Button, FsText } from '@/components/ui';
import { clearLoggedData, loadDemoData } from '@/lib/demoSeed';
import { fireDiagnosticHaptic } from '@/lib/haptics';
import { sendTestNotification } from '@/lib/reminders';
import { useDevStore } from '@/stores/devStore';
import { space } from '@/theme/tokens';

/** Development builds only. */
export function DevPage() {
  const router = useRouter();
  const setDevMode = useDevStore((s) => s.setDevMode);
  const [busy, setBusy] = useState(false);
  const run = (fn: () => void, done: string) => {
    setBusy(true);
    // Let the spinner paint before the synchronous SQLite work.
    setTimeout(() => {
      try { fn(); Alert.alert('Demo data', done); }
      catch (e) { Alert.alert('Demo data', String(e)); }
      finally { setBusy(false); }
    }, 60);
  };
  const clear = () => Alert.alert('Clear logged data?', 'Food, workouts, weigh-ins and measurements go. Profile, goals and theme stay.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Clear', style: 'destructive', onPress: () => run(clearLoggedData, 'Cleared.') },
  ]);
  const buzz = async () => {
    try { await fireDiagnosticHaptic(); Alert.alert('Sent', 'Felt nothing? Check System Haptics in iOS Settings, Low Power Mode, and that the app is in front.'); }
    catch (e) { Alert.alert('The haptics module isn’t responding', `Rebuild the app.\n\n${String(e)}`); }
  };
  const notify = async () => {
    const r = await sendTestNotification();
    Alert.alert('Test notification', r === 'sent' ? 'Arrives in about 2 seconds. Lock the screen to see it there too.' : r === 'denied' ? 'Notifications are off for Hale in the phone’s settings.' : 'Needs a native build.');
  };
  return (
    <View style={{ gap: space[2] }}>
      <FsText variant="body" style={{ marginBottom: space[2] }}>Sample data replaces everything logged with about 10 weeks of made-up activity.</FsText>
      <Button title="Load sample data" onPress={() => run(loadDemoData, 'Loaded.')} loading={busy} disabled={busy} />
      <Button title="Clear logged data" variant="soft" onPress={clear} disabled={busy} />
      <Button title="Test haptics" variant="soft" onPress={buzz} />
      <Button title="Test notification" variant="soft" onPress={notify} />
      <Button title="Hide developer tools" variant="ghost" onPress={() => { setDevMode(false); router.back(); }} />
    </View>
  );
}
