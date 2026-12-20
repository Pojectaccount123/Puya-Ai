// The conversation: ask out loud or type, in Manipuri. Speech becomes text on the phone (MeiteiLon STT),
// Google Gemini answers with the person's own key, and the answer is read out on the phone (MeiteiLon TTS)
// while it arrives. One speech model is loaded at a time: the voice is freed while you speak, the
// recogniser before answers.

import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { ActivityIndicator, Animated, Easing, Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ask as askGemini, type Message, type Model } from '../gemini';
import { useKey } from '../key';
import { Cancelled } from '../mouth';
import { askMicrophone, ears, mouth, play, startRecording, stopPlaying, stopRecording } from '../native';
import { usePrefs } from '../prefs';
import { asQuestion, dropListMarker, sentences, speechPieces } from '../text';
import { Download, type Progress } from '../ui/Download';
import { Icon, type IconName } from '../ui/icons';
import { FadeIn, LargeTitle, NavBar, NavIcon, Row, Section } from '../ui/kit';
import { Report, type Reported } from '../ui/Report';
import { C, F, FONT, HAIR } from '../ui/theme';
import { useTyping } from '../ui/Typing';

type Phase = 'idle' | 'recording' | 'hearing' | 'thinking' | 'speaking';
type Turn = {
  id: number; role: 'user' | 'bot'; text: string; spoken?: boolean; typing?: boolean; error?: string;
  question?: string; model?: Model; reported?: boolean;
  again?: { question: string; shown: string; spoken: boolean };   // a failed answer: ask again
};

export const EXAMPLE: [string, string] = ['ꯊꯥ ꯈꯨꯗꯤꯡꯒꯤ ꯀꯔꯝꯅ ꯁꯦꯜ ꯇꯨꯡꯁꯤꯟꯕ ꯉꯝꯒꯅꯤ?', 'How can I save money every month?'];
const MAX_QUESTION = 2000;
let nextId = 1;

const tap = (style = Haptics.ImpactFeedbackStyle.Light) => { Haptics.impactAsync(style).catch(() => {}); };
const oops = (e: any) => (e?.name === 'Plain' ? e.message : 'Something went wrong. Please try again.');

