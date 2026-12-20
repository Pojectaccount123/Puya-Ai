// The one-time note on what is sent to Google, "Report this answer", and the full-screen sheet they share.

import { useEffect, useState, type ReactNode } from 'react';
import { KeyboardAvoidingView, Linking, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { sendReport } from '../report';
import { Mark } from './parts';
import { base, C, FONT } from './theme';

export const PRIVACY_URL = 'https://chingkheinganba-meiteilon-ai.static.hf.space/assistant-privacy.html';

// On Android the sheet fills the screen, status bar included, and a modal does not always report that
// inset: keep the content below the status bar either way.
export function Sheet({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const top = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0);
  return <View style={[s.sheet, { paddingTop: 18 + top, paddingBottom: insets.bottom }]}>{children}</View>;
}

// Shown once, before the first question: what goes to Google and what stays on the phone.
export function Welcome({ open, onAgree }: { open: boolean; onAgree: () => void }) {
  return (
    <Modal visible={open} animationType="fade" onRequestClose={() => {}} statusBarTranslucent>
      <SafeAreaProvider>
        <Sheet>
          <ScrollView contentContainerStyle={{ paddingBottom: 24 }}>
            <View style={{ alignItems: 'center', marginTop: 12, marginBottom: 18 }}>
              <Mark size={64} />
              <Text style={s.title}>MeiteiLon Assistant</Text>
              <Text style={s.lead}>Ask anything in Manipuri, out loud or by typing. Answers come from Google Gemini and are
                read out in a Manipuri voice.</Text>
            </View>
            {[
              ['On your phone', 'Speech recognition and the voice run on this phone. Your voice recordings never leave it.'],
              ['Sent to Google', 'The words of your questions, and of this conversation, are sent to Google Gemini through '
                + 'Google Firebase to get answers. Please don’t share personal details such as your phone number or address.'],
              ['Answers can be wrong', 'Gemini can make mistakes, and speech can be misheard. Check anything important.'],
              ['18 and over', 'MeiteiLon Assistant is for people aged 18 and over.'],
            ].map(([h, p]) => (
              <View key={h} style={s.point}>
                <Text style={s.pointHead}>{h}</Text>
                <Text style={s.p}>{p}</Text>
              </View>
            ))}
            <Pressable onPress={() => Linking.openURL(PRIVACY_URL)} hitSlop={6}>
              <Text style={s.link}>Privacy policy</Text>
            </Pressable>
          </ScrollView>
          <Pressable style={[base.button, s.agree]} onPress={onAgree} accessibilityRole="button">
            <Text style={base.buttonText}>Agree and continue</Text>
          </Pressable>
        </Sheet>
      </SafeAreaProvider>
    </Modal>
  );
}

export type Reported = { question: string; answer: string };

// Report an answer: an optional note, then Send. Nothing is sent unless the person taps Send.
export function ReportSheet({ item, onClose, onSent }: { item: Reported | null; onClose: () => void; onSent: () => void }) {
  const [note, setNote] = useState('');
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');
  useEffect(() => { if (item) { setNote(''); setError(''); setBusy(false); } }, [item]);

  async function send() {
    if (!item || busy) return;
    setBusy(true); setError('');
    try {
      await sendReport(item.question, item.answer, note);
      onSent();
    } catch (e: any) {
      setError(/network|fetch/i.test(String(e?.message)) ? "Couldn't send: there's no internet connection." : String(e?.message || e));
    } finally {
      setBusy(false);
    }
  }

  return (
    <Modal visible={!!item} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaProvider>
        <Sheet>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
            <View style={s.head}>
              <Pressable onPress={onClose} hitSlop={10}><Text style={s.cancel}>Cancel</Text></Pressable>
              <Text style={s.h2}>Report answer</Text>
              <Pressable onPress={send} hitSlop={10} disabled={busy}><Text style={[s.send, busy && { opacity: 0.4 }]}>Send</Text></Pressable>
            </View>
            <ScrollView keyboardShouldPersistTaps="handled">
              <Text style={s.p}>Is this answer wrong, offensive or harmful? Tell us what’s wrong (optional).</Text>
              <TextInput style={s.input} value={note} onChangeText={setNote} multiline autoFocus placeholder="What’s wrong?"
                placeholderTextColor={C.faint} maxLength={1000} />
              <Text style={s.quoteHead}>YOUR QUESTION</Text>
              <Text style={s.quote} numberOfLines={4}>{item?.question}</Text>
              <Text style={s.quoteHead}>THE ANSWER</Text>
              <Text style={s.quote} numberOfLines={8}>{item?.answer}</Text>
              <Text style={[s.small, { marginTop: 14 }]}>Sending shares this question, the answer and your note with the
                MeiteiLon team. Phone numbers and email addresses are removed first.</Text>
              {!!error && <Text style={[s.small, { color: C.red, marginTop: 8 }]}>{error}</Text>}
            </ScrollView>
          </KeyboardAvoidingView>
        </Sheet>
      </SafeAreaProvider>
    </Modal>
  );
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: C.card, paddingHorizontal: 22, paddingTop: 18 },
  title: { fontSize: 26, fontWeight: '700', color: C.ink, marginTop: 14, letterSpacing: -0.3 },
  lead: { fontSize: 15.5, color: C.muted, textAlign: 'center', marginTop: 8, lineHeight: 22 },
  point: { marginBottom: 16 },
  pointHead: { fontSize: 15, fontWeight: '600', color: C.ink, marginBottom: 3 },
  p: { fontSize: 14.5, color: '#3f3b36', lineHeight: 21 },
  small: { fontSize: 13, color: C.muted, lineHeight: 19 },
  link: { fontSize: 14.5, color: C.ink, textDecorationLine: 'underline', marginTop: 2 },
  agree: { height: 48, marginTop: 8, marginBottom: 14 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 16 },
  h2: { fontSize: 17, fontWeight: '700', color: C.ink },
  cancel: { fontSize: 16, color: C.muted },
  send: { fontSize: 16, fontWeight: '700', color: C.red },
  input: { minHeight: 90, maxHeight: 180, borderWidth: 1, borderColor: C.line, borderRadius: 14, padding: 12, marginTop: 10,
    fontFamily: FONT, fontSize: 16, lineHeight: 24, color: C.ink, textAlignVertical: 'top' },
  quoteHead: { fontSize: 11.5, letterSpacing: 1, fontWeight: '600', color: C.muted, marginTop: 16, marginBottom: 4 },
  quote: { fontFamily: FONT, fontSize: 14.5, lineHeight: 22, color: C.ink, paddingLeft: 10, borderLeftWidth: 2, borderColor: C.line },
});
