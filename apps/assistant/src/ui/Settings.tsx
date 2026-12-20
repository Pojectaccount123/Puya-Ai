// Everything that is not the conversation: the voice, the speech models on this phone, privacy and about.

import { useEffect, useState } from 'react';
import { Linking, Modal, Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import { MODEL, TEST_BUILD } from '../gemini';
import { gigabytes, packBytes } from '../models';
import { lastExit } from '../native';
import { setPrefs, usePrefs } from '../prefs';
import { PRIVACY_URL, Sheet } from './Sheets';
import { C } from './theme';

const LINKS: [string, string][] = [
  ['Privacy policy', PRIVACY_URL],
  ['Speech recognition', 'https://huggingface.co/Chingkheinganba/meiteilon-stt'],
  ['Voice', 'https://huggingface.co/Chingkheinganba/meiteilon-tts-web'],
  ['Code', 'https://github.com/chingkheinganba231005/Meitei-Mayek-LLM'],
];

export function Settings({ open, onClose, haveSpeech, onRemove }: {
  open: boolean; onClose: () => void; haveSpeech: boolean; onRemove: () => void;
}) {
  const prefs = usePrefs();
  const [key, setKey] = useState(prefs.testKey);
  useEffect(() => { if (open) setKey(prefs.testKey); }, [open]);   // what is saved, each time Settings opens
  const exitLine = open ? lastExit(false) : '';
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose}>
      <SafeAreaProvider>
      <Sheet>
        <View style={s.head}>
          <Text style={s.h2}>Settings</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close"><Text style={s.done}>Done</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }} keyboardShouldPersistTaps="handled">
          <Text style={s.h3}>VOICE</Text>
          <View style={s.seg}>
            {(['F', 'M'] as const).map(v => (
              <Pressable key={v} onPress={() => setPrefs({ voice: v })} style={[s.segBtn, prefs.voice === v && s.segOn]}>
                <Text style={[s.segText, prefs.voice === v && { color: C.ink }]}>{v === 'F' ? 'Female' : 'Male'}</Text>
              </Pressable>
            ))}
          </View>
          <View style={[s.row, { marginTop: 14 }]}>
            <View style={{ flex: 1, paddingRight: 14 }}>
              <Text style={s.name}>Read answers out loud</Text>
              <Text style={s.note}>Off: answers are only written.</Text>
            </View>
            <Switch value={prefs.aloud} onValueChange={on => setPrefs({ aloud: on })} trackColor={{ false: '#D9D3C9', true: C.red }}
              thumbColor="#FFFFFF" accessibilityLabel="Read answers out loud" />
          </View>

          <View style={s.rule} />
          <Text style={s.h3}>ON THIS PHONE</Text>
          <View style={s.row}>
            <View style={{ flex: 1 }}>
              <Text style={s.name}>Speech recognition and voice</Text>
              <Text style={s.sub}>MeiteiLon STT and TTS · {gigabytes(packBytes('voice'))}</Text>
            </View>
            {haveSpeech
              ? <Pressable onPress={onRemove} hitSlop={8}><Text style={s.remove}>Remove</Text></Pressable>
              : <Text style={s.sub}>Not downloaded</Text>}
          </View>

          <View style={s.rule} />
          <Text style={s.h3}>PRIVACY</Text>
          <Text style={s.p}>Your voice is turned into text on this phone, and answers are read out on this phone: recordings never
            leave it. The words of your questions, and of the conversation so far, are sent to Google Gemini through Google
            Firebase to get each answer. Google’s terms and privacy policy apply to them.</Text>
          <Text style={[s.p, { marginTop: 8 }]}>“Report” sends one question and its answer to the MeiteiLon team, only when you tap Send.
            Nothing else is collected: no account, name or contacts.</Text>

          {TEST_BUILD && (
            <>
              <View style={s.rule} />
              <Text style={s.h3}>TEST KEY</Text>
              <Text style={s.note}>This test version answers with an App Check debug token from the Firebase console. Paste it here,
                then close and reopen the app.</Text>
              <TextInput style={s.key} value={key} onChangeText={setKey} placeholder="xxxxxxxx-xxxx-xxxx-xxxx-xxxxxxxxxxxx"
                placeholderTextColor={C.faint} autoCapitalize="none" autoCorrect={false} onEndEditing={() => setPrefs({ testKey: key.trim() })} />
              <Pressable onPress={() => setPrefs({ testKey: key.trim() })} hitSlop={8}>
                <Text style={[s.remove, { marginTop: 8 }]}>{prefs.testKey && prefs.testKey === key.trim() ? 'Saved' : 'Save'}</Text>
              </Pressable>
            </>
          )}

          <View style={s.rule} />
          <Text style={s.h3}>ABOUT</Text>
          <Text style={s.p}>Answers by Google Gemini ({MODEL}). Speech recognition and voice by MeiteiLon, open source.
            Answers can be wrong, and speech can be misheard.</Text>
          {!!exitLine && <Text style={[s.note, { marginTop: 10 }]} selectable>{exitLine}</Text>}
          <View style={s.links}>
            {LINKS.map(([label, url]) => (
              <Pressable key={label} onPress={() => Linking.openURL(url)} hitSlop={6}><Text style={s.link}>{label}</Text></Pressable>
            ))}
          </View>
        </ScrollView>
      </Sheet>
      </SafeAreaProvider>
    </Modal>
  );
}

const s = StyleSheet.create({
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  h2: { fontSize: 20, fontWeight: '700', color: C.ink },
  done: { fontSize: 16, fontWeight: '600', color: C.red },
  h3: { fontSize: 12, letterSpacing: 1, fontWeight: '600', color: C.muted, marginTop: 6, marginBottom: 10 },
  seg: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: C.soft, borderRadius: 999, padding: 3 },
  segBtn: { paddingVertical: 7, paddingHorizontal: 20, borderRadius: 999 },
  segOn: { backgroundColor: C.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 14, fontWeight: '600', color: C.muted },
  rule: { height: 1, backgroundColor: C.line, marginVertical: 18 },
  row: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  name: { fontSize: 15, fontWeight: '500', color: C.ink },
  sub: { fontSize: 12.5, color: C.muted, marginTop: 1 },
  remove: { fontSize: 14, color: C.red, fontWeight: '500' },
  note: { fontSize: 13, color: C.muted, lineHeight: 19, marginTop: 2 },
  p: { fontSize: 14.5, color: '#3f3b36', lineHeight: 22 },
  key: { borderWidth: 1, borderColor: C.line, borderRadius: 12, paddingHorizontal: 12, paddingVertical: 9, marginTop: 10,
    fontSize: 14, color: C.ink },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 12 },
  link: { fontSize: 14.5, color: C.ink, textDecorationLine: 'underline' },
});