export function Ask({ active, haveSpeech, progress, dlError, onDownload, onSettings, onConnect, onPad }: {
  active: boolean; haveSpeech: boolean; progress: Progress; dlError: string; onDownload: () => void;
  onSettings: () => void; onConnect: () => void; onPad: (open: boolean) => void;
}) {
  const prefs = usePrefs();
  const key = useKey();
  const typing = useTyping(onPad);
  const [turns, setTurns] = useState<Turn[]>([]);
  const [phase, setPhaseState] = useState<Phase>('idle');
  const [note, setNote] = useState('');                   // a short message above the box (microphone, no speech)
  const [seconds, setSeconds] = useState(0);
  const [reporting, setReporting] = useState<(Reported & { id: number }) | null>(null);
  const [copied, setCopied] = useState(0);
  const [reading, setReading] = useState(0);              // the answer being read out
  const phaseRef = useRef<Phase>('idle');
  const run = useRef(0);                                  // bumped to cancel whatever is under way
  const abort = useRef<AbortController | null>(null);
  const history = useRef<Message[]>([]);
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  const follow = useRef(true);                            // keep the newest message in view
  const frame = useRef<number | null>(null);
  const pending = useRef<{ id: number; text: string } | null>(null);
  const muted = useRef(false);                             // left this screen: stop reading out
  const visible = useRef(active);
  visible.current = active;
  const top = useSafeAreaInsets().top;

  const setPhase = (p: Phase) => { phaseRef.current = p; setPhaseState(p); };
  const update = (id: number, patch: Partial<Turn>) => setTurns(t => t.map(x => (x.id === id ? { ...x, ...patch } : x)));
  // The answer grows many times a second: show it once per frame.
  const showSoFar = (id: number, text: string) => {
    pending.current = { id, text };
    if (frame.current != null) return;
    frame.current = requestAnimationFrame(() => {
      frame.current = null;
      const p = pending.current;
      if (p) update(p.id, { text: p.text });
    });
  };
  const flush = () => {
    if (frame.current != null) cancelAnimationFrame(frame.current);
    frame.current = null;
    pending.current = null;
  };

  useEffect(() => {
    if (phase !== 'recording') return;
    setSeconds(0);
    const t = setInterval(() => setSeconds(n => n + 1), 1000);
    return () => clearInterval(t);
  }, [phase]);

  useEffect(() => () => {                                  // leaving: stop everything, free the speech models
    run.current++;
    abort.current?.abort();
    flush();
    mouth.cancel();
    stopPlaying();
    if (phaseRef.current === 'recording') stopRecording().catch(() => {});
    ears.unload().catch(() => {});
    mouth.unload().catch(() => {});
  }, []);

  useEffect(() => {
    if (active) return;
    typing.close();
    cancelRecording();
    muted.current = true;
    mouth.cancel();
    stopPlaying();
  }, [active]);

  // Stops listening, answering and speaking; a half-written answer stays as it is.
  function stopAll() {
    run.current++;
    abort.current?.abort();
    abort.current = null;
    flush();
    mouth.cancel();
    stopPlaying();
    setTurns(t => t.map(x => (x.typing ? { ...x, typing: false, text: x.text || '…' } : x)));
    setPhase('idle');
    deactivateKeepAwake('assistant').catch(() => {});
  }

  function newConversation() {
    stopAll();
    if (phaseRef.current === 'recording') stopRecording().catch(() => {});
    history.current = [];
    setTurns([]); setNote('');
    typing.setText('');
  }

  // Reads sentences out in order, each as soon as it is made; resolves when all have played.
  function speaker(mine: number) {
    const plays: Promise<void>[] = [];
    const free = ears.unload().catch(() => {});           // one speech model at a time
    const say = (sentence: string) => {
      const text = dropListMarker(sentence);
      if (!text) return;
      for (const piece of speechPieces(text)) {
        plays.push(free.then(() => mouth.speak(piece, prefs.voice)).then(wav => {
          if (mine !== run.current || muted.current) return;
          setPhase('speaking');
          return play(wav);
        }).catch(e => { if (!(e instanceof Cancelled)) throw e; }));
      }
    };
    return { say, done: () => Promise.all(plays) };
  }

  async function ask(question: string, shown: string, spoken: boolean) {
    if (phaseRef.current !== 'idle') return;
    if (!key) { onConnect(); return; }
    const mine = ++run.current;
    muted.current = !visible.current;
    const ctl = new AbortController();
    abort.current = ctl;
    const userId = nextId++, botId = nextId++;
    follow.current = true;
    setTurns(t => [...t, { id: userId, role: 'user', text: shown, spoken }, { id: botId, role: 'bot', text: '', typing: true }]);
    setNote('');
    setPhase('thinking');
    activateKeepAwakeAsync('assistant').catch(() => {});
    const aloud = prefs.aloud && haveSpeech;
    const out = speaker(mine);
    if (aloud) { setReading(botId); ears.unload().then(() => mouth.load()).catch(() => {}); }   // read the voice while Gemini answers
    let said = 0;
    try {
      const answer = await askGemini(history.current, question, all => {
        if (mine !== run.current) return;
        showSoFar(botId, all);
        if (aloud) {
          const done = sentences(all).slice(0, -1);         // the last one may not be finished yet
          while (said < done.length) out.say(done[said++]);
        }
      }, ctl.signal);
      if (mine !== run.current) return;
      flush();
      update(botId, { text: answer.text, typing: false, question: shown, model: answer.model });
      history.current.push({ role: 'user', text: question },
        { role: 'model', text: answer.text, model: answer.model, signature: answer.signature });
      if (aloud) {
        const all = sentences(answer.text);
        while (said < all.length) out.say(all[said++]);
      }
      await out.done();
    } catch (e: any) {
      if (mine !== run.current || e?.name === 'AbortError') return;
      flush();
      mouth.cancel();
      stopPlaying();
      update(botId, { typing: false, text: '', error: oops(e), again: { question, shown, spoken } });
    } finally {
      if (mine === run.current) {
        abort.current = null;
        setPhase('idle');
        deactivateKeepAwake('assistant').catch(() => {});
      }
    }
  }

  function askAgain(t: Turn) {
    if (!t.again || phaseRef.current !== 'idle') return;
    const { question, shown, spoken } = t.again;
    setTurns(list => {
      const i = list.findIndex(x => x.id === t.id);
      return i > 0 ? [...list.slice(0, i - 1), ...list.slice(i + 1)] : list.filter(x => x.id !== t.id);
    });
    ask(question, shown, spoken);
  }

  // 16 kHz samples -> text on the phone -> a question to Gemini.
  async function hear(samples: Float32Array) {
    const mine = ++run.current;
    setPhase('hearing'); setNote('');
    activateKeepAwakeAsync('assistant').catch(() => {});
    try {
      await mouth.unload();
      await ears.load();
      const heard = (await ears.transcribe(samples)).trim();
      await ears.unload();                                  // room for the voice
      if (mine !== run.current) return;
      setPhase('idle');
      if (!heard) { setNote("I couldn't hear any speech. Try again, a little closer to the microphone."); return; }
      await ask(asQuestion(heard), heard, true);
    } catch (e: any) {
      if (mine === run.current) { setNote(oops(e)); setPhase('idle'); }
      ears.unload().catch(() => {});
    } finally {
      if (mine === run.current && phaseRef.current === 'hearing') setPhase('idle');
      deactivateKeepAwake('assistant').catch(() => {});
    }
  }

  async function record() {
    if (!key) { onConnect(); return; }
    if (!(await askMicrophone())) {
      setNote('MeiteiLon Assistant needs the microphone to hear you. Allow it in your phone’s Settings, under Apps.');
      return;
    }
    stopAll();
    typing.close();
    try {
      await startRecording();
      tap(Haptics.ImpactFeedbackStyle.Medium);
      setPhase('recording'); setNote('');
      mouth.unload().then(() => ears.load()).catch(() => {});   // read the recogniser while you speak
    } catch (e: any) { setPhase('idle'); setNote(oops(e)); }
  }

  async function finishRecording() {
    if (phaseRef.current !== 'recording') return;
    tap();
    try { await hear(await stopRecording()); } catch (e: any) { setPhase('idle'); setNote(oops(e)); }
  }

  function cancelRecording() {
    if (phaseRef.current !== 'recording') return;
    run.current++;
    stopRecording().catch(() => {});
    setPhase('idle');
  }

  async function listen(t: Turn) {
    if (!haveSpeech) return;
    if (phaseRef.current !== 'idle') { stopAll(); return; }
    const mine = ++run.current;
    muted.current = !visible.current;
    setReading(t.id);
    setPhase('speaking');
    activateKeepAwakeAsync('assistant').catch(() => {});
    const out = speaker(mine);
    try {
      sentences(t.text).forEach(out.say);
      await out.done();
    } catch (e: any) {
      if (mine === run.current) setNote(oops(e));
    } finally {
      if (mine === run.current) { setPhase('idle'); deactivateKeepAwake('assistant').catch(() => {}); }
    }
  }

  function copy(t: Turn) {
    Clipboard.setStringAsync(t.text).catch(() => {});
    tap();
    setCopied(t.id);
    setTimeout(() => setCopied(c => (c === t.id ? 0 : c)), 1500);
  }

  function send(text = typing.text) {
    text = text.trim();
    if (!text || phaseRef.current !== 'idle') return;
    if (!key) { onConnect(); return; }
    tap();
    typing.setText('');
    typing.close();
    ask(text, text, false);
  }

  const busy = phase === 'thinking' || phase === 'speaking';
  const empty = turns.length === 0;
  const hasText = !!typing.text.trim();

  let action: { icon: IconName; label: string; onPress: () => void; dark?: boolean; off?: boolean };
  if (busy) action = { icon: 'stop', label: 'Stop', onPress: stopAll, dark: true };
  else if (hasText || !haveSpeech) action = { icon: 'up', label: 'Send', onPress: () => send(), off: !hasText };
  else action = { icon: 'micFill', label: 'Ask out loud', onPress: record };

  return (
    <View style={{ flex: 1, paddingTop: top, backgroundColor: empty ? C.grouped : C.bg }}>
      <NavBar line={!empty}
        left={empty ? undefined : <NavIcon name="edit" label="New conversation" onPress={newConversation} />}
        title={empty ? undefined : 'MeiteiLon'}
        right={<NavIcon name="settings" label="Settings" onPress={onSettings} />} />

      <ScrollView ref={scroll} style={{ flex: 1 }} keyboardShouldPersistTaps="handled"
        contentContainerStyle={empty ? { paddingBottom: 20 } : s.thread}
        scrollEventThrottle={64}
        onScroll={e => {
          const { contentOffset, contentSize, layoutMeasurement } = e.nativeEvent;
          follow.current = contentSize.height - (contentOffset.y + layoutMeasurement.height) < 120;
        }}
        onContentSizeChange={() => { if (follow.current && !empty) scroll.current?.scrollToEnd({ animated: true }); }}>
        {empty ? (
          <>
            <LargeTitle title="Ask" sub="Ask anything in Manipuri, out loud or by typing." />
            {key === null && (
              <Section>
                <Row icon="key" title="Connect to Gemini" sub="Free. Takes about two minutes." onPress={onConnect} chevron />
              </Section>
            )}
            <Section header="Try asking">
              <Row title={EXAMPLE[0]} sub={EXAMPLE[1]} mayek chevron onPress={() => send(EXAMPLE[0])} a11y={EXAMPLE[1]} />
            </Section>
            {!haveSpeech && (
              <Download progress={progress} error={dlError} onStart={onDownload} why="Speak your questions and hear the answers" />
            )}
          </>
        ) : turns.map(t => (
          <FadeIn key={t.id}>
            {t.role === 'user' ? (
              <View style={s.mine}>
                <View style={s.mineBubble}><Text style={s.mineText} selectable>{t.text}</Text></View>
                {t.spoken && <Text style={s.caption}>Spoken</Text>}
              </View>
            ) : t.error ? (
              <View style={s.theirs}>
                <Text style={s.error}>{t.error}</Text>
                {!!t.again && (
                  <Pressable onPress={() => askAgain(t)} hitSlop={8} disabled={phase !== 'idle'} accessibilityRole="button">
                    <Text style={[s.again, phase !== 'idle' && { opacity: 0.4 }]}>Try Again</Text>
                  </Pressable>
                )}
              </View>
            ) : (
              <View style={s.theirs}>
                <View style={s.theirsBubble}>
                  {t.typing && !t.text ? <Dots /> : <Text style={s.theirsText} selectable>{t.text}</Text>}
                </View>
                {!t.typing && !!t.question && (
                  <View style={s.actions}>
                    {haveSpeech && <Action icon="speaker" label={phase === 'speaking' && reading === t.id ? 'Stop' : 'Listen'}
                      onPress={() => listen(t)} disabled={phase === 'recording' || phase === 'hearing' || phase === 'thinking'} />}
                    <Action icon={copied === t.id ? 'check' : 'copy'} label={copied === t.id ? 'Copied' : 'Copy'} onPress={() => copy(t)} />
                    {t.reported ? <Action icon="check" label="Reported" />
                      : <Action icon="flag" label="Report" onPress={() => setReporting({ id: t.id, question: t.question!, answer: t.text, model: t.model! })} />}
                  </View>
                )}
              </View>
            )}
          </FadeIn>
        ))}
      </ScrollView>

      {!!note && <Text style={s.note} accessibilityLiveRegion="polite">{note}</Text>}

      <View style={s.composer}>
        <View style={s.capsule}>
          {phase === 'recording' ? (
            <>
              <Pressable onPress={cancelRecording} hitSlop={8} style={s.side} accessibilityRole="button" accessibilityLabel="Cancel">
                <Icon name="close" size={24} color={C.tertiary} />
              </Pressable>
              <Pulse />
              <Text style={s.status}>Listening  {Math.floor(seconds / 60)}:{String(seconds % 60).padStart(2, '0')}</Text>
              <Round icon="up" label="Done, ask this" onPress={finishRecording} />
            </>
          ) : phase === 'hearing' ? (
            <>
              <View style={s.side}><ActivityIndicator color={C.tertiary} /></View>
              <Text style={[s.status, { marginLeft: 0 }]}>Writing down what you said…</Text>
              <Round icon="up" label="Please wait" off />
            </>
          ) : (
            <>
              {typing.toggle}
              <TextInput {...typing.field} style={s.input} placeholder="Ask in Manipuri" placeholderTextColor={C.faint}
                multiline maxLength={MAX_QUESTION} accessibilityLabel="Your question" />
              <Round {...action} />
            </>
          )}
        </View>
        <Text style={s.disclaimer}>Gemini can make mistakes. Check important answers.</Text>
      </View>
      {typing.keypad}

      <Report item={reporting} onClose={() => setReporting(null)}
        onSent={() => { if (reporting) update(reporting.id, { reported: true }); setReporting(null); }} />
    </View>
  );
}

