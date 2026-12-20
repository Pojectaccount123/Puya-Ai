import { StatusBar } from 'expo-status-bar';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useState } from 'react';
import { KeyboardAvoidingView, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { download, packBytes, ready, remove } from './src/models';
import { ears, mouth } from './src/native';
import { setPrefs, usePrefs } from './src/prefs';
import { Assistant } from './src/screens/Assistant';
import { ReadAloud } from './src/screens/ReadAloud';
import { Transcribe } from './src/screens/Transcribe';
import { Mark } from './src/ui/parts';
import { Settings } from './src/ui/Settings';
import { Setup, type Progress } from './src/ui/Setup';
import { Welcome } from './src/ui/Sheets';
import { C } from './src/ui/theme';

type Tab = 'assistant' | 'stt' | 'tts';
// The assistant, and the two speech models on their own (they work without internet).
const TABS: [Tab, string][] = [['assistant', 'Assistant'], ['stt', 'Transcribe'], ['tts', 'Read aloud']];

export default function App() {
  const prefs = usePrefs();
  const [tab, setTab] = useState<Tab>('assistant');
  const [haveSpeech, setHaveSpeech] = useState(() => ready('voice'));
  const [progress, setProgress] = useState<Progress>(null);
  const [error, setError] = useState('');
  const [settings, setSettings] = useState(false);
  const [fresh, setFresh] = useState(0);              // bumping it starts a new conversation

  async function get() {
    if (progress) return;
    setError('');
    const total = packBytes('voice');
    setProgress({ loaded: 0, total });
    activateKeepAwakeAsync('download').catch(() => {});
    try {
      await download('voice', loaded => setProgress({ loaded, total }));
    } catch (e: any) {
      setError(e?.message ? `The download stopped: ${e.message}` : 'The download stopped. Please try again.');
    } finally {
      setProgress(null);
      setHaveSpeech(ready('voice'));
      deactivateKeepAwake('download').catch(() => {});
    }
  }

  async function removeSpeech() {
    setFresh(n => n + 1);                             // the screens using the models close first
    await Promise.all([ears.unload(), mouth.unload()]).catch(() => {});
    remove('voice');
    setHaveSpeech(ready('voice'));
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root} edges={['top', 'left', 'right', 'bottom']}>
        <StatusBar style="dark" />
        <View style={s.header}>
          <Mark size={28} />
          <View style={s.tabs}>
            {TABS.map(([k, label]) => (
              <Pressable key={k} onPress={() => setTab(k)} style={[s.tab, tab === k && s.tabOn]} accessibilityRole="tab"
                accessibilityState={{ selected: tab === k }}>
                <Text style={[s.tabText, tab === k && { color: C.ink }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={() => setFresh(n => n + 1)} style={s.icon} accessibilityLabel="New conversation" hitSlop={4}>
            <Text style={s.iconText}>✎</Text>
          </Pressable>
          <Pressable onPress={() => setSettings(true)} style={s.icon} accessibilityLabel="Settings" hitSlop={4}>
            <Text style={s.iconText}>{'\u2699\uFE0E'}</Text>
          </Pressable>
        </View>
        {/* Android draws the app edge to edge, so the window no longer shrinks for the keyboard: pad for it here too. */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          {tab === 'assistant'
            ? <Assistant key={`a${fresh}`} haveSpeech={haveSpeech} progress={progress} dlError={error} onDownload={get} />
            : !haveSpeech ? <Setup tool={tab} progress={progress} error={error} onStart={get} />
            : tab === 'stt' ? <Transcribe key={`s${fresh}`} />
            : <ReadAloud key={`t${fresh}`} voice={prefs.voice} />}
        </KeyboardAvoidingView>
        <Settings open={settings} onClose={() => setSettings(false)} haveSpeech={haveSpeech} onRemove={removeSpeech} />
        <Welcome open={!prefs.agreed} onAgree={() => setPrefs({ agreed: true })} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.paper },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 6, height: 54, gap: 4 },
  tabs: { flexDirection: 'row', marginHorizontal: 'auto', backgroundColor: C.soft, borderRadius: 999, padding: 3 },
  tab: { paddingVertical: 6, paddingHorizontal: 11, borderRadius: 999 },
  tabOn: { backgroundColor: C.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  tabText: { fontSize: 13, fontWeight: '600', color: C.muted },
  icon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 20, color: C.muted },
});
