import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useRouter } from 'expo-router';

import { BottomSheet } from '@/components/BottomSheet';
import { SwipeToConfirm } from '@/components/SwipeToConfirm';
import { Button, FsText, SectionHeader } from '@/components/ui';
import { SwitchRow } from '@/components/ui/form';
import { importFromUri, wipeAllData, writeAndShareBackup } from '@/lib/backup';
import { useRefreshStore } from '@/stores/refreshStore';
import { colors, space } from '@/theme/tokens';

export function DataPage() {
  const router = useRouter();
  const [busy, setBusy] = useState(false);
  const [wipeOpen, setWipeOpen] = useState(false);
  const [ack, setAck] = useState(false);

  const onExport = () => { writeAndShareBackup().catch((e) => Alert.alert('The backup wasn’t saved', String(e))); };
  const run = async (uri: string, mode: 'replace' | 'merge') => {
    setBusy(true);
    try {
      await importFromUri(uri, mode);
      useRefreshStore.getState().bump();
      Alert.alert('Done', mode === 'replace' ? 'Your backup is back.' : 'Everything from the backup was added.');
    } catch (e) {
      Alert.alert('That didn’t work', String(e));
    } finally { setBusy(false); }
  };
  const onImport = async () => {
    let picker: typeof import('expo-document-picker');
    try { picker = await import('expo-document-picker'); }
    catch { Alert.alert('Not in this version', 'This version of the app can’t open backup files.'); return; }
    try {
      const res = await picker.getDocumentAsync({ type: ['application/json', 'public.json', '*/*'], copyToCacheDirectory: true });
      if (res.canceled || !res.assets?.[0]) return;
      const uri = res.assets[0].uri;
      Alert.alert('How should it go in?', 'Add keeps what’s here and puts the backup next to it. Replace starts over from the backup.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Add', onPress: () => run(uri, 'merge') },
        {
          text: 'Replace', style: 'destructive',
          onPress: () => Alert.alert('Replace everything?', 'What’s on this phone now will be deleted. You can’t undo this.', [
            { text: 'Cancel', style: 'cancel' },
            { text: 'Replace', style: 'destructive', onPress: () => run(uri, 'replace') },
          ]),
        },
      ]);
    } catch (e) {
      Alert.alert('That file didn’t open', String(e));
    }
  };
  const onWipe = () => {
    setWipeOpen(false);
    setAck(false);
    try { wipeAllData(); router.replace('/onboarding'); }
    catch (e) { Alert.alert('That didn’t work', String(e)); }
  };

  return (
    <View style={{ gap: space[8] }}>
      <View style={{ gap: space[2] }}>
        <FsText variant="display">It all lives on this phone</FsText>
        <FsText variant="body" style={{ color: colors.muted, marginBottom: space[3] }}>
          So keep a backup somewhere else. It’s one file with everything in it, and it works on a new phone too.
        </FsText>
        <Button title="Save a backup" onPress={onExport} disabled={busy} />
        <Button title="Open a backup" variant="soft" onPress={onImport} loading={busy} disabled={busy} />
      </View>
      <View>
        <SectionHeader title="Start over" />
        <Button title="Erase everything" variant="soft" textColor={colors.danger} onPress={() => { setAck(false); setWipeOpen(true); }} disabled={busy} />
      </View>

      <BottomSheet visible={wipeOpen} onClose={() => setWipeOpen(false)}>
        <FsText variant="h1">Erase everything?</FsText>
        <FsText variant="body" style={{ color: colors.muted, marginVertical: space[2] }}>
          Food, workouts, weigh-ins, measurements, recipes, goals and your profile. You can’t undo this, so save a backup first if you might want any of it.
        </FsText>
        <SwitchRow first title="I understand it’s gone for good" value={ack} onValueChange={setAck} />
        <View style={{ marginTop: space[3], gap: space[2] }}>
          <SwipeToConfirm label="Slide to erase" disabled={!ack} onConfirm={onWipe} />
          <Button title="Keep my data" variant="ghost" onPress={() => setWipeOpen(false)} />
        </View>
      </BottomSheet>
    </View>
  );
}
