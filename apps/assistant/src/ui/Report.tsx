// Report an answer: an optional note, then Send. Nothing is sent unless the person taps Send.

import { useEffect, useState } from 'react';
import { KeyboardAvoidingView, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { sendReport } from '../report';
import { NavBar, NavText, Section, Sheet } from './kit';
import { C, F, FONT } from './theme';

export type Reported = { question: string; answer: string; model: string };

export function Report({ item, onClose, onSent }: { item: Reported | null; onClose: () => void; onSent: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (item) { setNote(''); setError(''); setBusy(false); } }, [item]);

  async function send() {
    if (!item || busy) return;
    setBusy(true); setError('');
    try {
      await sendReport(item.question, item.answer, note, item.model);
      onSent();
    } catch (e: any) {
      setError(e?.message || 'Couldn’t send the report. Please try again.');
    } finally {
      setBusy(false);
    }
  }

  return (
    <Sheet open={!!item} onClose={onClose}>
      <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
        <NavBar left={<NavText title="Cancel" onPress={onClose} />} title="Report"
          right={<NavText title={busy ? 'Sending…' : 'Send'} bold disabled={busy} onPress={send} />} />
        <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={{ paddingTop: 12, paddingBottom: 30 }}>
          <Section header="What’s wrong? (optional)">
            <TextInput style={s.input} value={note} onChangeText={setNote} multiline autoFocus maxLength={1000}
              placeholder="For example: the answer is not true" placeholderTextColor={C.faint} />
          </Section>
          <Section header="Your question">
            <Text style={s.quote} numberOfLines={5}>{item?.question}</Text>
          </Section>
          <Section header="The answer" footer="This sends the question, the answer and your note to the MeiteiLon team. Phone numbers and email addresses are removed first.">
            <Text style={s.quote} numberOfLines={10}>{item?.answer}</Text>
          </Section>
          {!!error && <View style={{ marginHorizontal: 34 }}><Text style={s.error}>{error}</Text></View>}
        </ScrollView>
      </KeyboardAvoidingView>
    </Sheet>
  );
}

const s = StyleSheet.create({
  input: { minHeight: 96, maxHeight: 180, paddingHorizontal: 16, paddingVertical: 12, fontFamily: FONT, fontSize: 16.5,
    lineHeight: 25, color: C.label, textAlignVertical: 'top' },
  quote: { paddingHorizontal: 16, paddingVertical: 12, fontFamily: FONT, fontSize: 15.5, lineHeight: 24, color: C.secondary },
  error: { fontFamily: F.regular, fontSize: 14, lineHeight: 20, color: C.tint },
});
