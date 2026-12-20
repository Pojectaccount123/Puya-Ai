import { StatusBar } from 'expo-status-bar';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useState } from 'react';
import { BackHandler, Keyboard, KeyboardAvoidingView, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { loadKey } from './src/key';
import { download, packBytes, ready, remove } from './src/models';
import { ears, mouth } from './src/native';
import { getPrefs, setPrefs } from './src/prefs';
import { Ask } from './src/screens/Ask';
import { ReadAloud } from './src/screens/ReadAloud';
import { Transcribe } from './src/screens/Transcribe';
import type { Progress } from './src/ui/Download';
import { Icon, type IconName } from './src/ui/icons';
import { Sheet } from './src/ui/kit';
import { KeySetup, Welcome } from './src/ui/Onboarding';
import { Settings } from './src/ui/Settings';
import { C, F, HAIR } from './src/ui/theme';

type Tab = 'ask' | 'stt' | 'tts';
// Ask is the assistant; Transcribe and Read Aloud are the two speech models on their own (no internet needed).
const TABS: [Tab, string, IconName, IconName][] = [
  ['ask', 'Ask', 'chat', 'chatFill'],
  ['stt', 'Transcribe', 'stt', 'sttFill'],
  ['tts', 'Read Aloud', 'tts', 'ttsFill'],
];

export default function App() {
  const [tab, setTab] = useState<Tab>('ask');
  const [haveSpeech, setHaveSpeech] = useState(() => ready('voice'));
  const [progress, setProgress] = useState<Progress>(null);
  const [dlError, setDlError] = useState('');
  const [settings, setSettings] = useState<null | 'main' | 'key'>(null);
  const [onboard, setOnboard] = useState<null | 'welcome' | 'key'>(() => (getPrefs().agreed ? null : 'welcome'));
  const [fresh, setFresh] = useState(0);              // bumping it starts the screens afresh
  const [pad, setPad] = useState(false);              // the app's own keyboard is open
  const [keyboard, setKeyboard] = useState(false);    // the phone's keyboard is open

  useEffect(() => {
    loadKey().catch(() => {});
    const shown = Keyboard.addListener('keyboardDidShow', () => setKeyboard(true));
    const hidden = Keyboard.addListener('keyboardDidHide', () => setKeyboard(false));
    return () => { shown.remove(); hidden.remove(); };
  }, []);

  async function getSpeech() {
    if (progress) return;
    setDlError('');
    const total = packBytes('voice');
    setProgress({ loaded: 0, total });
    activateKeepAwakeAsync('download').catch(() => {});
    try {
      await download('voice', loaded => setProgress({ loaded, total }));
    } catch (e: any) {
      setDlError(e?.message ? `The download stopped: ${e.message}` : 'The download stopped. Please try again.');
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

  function choose(t: Tab) {
    if (t === tab) return;
    Haptics.selectionAsync().catch(() => {});
    setTab(t);
  }

  const common = { haveSpeech, progress, dlError, onDownload: getSpeech, onSettings: () => setSettings('main') };
  const typing = pad || keyboard;
  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root} edges={['left', 'right', 'bottom']}>
        <StatusBar style="dark" />
        {/* Android draws the app edge to edge, so the window no longer shrinks for the keyboard: pad for it here. */}
        <KeyboardAvoidingView style={{ flex: 1 }} behavior="padding">
          <View style={[s.screen, tab !== 'ask' && s.hidden]}>
            <Ask key={`a${fresh}`} active={tab === 'ask'} {...common} onConnect={() => setSettings('key')} onPad={setPad} />
          </View>
          <View style={[s.screen, tab !== 'stt' && s.hidden]}>
            <Transcribe key={`s${fresh}`} active={tab === 'stt'} {...common} />
          </View>
          <View style={[s.screen, tab !== 'tts' && s.hidden]}>
            <ReadAloud key={`t${fresh}`} active={tab === 'tts'} {...common} onPad={setPad} />
          </View>
        </KeyboardAvoidingView>
        {!typing && (
          <View style={s.tabs} accessibilityRole="tablist">
            {TABS.map(([k, label, icon, on]) => {
              const selected = tab === k;
              return (
                <Pressable key={k} style={s.tab} onPress={() => choose(k)} accessibilityRole="tab" accessibilityState={{ selected }}
                  accessibilityLabel={label}>
                  <Icon name={selected ? on : icon} size={25} color={selected ? C.tint : C.tertiary} />
                  <Text style={[s.tabText, { color: selected ? C.tint : C.tertiary }]}>{label}</Text>
                </Pressable>
              );
            })}
          </View>
        )}

        <Settings open={settings !== null} startOnKey={settings === 'key'} onClose={() => setSettings(null)}
          haveSpeech={haveSpeech} downloading={!!progress} onDownload={getSpeech} onRemove={removeSpeech} />

        <Sheet open={onboard !== null} fade grouped={onboard === 'key'}
          onClose={() => (onboard === 'key' ? setOnboard('welcome') : BackHandler.exitApp())}>
          {onboard === 'key'
            ? <KeySetup onBack={() => setOnboard('welcome')} onSkip={() => setOnboard(null)} onDone={() => setOnboard(null)} />
            : <Welcome onAgree={() => { setPrefs({ agreed: true }); setOnboard('key'); }} />}
        </Sheet>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.bg },
  screen: { ...StyleSheet.absoluteFill },
  hidden: { display: 'none' },
  tabs: { flexDirection: 'row', backgroundColor: '#F9F9F9', borderTopWidth: HAIR, borderColor: C.separator, paddingTop: 6, paddingBottom: 4 },
  tab: { flex: 1, alignItems: 'center', gap: 2 },
  tabText: { fontFamily: F.medium, fontSize: 11 },
});
