import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { parseWav, resample } from '../audio';
import { generate, loadBrain } from '../brain';
import { askMicrophone, ears, lastExit, mouth, play, startRecording, stopPlaying, stopRecording } from '../native';
import { asQuestion, dropListMarker, endsSentence, sentences, speechPieces } from '../text';
import { Bars, BotTurn, Hello, MicGlyph, Pill, Suggestions, UserBubble } from '../ui/parts';
import { base, C } from '../ui/theme';

type Orb = 'idle' | 'recording' | 'working' | 'speaking';
type Exchange = { id: number; heard: string; reply: string; typing: boolean };
const SAMPLES: [number, string, string][] = [
  [require('../../assets/examples/1-Why_is_music_important.wav'), 'ꯏꯁꯩ-ꯅꯣꯡꯃꯥꯏ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', '▶ Play a sample question: music'],
  [require('../../assets/examples/2-Why_is_family_important.wav'), 'ꯏꯃꯨꯡ-ꯃꯅꯨꯡ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', '▶ Play a sample question: family'],
];
const SPOKEN = 2;          // sentences of the answer that are spoken
let nextId = 1;

// aloud: answers are read out (two sentences); off, the whole answer is written and the voice never loads.
export function Voice({ voice, aloud, setAloud }: { voice: 'F' | 'M'; aloud: boolean; setAloud: (on: boolean) => void }) {
  const [orb, setOrb] = useState<Orb>('idle');
  const [hint, setHint] = useState('Tap to talk');
  const [list, setList] = useState<Exchange[]>([]);
  const [error, setError] = useState('');
  const busy = useRef(false);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  useEffect(() => { const note = lastExit(true); if (note) setError(note); }, []);

  const state = (o: Orb, h: string) => { setOrb(o); setHint(h); };
  const update = (id: number, patch: Partial<Exchange>) => setList(l => l.map(x => (x.id === id ? { ...x, ...patch } : x)));

  async function talk(samples: Float32Array) {
    if (busy.current) return;
    busy.current = true; setError('');
    activateKeepAwakeAsync('voice').catch(() => {});
    try {
      // One big model at a time: the recogniser (about 2 GB) is freed before the chat model and the
      // voice run, and the voice is freed after it has spoken. With all three loaded at once a phone
      // runs out of memory and Android closes the app.
      state('working', 'Getting ready…');
      await ears.load();
      state('working', 'Writing down what you said…');
      const heard = await ears.transcribe(samples);
      await ears.unload();
      if (!heard.trim()) { setError("I couldn't hear any speech. Try again, a little closer to the microphone."); return; }
      const id = nextId++;
      setList(l => [...l, { id, heard, reply: '', typing: true }]);
      state('working', 'Thinking…');
      if (!aloud) {                                   // text only: the whole answer, as in the chat
        await loadBrain();
        const [, answer] = await generate([{ role: 'user', content: asQuestion(heard) }], {
          maxTokens: 400, onUpdate: (_, a) => update(id, { reply: a }),
        });
        update(id, { reply: answer || '…', typing: false });
        return;
      }
      mouth.load().catch(() => {});                  // read the voice while the answer is written
      await loadBrain();
      const done: string[] = [], spoken: Promise<void>[] = [];
      const speak = (s: string) => {
        state('speaking', 'Speaking…');
        for (const piece of speechPieces(s)) spoken.push(mouth.speak(piece, voice).then(play));
      };
      const [, answer] = await generate([{ role: 'user', content: asQuestion(heard) }], {
        maxTokens: 160,
        onUpdate: (_, a) => {
          const complete = sentences(a).slice(0, -1);
          while (done.length < Math.min(complete.length, SPOKEN)) {
            const s = dropListMarker(complete[done.length]);
            done.push(s);
            if (s) speak(s);
          }
          update(id, { reply: done.length >= SPOKEN ? done.join(' ') : a });
          return done.length >= SPOKEN;              // enough: stop writing
        },
      });
      if (done.length < SPOKEN) {                     // the reply ended before two full sentences
        const rest = sentences(answer).slice(done.length, SPOKEN).map(dropListMarker).filter(Boolean)
          .filter(s => endsSentence(s) || !done.length);
        rest.forEach(s => { done.push(s); speak(s); });
      }
      update(id, { reply: done.join(' ') || answer, typing: false });
      await Promise.all(spoken);
    } catch (e: any) {
      setError(`Something went wrong: ${e?.message || e}`);
    } finally {
      await Promise.all([ears.unload(), mouth.unload()]).catch(() => {});
      busy.current = false;
      state('idle', 'Tap to talk');
      deactivateKeepAwake('voice').catch(() => {});
    }
  }

  async function mic() {
    if (busy.current) return;
    if (orb === 'recording') {
      state('working', 'Writing down what you said…');
      try { await talk(await stopRecording()); } catch (e: any) { state('idle', 'Tap to talk'); setError(e?.message || String(e)); }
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
      state('speaking', 'Playing the sample question…');
      await play(bytes);                              // hear the question first
      const { samples, rate } = parseWav(bytes);
      await talk(resample(samples, rate));
    } catch (e: any) { state('idle', 'Tap to talk'); setError(`Something went wrong: ${e?.message || e}`); }
  }

  const empty = list.length === 0;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[s.thread, empty && { flexGrow: 1, justifyContent: 'center' }]}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })}>
        {empty ? <Hello title="Talk to MeiteiLon" sub={`Ask a question out loud in Manipuri. MeiteiLon answers ${aloud ? 'out loud' : 'in writing'}.`} />
          : list.map(x => (
            <View key={x.id}>
              <UserBubble text={x.heard} via="You said" />
              <BotTurn text={x.reply} typing={x.typing} />
            </View>
          ))}
        {!!error && <Text style={[base.small, { color: C.red, textAlign: 'center' }]}>{error}</Text>}
      </ScrollView>

      <View style={s.orbWrap}>
        <Pressable onPress={mic} disabled={orb === 'working' || orb === 'speaking'} accessibilityLabel={orb === 'recording' ? 'Stop and answer' : 'Talk'}
          style={({ pressed }) => [s.orb, orb === 'recording' && { backgroundColor: C.red }, pressed && { transform: [{ scale: 0.96 }] }]}>
          {orb === 'speaking' ? <Bars /> : orb === 'working' ? <ActivityIndicator color="#fff" /> : <MicGlyph />}
        </Pressable>
        <Text style={s.hint}>{hint}</Text>
        <Pill label={aloud ? 'Spoken answers: on' : 'Spoken answers: off'} on={aloud} onPress={() => setAloud(!aloud)}
          a11y="Read answers out loud" />
      </View>
      {empty && (
        <Suggestions style={{ flexGrow: 0, marginBottom: 12 }} items={SAMPLES.map(([mod, q, label]) => ({ q, en: label, onPress: () => sample(mod) }))} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  thread: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  orbWrap: { alignItems: 'center', paddingTop: 6, paddingBottom: 10, gap: 10 },
  orb: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  hint: { fontSize: 14, color: C.muted, minHeight: 20 },
});
