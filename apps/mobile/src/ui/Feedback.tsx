// Feedback pieces for the chat: 👍/👎 under an answer, the one-time question about sharing, and the
// optional "What should the answer be?" sheet.

import { useState } from 'react';
import { KeyboardAvoidingView, Modal, Pressable, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import type { Rating } from '../feedback';
import { applyEdit } from './Keypad';
import { Keyboard } from './Keyboard';
import { Pill } from './parts';
import { Sheet } from './Settings';
import { base, C, FONT } from './theme';

export function Thumbs({ rating, onRate, thanks }: { rating: Rating; onRate: (r: 'up' | 'down') => void; thanks?: boolean }) {
  return (
    <View>
      <View style={s.thumbs}>
        {(['up', 'down'] as const).map(r => (
          <Pressable key={r} onPress={() => onRate(r)} hitSlop={6} accessibilityRole="button"
            accessibilityLabel={r === 'up' ? 'Good answer' : 'Bad answer'} accessibilityState={{ selected: rating === r }}
            style={({ pressed }) => [s.thumb, rating === r && s.thumbOn, pressed && { backgroundColor: C.soft }]}>
            <Text style={[s.thumbText, rating !== r && { opacity: 0.55 }]}>{r === 'up' ? '👍' : '👎'}</Text>
          </Pressable>
        ))}
      </View>
      {thanks && <Text style={s.thanks}>Thank you. This helps the next MeiteiLon.</Text>}
    </View>
  );
}

export function ShareSheet({ open, onChoose }: { open: boolean; onChoose: (share: boolean) => void }) {
  return (
    <Modal visible={open} transparent animationType="fade" onRequestClose={() => onChoose(false)} statusBarTranslucent>
      <View style={s.backdrop}>
        <View style={[s.card, base.shadow]}>
          <Text style={s.title}>Share your questions to help improve MeiteiLon</Text>
          <Text style={s.p}>If you share, your chat questions, MeiteiLon's answers, and your 👍/👎 and better answers are sent
            to the MeiteiLon team to train better models.</Text>
          <Text style={s.p}>Only those are kept: never your name, phone number, account or device details. Phone numbers and
            email addresses in the text are removed before anything is sent, but please don't type personal details.</Text>
          <Text style={s.note}>You can turn this off at any time in Settings.</Text>
          <View style={s.actions}>
            <Pressable onPress={() => onChoose(false)} style={({ pressed }) => [s.ghost, pressed && { backgroundColor: C.soft }]}>
              <Text style={s.ghostText}>Don't share</Text>
            </Pressable>
            <Pressable onPress={() => onChoose(true)} style={base.button}><Text style={base.buttonText}>Share</Text></Pressable>
          </View>
        </View>
      </View>
    </Modal>
  );
}

export function FixSheet({ open, question, onDone }: { open: boolean; question: string; onDone: (better: string | null) => void }) {
  const [text, setText] = useState('');
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [keys, setKeys] = useState(false);
  const finish = (better: string | null) => { setText(''); setKeys(false); setSel({ start: 0, end: 0 }); onDone(better); };
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={() => finish(null)}>
      <SafeAreaProvider>
        <Sheet>
          <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
            <View style={s.head}>
              <Pressable onPress={() => finish(null)} hitSlop={10}><Text style={s.skip}>Skip</Text></Pressable>
              <Pressable onPress={() => finish(text.trim() || null)} hitSlop={10} disabled={!text.trim()}>
                <Text style={[s.send, !text.trim() && { color: C.faint }]}>Send</Text>
              </Pressable>
            </View>
            <Text style={s.title}>What should the answer be?</Text>
            <Text style={s.note}>Optional. Your better answer helps train the next MeiteiLon.</Text>
            <Text style={s.question} numberOfLines={3}>{question}</Text>
            <View style={s.box}>
              <TextInput style={s.input} value={text} onChangeText={setText} placeholder="Type the better answer" multiline autoFocus={!keys}
                placeholderTextColor={C.faint} showSoftInputOnFocus={!keys} selection={keys ? sel : undefined}
                onSelectionChange={e => setSel(e.nativeEvent.selection)} />
              <View style={{ flexDirection: 'row' }}>
                <Pill label="ꯀ" mayek square on={keys} a11y="Meitei Mayek keyboard"
                  onPress={() => { if (!keys) setSel({ start: text.length, end: text.length }); setKeys(k => !k); }} />
              </View>
            </View>
            <View style={{ flex: 1 }} />
            {keys && (
              <Keyboard cursor={sel.start} onDone={() => setKeys(false)} onKey={e => {
                const r = applyEdit(text, sel, e);
                setText(r.text);
                setSel({ start: r.cursor, end: r.cursor });
              }} />
            )}
          </KeyboardAvoidingView>
        </Sheet>
      </SafeAreaProvider>
    </Modal>
  );
}

const s = StyleSheet.create({
  thumbs: { flexDirection: 'row', gap: 4, marginTop: 8, marginLeft: -6 },
  thumb: { width: 36, height: 34, borderRadius: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: 'transparent' },
  thumbOn: { backgroundColor: C.redSoft, borderColor: C.redLine },
  thumbText: { fontSize: 16 },
  thanks: { fontSize: 13.5, color: C.muted, marginTop: 6 },
  backdrop: { flex: 1, backgroundColor: 'rgba(20,18,14,0.32)', justifyContent: 'center', padding: 18 },
  card: { backgroundColor: C.card, borderRadius: 24, padding: 22 },
  title: { fontSize: 18.5, fontWeight: '700', color: C.ink, lineHeight: 25, marginBottom: 10 },
  p: { fontSize: 14.5, color: '#3f3b36', lineHeight: 22, marginBottom: 10 },
  note: { fontSize: 13, color: C.muted, lineHeight: 19 },
  actions: { flexDirection: 'row', justifyContent: 'flex-end', gap: 8, marginTop: 18 },
  ghost: { height: 40, paddingHorizontal: 16, borderRadius: 999, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  ghostText: { fontSize: 14.5, fontWeight: '600', color: C.muted },
  head: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 18 },
  skip: { fontSize: 16, color: C.muted, fontWeight: '500' },
  send: { fontSize: 16, color: C.red, fontWeight: '600' },
  question: { fontFamily: FONT, fontSize: 14.5, lineHeight: 22, color: C.muted, marginTop: 14, marginBottom: 10,
    paddingLeft: 10, borderLeftWidth: 2, borderLeftColor: C.line },
  box: { backgroundColor: C.paper, borderRadius: 18, borderWidth: 1, borderColor: C.line, paddingHorizontal: 14, paddingTop: 10, paddingBottom: 8 },
  input: { minHeight: 90, maxHeight: 220, fontFamily: FONT, fontSize: 16.5, lineHeight: 26, color: C.ink, textAlignVertical: 'top',
    paddingHorizontal: 0, paddingTop: 2 },
});
