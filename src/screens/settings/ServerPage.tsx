import { useState } from 'react';
import { Alert, View } from 'react-native';

import { Button, FsText } from '@/components/ui';
import { TextField } from '@/components/ui/form';
import { restoreFromServer, syncNow, testServerConnection } from '@/lib/sync';
import { useRefreshStore } from '@/stores/refreshStore';
import { useServerStore } from '@/stores/serverStore';
import { colors, space } from '@/theme/tokens';

/** Optional Hale Hub. Backing up only uploads; restoring is the one path that writes to the phone. */
export function ServerPage() {
  const server = useServerStore();
  const [url, setUrl] = useState(server.serverUrl ?? '');
  const [token, setToken] = useState(server.accessToken ?? '');
  const [busy, setBusy] = useState<'test' | 'sync' | 'restore' | null>(null);

  const connect = async () => {
    setBusy('test');
    const res = await testServerConnection(url);
    setBusy(null);
    if (res.ok) server.setServer(url.trim().replace(/\/+$/, ''), token.trim());
    Alert.alert(res.ok ? 'Connected' : 'No luck yet', res.message);
  };
  const backUp = async () => {
    setBusy('sync');
    const res = await syncNow();
    setBusy(null);
    Alert.alert(res.ok ? 'Backed up' : 'That didn’t work', res.message);
  };
  const run = async (mode: 'replace' | 'merge') => {
    setBusy('restore');
    const res = await restoreFromServer(mode);
    if (res.ok) useRefreshStore.getState().bump();
    setBusy(null);
    Alert.alert(res.ok ? 'Done' : 'That didn’t work', res.message);
  };
  const restore = () => Alert.alert('Bring back the last backup?', 'Add keeps what’s here and fills in what’s missing. Replace starts over from the backup.', [
    { text: 'Cancel', style: 'cancel' },
    { text: 'Add', onPress: () => run('merge') },
    {
      text: 'Replace', style: 'destructive',
      onPress: () => Alert.alert('Replace everything?', 'What’s on this phone now will be deleted. You can’t undo this.', [
        { text: 'Cancel', style: 'cancel' },
        { text: 'Replace', style: 'destructive', onPress: () => run('replace') },
      ]),
    },
  ]);

  return (
    <View style={{ gap: space[4] }}>
      <FsText variant="body" style={{ color: colors.muted }}>
        Optional. Hale Hub is an add-on for Home Assistant that keeps a copy of your data and lets your own AI read it. Backing up never changes anything on this phone.
      </FsText>
      <TextField label="Address" value={url} onChangeText={setUrl} placeholder="http://homeassistant.local:8126" autoCapitalize="none" autoCorrect={false} keyboardType="url" />
      <TextField label="Access token" value={token} onChangeText={setToken} placeholder="From the add-on’s settings" autoCapitalize="none" autoCorrect={false} secureTextEntry />
      <Button title={server.serverUrl ? 'Save and test' : 'Connect'} variant={server.serverUrl ? 'soft' : 'primary'} onPress={connect} loading={busy === 'test'} disabled={!!busy || !url.trim()} />
      {!!server.serverUrl && (
        <View style={{ gap: space[2], marginTop: space[3] }}>
          <Button title="Back up now" onPress={backUp} loading={busy === 'sync'} disabled={!!busy} />
          <Button title="Restore from the server" variant="soft" onPress={restore} loading={busy === 'restore'} disabled={!!busy} />
          <Button title="Disconnect" variant="ghost" onPress={() => { server.clearServer(); setUrl(''); setToken(''); }} disabled={!!busy} />
          {!!server.lastSyncedAt && (
            <FsText variant="caption" style={{ textAlign: 'center' }}>
              Last backup {new Date(server.lastSyncedAt).toLocaleString(undefined, { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })}
            </FsText>
          )}
        </View>
      )}
    </View>
  );
}
