// Speech to text on its own: speak Manipuri, get Meitei Mayek text. Only MeiteiLon STT runs here, on the
// phone; the recogniser stays loaded while this screen is open, and the voice is freed to make room.

import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RATE } from '../audio';
import { askMicrophone, ears, mouth, stopPlaying, startRecording, stopRecording } from '../native';
import { Download, type Progress } from '../ui/Download';
import { Icon } from '../ui/icons';
import { FadeIn, LargeTitle, NavBar, NavIcon, NavText, Section } from '../ui/kit';
import { C, F, FONT } from '../ui/theme';

type Item = { id: number; text: string; seconds: number };
let nextId = 1;

export function Transcribe({ active, haveSpeech, progress, dlError, onDownload, onSettings }: {
  active: boolean; haveSpeech: boolean; progress: Progress; dlError: string; onDownload: () => void; onSettings: () => void;
}) {
  const [phase, setPhase] = useState<'idle' | 'recording' | 'working'>('idle');
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState('');
  const [copied, setCopied] = useState(0);
  const [seconds, setSeconds] = useState(0);
  const busy = useRef(false);
  const live = useRef(true);
  const recording = useRef(false);
  const top = useSafeAreaInsets().top;

  useEffect(() => {
    if (active) return;
    if (recording.current) {                        // left this screen while recording: drop it
      recording.current = false;
      stopRecording().catch(() => {});
      setPhase('idle');
    }
  }, [active]);

  useEffect(() => {
    return () => {
      live.current = false;
      stopPlaying();
      if (recording.current) stopRecording().catch(() => {});
      ears.unload().catch(() => {});
    };
  }, []);

  useEffect(() => {
    if (phase !== 'recording') return;
    setSeconds(0);
    const t = setInterval(() => setSeconds(n => n + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  async function write(samples: Float32Array) {
    busy.current = true; setError('');
    setPhase('working');
    activateKeepAwakeAsync('stt').catch(() => {});
    try {
      await mouth.unload();                         // one speech model at a time
      await ears.load();
      const text = (await ears.transcribe(samples)).trim();
      if (!live.current) return;
      if (!text) setError("I couldn't hear any speech. Try again, a little closer to the microphone.");
      else setItems(l => [{ id: nextId++, text, seconds: Math.max(1, Math.round(samples.length / RATE)) }, ...l]);
    } catch {
      if (live.current) setError('Something went wrong. Please try again.');
    } finally {
      busy.current = false;
      if (live.current) setPhase('idle');
      deactivateKeepAwake('stt').catch(() => {});
    }
  }

  async function mic() {
    if (busy.current) return;
    if (phase === 'recording') {
      recording.current = false;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
      try { await write(await stopRecording()); } catch { setPhase('idle'); setError('Something went wrong. Please try again.'); }
      return;
    }
    if (!(await askMicrophone())) {
      setError('MeiteiLon Assistant needs the microphone to hear you. Allow it in your phone’s Settings, under Apps.');
      return;
    }
    try {
      stopPlaying();
      await startRecording();
      recording.current = true;
      Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium).catch(() => {});
      mouth.unload().then(() => ears.load()).catch(() => {});   // read the recogniser while you speak
      setError('');
      setPhase('recording');
    } catch { setError('The microphone could not start. Please try again.'); }
  }

  function copy(it: Item) {
    Clipboard.setStringAsync(it.text).catch(() => {});
    Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Light).catch(() => {});
    setCopied(it.id);
    setTimeout(() => setCopied(c => (c === it.id ? 0 : c)), 1500);
  }

  const hint = phase === 'recording' ? `Listening  ${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}  ·  tap to finish`
    : phase === 'working' ? 'Writing it down…' : 'Tap and speak in Manipuri';

  return (
    <View style={{ flex: 1, paddingTop: top, backgroundColor: C.grouped }}>
      <NavBar left={items.length ? <NavText title="Clear" onPress={() => setItems([])} /> : undefined}
        right={<NavIcon name="settings" label="Settings" onPress={onSettings} />} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 20 }}>
        <LargeTitle title="Transcribe" sub="Speak Manipuri and it’s written down in Meitei Mayek. Works without internet." />
        {!haveSpeech ? (
          <Download progress={progress} error={dlError} onStart={onDownload} why="Turn Manipuri speech into text" />
        ) : items.length > 0 && (
          <Section>
            {items.map(it => (
              <FadeIn key={it.id} style={s.item}>
                <Text style={s.text} selectable>{it.text}</Text>
                <View style={s.meta}>
                  <Text style={s.metaText}>{it.seconds} s</Text>
                  <Pressable onPress={() => copy(it)} hitSlop={8} style={s.copy} accessibilityRole="button" accessibilityLabel="Copy">
                    <Icon name={copied === it.id ? 'check' : 'copy'} size={17} color={C.tint} />
                    <Text style={s.copyText}>{copied === it.id ? 'Copied' : 'Copy'}</Text>
                  </Pressable>
                </View>
              </FadeIn>
            ))}
          </Section>
        )}
        {!!error && <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text>}
      </ScrollView>
      {haveSpeech && (
        <View style={s.bottom}>
          <Pressable onPress={mic} disabled={phase === 'working'} accessibilityRole="button"
            accessibilityLabel={phase === 'recording' ? 'Finish' : 'Record'}
            style={({ pressed }) => [s.mic, pressed && { transform: [{ scale: 0.94 }] }]}>
            {phase === 'working' ? <ActivityIndicator color="#FFFFFF" />
              : phase === 'recording' ? <View style={s.stopSquare} /> : <Icon name="micFill" size={32} color="#FFFFFF" />}
          </Pressable>
          <Text style={s.hint}>{hint}</Text>
        </View>
      )}
    </View>
  );
}

const s = StyleSheet.create({
  item: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 10 },
  text: { fontFamily: FONT, fontSize: 18, lineHeight: 29, color: C.label },
  meta: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 6 },
  metaText: { fontFamily: F.regular, fontSize: 13, color: C.tertiary },
  copy: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  copyText: { fontFamily: F.regular, fontSize: 14, color: C.tint },
  error: { fontFamily: F.regular, fontSize: 14, lineHeight: 20, color: C.tint, textAlign: 'center', marginHorizontal: 28 },
  bottom: { alignItems: 'center', paddingTop: 10, paddingBottom: 14, gap: 12 },
  mic: { width: 72, height: 72, borderRadius: 36, backgroundColor: C.tint, alignItems: 'center', justifyContent: 'center' },
  stopSquare: { width: 22, height: 22, borderRadius: 5, backgroundColor: '#FFFFFF' },
  hint: { fontFamily: F.regular, fontSize: 14, color: C.secondary, minHeight: 20 },
});
