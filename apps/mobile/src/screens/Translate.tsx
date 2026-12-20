import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { generate, stopBrain } from '../brain';
import { translatePrompt } from '../text';
import { applyEdit } from '../ui/Keypad';
import { Keyboard } from '../ui/Keyboard';
import { Pill, Suggestions } from '../ui/parts';
import { base, C, FONT } from '../ui/theme';

const EXAMPLES: [string, boolean][] = [
  ['Is he related to our Constitution?', true],
  ['Please drink plenty of water when it is hot.', true],
  ['ꯃꯍꯥꯛ ꯑꯁꯤ ꯀꯟꯁꯇꯤꯇ꯭ꯌꯨꯁꯟ ꯁꯦꯝꯕꯗ ꯑꯆꯧꯕ ꯊꯧꯗꯥꯡ ꯂꯧꯈꯤꯕ ꯁꯤꯕꯤꯜ ꯔꯥꯏꯠꯁ ꯑꯦꯛꯇꯤꯚꯤꯁꯠ ꯑꯃ ꯑꯣꯏꯔꯝꯃꯤ꯫', false],
];

export function Translate() {
  const [toMayek, setToMayek] = useState(true);
  const [src, setSrc] = useState('');
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [out, setOut] = useState('');
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [keys, setKeys] = useState(false);

  async function go(text = src, mayek = toMayek) {
    text = text.trim();
    if (!text) return;
    if (busy) await stopBrain();
    setBusy(true); setNote('Translating…'); setOut(''); setKeys(false);
    try {
      const [, a] = await generate([{ role: 'user', content: translatePrompt(text, mayek) }], {
        maxTokens: 300, onUpdate: (_, a) => setOut(a),
      });
      setOut(a);
      setNote('');
    } catch (e: any) {
      setNote(`Something went wrong: ${e?.message || e}`);
    } finally {
      setBusy(false);
    }
  }

  function swap() {
    const o = out.trim();
    setToMayek(m => !m);
    if (o) { setSrc(o); setOut(''); }
  }

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ paddingTop: 8, paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <View style={s.langbar}>
          <Text style={s.lang}>{toMayek ? 'English' : 'Meitei Mayek'}</Text>
          <Pressable onPress={swap} style={s.swap} accessibilityLabel="Swap languages" hitSlop={6}>
            <Text style={s.swapText}>⇄</Text>
          </Pressable>
          <Text style={s.lang}>{toMayek ? 'Meitei Mayek' : 'English'}</Text>
        </View>
        <View style={[base.card, base.shadow, s.card]}>
          <TextInput style={s.box} value={src} onChangeText={setSrc} multiline placeholder="Enter text"
            placeholderTextColor={C.faint} showSoftInputOnFocus={!keys} selection={keys ? sel : undefined}
            onSelectionChange={e => setSel(e.nativeEvent.selection)} />
          <View style={s.row}>
            <Pill label="ꯀ" mayek square on={keys} a11y="Meitei Mayek keyboard"
            onPress={() => { if (!keys) setSel({ start: src.length, end: src.length }); setKeys(k => !k); }} />
            <View style={{ flex: 1 }} />
            <Pressable style={[base.button, busy && { backgroundColor: '#D9D3C9' }]} onPress={() => go()} disabled={busy}>
              <Text style={base.buttonText}>Translate</Text>
            </Pressable>
          </View>
        </View>
        <View style={[s.card, s.out]}>
          {out ? <Text style={s.outText} selectable>{out}</Text>
            : <Text style={[s.outText, { color: C.faint, fontFamily: undefined, fontSize: 16 }]}>{note || 'Translation'}</Text>}
          {!!out && !!note && <Text style={[base.small, { marginTop: 6 }]}>{note}</Text>}
        </View>
        <Suggestions style={{ marginTop: 14 }} items={EXAMPLES.map(([t, m]) => ({
          q: t, en: m ? 'English → Meitei Mayek' : 'Meitei Mayek → English',
          onPress: () => { setSrc(t); setToMayek(m); go(t, m); },
        }))} />
      </ScrollView>
      {keys && (
        <Keyboard cursor={sel.start} onDone={() => setKeys(false)} onKey={e => {
          const r = applyEdit(src, sel, e);
          setSrc(r.text);
          setSel({ start: r.cursor, end: r.cursor });
        }} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  langbar: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', marginVertical: 8, paddingHorizontal: 16 },
  lang: { flex: 1, textAlign: 'center', fontSize: 15, fontWeight: '600', color: C.ink },
  swap: { width: 38, height: 38, borderRadius: 10, alignItems: 'center', justifyContent: 'center' },
  swapText: { fontSize: 20, color: C.muted },
  card: { marginHorizontal: 16, marginTop: 10 },
  box: { minHeight: 120, maxHeight: 260, padding: 0, fontFamily: FONT, fontSize: 18, lineHeight: 29, color: C.ink, textAlignVertical: 'top' },
  row: { flexDirection: 'row', alignItems: 'center', marginTop: 8 },
  out: { backgroundColor: C.soft, borderRadius: 22, padding: 18, minHeight: 130 },
  outText: { fontFamily: FONT, fontSize: 18, lineHeight: 29, color: C.ink },
});
