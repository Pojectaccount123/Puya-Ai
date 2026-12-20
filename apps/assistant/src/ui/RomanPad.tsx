// Type Manipuri in English letters, get Meitei Mayek: the word in progress shows in the text as its best
// spelling, and every spelling sits in the bar above the keys (scroll it, tap one). Space keeps the first.

import { useEffect, useMemo, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { candidates } from '../roman/candidates';
import type { Edit } from './Keypad';
import { NUMBERS } from './Keypad';
import { C, F, FONT } from './theme';

const ROWS = ['qwertyuiop', 'asdfghjkl', 'zxcvbnm'].map(r => Array.from(r));

export function RomanPad({ cursor, onKey, onDone, onSwitch }: {
  cursor: number; onKey: (e: Edit) => void; onDone: () => void; onSwitch: () => void;
}) {
  const [roman, setRoman] = useState('');          // the word being typed, in English letters
  const [numbers, setNumbers] = useState(false);
  const shown = useRef('');                         // its spelling as it stands in the text
  const expect = useRef(-1);                        // where the cursor is after our last edit
  const spaced = useRef(false);                     // we just put a space after a word
  const options = useMemo(() => (roman ? candidates(roman) : []), [roman]);

  // The cursor moved without us (a tap elsewhere in the text, or the message was sent): the word is
  // finished as it stands.
  useEffect(() => {
    if (roman && cursor !== expect.current) { setRoman(''); shown.current = ''; }
  }, [cursor, roman]);

  function show(next: string) {                     // replace the shown spelling with the next word's best one
    const spelling = next ? candidates(next)[0] ?? next : '';
    onKey({ remove: shown.current.length, insert: spelling });
    expect.current = cursor - shown.current.length + spelling.length;
    shown.current = spelling;
    setRoman(next);
  }

  function commit(word: string | null, after = '') {   // the word is done: word replaces the shown spelling
    let end = cursor + after.length;
    if (roman && word !== null && word !== shown.current) {
      onKey({ remove: shown.current.length, insert: word + after });
      end = cursor - shown.current.length + word.length + after.length;
    } else if (after) onKey({ insert: after });
    spaced.current = roman !== '' && after === ' ';
    expect.current = end;
    shown.current = '';
    setRoman('');
  }

  const letter = (k: string) => { spaced.current = false; show(roman + k); };
  const backspace = () => { spaced.current = false; roman ? show(roman.slice(0, -1)) : onKey({ backspace: true }); };
  const symbol = (k: string) => {
    // A full stop straight after a word goes before the space we added: "ꯅꯨꯄꯤ ꯫" becomes "ꯅꯨꯄꯤ꯫ ".
    if (k === '꯫' && !roman && spaced.current && cursor === expect.current) {
      spaced.current = false;
      expect.current = cursor + 1;
      onKey({ remove: 1, insert: '꯫ ' });
      return;
    }
    commit(null, k);
  };

  return (
    <View style={s.pad}>
      <View style={s.bar}>
        {roman ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} keyboardShouldPersistTaps="always"
            contentContainerStyle={s.barRow}>
            {options.map((m, i) => (
              <Pressable key={m} onPress={() => commit(m, ' ')} style={({ pressed }) => [s.cand, pressed && s.candPressed]}
                accessibilityLabel={`Use ${m}`}>
                <Text style={[s.candText, i === 0 && s.candFirst]}>{m}</Text>
              </Pressable>
            ))}
            <Pressable onPress={() => commit(roman, ' ')} style={({ pressed }) => [s.cand, pressed && s.candPressed]}
              accessibilityLabel={`Keep ${roman} in English letters`}>
              <Text style={s.candRoman}>{roman}</Text>
            </Pressable>
          </ScrollView>
        ) : (
          <Text style={s.hint} numberOfLines={1}>Type Manipuri in English letters: hai, thwaai, kanglei</Text>
        )}
      </View>

      {numbers ? (
        <View style={s.grid}>
          {NUMBERS.map(k => <Key key={k} label={k} mayek plain onPress={() => symbol(k)} />)}
        </View>
      ) : ROWS.map((row, r) => (
        <View key={r} style={s.row}>
          {row.map(k => <Key key={k} label={k} onPress={() => letter(k)} />)}
          {r === 2 && <Key label="⌫" onPress={backspace} wide a11y="Delete" />}
        </View>
      ))}

      <View style={[s.row, { marginTop: 4 }]}>
        <Util label="ꯀꯁꯂ" mayek flex={1.2} onPress={() => { commit(null); onSwitch(); }} a11y="Meitei Mayek letters" />
        <Util label={numbers ? 'abc' : '꯱꯲꯳'} mayek={!numbers} flex={1.1} onPress={() => setNumbers(n => !n)} />
        <Util label="space" flex={3} onPress={() => (roman ? commit(shown.current, ' ') : onKey({ insert: ' ' }))} />
        {numbers ? <Util label="⌫" flex={1} onPress={backspace} a11y="Delete" />
          : <Util label="꯫" mayek flex={0.9} onPress={() => symbol('꯫')} />}
        <Util label="Done" flex={1.3} dark onPress={() => { commit(null); onDone(); }} />
      </View>
    </View>
  );
}

