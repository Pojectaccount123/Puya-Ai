import { useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { generate, stopBrain } from '../brain';
import { translatePrompt } from '../text';
import { applyEdit, Keypad } from '../ui/Keypad';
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
    setBusy(true); setNote('Translating…'); setOut('');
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

  return (
    <View style={{ flex: 1 }}>
      <ScrollView contentContainerStyle={{ padding: 16 }} keyboardShouldPersistTaps="handled">
        <View style={s.seg}>
          {[true, false].map(m => (
            <Pressable key={String(m)} style={[s.segBtn, toMayek === m && s.segOn]} onPress={() => setToMayek(m)}>
              <Text style={[s.segText, toMayek === m && { color: '#fff' }]}>{m ? 'English → Manipuri' : 'Manipuri → English'}</Text>
            </Pressable>
          ))}
        </View>
        <View style={[base.card, { padding: 0, marginTop: 12 }]}>
          <TextInput style={s.box} value={src} onChangeText={setSrc} multiline placeholder={toMayek ? 'Type English text' : 'Type Meitei Mayek text'}
            placeholderTextColor={C.muted} showSoftInputOnFocus={!keys} selection={keys ? sel : undefined}
            onSelectionChange={e => setSel(e.nativeEvent.selection)} />
          <View style={s.row}>
            <Pressable style={[s.keyBtn, keys && { backgroundColor: C.ink }]} onPress={() => setKeys(k => !k)} accessibilityLabel="Meitei Mayek keyboard">
              <Text style={[s.keyBtnText, keys && { color: '#fff' }]}>ꯀ</Text>
            </Pressable>
            <Pressable style={[base.button, { paddingVertical: 10 }]} onPress={() => go()} disabled={busy}>
              <Text style={base.buttonText}>{busy ? 'Translating…' : 'Translate'}</Text>
            </Pressable>
          </View>
        </View>
        <View style={[base.card, { marginTop: 12, minHeight: 110 }]}>
          <Text style={[base.text, { fontSize: 18, lineHeight: 28 }]} selectable>{out}</Text>
          {!!note && <Text style={[base.small, { marginTop: 6 }]}>{note}</Text>}
          {!out && !note && <Text style={base.small}>The translation appears here. Press and hold to copy it.</Text>}
        </View>
        <Text style={[base.small, { marginTop: 18, marginBottom: 8 }]}>Examples</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap' }}>
          {EXAMPLES.map(([t, m]) => (
            <Pressable key={t} style={base.chip} onPress={() => { setSrc(t); setToMayek(m); go(t, m); }}>
              <Text style={base.chipText} numberOfLines={1}>{t.length > 44 ? t.slice(0, 42) + '…' : t}</Text>
            </Pressable>
          ))}
        </View>
      </ScrollView>
      {keys && (
        <Keypad onDone={() => setKeys(false)} onKey={e => {
          const r = applyEdit(src, sel, e);
          setSrc(r.text);
          setSel({ start: r.cursor, end: r.cursor });
        }} />
      )}
    </View>
  );
}

const s = StyleSheet.create({
  seg: { flexDirection: 'row', backgroundColor: C.card, borderRadius: 999, borderWidth: 1, borderColor: C.line, padding: 3 },
  segBtn: { flex: 1, paddingVertical: 9, borderRadius: 999, alignItems: 'center' },
  segOn: { backgroundColor: C.ink },
  segText: { fontFamily: FONT, fontSize: 14, color: C.ink },
  box: { minHeight: 120, padding: 16, fontFamily: FONT, fontSize: 18, lineHeight: 28, color: C.ink, textAlignVertical: 'top' },
  row: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', padding: 10, borderTopWidth: 1, borderColor: C.line },
  keyBtn: { width: 40, height: 40, borderRadius: 20, borderWidth: 1, borderColor: C.line, backgroundColor: C.card,
    alignItems: 'center', justifyContent: 'center' },
  keyBtnText: { fontFamily: FONT, fontSize: 18, color: C.ink },
});
