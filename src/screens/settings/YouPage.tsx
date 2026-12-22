import { useMemo } from 'react';
import { Alert, Image, Pressable, StyleSheet, View } from 'react-native';
import { Camera } from 'lucide-react-native';

import { DateField } from '@/components/DateField';
import { HeightField } from '@/components/HeightField';
import { FsText, Segmented } from '@/components/ui';
import { NameInput } from '@/components/ui/form';
import { pickAvatar, resolveAvatarUri } from '@/lib/avatar';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, radius, space, themedStyles } from '@/theme/tokens';

export function YouPage() {
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const avatarUri = useMemo(() => resolveAvatarUri(profile.avatarUri), [profile.avatarUri]);
  const changeAvatar = async () => {
    const uri = await pickAvatar();
    if (uri) setProfile({ avatarUri: uri });
    else if (!avatarUri) Alert.alert('No photo picked', 'If nothing opened, allow photos for Hale in your phone’s settings.');
  };
  return (
    <View style={{ gap: space[5] }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: space[4] }}>
        <Pressable onPress={changeAvatar} accessibilityRole="button" accessibilityLabel={avatarUri ? 'Change your photo' : 'Add a photo'}>
          {avatarUri ? <Image source={{ uri: avatarUri }} style={styles.photo} /> : <View style={[styles.photo, styles.blank]}><Camera color={colors.muted} size={26} strokeWidth={1.6} /></View>}
        </Pressable>
        <NameInput value={profile.name ?? ''} onChangeText={(t) => setProfile({ name: t || null })} placeholder="Your name" autoCapitalize="words" style={{ flex: 1, minWidth: 0 }} />
      </View>
      <View style={{ gap: 6 }}>
        <FsText variant="caption">Height</FsText>
        <HeightField valueCm={profile.heightCm} onChange={(cm) => setProfile({ heightCm: cm })} system={profile.unitSystem} />
      </View>
      <View style={{ gap: 6 }}>
        <FsText variant="caption">Birthday</FsText>
        <DateField value={profile.birthDate ?? null} onChange={(v) => setProfile({ birthDate: v })} placeholder="Pick a date" minYear={1900} maxYear={new Date().getFullYear()} mode="cascade" />
      </View>
      <View style={{ gap: 6 }}>
        <FsText variant="caption">Sex</FsText>
        <Segmented value={profile.sex ?? ''} onChange={(sex) => sex && setProfile({ sex })} options={[{ key: 'MALE', label: 'Male' }, { key: 'FEMALE', label: 'Female' }, { key: 'OTHER', label: 'Other' }]} />
      </View>
      <FsText variant="caption">These only feed the calorie and body fat math. They stay on this phone.</FsText>
    </View>
  );
}

const styles = themedStyles(() => StyleSheet.create({
  photo: { width: 84, height: 84, borderRadius: radius.full, backgroundColor: colors.surface },
  blank: { alignItems: 'center', justifyContent: 'center' },
}));
