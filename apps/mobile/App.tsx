import { StatusBar } from 'expo-status-bar';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, StyleSheet, Text, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { stopBrain } from './src/brain';
import { download, packBytes, ready, remove, type Pack } from './src/models';
import { Chat } from './src/screens/Chat';
import { Translate } from './src/screens/Translate';
import { Voice } from './src/screens/Voice';
import { Mark } from './src/ui/parts';
import { Settings } from './src/ui/Settings';
import { Setup, type Progress } from './src/ui/Setup';
import { C } from './src/ui/theme';

type Mode = 'chat' | 'translate' | 'voice';
const MODES: [Mode, string][] = [['chat', 'Chat'], ['translate', 'Translate'], ['voice', 'Voice']];
const NEEDS: Record<Mode, Pack[]> = { chat: ['llm'], translate: ['llm'], voice: ['llm', 'voice'] };

export default function App() {
  const [mode, setMode] = useState<Mode>('chat');
  const [have, setHave] = useState(() => ({ llm: ready('llm'), voice: ready('voice') }));
  const [progress, setProgress] = useState<Progress>(null);
  const [error, setError] = useState('');
  const [settings, setSettings] = useState(false);
  const [voice, setVoice] = useState<'F' | 'M'>('F');
  const [fresh, setFresh] = useState(0);              // bumping it starts a new conversation

  const missing = NEEDS[mode].filter(p => !have[p]);
  const refresh = () => setHave({ llm: ready('llm'), voice: ready('voice') });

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
      refresh();
      deactivateKeepAwake('download').catch(() => {});
    }
  }

  function newConversation() {
    stopBrain();
    setFresh(n => n + 1);
  }

  return (
    <SafeAreaProvider>
      <SafeAreaView style={s.root} edges={['top', 'left', 'right', 'bottom']}>
        <StatusBar style="dark" />
        <View style={s.header}>
          <Mark size={28} />
          <View style={s.modes}>
            {MODES.map(([k, label]) => (
              <Pressable key={k} onPress={() => setMode(k)} style={[s.mode, mode === k && s.modeOn]} accessibilityRole="tab"
                accessibilityState={{ selected: mode === k }}>
                <Text style={[s.modeText, mode === k && { color: C.ink }]}>{label}</Text>
              </Pressable>
            ))}
          </View>
          <Pressable onPress={newConversation} style={[s.icon, mode === 'translate' && { opacity: 0 }]} disabled={mode === 'translate'}
            accessibilityLabel="New chat" hitSlop={4}>
            <Text style={s.iconText}>✎</Text>
          </Pressable>
          <Pressable onPress={() => setSettings(true)} style={s.icon} accessibilityLabel="Settings" hitSlop={4}>
            <Text style={s.iconText}>{'\u2699\uFE0E'}</Text>
          </Pressable>
        </View>
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          {missing.length > 0 ? (
            <Setup packs={missing} progress={progress} error={error} onStart={() => get(missing)} voiceMode={mode === 'voice'} />
          ) : mode === 'chat' ? <Chat key={`c${fresh}`} /> : mode === 'translate' ? <Translate /> : <Voice key={`v${fresh}`} voice={voice} />}
        </KeyboardAvoidingView>
        <Settings open={settings} onClose={() => setSettings(false)} voice={voice} setVoice={setVoice} have={have}
          onRemove={p => { stopBrain(); remove(p); refresh(); }} />
      </SafeAreaView>
    </SafeAreaProvider>
  );
}

const s = StyleSheet.create({
  root: { flex: 1, backgroundColor: C.paper },
  header: { flexDirection: 'row', alignItems: 'center', paddingLeft: 14, paddingRight: 6, height: 54, gap: 4 },
  modes: { flexDirection: 'row', marginHorizontal: 'auto', backgroundColor: C.soft, borderRadius: 999, padding: 3 },
  mode: { paddingVertical: 6, paddingHorizontal: 13, borderRadius: 999 },
  modeOn: { backgroundColor: C.card, shadowColor: '#000', shadowOpacity: 0.08, shadowRadius: 3, shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  modeText: { fontSize: 13.5, fontWeight: '600', color: C.muted },
  icon: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  iconText: { fontSize: 20, color: C.muted },
});
