import { StatusBar } from 'expo-status-bar';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { download, packBytes, ready, type Pack } from './src/models';
import { Chat } from './src/screens/Chat';
import { Translate } from './src/screens/Translate';
import { Voice } from './src/screens/Voice';
import { Setup, type Progress } from './src/ui/Setup';
import { C, FONT } from './src/ui/theme';

type Tab = 'chat' | 'translate' | 'voice';
const TABS: [Tab, string][] = [['chat', 'Chat'], ['translate', 'Translate'], ['voice', 'Voice']];
const NEEDS: Record<Tab, Pack[]> = { chat: ['llm'], translate: ['llm'], voice: ['llm', 'voice'] };

export default function App() {
  const [tab, setTab] = useState<Tab>('chat');
  const [have, setHave] = useState(() => ({ llm: ready('llm'), voice: ready('voice') }));
  const [progress, setProgress] = useState<Progress>(null);
  const [error, setError] = useState('');

  const missing = NEEDS[tab].filter(p => !have[p]);

  async function get(packs: Pack[]) {
    if (progress) return;
    setError('');
    const total = packs.reduce((a, p) => a + packBytes(p), 0);
    setProgress({ loaded: 0, total });
    activateKeepAwakeAsync('download').catch(() => {});
    try {
      let before = 0;
      for (const p of packs) {
        await download(p, loaded => setProgress({ loaded: before + loaded, total }));
        before += packBytes(p);
      }
    } catch (e: any) {
      setError(e?.message ? `The download stopped: ${e.message}` : 'The download stopped. Please try again.');
    } finally {
      setProgress(null);
      setHave({ llm: ready('llm'), voice: ready('voice') });
      deactivateKeepAwake('download');
    }
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root} edges={['top', 'left', 'right', 'bottom']}>
        <StatusBar style="dark" />
        <View style={s.header}>
          <Text style={s.logo}>MeiteiLon<Text style={{ color: C.red }}> AI</Text></Text>
          <Text style={s.tag}>Meitei Mayek, on your phone</Text>
        </View>
        <View style={s.tabs}>
          {TABS.map(([k, label]) => (
            <Pressable key={k} onPress={() => setTab(k)} style={[s.tab, tab === k && s.tabOn]} accessibilityRole="tab"
              accessibilityState={{ selected: tab === k }}>
              <Text style={[s.tabText, tab === k && { color: '#fff' }]}>{label}</Text>
            </Pressable>
          ))}
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding" keyboardVerticalOffset={Platform.OS === 'ios' ? 0 : 0}>
          {missing.length > 0 ? (
            <Setup packs={missing} progress={progress} error={error} onStart={() => get(missing)} />
          ) : tab === 'chat' ? <Chat /> : tab === 'translate' ? <Translate /> : <Voice />}
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.paper },
  header: { paddingHorizontal: 18, paddingTop: 8, paddingBottom: 6 },
  logo: { fontSize: 24, fontWeight: '800', letterSpacing: -0.5, color: C.ink },
  tag: { fontFamily: FONT, fontSize: 13, color: C.muted, marginTop: 2 },
  tabs: { flexDirection: 'row', marginHorizontal: 16, marginBottom: 4, marginTop: 6, backgroundColor: '#E9E4D8', borderRadius: 999, padding: 3 },
  tab: { flex: 1, paddingVertical: 8, borderRadius: 999, alignItems: 'center' },
  tabOn: { backgroundColor: C.ink },
  tabText: { fontFamily: FONT, fontSize: 14, color: C.ink, fontWeight: '600' },
});
