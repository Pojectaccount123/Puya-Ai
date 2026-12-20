// Everything that is not the conversation: voice, the models on this phone, and about.

import type { ReactNode } from 'react';
import { Linking, Modal, Platform, Pressable, ScrollView, StatusBar, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaProvider, useSafeAreaInsets } from 'react-native-safe-area-context';
import { setSharing, useSharing } from '../feedback';
import { gigabytes, packBytes, type Pack } from '../models';
import { lastExit } from '../native';
import { C } from './theme';

const LINKS: [string, string][] = [
  ['Model', 'https://huggingface.co/Chingkheinganba/meiteilon-2b-gguf'],
  ['Speech recognition', 'https://huggingface.co/Chingkheinganba/meiteilon-stt'],
  ['Voice', 'https://huggingface.co/Chingkheinganba/meiteilon-tts-web'],
  ['Code', 'https://github.com/chingkheinganba231005/Meitei-Mayek-LLM'],
];

export function Settings({ open, onClose, voice, setVoice, have, onRemove }: {
  open: boolean; onClose: () => void; voice: 'F' | 'M'; setVoice: (v: 'F' | 'M') => void;
  have: Record<Pack, boolean>; onRemove: (p: Pack) => void;
}) {
  const exitLine = open ? lastExit(false) : '';
  const sharing = useSharing() === 'yes';
  return (
    <Modal visible={open} animationType="slide" presentationStyle="pageSheet" onRequestClose={onClose} transparent={false}>
      <SafeAreaProvider>
      <Sheet>
        <View style={s.head}>
          <Text style={s.h2}>Settings</Text>
          <Pressable onPress={onClose} hitSlop={10} accessibilityLabel="Close"><Text style={s.done}>Done</Text></Pressable>
        </View>
        <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
          <Text style={s.h3}>VOICE</Text>
          <View style={s.seg}>
            {(['F', 'M'] as const).map(v => (
              <Pressable key={v} onPress={() => setVoice(v)} style={[s.segBtn, voice === v && s.segOn]}>
                <Text style={[s.segText, voice === v && { color: C.ink }]}>{v === 'F' ? 'Female' : 'Male'}</Text>
              </Pressable>
            ))}
          </View>

          <View style={s.rule} />
          <Text style={s.h3}>ON THIS PHONE</Text>
          {([['llm', 'Language model', 'MeiteiLon-2B'], ['voice', 'Speech recognition and voice', 'MeiteiLon STT and TTS']] as const).map(([p, name, sub]) => (
            <View key={p} style={s.model}>
              <View style={{ flex: 1 }}>
                <Text style={s.modelName}>{name}</Text>
                <Text style={s.modelSub}>{sub} · {gigabytes(packBytes(p))}</Text>
              </View>
              {have[p]
                ? <Pressable onPress={() => onRemove(p)} hitSlop={8}><Text style={s.remove}>Remove</Text></Pressable>
                : <Text style={s.modelSub}>Not downloaded</Text>}
            </View>
          ))}
          <Text style={s.note}>Everything runs on this phone. Nothing you type or say leaves it, unless you turn on sharing below.</Text>

          <View style={s.rule} />
          <Text style={s.h3}>IMPROVE MEITEILON</Text>
          <View style={s.model}>
            <View style={{ flex: 1, paddingRight: 14 }}>
              <Text style={s.modelName}>Share your questions</Text>
              <Text style={[s.note, { marginTop: 3 }]}>Your chat questions, MeiteiLon's answers, and your 👍/👎 and better answers
                help train the next MeiteiLon. Phone numbers and email addresses are removed first. No name, account or
                device details are sent.</Text>
            </View>
            <Switch value={sharing} onValueChange={setSharing} trackColor={{ false: '#D9D3C9', true: C.red }} thumbColor="#FFFFFF"
              accessibilityLabel="Share your questions to help improve MeiteiLon" />
          </View>

          <View style={s.rule} />
          <Text style={s.h3}>ABOUT</Text>
          <Text style={s.p}>MeiteiLon-2B is an open-weights language model for Manipuri written in Meitei Mayek. It is a small
            model and can be wrong, especially about facts, names and dates. Speech can be misheard.</Text>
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

// On Android the sheet fills the screen, status bar included, and a modal does not always report that
// inset: keep the content below the status bar either way.
export function Sheet({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  const top = Math.max(insets.top, Platform.OS === 'android' ? StatusBar.currentHeight ?? 0 : 0);
  return <View style={[s.sheet, { paddingTop: 18 + top, paddingBottom: insets.bottom }]}>{children}</View>;
}

const s = StyleSheet.create({
  sheet: { flex: 1, backgroundColor: C.card, paddingHorizontal: 22, paddingTop: 18 },
  head: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 14 },
  h2: { fontSize: 20, fontWeight: '700', color: C.ink },
  done: { fontSize: 16, fontWeight: '600', color: C.red },
  h3: { fontSize: 12, letterSpacing: 1, fontWeight: '600', color: C.muted, marginTop: 6, marginBottom: 10 },
  seg: { flexDirection: 'row', alignSelf: 'flex-start', backgroundColor: C.soft, borderRadius: 999, padding: 3 },
  segBtn: { paddingVertical: 7, paddingHorizontal: 20, borderRadius: 999 },
  segOn: { backgroundColor: C.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  segText: { fontSize: 14, fontWeight: '600', color: C.muted },
  rule: { height: 1, backgroundColor: C.line, marginVertical: 18 },
  model: { flexDirection: 'row', alignItems: 'center', marginBottom: 12 },
  modelName: { fontSize: 15, fontWeight: '500', color: C.ink },
  modelSub: { fontSize: 12.5, color: C.muted, marginTop: 1 },
  remove: { fontSize: 14, color: C.red, fontWeight: '500' },
  note: { fontSize: 13, color: C.muted, lineHeight: 19, marginTop: 2 },
  p: { fontSize: 14.5, color: '#3f3b36', lineHeight: 22 },
  links: { flexDirection: 'row', flexWrap: 'wrap', gap: 16, marginTop: 12 },
  link: { fontSize: 14.5, color: C.ink, textDecorationLine: 'underline' },
});
