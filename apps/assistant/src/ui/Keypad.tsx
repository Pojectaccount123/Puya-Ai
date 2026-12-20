// An on-screen Meitei Mayek keyboard, for phones without one (the same layout as the web app).
// "abc" switches to the Romanised keyboard (RomanPad).

import { useState } from 'react';
import { Pressable, StyleSheet, Text, View } from 'react-native';
import { C, F, FONT } from './theme';

const LETTERS = Array.from({ length: 45 }, (_, i) => String.fromCodePoint(0xabc0 + i)).filter(c => c !== '꯫').concat('꯭');
export const NUMBERS = Array.from('꯰꯱꯲꯳꯴꯵꯶꯷꯸꯹!?.,()-:');
const COMBINING = /[ꯣ-ꯪ꯬꯭]/u;

// remove: characters just before the cursor to replace with insert (the Romanised keyboard's word in progress).
export type Edit = { insert?: string; backspace?: boolean; remove?: number };

export function Keypad({ onKey, onDone, onSwitch }: { onKey: (e: Edit) => void; onDone: () => void; onSwitch?: () => void }) {
  const [numbers, setNumbers] = useState(false);
  const keys = numbers ? NUMBERS : LETTERS;
  return (
    <View style={s.pad}>
      <View style={s.grid}>
        {keys.map(k => (
          <Pressable key={k} style={({ pressed }) => [s.key, pressed && s.pressed]} onPress={() => onKey({ insert: k })}>
            <Text style={s.keyText}>{COMBINING.test(k) ? '◌' + k : k}</Text>
          </Pressable>
        ))}
      </View>
      <View style={s.row}>
        {!!onSwitch && (
          <Pressable style={[s.util, { flex: 1 }]} onPress={onSwitch} accessibilityLabel="Romanised keyboard">
            <Text style={[s.utilText, { fontFamily: F.regular }]}>abc</Text>
          </Pressable>
        )}
        <Pressable style={[s.util, { flex: 1.2 }]} onPress={() => setNumbers(n => !n)}>
          <Text style={s.utilText}>{numbers ? 'ꯀꯁꯂ' : '꯱꯲꯳'}</Text>
        </Pressable>
        <Pressable style={[s.util, { flex: 0.8 }]} onPress={() => onKey({ insert: '꯫' })}>
          <Text style={s.utilText}>꯫</Text>
        </Pressable>
        <Pressable style={[s.util, { flex: 3 }]} onPress={() => onKey({ insert: ' ' })}>
          <Text style={[s.utilText, { fontFamily: F.regular }]}>space</Text>
        </Pressable>
        <Pressable style={[s.util, { flex: 1 }]} onPress={() => onKey({ backspace: true })} accessibilityLabel="Delete">
          <Text style={s.utilText}>⌫</Text>
        </Pressable>
        <Pressable style={[s.util, s.done, { flex: 1.3 }]} onPress={onDone}>
          <Text style={[s.utilText, { color: '#fff', fontFamily: F.semibold }]}>Done</Text>
        </Pressable>
      </View>
    </View>
  );
}

// Applies a key to text at the cursor; returns the new text and cursor.
export function applyEdit(text: string, sel: { start: number; end: number }, e: Edit) {
  let { start, end } = sel;
  if (e.remove) start = Math.max(0, Math.min(start, end) - e.remove);
  if (e.backspace) {
    if (start === end) {
      if (start === 0) return { text, cursor: 0 };
      start -= 1;
    }
    return { text: text.slice(0, start) + text.slice(end), cursor: start };
  }
  const ins = e.insert ?? '';
  return { text: text.slice(0, start) + ins + text.slice(end), cursor: start + ins.length };
}

const s = StyleSheet.create({
  pad: { backgroundColor: '#D3D6DD', paddingHorizontal: 4, paddingTop: 6, paddingBottom: 8, borderTopWidth: 1, borderColor: C.separator },
  grid: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center' },
  key: { width: '10.1%', marginHorizontal: '0.5%', marginVertical: 3, height: 42, borderRadius: 6, backgroundColor: '#FFFFFF',
    alignItems: 'center', justifyContent: 'center', shadowColor: '#000', shadowOpacity: 0.15, shadowRadius: 0.5,
    shadowOffset: { width: 0, height: 1 }, elevation: 1 },
  pressed: { backgroundColor: '#B9BEC7' },
  keyText: { fontFamily: FONT, fontSize: 20, color: C.label },
  row: { flexDirection: 'row', marginTop: 4, paddingHorizontal: 2 },
  util: { height: 42, marginHorizontal: 2, borderRadius: 6, backgroundColor: '#ADB3BC', alignItems: 'center', justifyContent: 'center' },
  utilText: { fontFamily: FONT, fontSize: 15, color: C.label },
  done: { backgroundColor: C.tint },
});
