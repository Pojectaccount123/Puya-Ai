// Small pieces shared by the screens (the same as MeiteiLon's, with a name for who answers and an error line).

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Animated, Easing, Pressable, ScrollView, StyleSheet, Text, View, type ViewStyle } from 'react-native';
import { base, C, FONT } from './theme';

// The MeiteiLon mark: ꯃ in white on a red disc.
export function Mark({ size = 26 }: { size?: number }) {
  return (
    <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.red, alignItems: 'center', justifyContent: 'center' }}>
      <Text style={{ fontFamily: FONT, color: '#fff', fontSize: size * 0.56, lineHeight: size * 0.9 }}>ꯃ</Text>
    </View>
  );
}

export function Hello({ title, sub, mayek = false }: { title: string; sub: string; mayek?: boolean }) {
  return (
    <View style={s.hello}>
      <Text style={[s.helloTitle, mayek && { fontFamily: FONT, fontWeight: '400', lineHeight: 52 }]}>{title}</Text>
      <Text style={s.helloSub}>{sub}</Text>
    </View>
  );
}

export function Pill({ label, on, onPress, square, mayek, a11y }: {
  label: string; on?: boolean; onPress: () => void; square?: boolean; mayek?: boolean; a11y?: string;
}) {
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y || label} accessibilityState={{ selected: !!on }}
      style={({ pressed }) => [s.pill, square && s.pillSquare, on && s.pillOn, pressed && !on && { backgroundColor: C.soft }]}>
      <Text style={[s.pillText, mayek && { fontFamily: FONT, fontSize: 17 }, on && { color: C.red }]}>{label}</Text>
    </Pressable>
  );
}

export function SendButton({ busy, disabled, onPress }: { busy: boolean; disabled: boolean; onPress: () => void }) {
  return (
    <Pressable onPress={onPress} disabled={disabled && !busy} accessibilityLabel={busy ? 'Stop' : 'Send'}
      style={[s.send, disabled && !busy && { backgroundColor: '#E3DED5' }]}>
      {busy ? <View style={s.stopSquare} /> : <Text style={s.sendArrow}>↑</Text>}
    </Pressable>
  );
}

export type Suggestion = { q: string; en: string; onPress: () => void };
export function Suggestions({ items, style }: { items: Suggestion[]; style?: ViewStyle }) {
  return (
    <ScrollView horizontal showsHorizontalScrollIndicator={false} style={style} contentContainerStyle={{ paddingHorizontal: 12, gap: 8 }}
      keyboardShouldPersistTaps="handled">
      {items.map(it => (
        <Pressable key={it.q} onPress={it.onPress} style={({ pressed }) => [s.sug, pressed && { borderColor: '#CFC8BB' }]}>
          <Text style={s.sugQ} numberOfLines={1}>{it.q}</Text>
          <Text style={s.sugEn} numberOfLines={1}>{it.en}</Text>
        </Pressable>
      ))}
    </ScrollView>
  );
}

export function UserBubble({ text, via }: { text: string; via?: string }) {
  return (
    <View style={s.userRow}>
      <View style={s.bubble}>
        {!!via && <Text style={s.via}>{via}</Text>}
        <Text style={[base.text, { color: '#fff' }]} selectable>{text}</Text>
      </View>
    </View>
  );
}

