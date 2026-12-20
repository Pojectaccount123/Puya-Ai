// A text box for Manipuri. Tapping it opens the app's Meitei Mayek keyboard (with the Romanised one a tap
// away); the button beside the box switches to the phone's own keyboard and back, and the choice is kept.

import { useEffect, useRef, useState, type ComponentRef } from 'react';
import { BackHandler, Keyboard as System, Pressable, StyleSheet, Text, TextInput } from 'react-native';
import { setPrefs, usePrefs } from '../prefs';
import { Icon } from './icons';
import { Keyboard } from './Keyboard';
import { applyEdit } from './Keypad';
import { C, FONT } from './theme';

export function useTyping(onPad?: (open: boolean) => void) {
  const { phoneKeyboard } = usePrefs();
  const [text, setTextState] = useState('');
  const [sel, setSel] = useState({ start: 0, end: 0 });
  const [pad, setPadState] = useState(false);
  const input = useRef<ComponentRef<typeof TextInput>>(null);
  const padRef = useRef(false);

  const setPad = (open: boolean) => {
    if (padRef.current === open) return;
    padRef.current = open;
    setPadState(open);
    onPad?.(open);
  };
  const close = () => { setPad(false); input.current?.blur(); };
  const setText = (t: string) => { setTextState(t); setSel({ start: t.length, end: t.length }); };

  useEffect(() => {
    if (!pad) return;
    const sub = BackHandler.addEventListener('hardwareBackPress', () => { close(); return true; });
    return () => sub.remove();
  }, [pad]);
  useEffect(() => () => { if (padRef.current) onPad?.(false); }, []);

  function switchKeyboard() {
    const toPhone = !phoneKeyboard;
    setPrefs({ phoneKeyboard: toPhone });
    if (toPhone) {
      setPad(false);
      input.current?.blur();
      setTimeout(() => input.current?.focus(), 80);        // focus again, now with the phone's keyboard
    } else {
      System.dismiss();
      setPad(true);
      setTimeout(() => input.current?.focus(), 80);        // the cursor shows where the keys type
    }
  }

  const field = {
    ref: input,
    value: text,
    onChangeText: setTextState,
    showSoftInputOnFocus: phoneKeyboard,
    selection: pad ? sel : undefined,
    onSelectionChange: (e: { nativeEvent: { selection: { start: number; end: number } } }) => setSel(e.nativeEvent.selection),
    onFocus: () => { if (!phoneKeyboard) setPad(true); },
  };

  const keypad = pad ? (
    <Keyboard cursor={sel.start} onDone={close} onKey={e => {
      const r = applyEdit(text, sel, e);
      setTextState(r.text);
      setSel({ start: r.cursor, end: r.cursor });
    }} />
  ) : null;

  const toggle = (
    <Pressable onPress={switchKeyboard} hitSlop={8} style={({ pressed }) => [s.toggle, pressed && { opacity: 0.4 }]}
      accessibilityRole="button" accessibilityLabel={phoneKeyboard ? 'Use the Meitei Mayek keyboard' : 'Use the phone’s keyboard'}>
      {phoneKeyboard ? <Text style={s.mayek}>ꯀ</Text> : <Icon name="keyboard" size={24} color={C.tertiary} />}
    </Pressable>
  );

  return { text, setText, field, keypad, toggle, close };
}

const s = StyleSheet.create({
  toggle: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  mayek: { fontFamily: FONT, fontSize: 21, lineHeight: 30, color: C.tertiary },
});
