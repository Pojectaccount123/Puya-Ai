// The conversation: ask out loud or type, in Manipuri. Speech becomes text on the phone (MeiteiLon STT),
// Google Gemini answers, and the answer is read out on the phone (MeiteiLon TTS) while it arrives.
// One speech model is loaded at a time: the voice is freed while you speak, the recogniser before answers.

import { Asset } from 'expo-asset';
import { File } from 'expo-file-system';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { parseWav, resample } from '../audio';
import { ask as askGemini, type Message } from '../gemini';
import { Cancelled } from '../mouth';
import { askMicrophone, ears, mouth, play, startRecording, stopPlaying, stopRecording } from '../native';
import { setPrefs, usePrefs } from '../prefs';
import { asQuestion, dropListMarker, sentences, speechPieces } from '../text';
import { applyEdit } from '../ui/Keypad';
import { Keyboard } from '../ui/Keyboard';
import { Bars, BotTurn, Hello, MicGlyph, Pill, SendButton, Suggestions, UserBubble } from '../ui/parts';
import { DownloadCard, type Progress } from '../ui/Setup';
import { ReportSheet, type Reported } from '../ui/Sheets';
import { base, C, FONT } from '../ui/theme';

type Phase = 'idle' | 'recording' | 'hearing' | 'thinking' | 'speaking';
type Turn = {
  id: number; role: 'user' | 'bot'; text: string; via?: string; typing?: boolean; error?: string;
  question?: string;          // answers: the question they answer, for Report
  reported?: boolean;
};

const EXAMPLES: [string, string][] = [
  ['ꯈꯨꯔꯨꯝꯖꯔꯤ, ꯅꯍꯥꯛ ꯀꯅꯥꯅꯣ?', 'Hello, who are you?'],
  ['ꯊꯥ ꯈꯨꯗꯤꯡꯒꯤ ꯀꯔꯝꯅ ꯁꯦꯜ ꯇꯨꯡꯁꯤꯟꯕ ꯉꯝꯒꯅꯤ?', 'How can I save money every month?'],
  ['ꯑꯩꯒꯤ ꯃꯔꯨꯞ ꯑꯗꯨꯒꯤ ꯄꯣꯛꯄꯒꯤ ꯅꯨꯃꯤꯠ ꯑꯗꯨꯒꯤ ꯏꯅꯤꯡꯕꯒꯤ ꯑꯀꯨꯞꯄ ꯃꯔꯣꯜ ꯑꯃ ꯏꯌꯨ꯫', 'Write a short birthday wish for my friend'],
];
const SAMPLES: [number, string, string][] = [
  [require('../../assets/examples/1-Why_is_music_important.wav'), '▶ ꯏꯁꯩ-ꯅꯣꯡꯃꯥꯏ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', 'Play a spoken question: music'],
];
const HINT: Record<Phase, string> = {
  idle: 'Tap to talk', recording: "Listening… tap when you're done", hearing: 'Writing down what you said…',
  thinking: 'Thinking… tap to stop', speaking: 'Speaking… tap to stop',
};
let nextId = 1;