function Round({ icon, label, onPress, dark, off }: { icon: IconName; label: string; onPress?: () => void; dark?: boolean; off?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={off || !onPress} hitSlop={6} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [s.round, dark && { backgroundColor: C.label }, off && { backgroundColor: C.field },
        pressed && { transform: [{ scale: 0.92 }] }]}>
      <Icon name={icon} size={icon === 'stop' ? 16 : 21} color="#FFFFFF" />
    </Pressable>
  );
}

function Action({ icon, label, onPress, disabled }: { icon: IconName; label: string; onPress?: () => void; disabled?: boolean }) {
  return (
    <Pressable onPress={onPress} disabled={disabled || !onPress} hitSlop={8} accessibilityRole="button" accessibilityLabel={label}
      style={({ pressed }) => [s.action, (pressed || disabled) && { opacity: 0.4 }]}>
      <Icon name={icon} size={17} color={C.tertiary} />
      <Text style={s.actionText}>{label}</Text>
    </Pressable>
  );
}

// Three dots while Gemini starts its answer.
function Dots() {
  const v = useRef(new Animated.Value(0)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.timing(v, { toValue: 3, duration: 1200, easing: Easing.linear, useNativeDriver: true }));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return (
    <View style={s.dots} accessibilityLabel="Gemini is answering">
      {[0, 1, 2].map(i => (
        <Animated.View key={i} style={[s.dot, {
          opacity: v.interpolate({ inputRange: [0, 0.5 + i * 0.5, 1 + i * 0.5, 3], outputRange: [0.3, 0.3, 1, 0.3], extrapolate: 'clamp' }),
        }]} />
      ))}
    </View>
  );
}

