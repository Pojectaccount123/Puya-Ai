// Speech to text on its own: speak Manipuri, get Meitei Mayek text. Only MeiteiLon STT runs here; the
// recogniser stays loaded while this screen is open, and the language model is freed to make room.

import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { parseWav, RATE, resample } from '../audio';
import { releaseBrain } from '../brain';
import { askMicrophone, ears, play, startRecording, stopPlaying, stopRecording } from '../native';
import { Hello, MicGlyph, Suggestions } from '../ui/parts';
import { base, C, FONT } from '../ui/theme';

type Item = { id: number; text: string; seconds: number };
const SAMPLES: [number, string, string][] = [
  [require('../../assets/examples/1-Why_is_music_important.wav'), 'ꯏꯁꯩ-ꯅꯣꯡꯃꯥꯏ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', '▶ Transcribe a sample: music'],
  [require('../../assets/examples/2-Why_is_family_important.wav'), 'ꯏꯃꯨꯡ-ꯃꯅꯨꯡ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', '▶ Transcribe a sample: family'],
];
const IDLE = 'Tap and speak in Manipuri';
let nextId = 1;

export function Transcribe() {
  const [orb, setOrb] = useState<'idle' | 'recording' | 'working'>('idle');
  const [hint, setHint] = useState(IDLE);
  const [items, setItems] = useState<Item[]>([]);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => {
    releaseBrain().catch(() => {});
    return () => { stopPlaying(); ears.unload().catch(() => {}); };
  }, []);

  const state = (o: typeof orb, h: string) => { setOrb(o); setHint(h); };

  async function run(samples: Float32Array) {
    busy.current = true; setError('');
    activateKeepAwakeAsync('stt').catch(() => {});
    try {
      state('working', 'Getting ready…');
      await ears.load();
      state('working', 'Writing down what you said…');
      const text = (await ears.transcribe(samples)).trim();
      if (!text) setError("I couldn't hear any speech. Try again, a little closer to the microphone.");
      else setItems(l => [...l, { id: nextId++, text, seconds: Math.max(1, Math.round(samples.length / RATE)) }]);
    } catch (e: any) {
      setError(`Something went wrong: ${e?.message || e}`);
    } finally {
      busy.current = false;
      state('idle', IDLE);
      deactivateKeepAwake('stt').catch(() => {});
    }
  }

  async function mic() {
    if (busy.current) return;
    if (orb === 'recording') {
      try { await run(await stopRecording()); } catch (e: any) { state('idle', IDLE); setError(e?.message || String(e)); }
      return;
    }
    if (!(await askMicrophone())) {
      setError('MeiteiLon needs the microphone to hear you. Allow it in Settings.');
      return;
    }
    try {
      stopPlaying();
      await startRecording();
      ears.load().catch(() => {});                    // read the recogniser while you speak
      setError('');
      state('recording', "Listening… tap when you're done");
    } catch (e: any) { setError(e?.message || String(e)); }
  }

  async function sample(mod: number) {
    if (busy.current || orb === 'recording') return;
    try {
      const asset = Asset.fromModule(mod);
      await asset.downloadAsync();
      const bytes = await new File(asset.localUri || asset.uri).bytes();
      state('working', 'Playing the sample…');
      await play(bytes);
      const { samples, rate } = parseWav(bytes);
      await run(resample(samples, rate));
    } catch (e: any) { state('idle', IDLE); setError(`Something went wrong: ${e?.message || e}`); }
  }

  const empty = items.length === 0;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[s.list, empty && { flexGrow: 1, justifyContent: 'center' }]}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {empty ? <Hello title="Speech to text" sub="Speak Manipuri. MeiteiLon STT writes it down in Meitei Mayek." />
          : items.map(it => (
            <View key={it.id} style={[base.card, s.item]}>
              <Text style={s.text} selectable>{it.text}</Text>
              <Text style={s.meta}>{it.seconds} s of speech · press and hold to copy</Text>
            </View>
          ))}
        {!!error && <Text style={[base.small, { color: C.red, textAlign: 'center' }]}>{error}</Text>}
      </ScrollView>

      <View style={s.orbWrap}>
        <Pressable onPress={mic} disabled={orb === 'working'} accessibilityLabel={orb === 'recording' ? 'Stop and write it down' : 'Record'}
          style={({ pressed }) => [s.orb, orb === 'recording' && { backgroundColor: C.red }, pressed && { transform: [{ scale: 0.96 }] }]}>
          {orb === 'working' ? <ActivityIndicator color="#fff" /> : <MicGlyph />}
        </Pressable>
        <Text style={s.hint}>{hint}</Text>
      </View>
      {empty && (
        <Suggestions style={{ flexGrow: 0, marginBottom: 12 }} items={SAMPLES.map(([mod, q, label]) => ({ q, en: label, onPress: () => sample(mod) }))} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  list: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  item: { marginBottom: 12 },
  text: { fontFamily: FONT, fontSize: 19, lineHeight: 30, color: C.ink },
  meta: { fontSize: 12, color: C.faint, marginTop: 6 },
  orbWrap: { alignItems: 'center', paddingTop: 6, paddingBottom: 10, gap: 10 },
  orb: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  hint: { fontSize: 14, color: C.muted, minHeight: 20 },
});
