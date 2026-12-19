import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useRef, useState } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { parseWav, resample } from '../audio';
import { generate, loadBrain } from '../brain';
import { askMicrophone, ears, mouth, play, startRecording, stopPlaying, stopRecording } from '../native';
import { asQuestion, dropListMarker, endsSentence, sentences } from '../text';
import { base, C, FONT } from '../ui/theme';

type Step = '' | 'on' | 'done';
const SAMPLES: [number, string][] = [
  [require('../../assets/examples/1-Why_is_music_important.wav'), 'Why is music important?'],
  [require('../../assets/examples/2-Why_is_family_important.wav'), 'Why is family important?'],
];
const SPOKEN = 2;          // sentences of the answer that are spoken

export function Voice() {
  const [voice, setVoice] = useState<'F' | 'M'>('F');
  const [recording, setRecording] = useState(false);
  const [talking, setTalking] = useState(false);
  const [steps, setSteps] = useState<{ hear: Step; think: Step; speak: Step }>({ hear: '', think: '', speak: '' });
  const [heard, setHeard] = useState('');
  const [reply, setReply] = useState('');
  const [status, setStatus] = useState('');
  const [error, setError] = useState(false);
  const busy = useRef(false);

  const say = (text: string, bad = false) => { setStatus(text); setError(bad); };
  const step = (k: 'hear' | 'think' | 'speak', v: Step) => setSteps(s => ({ ...s, [k]: v }));

  async function warmUp() {
    say('Getting ready… (the first time takes a little while)');
    await Promise.all([ears.load(), mouth.load(), loadBrain()]);
  }

  async function talk(samples: Float32Array) {
    if (busy.current) return;
    busy.current = true; setTalking(true);
    setSteps({ hear: '', think: '', speak: '' }); setHeard(''); setReply('');
    activateKeepAwakeAsync('voice').catch(() => {});
    try {
      await warmUp();
      step('hear', 'on'); say('Listening…');
      const text = await ears.transcribe(samples);
      step('hear', 'done');
      if (!text.trim()) { say("I couldn't hear any speech. Try again, a little closer to the microphone.", true); return; }
      setHeard(text);
      step('think', 'on'); say('Thinking…');
      const done: string[] = [], spoken: Promise<void>[] = [];
      const speak = (s: string) => {
        step('speak', 'on');
        spoken.push(mouth.speak(s, voice).then(play));
      };
      const [, answer] = await generate([{ role: 'user', content: asQuestion(text) }], {
        maxTokens: 160,
        onUpdate: (_, a) => {
          const complete = sentences(a).slice(0, -1);
          while (done.length < Math.min(complete.length, SPOKEN)) {
            const s = dropListMarker(complete[done.length]);
            done.push(s);
            if (s) speak(s);
          }
          setReply(done.length >= SPOKEN ? done.join(' ') : a);
          return done.length >= SPOKEN;              // enough: stop writing
        },
      });
      if (done.length < SPOKEN) {                     // the reply ended before two full sentences
        const rest = sentences(answer).slice(done.length, SPOKEN).map(dropListMarker).filter(Boolean)
          .filter(s => endsSentence(s) || !done.length);
        rest.forEach(s => { done.push(s); speak(s); });
        setReply(done.join(' ') || answer);
      }
      step('think', 'done'); say('Speaking…');
      await Promise.all(spoken);
      step('speak', 'done'); say('');
    } catch (e: any) {
      say(`Something went wrong: ${e?.message || e}`, true);
    } finally {
      busy.current = false; setTalking(false);
      deactivateKeepAwake('voice');
    }
  }

  async function mic() {
    if (talking) return;
    if (recording) {
      setRecording(false);
      try { await talk(await stopRecording()); } catch (e: any) { say(e?.message || String(e), true); }
      return;
    }
    if (!(await askMicrophone())) {
      say('MeiteiLon needs the microphone to hear you. Allow it in Settings.', true);
      return;
    }
    try {
      stopPlaying();
      await startRecording();
      setRecording(true);
      say('');
    } catch (e: any) { say(e?.message || String(e), true); }
  }

  async function sample(mod: number) {
    if (talking || recording) return;
    try {
      const asset = Asset.fromModule(mod);
      await asset.downloadAsync();
      const bytes = await new File(asset.localUri || asset.uri).bytes();
      await play(bytes);                              // hear the question first
      const { samples, rate } = parseWav(bytes);
      await talk(resample(samples, rate));
    } catch (e: any) { say(`Something went wrong: ${e?.message || e}`, true); }
  }

  return (
    <ScrollView contentContainerStyle={{ padding: 16, alignItems: 'stretch' }}>
      <View style={s.steps}>
        {([['hear', 'Listening'], ['think', 'Thinking'], ['speak', 'Speaking']] as const).map(([k, label]) => (
          <View key={k} style={[s.step, steps[k] === 'on' && s.stepOn, steps[k] === 'done' && s.stepDone]}>
            {steps[k] === 'on' && <ActivityIndicator size="small" color="#fff" style={{ marginRight: 6 }} />}
            <Text style={[s.stepText, steps[k] !== '' && { color: steps[k] === 'on' ? '#fff' : C.ink }]}>{label}</Text>
          </View>
        ))}
      </View>

      <View style={{ alignItems: 'center', marginVertical: 24 }}>
        <Pressable onPress={mic} disabled={talking}
          style={({ pressed }) => [s.mic, recording && s.micRec, (pressed || talking) && { opacity: 0.7 }]}
          accessibilityLabel={recording ? 'Stop and answer' : 'Ask a question'}>
          <Text style={s.micIcon}>{recording ? '■' : '●'}</Text>
        </Pressable>
        <Text style={[base.small, { marginTop: 12, textAlign: 'center' }]}>
          {recording ? "Listening… tap again when you're done." : 'Tap and ask a question in Manipuri. Tap again when you’re done.'}
        </Text>
        <View style={s.voicePick}>
          {(['F', 'M'] as const).map(v => (
            <Pressable key={v} onPress={() => setVoice(v)} style={[s.voiceBtn, voice === v && s.voiceOn]}>
              <Text style={[s.voiceText, voice === v && { color: '#fff' }]}>{v === 'F' ? 'Female voice' : 'Male voice'}</Text>
            </Pressable>
          ))}
        </View>
      </View>

      <View style={base.card}>
        <Text style={base.small}>You said</Text>
        <Text style={[base.text, { marginTop: 4, minHeight: 24 }]} selectable>{heard}</Text>
        <View style={{ height: 1, backgroundColor: C.line, marginVertical: 12 }} />
        <Text style={base.small}>MeiteiLon</Text>
        <Text style={[base.text, { marginTop: 4, minHeight: 24, fontSize: 18, lineHeight: 28 }]} selectable>{reply}</Text>
      </View>
      {!!status && <Text style={[base.small, { marginTop: 10, textAlign: 'center' }, error && { color: C.red }]}>{status}</Text>}

      <Text style={[base.small, { marginTop: 20, marginBottom: 8 }]}>No Manipuri speaker nearby? Try a sample question:</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
        {SAMPLES.map(([mod, en]) => (
          <Pressable key={en} style={base.chip} onPress={() => sample(mod)}>
            <Text style={base.chipText}>▶ {en}</Text>
          </Pressable>
        ))}
      </View>
    </ScrollView>
  );
}

const s = StyleSheet.create({
  steps: { flexDirection: 'row', justifyContent: 'space-between', gap: 8 },
  step: { flex: 1, flexDirection: 'row', justifyContent: 'center', alignItems: 'center', paddingVertical: 10, borderRadius: 999,
    borderWidth: 1, borderColor: C.line, backgroundColor: C.card },
  stepOn: { backgroundColor: C.red, borderColor: C.red },
  stepDone: { backgroundColor: C.redSoft, borderColor: C.redSoft },
  stepText: { fontFamily: FONT, fontSize: 13, color: C.muted },
  mic: { width: 112, height: 112, borderRadius: 56, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  micRec: { backgroundColor: C.ink },
  micIcon: { color: '#fff', fontSize: 34 },
  voicePick: { flexDirection: 'row', marginTop: 16, backgroundColor: C.card, borderRadius: 999, borderWidth: 1, borderColor: C.line, padding: 3 },
  voiceBtn: { paddingVertical: 7, paddingHorizontal: 16, borderRadius: 999 },
  voiceOn: { backgroundColor: C.ink },
  voiceText: { fontFamily: FONT, fontSize: 13, color: C.ink },
});
