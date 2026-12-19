// The one-time download of the models a mode needs, with progress.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { gigabytes, packBytes, type Pack } from '../models';
import { Hello, Mark } from './parts';
import { base, C } from './theme';

export type Progress = { loaded: number; total: number } | null;

export function Setup({ packs, progress, error, onStart, voiceMode }: {
  packs: Pack[]; progress: Progress; error: string; onStart: () => void; voiceMode: boolean;
}) {
  const size = packs.reduce((a, p) => a + packBytes(p), 0);
  const frac = progress ? progress.loaded / Math.max(1, progress.total) : 0;
  return (
    <View style={s.wrap}>
      {voiceMode ? <Hello title="Talk to MeiteiLon" sub="Ask a question out loud in Manipuri. MeiteiLon answers out loud." />
        : <Hello title="ꯈꯨꯔꯨꯝꯖꯔꯤ" sub="Ask anything in Meitei Mayek." mayek />}
      <View style={[base.card, base.shadow, s.card]}>
        <View style={s.row}>
          <Mark size={36} />
          <View style={{ flex: 1 }}>
            <Text style={s.title}>{progress ? 'Downloading' : voiceMode ? 'Download the voice assistant' : 'Download MeiteiLon'}</Text>
            <Text style={s.note}>
              {progress ? `${gigabytes(progress.loaded)} of ${gigabytes(progress.total)} · keep the app open`
                : `${gigabytes(size)}, once. After that it works without internet.`}
            </Text>
          </View>
          {!progress && (
            <Pressable style={base.button} onPress={onStart}><Text style={base.buttonText}>Download</Text></Pressable>
          )}
        </View>
        {!!progress && <View style={s.bar}><View style={[s.fill, { width: `${Math.round(frac * 100)}%` }]} /></View>}
        {!progress && <Text style={s.tip}>Use Wi-Fi. Phones with 6 GB of memory or more work best.</Text>}
        {!!error && <Text style={[base.small, { color: C.red, marginTop: 8 }]}>{error}</Text>}
      </View>
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', paddingBottom: 40 },
  card: { marginHorizontal: 16, marginTop: 26, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 15, fontWeight: '600', color: C.ink },
  note: { fontSize: 13, color: C.muted, marginTop: 1 },
  tip: { fontSize: 12.5, color: C.faint, marginTop: 10 },
  bar: { height: 5, borderRadius: 3, backgroundColor: C.soft, overflow: 'hidden', marginTop: 12 },
  fill: { height: 5, borderRadius: 3, backgroundColor: C.red },
});
