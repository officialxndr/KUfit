import { useCallback, useState } from 'react';
import { View, Alert } from 'react-native';
import { useRouter, useLocalSearchParams, useFocusEffect } from 'expo-router';
import { Trash2 } from 'lucide-react-native';

import { FsText, Button, IconButton, Row, Segmented } from '@/components/ui';
import { FormPage, NameInput, TextField } from '@/components/ui/form';
import { isoLocalDay, shortDate } from '@/lib/date';
import { feedbackRepo, type FeedbackEntry, type FeedbackType } from '@/lib/repositories/FeedbackRepo';
import { submitFeedback, FEEDBACK_EMAIL } from '@/lib/feedback';
import { haptic } from '@/lib/haptics';
import { space } from '@/theme/tokens';

type Tab = 'bug' | 'feature' | 'mine';

export default function FeedbackScreen() {
  const router = useRouter();
  const params = useLocalSearchParams<{ type?: string }>();
  const [tab, setTab] = useState<Tab>(params.type === 'feature' ? 'feature' : params.type === 'mine' ? 'mine' : 'bug');
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const [steps, setSteps] = useState('');
  const [submitting, setSubmitting] = useState(false);
  const [history, setHistory] = useState<FeedbackEntry[]>([]);

  const refresh = useCallback(() => setHistory(feedbackRepo.list()), []);
  useFocusEffect(refresh);

  const submit = async (type: FeedbackType) => {
    if (!title.trim()) {
      Alert.alert('Add a title', `One line about the ${type === 'bug' ? 'bug' : 'idea'} is enough.`);
      return;
    }
    setSubmitting(true);
    const ok = await submitFeedback({ type, title, body, steps: type === 'bug' ? steps : undefined });
    setSubmitting(false);
    refresh();
    if (ok) {
      haptic.success();
      setTitle(''); setBody(''); setSteps('');
      Alert.alert('Thanks!', 'Your mail app is open with everything filled in. Tap send there and it’s on its way.');
    } else {
      Alert.alert('No mail app', `Couldn’t open a mail app. Please email me at ${FEEDBACK_EMAIL} — your draft is saved under “Mine”.`);
    }
  };

  const idea = tab === 'feature';
  return (
    <FormPage
      title="Feedback"
      onClose={() => router.back()}
      footer={tab === 'mine' ? undefined : <Button title={idea ? 'Send idea' : 'Send report'} onPress={() => submit(idea ? 'feature' : 'bug')} loading={submitting} />}
    >
      <Segmented value={tab} onChange={setTab} options={[{ key: 'bug', label: 'A bug' }, { key: 'feature', label: 'An idea' }, { key: 'mine', label: 'Sent' }]} />
      {tab === 'mine' ? (
        <View style={{ marginTop: space[3] }}>
          {history.length === 0 && <FsText variant="body" style={{ marginTop: space[3] }}>What you send is kept here, so you can look back at it.</FsText>}
          {history.map((f, i) => (
            <Row
              key={f.id}
              first={i === 0}
              title={f.title}
              sub={`${f.type === 'bug' ? 'Bug' : 'Idea'}, ${shortDate(isoLocalDay(new Date(f.createdAt)))}${f.status === 'sent' ? '' : ', not sent yet'}`}
              right={<IconButton icon={Trash2} label="Delete" size={36} onPress={() => { feedbackRepo.remove(f.id); refresh(); }} />}
            />
          ))}
        </View>
      ) : (
        <View style={{ gap: space[3], marginTop: space[3] }}>
          <NameInput value={title} onChangeText={setTitle} placeholder={idea ? 'What’s your idea?' : 'What went wrong?'} style={{ fontSize: 28 }} />
          <TextField value={body} onChangeText={setBody} placeholder={idea ? 'What should it do, and how would it help?' : 'What happened, and what did you expect?'} multiline />
          {!idea && <TextField value={steps} onChangeText={setSteps} placeholder="How can I make it happen too? (optional)" multiline />}
          <FsText variant="caption">
            {idea ? '' : 'On TestFlight, a screenshot is the fastest way: it asks right away if you want to send it to me. '}
            Your mail app opens with everything filled in, and nothing is sent until you tap send. You can also write to {FEEDBACK_EMAIL}.
          </FsText>
        </View>
      )}
    </FormPage>
  );
}
