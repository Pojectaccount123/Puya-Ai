import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useRef, useState, type ComponentRef } from 'react';
import { Pressable, ScrollView, StyleSheet, Switch, Text, TextInput, View } from 'react-native';
import { generate, stopBrain } from '../brain';
import { BOXED_INSTR, tidy, type Message } from '../text';
import { applyEdit, Keypad } from '../ui/Keypad';
import { base, C, FONT } from '../ui/theme';

type Turn = { id: number; role: 'user' | 'bot'; text: string; work?: string; think?: boolean; typing?: boolean };

const EXAMPLES: [string, string, boolean][] = [
  ['ꯃꯍꯩ-ꯃꯁꯤꯡ ꯇꯝꯕ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', 'Why is education important?', false],
  ['ꯏꯃꯨꯡ-ꯃꯅꯨꯡ ꯑꯁꯤ ꯃꯔꯨ ꯑꯣꯏꯕ ꯃꯔꯝꯗꯤ ꯀꯔꯤꯅꯣ?', 'Why is family important?', false],
  ['ꯑꯩꯈꯣꯏꯒꯤ ꯂꯣꯟ ꯑꯁꯤ ꯀꯌꯥꯝ ꯃꯔꯨ ꯑꯣꯏꯕꯒꯦ?', 'How important is our language?', false],
  ['ꯂꯦꯄꯇꯣꯞ ꯑꯃꯒꯤ ꯃꯃꯜ ꯑꯁꯤ ꯗꯣꯂꯔ 1000ꯅꯤ꯫ ꯀꯔꯤꯒꯨꯝꯕ ꯅꯍꯥꯛꯅ ꯆꯥꯗ 20ꯒꯤ ꯔꯤꯀꯥꯎꯟ꯭ꯇ ꯑꯃ ꯐꯪꯂꯕꯗꯤ, ꯅꯍꯥꯛꯅ ꯀꯌꯥꯝ ꯄꯤꯒꯗꯒꯦ?',
    'Maths: a $1000 laptop with 20% off', true],
];

