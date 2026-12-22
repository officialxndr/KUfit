import { useState } from 'react';
import { View } from 'react-native';
import { useRouter } from 'expo-router';
import * as Device from 'expo-device';

import { Button, FsText, SectionHeader } from '@/components/ui';
import { ChoiceRow, SwitchRow } from '@/components/ui/form';
import { Meter } from '@/components/mono';
import { AI_ENABLED, DEVICE_AI_SUPPORT } from '@/lib/aiConfig';
import { appleAiProblem, useAppleAiStatus } from '@/lib/llm/appleAi';
import { cancelDownload, deleteModel, downloadModel, isModelReady, modelDiskBytes, useModelDownload } from '@/lib/llm/modelManager';
import { getModel, MODELS } from '@/lib/llm/models';
import { ensureRemoteAiConsent } from '@/lib/llm/remoteConsent';
import { useSettingsStore } from '@/stores/settingsStore';
import { colors, space } from '@/theme/tokens';

/** Who reads food labels and guesses meals: nobody, the phone, or a service you connect. */
export function AiPage() {
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const provider = profile.aiProvider;
  const apple = useAppleAiStatus();
  const hasApple = apple.state !== 'missing' && apple.state !== 'unsupported';
  const pick = async (key: typeof provider) => {
    if (key === 'remote' && !(await ensureRemoteAiConsent())) return;
    setProfile({ aiProvider: key });
  };
  return (
    <View style={{ gap: space[5] }}>
      <FsText variant="display">Let it read labels and guess meals</FsText>
      <View>
        <ChoiceRow first title="Off" sub="Labels still scan with the basic reader" selected={provider === 'off' || (provider === 'apple' && !hasApple)} onPress={() => pick('off')} />
        {hasApple && (
          <ChoiceRow
            title="Apple Intelligence"
            sub={appleAiProblem(apple.state) ?? (apple.photos ? 'Built into your iPhone. Nothing to download, and photos stay on it.' : 'Built into your iPhone. Reads labels now, and guesses meals from iOS 27.')}
            selected={provider === 'apple'}
            onPress={() => pick('apple')}
          />
        )}
        {AI_ENABLED && <ChoiceRow title="A downloaded model" sub="Also stays on your phone, but takes up a few GB" selected={provider === 'device'} onPress={() => pick('device')} />}
        <ChoiceRow title="Your own service" sub="Photos go to the service you connect" selected={provider === 'remote'} onPress={() => pick('remote')} />
      </View>
      {apple.state === 'unsupported' && <FsText variant="caption">Apple Intelligence isn’t offered here. {appleAiProblem(apple.state)}</FsText>}
      {AI_ENABLED && provider === 'device' && <OnPhone />}
      {provider === 'remote' && <Services />}
    </View>
  );
}

function OnPhone() {
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const dl = useModelDownload();
  const [, bump] = useState(0); // deleting a model doesn't touch any store
  const ramGB = Device.totalMemory ? Device.totalMemory / 1e9 : null;
  const model = getModel(profile.aiModelId);
  const ready = model ? isModelReady(model) : false;
  const downloading = !!model && dl.modelId === model.id;
  const lowRam = !!model && ramGB != null && ramGB + 0.5 < model.minRamGB;
  return (
    <View style={{ gap: space[4] }}>
      <FsText variant="body" style={{ color: colors.muted }}>Photos never leave your phone. {DEVICE_AI_SUPPORT}</FsText>
      <View>
        {MODELS.map((m, i) => (
          <ChoiceRow
            key={m.id}
            first={i === 0}
            title={m.label}
            sub={`${m.description} ${isModelReady(m) ? `Uses ${(modelDiskBytes(m) / 1e9).toFixed(1)} GB.` : `Downloads ${m.sizeLabel}.`}`}
            selected={profile.aiModelId === m.id}
            onPress={() => setProfile({ aiModelId: m.id })}
          />
        ))}
      </View>
      {lowRam && <FsText variant="caption" style={{ color: colors.warning }}>Your phone has about {ramGB!.toFixed(0)} GB of memory and this one likes {model!.minRamGB}. It may be slow or not start.</FsText>}
      {downloading ? (
        <View style={{ gap: space[2] }}>
          <Meter value={dl.progress} />
          <FsText variant="caption">{Math.round(dl.progress * 100)}% downloaded</FsText>
          <Button title="Stop" variant="soft" onPress={() => cancelDownload()} />
        </View>
      ) : ready ? (
        <View style={{ gap: space[3] }}>
          {model!.reasoning === 'optional' && <SwitchRow first title="Think it through" sub="Better on crowded labels, but slower" value={profile.aiThinking} onValueChange={(v) => setProfile({ aiThinking: v })} />}
          <Button title="Delete the download" variant="soft" onPress={() => { deleteModel(model!); bump((n) => n + 1); }} />
        </View>
      ) : model ? (
        <View style={{ gap: space[2] }}>
          <Button title={`Download, ${model.sizeLabel}`} onPress={() => downloadModel(model)} />
          <FsText variant="caption">Best on Wi-Fi. It keeps going while you do other things.</FsText>
        </View>
      ) : null}
      {dl.error && <FsText variant="caption" style={{ color: colors.warning }}>The download stopped. Check your connection and try again.</FsText>}
    </View>
  );
}

function Services() {
  const router = useRouter();
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  return (
    <View>
      <FsText variant="body" style={{ color: colors.muted, marginBottom: space[3] }}>
        Photos go to the service you pick. Gemini works, and anything that speaks the OpenAI format: Ollama, LM Studio, OpenWebUI, OpenRouter.
      </FsText>
      {profile.aiEndpoints.length > 0 && <SectionHeader title="Your services" />}
      {profile.aiEndpoints.map((ep, i) => (
        <ChoiceRow
          key={ep.id}
          first={i === 0}
          title={ep.name || 'No name'}
          sub={ep.model || 'No model picked'}
          selected={ep.id === profile.aiActiveEndpointId}
          onPress={() => setProfile({ aiActiveEndpointId: ep.id })}
          action={<Button small variant="ghost" title="Edit" onPress={() => router.push({ pathname: '/ai-endpoint', params: { id: ep.id } })} />}
        />
      ))}
      <Button title="Add a service" variant={profile.aiEndpoints.length ? 'soft' : 'primary'} onPress={() => router.push('/ai-endpoint')} style={{ marginTop: space[3] }} />
    </View>
  );
}