export function Assistant({ haveSpeech, progress, dlError, onDownload }: {
  haveSpeech: boolean; progress: Progress; dlError: string; onDownload: () => void;
}) {
  const prefs = usePrefs();
  const [turns, setTurns] = useState<Turn[]>([]);
  const [phase, setPhaseState] = useState<Phase>('idle');
  const [error, setError] = useState('');
  const [typing, setTyping] = useState(!haveSpeech);    // the text box instead of the microphone
  const [input, setInput] = useState('');
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [keys, setKeys] = useState(false);
  const [reporting, setReporting] = useState<(Reported & { id: number }) | null>(null);
  const phaseRef = useRef<Phase>('idle');
  const run = useRef(0);                                  // bumped to cancel whatever is under way
  const abort = useRef<AbortController | null>(null);
  const history = useRef<Message[]>([]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);

  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  const update = (id: number, patch: Partial<Turn>) => setTurns(t => t.map(x => (x.id === id ? { ...x, ...patch } : x)));

  useEffect(() => { if (!haveSpeech) setTyping(true); }, [haveSpeech]);
  useEffect(() => () => {                                  // leaving: stop everything, free the speech models
    run.current++;
    abort.current?.abort();
    mouth.cancel();
    stopPlaying();
    if (phaseRef.current === 'recording') stopRecording().catch(() => {});
    ears.unload().catch(() => {});
    mouth.unload().catch(() => {});
  }, []);

  // Stops listening, answering and speaking; a half-written answer stays as it is.
  function stopAll() {
    run.current++;
    abort.current?.abort();
    abort.current = null;
    mouth.cancel();
    stopPlaying();
    setTurns(t => t.map(x => (x.typing ? { ...x, typing: false, text: x.text || '…' } : x)));
    setPhase('idle');
    deactivateKeepAwake('assistant').catch(() => {});
  }

  // Reads sentences out in order, each as soon as it is made; resolves when all have played.
  function speaker(mine: number) {
    const plays: Promise<void>[] = [];
    const say = (sentence: string) => {
      const text = dropListMarker(sentence);
      if (!text) return;
      for (const piece of speechPieces(text)) {
        plays.push(mouth.speak(piece, prefs.voice).then(wav => {
          if (mine !== run.current) return;
          setPhase('speaking');
          return play(wav);
        }).catch(e => { if (!(e instanceof Cancelled)) throw e; }));
      }
    };
    return { say, done: () => Promise.all(plays) };
  }

  async function ask(question: string, shown: string, via?: string) {
    if (phaseRef.current !== 'idle') return;
    const mine = ++run.current;
    const ctl = new AbortController();
    abort.current = ctl;
    const userId = nextId++, botId = nextId++;
    setTurns(t => [...t, { id: userId, role: 'user', text: shown, via }, { id: botId, role: 'bot', text: '', typing: true }]);
    setError('');
    setPhase('thinking');
    activateKeepAwakeAsync('assistant').catch(() => {});
    const aloud = prefs.aloud && haveSpeech;
    if (aloud) mouth.load().catch(() => {});              // read the voice while Gemini answers
    const out = speaker(mine);
    let said = 0;
    try {
      const answer = await askGemini(history.current, question, all => {
        if (mine !== run.current) return;
        update(botId, { text: all });
        if (aloud) {
          const done = sentences(all).slice(0, -1);         // the last one may not be finished yet
          while (said < done.length) out.say(done[said++]);
        }
      }, ctl.signal);
      if (mine !== run.current) return;
      update(botId, { text: answer, typing: false, question: shown });
      history.current.push({ role: 'user', text: question }, { role: 'model', text: answer });
      if (aloud) {
        const all = sentences(answer);
        while (said < all.length) out.say(all[said++]);
      }
      await out.done();
    } catch (e: any) {
      if (mine !== run.current || e?.name === 'AbortError') return;
      update(botId, { typing: false, error: e?.name === 'Plain' ? e.message : `Something went wrong: ${e?.message || e}` });
    } finally {
      if (mine === run.current) {
        abort.current = null;
        setPhase('idle');
        deactivateKeepAwake('assistant').catch(() => {});
      }
    }
  }

  // 16 kHz samples -> text on the phone -> a question to Gemini.
  async function hear(samples: Float32Array) {
    const mine = ++run.current;
    setPhase('hearing'); setError('');
    activateKeepAwakeAsync('assistant').catch(() => {});
    try {
      await mouth.unload();
      await ears.load();
      const heard = (await ears.transcribe(samples)).trim();
      await ears.unload();                                  // room for the voice
      if (mine !== run.current) return;
      setPhase('idle');
      if (!heard) { setError("I couldn't hear any speech. Try again, a little closer to the microphone."); return; }
      await ask(asQuestion(heard), heard, 'You said');
    } catch (e: any) {
      if (mine === run.current) { setError(`Something went wrong: ${e?.message || e}`); setPhase('idle'); }
      ears.unload().catch(() => {});
    } finally {
      if (mine === run.current && phaseRef.current === 'hearing') setPhase('idle');
      deactivateKeepAwake('assistant').catch(() => {});
    }
  }

  async function orb() {
    const p = phaseRef.current;
    if (p === 'hearing') return;
    if (p === 'thinking' || p === 'speaking') { stopAll(); return; }
    if (p === 'recording') {
      try { await hear(await stopRecording()); } catch (e: any) { setPhase('idle'); setError(e?.message || String(e)); }
      return;
    }
    if (!(await askMicrophone())) {
      setError('MeiteiLon Assistant needs the microphone to hear you. Allow it in your phone’s settings.');
      return;
    }
    stopAll();
    try {
      await startRecording();
      setPhase('recording'); setError('');
      mouth.unload().then(() => ears.load()).catch(() => {});   // read the recogniser while you speak
    } catch (e: any) { setPhase('idle'); setError(e?.message || String(e)); }
  }

  async function sample(mod: number) {
    if (phaseRef.current !== 'idle') return;
    try {
      const asset = Asset.fromModule(mod);
      await asset.downloadAsync();
      const bytes = await new File(asset.localUri || asset.uri).bytes();
      const mine = ++run.current;
      setPhase('speaking');
      await play(bytes);                                    // hear the question first
      if (mine !== run.current) return;                     // stopped meanwhile
      setPhase('idle');
      const { samples, rate } = parseWav(bytes);
      await hear(resample(samples, rate));
    } catch (e: any) { setPhase('idle'); setError(`Something went wrong: ${e?.message || e}`); }
  }

  async function listen(text: string) {
    if (phaseRef.current !== 'idle' || !haveSpeech) return;
    const mine = ++run.current;
    setPhase('speaking');
    activateKeepAwakeAsync('assistant').catch(() => {});
    const out = speaker(mine);
    try {
      sentences(text).forEach(out.say);
      await out.done();
    } catch (e: any) {
      if (mine === run.current) setError(`Something went wrong: ${e?.message || e}`);
    } finally {
      if (mine === run.current) { setPhase('idle'); deactivateKeepAwake('assistant').catch(() => {}); }
    }
  }

  function send(text = input) {
    text = text.trim();
    if (!text || phaseRef.current !== 'idle') return;
    setInput(''); setSel({ start: 0, end: 0 }); setKeys(false);
    ask(text, text);
  }

  const busy = phase === 'thinking' || phase === 'speaking';
  const empty = turns.length === 0;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[s.thread, empty && { flexGrow: 1, justifyContent: 'center' }]}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">
        {empty ? <Hello title="ꯈꯨꯔꯨꯝꯖꯔꯤ" sub="Ask anything in Manipuri, out loud or by typing." mayek />
          : turns.map(t => t.role === 'user'
            ? <UserBubble key={t.id} text={t.text} via={t.via} />
            : <BotTurn key={t.id} who="MeiteiLon Assistant" text={t.text} typing={t.typing} error={t.error}
                footer={t.question && t.text ? (
                  <View style={s.actions}>
                    {haveSpeech && (
                      <Pressable onPress={() => listen(t.text)} disabled={phase !== 'idle'} hitSlop={8} accessibilityRole="button">
                        <Text style={[s.action, phase !== 'idle' && { opacity: 0.4 }]}>▶ Listen</Text>
                      </Pressable>
                    )}
                    {t.reported ? <Text style={s.action}>Reported. Thank you.</Text> : (
                      <Pressable onPress={() => setReporting({ id: t.id, question: t.question!, answer: t.text })} hitSlop={8}
                        accessibilityRole="button" accessibilityLabel="Report this answer">
                        <Text style={s.action}>⚑ Report</Text>
                      </Pressable>
                    )}
                  </View>
                ) : null} />)}
        {!!error && <Text style={[base.small, { color: C.red, textAlign: 'center' }]}>{error}</Text>}
      </ScrollView>

      {empty && phase === 'idle' && (
        <Suggestions style={{ flexGrow: 0, marginBottom: 10 }} items={[
          ...(haveSpeech ? SAMPLES.map(([mod, q, en]) => ({ q, en, onPress: () => sample(mod) })) : []),
          ...EXAMPLES.map(([q, en]) => ({ q, en, onPress: () => send(q) })),
        ]} />
      )}

      {!haveSpeech && (
        <DownloadCard progress={progress} error={dlError} onStart={onDownload}
          why="Speak your questions and hear the answers." />
      )}

      {typing ? (
        <View style={[s.composer, base.shadow, !haveSpeech && { marginTop: 10 }]}>
          <TextInput style={s.input} value={input} onChangeText={setInput} placeholder="Ask in Manipuri"
            placeholderTextColor={C.faint} multiline showSoftInputOnFocus={!keys} selection={keys ? sel : undefined}
            onSelectionChange={e => setSel(e.nativeEvent.selection)} />
          <View style={s.tools}>
            <Pill label="ꯀ" mayek square on={keys} a11y="Meitei Mayek keyboard"
              onPress={() => { if (!keys) setSel({ start: input.length, end: input.length }); setKeys(k => !k); }} />
            {haveSpeech && <Pill label="Talk" onPress={() => { setKeys(false); setTyping(false); }} a11y="Ask out loud instead" />}
            <View style={{ flex: 1 }} />
            <SendButton busy={busy} disabled={!input.trim() || phase === 'recording' || phase === 'hearing'}
              onPress={() => (busy ? stopAll() : send())} />
          </View>
        </View>
      ) : (
        <View style={s.orbWrap}>
          <Pressable onPress={orb} disabled={phase === 'hearing'} accessibilityRole="button"
            accessibilityLabel={phase === 'recording' ? 'Stop and answer' : busy ? 'Stop' : 'Talk'}
            style={({ pressed }) => [s.orb, phase === 'recording' && { backgroundColor: C.red }, pressed && { transform: [{ scale: 0.96 }] }]}>
            {phase === 'speaking' ? <Bars /> : phase === 'hearing' || phase === 'thinking' ? <ActivityIndicator color="#fff" /> : <MicGlyph />}
          </Pressable>
          <Text style={s.hint}>{HINT[phase]}</Text>
          <View style={s.row}>
            <Pill label="Type" onPress={() => setTyping(true)} a11y="Type instead" />
            <Pill label={prefs.aloud ? 'Spoken answers: on' : 'Spoken answers: off'} on={prefs.aloud}
              onPress={() => setPrefs({ aloud: !prefs.aloud })} a11y="Read answers out loud" />
          </View>
        </View>
      )}
      <Text style={s.disclaimer}>Answers by Google Gemini. They can be wrong.</Text>
      {keys && typing && (
        <Keyboard cursor={sel.start} onDone={() => setKeys(false)} onKey={e => {
          const r = applyEdit(input, sel, e);
          setInput(r.text);
          setSel({ start: r.cursor, end: r.cursor });
        }} />
      )}
      <ReportSheet item={reporting} onClose={() => setReporting(null)}
        onSent={() => { if (reporting) update(reporting.id, { reported: true }); setReporting(null); }} />
    </View>
  );
}

const s = StyleSheet.create({
  thread: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  actions: { flexDirection: 'row', gap: 18, marginTop: 10 },
  action: { fontSize: 13.5, color: C.muted, fontWeight: '500' },
  composer: { marginHorizontal: 12, backgroundColor: C.card, borderRadius: 24, borderWidth: 1, borderColor: C.line,
    paddingTop: 10, paddingBottom: 9, paddingLeft: 16, paddingRight: 10 },
  input: { maxHeight: 150, minHeight: 30, paddingTop: 2, paddingBottom: 6, paddingHorizontal: 0, fontFamily: FONT, fontSize: 16.5,
    lineHeight: 26, color: C.ink, textAlignVertical: 'top' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  orbWrap: { alignItems: 'center', paddingTop: 6, paddingBottom: 4, gap: 10 },
  orb: { width: 84, height: 84, borderRadius: 42, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center',
    shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 12, shadowOffset: { width: 0, height: 6 }, elevation: 4 },
  hint: { fontSize: 14, color: C.muted, minHeight: 20 },
  row: { flexDirection: 'row', gap: 8 },
  disclaimer: { textAlign: 'center', color: C.faint, fontSize: 12, marginTop: 7, marginBottom: 6 },
});