function Thinking() {
  const v = useRef(new Animated.Value(0.35)).current;
  useEffect(() => {
    const a = Animated.loop(Animated.sequence([
      Animated.timing(v, { toValue: 1, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
      Animated.timing(v, { toValue: 0.35, duration: 700, easing: Easing.inOut(Easing.quad), useNativeDriver: true }),
    ]));
    a.start();
    return () => a.stop();
  }, [v]);
  return <Animated.Text style={[s.thinking, { opacity: v }]}>Thinking…</Animated.Text>;
}

// A reply: name, "Thinking…" until the first words, an optional worked solution, the answer, and an
// error line if the answer failed.
export function BotTurn({ text, final, work, workSeconds, typing, footer, who = 'MeiteiLon', error }: {
  text: string; final?: string | null; work?: string; workSeconds?: number; typing?: boolean; footer?: ReactNode;
  who?: string; error?: string;
}) {
  const [open, setOpen] = useState(false);
  const working = typing && !text && !final;
  return (
    <View style={{ marginBottom: 24 }}>
      <View style={s.who}><Mark size={24} /><Text style={s.whoText}>{who}</Text></View>
      {!!work && (
        <View style={{ marginBottom: 10 }}>
          <Pressable onPress={() => setOpen(o => !o)} hitSlop={8}>
            <Text style={s.workHead}>{working ? 'Working it out…' : `Worked solution · ${workSeconds || 1} s`}  {open || working ? '⌃' : '⌄'}</Text>
          </Pressable>
          {(open || working) && <Text style={s.workText} selectable>{work}</Text>}
        </View>
      )}
      {working && !work && <Thinking />}
      {!!text && (
        <Text style={base.text} selectable>
          {text.split(/(\*\*[^*]+\*\*)/).map((part, i) =>
            part.startsWith('**') && part.endsWith('**') && part.length > 4
              ? <Text key={i} style={{ fontWeight: '700' }}>{part.slice(2, -2)}</Text> : part)}
          {typing && !final ? <Text style={{ color: C.ink }}> ●</Text> : null}
        </Text>
      )}
      {!!final && (
        <View style={[s.final, base.shadow, !!text && { marginTop: 14 }]}>
          <Text style={s.finalLabel}>ANSWER</Text>
          <Text style={s.finalVal} selectable>{final}</Text>
        </View>
      )}
      {!!error && <Text style={[base.small, { color: C.red, marginTop: text ? 8 : 0 }]}>{error}</Text>}
      {!typing && footer}
    </View>
  );
}

// A microphone drawn with views (the app has no icon font).
export function MicGlyph({ color = '#fff' }: { color?: string }) {
  return (
    <View style={{ alignItems: 'center' }}>
      <View style={{ width: 13, height: 21, borderRadius: 7, backgroundColor: color }} />
      <View style={{ width: 23, height: 12, borderWidth: 2.4, borderTopWidth: 0, borderColor: color, borderBottomLeftRadius: 12,
        borderBottomRightRadius: 12, marginTop: -8 }} />
      <View style={{ width: 2.4, height: 5, backgroundColor: color }} />
    </View>
  );
}

// Four bars that move while MeiteiLon speaks.
export function Bars() {
  const vals = useRef([0, 1, 2, 3].map(() => new Animated.Value(0.3))).current;
  useEffect(() => {
    const loops = vals.map((v, i) => Animated.loop(Animated.sequence([
      Animated.delay(i * 120),
      Animated.timing(v, { toValue: 1, duration: 380, useNativeDriver: true }),
      Animated.timing(v, { toValue: 0.3, duration: 380, useNativeDriver: true }),
    ])));
    loops.forEach(l => l.start());
    return () => loops.forEach(l => l.stop());
  }, [vals]);
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, height: 30 }}>
      {vals.map((v, i) => <Animated.View key={i} style={{ width: 4, height: 28, borderRadius: 2, backgroundColor: '#fff', transform: [{ scaleY: v }] }} />)}
    </View>
  );
}

const s = StyleSheet.create({
  hello: { alignItems: 'center', paddingHorizontal: 24 },
  helloTitle: { fontSize: 32, fontWeight: '600', letterSpacing: -0.5, color: C.ink, textAlign: 'center' },
  helloSub: { marginTop: 6, fontSize: 15.5, color: C.muted, textAlign: 'center' },
  pill: { height: 34, paddingHorizontal: 12, borderRadius: 999, borderWidth: 1, borderColor: C.line, alignItems: 'center', justifyContent: 'center' },
  pillSquare: { width: 34, paddingHorizontal: 0 },
  pillOn: { backgroundColor: C.redSoft, borderColor: C.redLine },
  pillText: { fontSize: 13.5, fontWeight: '600', color: C.muted },
  send: { width: 36, height: 36, borderRadius: 18, backgroundColor: C.ink, alignItems: 'center', justifyContent: 'center' },
  sendArrow: { color: '#fff', fontSize: 19, fontWeight: '700', marginTop: -2 },
  stopSquare: { width: 11, height: 11, borderRadius: 2, backgroundColor: '#fff' },
  sug: { width: 230, backgroundColor: C.card, borderWidth: 1, borderColor: C.line, borderRadius: 16, paddingVertical: 10, paddingHorizontal: 14 },
  sugQ: { fontFamily: FONT, fontSize: 15, lineHeight: 22, color: C.ink },
  sugEn: { fontSize: 12.5, color: C.muted, marginTop: 1 },
  userRow: { flexDirection: 'row', justifyContent: 'flex-end', marginBottom: 24 },
  bubble: { maxWidth: '84%', backgroundColor: C.ink, paddingVertical: 10, paddingHorizontal: 17, borderRadius: 22, borderBottomRightRadius: 6 },
  via: { color: 'rgba(255,255,255,0.55)', fontSize: 12, marginBottom: 1 },
  who: { flexDirection: 'row', alignItems: 'center', gap: 9, marginBottom: 8 },
  whoText: { fontWeight: '600', fontSize: 14.5, color: C.ink },
  thinking: { fontSize: 15, fontWeight: '500', color: C.muted },
  workHead: { fontSize: 14, fontWeight: '500', color: C.muted },
  workText: { marginTop: 8, paddingLeft: 12, borderLeftWidth: 2, borderColor: C.line, fontFamily: FONT, fontSize: 14, lineHeight: 22, color: C.muted },
  final: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'baseline', gap: 12, backgroundColor: C.card, borderWidth: 1,
    borderColor: C.line, borderRadius: 14, paddingVertical: 10, paddingHorizontal: 18 },
  finalLabel: { fontSize: 11.5, fontWeight: '600', letterSpacing: 1, color: C.muted },
  finalVal: { fontFamily: FONT, fontSize: 24, lineHeight: 32, color: C.ink, fontWeight: '600' },
});