// The red dot while recording.
function Pulse() {
  const v = useRef(new Animated.Value(1)).current;
  useEffect(() => {
    const loop = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 0.25, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 1, duration: 600, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    loop.start();
    return () => loop.stop();
  }, [v]);
  return <Animated.View style={[s.pulse, { opacity: v }]} />;
}

const s = StyleSheet.create({
  thread: { paddingHorizontal: 14, paddingTop: 14, paddingBottom: 10 },
  mine: { alignItems: 'flex-end', marginBottom: 12 },
  mineBubble: { maxWidth: '82%', backgroundColor: C.tint, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  mineText: { fontFamily: FONT, fontSize: 16.5, lineHeight: 26, color: '#FFFFFF' },
  caption: { fontFamily: F.regular, fontSize: 12, color: C.tertiary, marginTop: 4, marginRight: 6 },
  theirs: { alignItems: 'flex-start', marginBottom: 16 },
  theirsBubble: { maxWidth: '88%', backgroundColor: C.fill, borderRadius: 20, paddingHorizontal: 14, paddingVertical: 8 },
  theirsText: { fontFamily: FONT, fontSize: 16.5, lineHeight: 26, color: C.label },
  actions: { flexDirection: 'row', gap: 18, marginTop: 8, marginLeft: 8 },
  action: { flexDirection: 'row', alignItems: 'center', gap: 5 },
  actionText: { fontFamily: F.regular, fontSize: 13.5, color: C.tertiary },
  error: { fontFamily: F.regular, fontSize: 15, lineHeight: 21, color: C.secondary, maxWidth: '90%', marginLeft: 4 },
  again: { fontFamily: F.semibold, fontSize: 15, color: C.tint, marginTop: 8, marginLeft: 4 },
  dots: { flexDirection: 'row', gap: 5, height: 26, alignItems: 'center', paddingHorizontal: 2 },
  dot: { width: 7, height: 7, borderRadius: 3.5, backgroundColor: C.tertiary },
  note: { fontFamily: F.regular, fontSize: 13.5, lineHeight: 19, color: C.tint, textAlign: 'center', marginHorizontal: 24, marginBottom: 6 },
  composer: { paddingHorizontal: 10, paddingTop: 6, paddingBottom: 4 },
  capsule: { flexDirection: 'row', alignItems: 'flex-end', minHeight: 46, backgroundColor: C.card, borderRadius: 23,
    borderWidth: HAIR, borderColor: C.field, paddingLeft: 5, paddingRight: 5, paddingVertical: 4 },
  side: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  input: { flex: 1, maxHeight: 130, minHeight: 36, paddingTop: 6, paddingBottom: 4, paddingHorizontal: 4, fontFamily: FONT,
    fontSize: 16.5, lineHeight: 26, color: C.label, textAlignVertical: 'top' },
  round: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.tint, alignItems: 'center', justifyContent: 'center' },
  pulse: { width: 10, height: 10, borderRadius: 5, backgroundColor: C.tint, alignSelf: 'center', marginLeft: 4 },
  status: { flex: 1, alignSelf: 'center', fontFamily: F.regular, fontSize: 15.5, color: C.label, marginLeft: 10 },
  disclaimer: { fontFamily: F.regular, fontSize: 11.5, color: C.faint, textAlign: 'center', marginTop: 6 },
});