function Key({ label, onPress, mayek, wide, plain, a11y }: {
  label: string; onPress: () => void; mayek?: boolean; wide?: boolean; plain?: boolean; a11y?: string;
}) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={a11y || label}
      style={({ pressed }) => [plain ? s.gridKey : s.key, wide && s.wide, pressed && s.keyPressed]}>
      <Text style={[s.keyText, mayek && { fontFamily: FONT, fontSize: 19 }]}>{label}</Text>
    </Pressable>
  );
}

function Util({ label, onPress, flex, mayek, dark, a11y }: {
  label: string; onPress: () => void; flex: number; mayek?: boolean; dark?: boolean; a11y?: string;
}) {
  return (
    <Pressable onPress={onPress} accessibilityLabel={a11y || label}
      style={({ pressed }) => [s.util, { flex }, dark && { backgroundColor: C.tint }, pressed && !dark && s.keyPressed]}>
      <Text style={[s.utilText, mayek && { fontFamily: FONT }, dark && { color: '#fff', fontFamily: F.semibold }]}>{label}</Text>
    </Pressable>
  );
}

const s = StyleSheet.create({
  pad: { backgroundColor: '#D3D6DD', paddingHorizontal: 3, paddingBottom: 8, borderTopWidth: 1, borderColor: C.separator },
  bar: { height: 48, justifyContent: 'center', borderBottomWidth: 1, borderColor: '#C3C7CF', marginBottom: 6 },
  barRow: { alignItems: 'center', paddingHorizontal: 4 },
  cand: { height: 40, paddingHorizontal: 14, justifyContent: 'center', borderRadius: 8 },
  candPressed: { backgroundColor: '#B9BEC7' },
  candText: { fontFamily: FONT, fontSize: 20, lineHeight: 30, color: '#3A3A3C' },
  candFirst: { color: C.label, fontWeight: '700' },
  candRoman: { fontFamily: F.regular, fontSize: 16, color: C.secondary },
  hint: { fontFamily: F.regular, fontSize: 13, color: C.secondary, textAlign: 'center', paddingHorizontal: 10 },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  row: { flexDirection: 'row', justifyContent: 'center', paddingHorizontal: 1, marginBottom: 6 },
  key: { flex: 1, maxWidth: 40, height: 44, marginHorizontal: 2.5, borderRadius: 7, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.12, shadowRadius: 0.5,
    shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  wide: { flex: 1.5, maxWidth: 62 },
  gridKey: { width: '11.1%', height: 44, borderRadius: 8, alignItems: 'center', justifyContent: 'center' },
  keyPressed: { backgroundColor: '#B9BEC7' },
  keyText: { fontFamily: F.regular, fontSize: 20, color: C.label },
  util: { height: 44, marginHorizontal: 2.5, borderRadius: 7, backgroundColor: '#ADB3BC', alignItems: 'center', justifyContent: 'center' },
  utilText: { fontFamily: F.regular, fontSize: 15, color: C.label },
});
