import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { AppState, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { generate, stopBrain } from '../brain';
import { flush, getSharing, now, setSharing, settle, type Answer, type Rating, type Share } from '../feedback';
import { BOXED_INSTR, finalAnswer, type Message } from '../text';
import { FixSheet, ShareSheet, Thumbs } from '../ui/Feedback';
import { applyEdit } from '../ui/Keypad';
import { Keyboard } from '../ui/Keyboard';
import { BotTurn, Hello, Pill, SendButton, Suggestions, UserBubble } from '../ui/parts';
import { base, C, FONT } from '../ui/theme';

type Turn = { id: number; role: 'user' | 'bot'; text: string; final?: string | null; work?: string; workSeconds?: number; typing?: boolean;
  rating?: Rating; thanks?: boolean };

const EXAMPLES: [string, string, boolean][] = [
  ['ꯃꯍꯩ-ꯃꯁꯤꯡ ꯇꯝꯕ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', 'Why is education important?', false],
  ['ꯏꯃꯨꯡ-ꯃꯅꯨꯡ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', 'Why is family important?', false],
  ['ꯑꯩꯈꯣꯏꯒꯤ ꯂꯣꯟ ꯑꯁꯤ ꯀꯌꯥꯝ ꯃꯔꯨ ꯑꯣꯏꯕꯒꯦ?', 'How important is our language?', false],
  ['ꯂꯦꯄꯇꯣꯞ ꯑꯃꯒꯤ ꯃꯃꯜ ꯑꯁꯤ ꯗꯣꯂꯔ 1000ꯅꯤ꯫ ꯀꯔꯤꯒꯨꯝꯕ ꯅꯍꯥꯛꯅ ꯆꯥꯗ 20ꯒꯤ ꯔꯤꯀꯥꯎꯟ꯭ꯇ ꯑꯃ ꯐꯪꯂꯕꯗꯤ, ꯅꯍꯥꯛꯅ ꯀꯌꯥꯝ ꯄꯤꯒꯗꯒꯦ?',
    'Maths: a $1000 laptop with 20% off', true],
];

let nextId = 1;

export function Chat() {
  const [turns, setTurns] = useState<Turn[]>([]);
  const [input, setInput] = useState('');
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [think, setThink] = useState(false);
  const [busy, setBusy] = useState(false);
  const [keys, setKeys] = useState(false);
  const [error, setError] = useState('');
  const history = useRef<Message[]>([]);       // answers only, never the working
  const scroll = useRef<ComponentRef<typeof ScrollView>>(null);
  // Feedback (src/feedback.ts): this conversation's answers, the open sheets, and a one-time note.
  const answers = useRef(new Map<number, Answer>());
  const [ask, setAsk] = useState<((s: Share) => void) | null>(null);
  const [fixing, setFixing] = useState<number | null>(null);
  const [notice, setNotice] = useState('');
  const toldOff = useRef(false);
  const all = () => [...answers.current.values()];

  // Leaving the app or starting a new chat settles every answer; whatever waits from before goes now.
  useEffect(() => {
    flush();
    const sub = AppState.addEventListener('change', st => { if (st !== 'active') settle(all(), true); });
    return () => { sub.remove(); settle(all(), true); };
  }, []);

  const update = (id: number, patch: Partial<Turn>) => setTurns(t => t.map(x => (x.id === id ? { ...x, ...patch } : x)));

  async function send(text: string, step: boolean) {
    text = text.trim();
    if (!text || busy) return;
    settle(all(), true);                       // a new question settles the earlier answers
    setNotice('');
    setInput(''); setSel({ start: 0, end: 0 }); setError(''); setKeys(false);
    const botId = nextId + 1;
    setTurns(t => [...t, { id: nextId, role: 'user', text }, { id: botId, role: 'bot', text: '', typing: true }]);
    nextId += 2;
    const msgs: Message[] = step ? [] : history.current.slice(-2);   // a small model follows best with little context
    msgs.push({ role: 'user', content: step ? `${text}\n\n${BOXED_INSTR}` : text });
    setBusy(true);
    activateKeepAwakeAsync('chat').catch(() => {});
    const began = Date.now();
    let workDone = 0;
    try {
      const [work, answer] = await generate(msgs, {
        think: step, maxTokens: step ? 700 : 400,
        onUpdate: (w, a) => {
          if (a && !workDone) workDone = Date.now();
          const f = finalAnswer(a, text);
          update(botId, { work: step ? w : undefined, text: f.text, final: f.answer, workSeconds: Math.max(1, Math.round(((workDone || Date.now()) - began) / 1000)) });
        },
      });
      const f = finalAnswer(answer, text);
      const said = [f.text, f.answer].filter(Boolean).join('\n');
      if (said) answers.current.set(botId, { question: text, answer: said, date: now(), rating: null, correction: null });
      update(botId, { work: step ? work : undefined, text: f.text || (f.answer ? '' : '…'), final: f.answer, typing: false,
        workSeconds: Math.max(1, Math.round(((workDone || Date.now()) - began) / 1000)) });
      if (!step && answer) history.current.push({ role: 'user', content: text }, { role: 'assistant', content: answer });
    } catch (e: any) {
      update(botId, { typing: false, text: '…' });
      setError(`Something went wrong: ${e?.message || e}`);
    } finally {
      setBusy(false);
      deactivateKeepAwake('chat').catch(() => {});
    }
  }

  function askShare(): Promise<Share> {
    return new Promise(done => setAsk(() => done));
  }

  async function rate(id: number, kind: 'up' | 'down') {
    const a = answers.current.get(id);
    if (!a) return;
    a.rating = a.rating === kind ? null : kind;
    update(id, { rating: a.rating });
    let share = getSharing();
    if (a.rating && share === null) share = await askShare();
    if (a.rating === 'down' && share === 'yes' && !a.correction) { a.asking = true; setFixing(id); return; }
    if (a.rating && share === 'no' && !toldOff.current) {
      toldOff.current = true;
      setNotice('Not sent: sharing is off. You can turn it on in Settings.');
    }
    settle(all());
  }

  function fixed(better: string | null) {
    const a = fixing === null ? undefined : answers.current.get(fixing);
    if (a) {
      a.asking = false;
      if (better) { a.correction = better; update(fixing!, { thanks: true }); }
      settle(all());
    }
    setFixing(null);
  }

  const empty = turns.length === 0;
  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={[s.thread, empty && { flexGrow: 1, justifyContent: 'center' }]}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">
        {empty ? <Hello title="ꯈꯨꯔꯨꯝꯖꯔꯤ" sub="Ask anything in Meitei Mayek." mayek /> : turns.map(t => t.role === 'user'
          ? <UserBubble key={t.id} text={t.text} />
          : <BotTurn key={t.id} text={t.text} final={t.final} work={t.work} workSeconds={t.workSeconds} typing={t.typing}
              footer={answers.current.has(t.id) ? <Thumbs rating={t.rating ?? null} thanks={t.thanks} onRate={r => rate(t.id, r)} /> : null} />)}
        {!!error && <Text style={[base.small, { color: C.red }]}>{error}</Text>}
        {!!notice && <Text style={base.small}>{notice}</Text>}
      </ScrollView>

      {empty && (
        <Suggestions style={{ flexGrow: 0, marginBottom: 10 }} items={EXAMPLES.map(([q, en, step]) => ({
          q, en, onPress: () => { setThink(step); send(q, step); },
        }))} />
      )}
      <View style={[s.composer, base.shadow]}>
        <TextInput style={s.input} value={input} onChangeText={setInput} placeholder="Message MeiteiLon"
          placeholderTextColor={C.faint} multiline showSoftInputOnFocus={!keys} selection={keys ? sel : undefined}
          onSelectionChange={e => setSel(e.nativeEvent.selection)} />
        <View style={s.tools}>
          <Pill label="Step by step" on={think} onPress={() => setThink(t => !t)} a11y="Step by step, for maths" />
          <Pill label="ꯀ" mayek square on={keys} a11y="Meitei Mayek keyboard"
            onPress={() => { if (!keys) setSel({ start: input.length, end: input.length }); setKeys(k => !k); }} />
          <View style={{ flex: 1 }} />
          <SendButton busy={busy} disabled={!input.trim()} onPress={() => (busy ? stopBrain() : send(input, think))} />
        </View>
      </View>
      <Text style={s.disclaimer}>MeiteiLon runs on this phone and can make mistakes.</Text>
      {keys && (
        <Keyboard cursor={sel.start} onDone={() => setKeys(false)} onKey={e => {
          const r = applyEdit(input, sel, e);
          setInput(r.text);
          setSel({ start: r.cursor, end: r.cursor });
        }} />
      )}
      <ShareSheet open={!!ask} onChoose={on => { setSharing(on); ask?.(getSharing()); setAsk(null); }} />
      <FixSheet open={fixing !== null} question={fixing === null ? '' : answers.current.get(fixing)?.question ?? ''} onDone={fixed} />
    </View>
  );
}

const s = StyleSheet.create({
  thread: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  composer: { marginHorizontal: 12, backgroundColor: C.card, borderRadius: 24, borderWidth: 1, borderColor: C.line,
    paddingTop: 10, paddingBottom: 9, paddingLeft: 16, paddingRight: 10 },
  input: { maxHeight: 150, minHeight: 30, paddingTop: 2, paddingBottom: 6, paddingHorizontal: 0, fontFamily: FONT, fontSize: 16.5,
    lineHeight: 26, color: C.ink, textAlignVertical: 'top' },
  tools: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  disclaimer: { textAlign: 'center', color: C.faint, fontSize: 12, marginTop: 7, marginBottom: 6 },
});
