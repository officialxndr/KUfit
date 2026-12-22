import { useState } from 'react';
import { Alert, View } from 'react-native';
import { useLocalSearchParams, useRouter } from 'expo-router';

import { FsText, Button, Segmented } from '@/components/ui';
import { FormPage, NameInput, TextField } from '@/components/ui/form';
import { useSettingsStore, type AiEndpoint } from '@/stores/settingsStore';
import { colors, space } from '@/theme/tokens';

const newId = () => Date.now().toString(36) + Math.random().toString(36).slice(2, 6);

/**
 * Add / edit one saved remote AI endpoint (Settings → AI vision → API/cloud). Each is
 * OpenAI-compatible (Ollama / LM Studio / OpenWebUI / OpenAI / OpenRouter) or Gemini, with
 * its own nickname / URL / key / model — so several can be kept and switched between.
 */
export default function AiEndpointEditor() {
  const router = useRouter();
  const { id } = useLocalSearchParams<{ id?: string }>();
  const profile = useSettingsStore((s) => s.profile);
  const setProfile = useSettingsStore((s) => s.setProfile);
  const existing = profile.aiEndpoints.find((e) => e.id === id);

  const [name, setName] = useState(existing?.name ?? '');
  const [kind, setKind] = useState<AiEndpoint['kind']>(existing?.kind ?? 'openai');
  const [baseUrl, setBaseUrl] = useState(existing?.baseUrl ?? '');
  const [apiKey, setApiKey] = useState(existing?.apiKey ?? '');
  const [model, setModel] = useState(existing?.model ?? '');

  const save = () => {
    if (!model.trim()) { Alert.alert('Which model?', 'Type the model’s name, for example qwen2.5vl or gemini-2.0-flash.'); return; }
    if (kind === 'openai' && !baseUrl.trim()) { Alert.alert('Where is it?', 'Type the address, ending in /v1.'); return; }
    if (kind === 'gemini' && !apiKey.trim()) { Alert.alert('Add your key', 'Enter your Google API key.'); return; }
    const ep: AiEndpoint = {
      id: existing?.id ?? newId(),
      name: name.trim() || (kind === 'gemini' ? 'Gemini' : 'My AI'),
      kind, baseUrl: baseUrl.trim(), apiKey: apiKey.trim(), model: model.trim(),
    };
    const list = existing ? profile.aiEndpoints.map((e) => (e.id === ep.id ? ep : e)) : [...profile.aiEndpoints, ep];
    setProfile({ aiEndpoints: list, aiActiveEndpointId: ep.id }); // saved endpoint becomes the active one
    router.back();
  };

  const remove = () => {
    if (!existing) return;
    Alert.alert('Delete this service?', `Remove "${existing.name}"?`, [
      { text: 'Cancel', style: 'cancel' },
      {
        text: 'Delete', style: 'destructive', onPress: () => {
          const list = profile.aiEndpoints.filter((e) => e.id !== existing.id);
          setProfile({ aiEndpoints: list, aiActiveEndpointId: profile.aiActiveEndpointId === existing.id ? (list[0]?.id ?? null) : profile.aiActiveEndpointId });
          router.back();
        },
      },
    ]);
  };

  const plain = { autoCapitalize: 'none', autoCorrect: false } as const;
  return (
    <FormPage title={existing ? 'Edit AI service' : 'Add AI service'} onClose={() => router.back()} footer={<Button title="Save" onPress={save} />}>
      <NameInput value={name} onChangeText={setName} placeholder="Name it" />
      <Segmented value={kind} onChange={setKind} options={[{ key: 'openai', label: 'OpenAI style' }, { key: 'gemini', label: 'Gemini' }]} style={{ marginTop: space[3] }} />
      <FsText variant="caption" style={{ marginTop: space[2], marginBottom: space[4] }}>
        {kind === 'openai'
          ? 'Ollama, LM Studio, OpenWebUI, OpenAI, OpenRouter, or anything else that speaks the OpenAI format. Pick a model that can see images.'
          : 'Get a free key at aistudio.google.com.'}
      </FsText>
      <View style={{ gap: space[3] }}>
        {kind === 'openai' && <TextField label="Address" value={baseUrl} onChangeText={setBaseUrl} placeholder="http://192.168.1.10:11434/v1" keyboardType="url" {...plain} />}
        <TextField label="Model" value={model} onChangeText={setModel} placeholder={kind === 'gemini' ? 'gemini-2.0-flash' : 'qwen2.5vl'} {...plain} />
        <TextField label={kind === 'gemini' ? 'API key' : 'API key, if it needs one'} value={apiKey} onChangeText={setApiKey} placeholder={kind === 'gemini' ? 'AIza…' : 'sk-…'} secureTextEntry {...plain} />
      </View>
      {existing && <Button title="Delete" variant="ghost" textColor={colors.danger} onPress={remove} style={{ marginTop: space[5] }} />}
    </FormPage>
  );
}