// **bold** for the final answer of a maths problem; everything else is plain text.
export function Rich({ text, style }: { text: string; style?: object }) {
  return (
    <Text style={[base.text, style]} selectable>
      {text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
        part.startsWith('**') && part.endsWith('**')
          ? <Text key={i} style={{ fontWeight: '700' }}>{part.slice(2, -2)}</Text>
          : part)}
    </Text>
  );
}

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

  const update = (id: number, patch: Partial<Turn>) => setTurns(t => t.map(x => (x.id === id ? { ...x, ...patch } : x)));

  async function send(text: string, step: boolean) {
    text = text.trim();
    if (!text || busy) return;
    setInput(''); setSel({ start: 0, end: 0 }); setError('');
    const botId = nextId + 1;
    setTurns(t => [...t, { id: nextId, role: 'user', text }, { id: botId, role: 'bot', text: '', think: step, typing: true }]);
    nextId += 2;
    const msgs: Message[] = step ? [] : history.current.slice(-2);   // a small model follows best with little context
    msgs.push({ role: 'user', content: step ? `${text}\n\n${BOXED_INSTR}` : text });
    setBusy(true);
    activateKeepAwakeAsync('chat').catch(() => {});
    try {
      const [, answer] = await generate(msgs, {
        think: step, maxTokens: step ? 700 : 400,
        onUpdate: (work, a) => update(botId, { work, text: tidy(a) }),
      });
      update(botId, { text: tidy(answer) || '…', typing: false });
      if (!step && answer) history.current.push({ role: 'user', content: text }, { role: 'assistant', content: answer });
    } catch (e: any) {
      update(botId, { typing: false });
      setError(`Something went wrong: ${e?.message || e}`);
    } finally {
      setBusy(false);
      deactivateKeepAwake('chat');
    }
  }

  function clear() {
    if (busy) stopBrain();
    history.current = [];
    setTurns([]);
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView ref={scroll} style={{ flex: 1 }} contentContainerStyle={{ padding: 16, paddingBottom: 8 }}
        onContentSizeChange={() => scroll.current?.scrollToEnd({ animated: true })} keyboardShouldPersistTaps="handled">
        {turns.length === 0 ? (
          <View style={s.empty}>
            <Text style={s.big}>ꯃꯤꯇꯩꯂꯣꯟ</Text>
            <Text style={[base.small, { textAlign: 'center' }]}>Ask anything in Meitei Mayek, or pick an example.</Text>
            <View style={s.chips}>
              {EXAMPLES.map(([q, en, step]) => (
                <Pressable key={en} style={base.chip} onPress={() => { setThink(step); send(q, step); }}>
                  <Text style={base.chipText}>{en}</Text>
                </Pressable>
              ))}
            </View>
          </View>
        ) : turns.map(t => t.role === 'user' ? (
          <View key={t.id} style={[s.bubble, s.user]}><Text style={[base.text, { color: '#fff' }]} selectable>{t.text}</Text></View>
        ) : (
          <View key={t.id} style={{ marginBottom: 12 }}>
            {t.think && !!t.work && (
              <View style={s.work}>
                <Text style={[base.small, { fontWeight: '600', marginBottom: 4 }]}>{t.typing && !t.text ? 'Working it out…' : 'Worked solution'}</Text>
                <Text style={[base.small, { color: C.ink }]} selectable>{t.work}</Text>
              </View>
            )}
            <View style={[s.bubble, s.bot]}>
              <Rich text={t.text || (t.typing ? '…' : '')} />
            </View>
          </View>
        ))}
        {!!error && <Text style={[base.small, { color: C.red }]}>{error}</Text>}
      </ScrollView>

      <View style={s.bar}>
        <View style={s.tools}>
          <View style={s.toggle}>
            <Switch value={think} onValueChange={setThink} trackColor={{ true: C.red, false: C.line }} />
            <Text style={base.small}>Step by step (maths)</Text>
          </View>
          {turns.length > 0 && (
            <Pressable onPress={clear}><Text style={[base.small, { color: C.ink }]}>New chat</Text></Pressable>
          )}
        </View>
        <View style={s.composer}>
          <Pressable style={[s.keyBtn, keys && { backgroundColor: C.ink }]} onPress={() => setKeys(k => !k)} accessibilityLabel="Meitei Mayek keyboard">
            <Text style={[s.keyBtnText, keys && { color: '#fff' }]}>ꯀ</Text>
          </Pressable>
          <TextInput style={s.input} value={input} onChangeText={setInput} placeholder="Message MeiteiLon"
            placeholderTextColor={C.muted} multiline showSoftInputOnFocus={!keys} selection={keys ? sel : undefined}
            onSelectionChange={e => setSel(e.nativeEvent.selection)} />
          <Pressable style={[s.send, busy && { backgroundColor: C.red }]} onPress={() => (busy ? stopBrain() : send(input, think))}
            accessibilityLabel={busy ? 'Stop' : 'Send'}>
            <Text style={s.sendText}>{busy ? '■' : '↑'}</Text>
          </Pressable>
        </View>
      </View>
      {keys && (
        <Keypad onDone={() => setKeys(false)} onKey={e => {
          const r = applyEdit(input, sel, e);
          setInput(r.text);
          setSel({ start: r.cursor, end: r.cursor });
        }} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  empty: { alignItems: 'center', paddingTop: 40 },
  big: { fontFamily: FONT, fontSize: 44, lineHeight: 64, color: C.red, marginBottom: 6 },
  chips: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', marginTop: 20 },
  bubble: { borderRadius: 18, paddingVertical: 10, paddingHorizontal: 14, maxWidth: '88%' },
  user: { alignSelf: 'flex-end', backgroundColor: C.ink, marginBottom: 12 },
  bot: { alignSelf: 'flex-start', backgroundColor: C.card, borderWidth: 1, borderColor: C.line },
  work: { backgroundColor: '#FBF9F4', borderLeftWidth: 3, borderColor: C.red, padding: 10, borderRadius: 8, marginBottom: 8 },
  bar: { borderTopWidth: 1, borderColor: C.line, backgroundColor: C.paper, paddingHorizontal: 12, paddingTop: 8, paddingBottom: 10 },
  tools: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginBottom: 6 },
  toggle: { flexDirection: 'row', alignItems: 'center', gap: 6 },
  composer: { flexDirection: 'row', alignItems: 'flex-end', gap: 8 },
  keyBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.card,
    alignItems: 'center', justifyContent: 'center' },
  keyBtnText: { fontFamily: FONT, fontSize: 18, color: C.ink },
  input: { flex: 1, minHeight: 40, maxHeight: 140, backgroundColor: C.card, borderRadius: 20, borderWidth: 1, borderColor: C.line,
    paddingHorizontal: 14, paddingTop: 9, paddingBottom: 9, fontFamily: FONT, fontSize: 16, color: C.ink },
  send: { width: 40, height: 40, borderRadius: 20, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  sendText: { color: '#fff', fontSize: 18, fontWeight: '700' },
});
