// Text to speech on its own: type Meitei Mayek (or Romanised Manipuri on the app's keyboard) and hear it.
// Only MeiteiLon TTS runs here; the recogniser is freed to make room, the voice when you leave.

import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { ears, mouth, play, stopPlaying } from '../native';
import { sentences, speechPieces } from '../text';
import { applyEdit } from '../ui/Keypad';
import { Keyboard } from '../ui/Keyboard';
import { Bars, Pill, Suggestions } from '../ui/parts';
import { base, C, FONT } from '../ui/theme';

const EXAMPLES: [string, string][] = [
  ['ꯈꯨꯔꯨꯝꯖꯔꯤ!', 'Hello!'],
  ['ꯏꯃꯨꯡ-ꯃꯅꯨꯡ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', 'Why is family important?'],
  ['ꯃꯍꯩ-ꯃꯁꯤꯡ ꯇꯝꯕ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', 'Why is education important?'],
];

export function ReadAloud({ voice: initial }: { voice: 'F' | 'M' }) {
  const [text, setText] = useState('');
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [keys, setKeys] = useState(false);
  const [voice, setVoice] = useState(initial);
  const [phase, setPhase] = useState<'idle' | 'working' | 'speaking'>('idle');
  const [error, setError] = useState('');
  const run = useRef(0);                              // bumped to cancel what is being read

  useEffect(() => {
    ears.unload().catch(() => {});             // one speech model at a time
    return () => { run.current++; stopPlaying(); mouth.unload().catch(() => {}); };
  }, []);

  function stop() {
    run.current++;
    stopPlaying();
    setPhase('idle');
  }

  async function speak(t = text) {
    t = t.trim();
    if (!t) return;
    if (phase !== 'idle') { stop(); return; }
    const mine = ++run.current;
    setPhase('working'); setError(''); setKeys(false);
    activateKeepAwakeAsync('tts').catch(() => {});
    try {
      const plays: Promise<void>[] = [];
      for (const piece of sentences(t).flatMap(x => speechPieces(x))) {
        const wav = await mouth.speak(piece, voice);  // the next piece is made while this one plays
        if (mine !== run.current) return;
        setPhase('speaking');
        plays.push(play(wav));
      }
      await Promise.all(plays);
    } catch (e: any) {
      if (mine === run.current) setError(`Something went wrong: ${e?.message || e}`);
    } finally {
      if (mine === run.current) setPhase('idle');
      deactivateKeepAwake('tts').catch(() => {});
    }
  }

  const busy = phase !== 'idle';
  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: 14, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <Text style={s.title}>Text to speech</Text>
        <Text style={s.sub}>Type Meitei Mayek and MeiteiLon TTS reads it out. On the ꯀ keyboard you can type in English letters.</Text>
        <View style={[base.card, base.shadow, s.card]}>
          <TextInput style={s.box} value={text} onChangeText={setText} multiline placeholder="Type Meitei Mayek here"
            placeholderTextColor={C.faint} showSoftInputOnFocus={!keys} selection={keys ? sel : undefined}
            onSelectionChange={e => setSel(e.nativeEvent.selection)} />
          <View style={s.row}>
            <Pill label="ꯀ" mayek square on={keys} a11y="Meitei Mayek keyboard"
              onPress={() => { if (!keys) setSel({ start: text.length, end: text.length }); setKeys(k => !k); }} />
            <Pill label="Female" on={voice === 'F'} onPress={() => setVoice('F')} />
            <Pill label="Male" on={voice === 'M'} onPress={() => setVoice('M')} />
            <View style={{ flex: 1 }} />
            <Pressable style={[base.button, s.speak, !text.trim() && !busy && { backgroundColor: '#D9D3C9' }]}
              onPress={() => speak()} disabled={!text.trim() && !busy} accessibilityLabel={busy ? 'Stop' : 'Speak'}>
              {phase === 'speaking' ? <Bars /> : phase === 'working' ? <ActivityIndicator color="#fff" size="small" /> : null}
              <Text style={base.buttonText}>{busy ? 'Stop' : 'Speak'}</Text>
            </Pressable>
          </View>
        </View>
        {!!error && <Text style={[base.small, { color: C.red, marginHorizontal: 18, marginTop: 10 }]}>{error}</Text>}
        <Suggestions style={{ marginTop: 16 }} items={EXAMPLES.map(([q, en]) => ({
          q, en, onPress: () => { setText(q); setSel({ start: q.length, end: q.length }); if (!busy) speak(q); },
        }))} />
      </ScrollView>
      {keys && (
        <Keyboard cursor={sel.start} onDone={() => setKeys(false)} onKey={e => {
          const r = applyEdit(text, sel, e);
          setText(r.text);
          setSel({ start: r.cursor, end: r.cursor });
        }} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  title: { fontSize: 22, fontWeight: '600', color: C.ink, marginHorizontal: 18 },
  sub: { fontSize: 14, color: C.muted, marginHorizontal: 18, marginTop: 4, lineHeight: 20 },
  card: { marginHorizontal: 16, marginTop: 14 },
  box: { minHeight: 120, maxHeight: 260, padding: 0, fontFamily: FONT, fontSize: 19, lineHeight: 30, color: C.ink, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 8 },
  speak: { flexDirection: 'row', gap: 8 },
});
