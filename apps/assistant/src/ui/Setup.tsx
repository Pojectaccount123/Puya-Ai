// The one-time download of the speech models (1.4 GB), with progress: a card in the conversation, and a
// full screen for the speech tools, which need nothing else.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { gigabytes, packBytes } from '../models';
import { Hello, Mark } from './parts';
import { base, C } from './theme';

export type Progress = { loaded: number; total: number } | null;

export function DownloadCard({ progress, error, onStart, why }: { progress: Progress; error: string; onStart: () => void; why: string }) {
  const frac = progress ? progress.loaded / Math.max(1, progress.total) : 0;
  return (
    <View style={[base.card, base.shadow, s.card]}>
      <View style={s.row}>
        <Mark size={34} />
        <View style={{ flex: 1 }}>
          <Text style={s.title}>{progress ? 'Downloading speech' : 'Talk and listen'}</Text>
          <Text style={s.note}>
            {progress ? `${gigabytes(progress.loaded)} of ${gigabytes(progress.total)} · keep the app open`
              : `${why} Download speech, ${gigabytes(packBytes('voice'))} once.`}
          </Text>
        </View>
        {!progress && <Pressable style={base.button} onPress={onStart}><Text style={base.buttonText}>Download</Text></Pressable>}
      </View>
      {!!progress && <View style={s.bar}><View style={[s.fill, { width: `${Math.round(frac * 100)}%` }]} /></View>}
      {!progress && <Text style={s.tip}>Use Wi-Fi. It runs on this phone, so it also works without internet.</Text>}
      {!!error && <Text style={[base.small, { color: C.red, marginTop: 8 }]}>{error}</Text>}
    </View>
  );
}

export function Setup({ tool, progress, error, onStart }: { tool: 'stt' | 'tts'; progress: Progress; error: string; onStart: () => void }) {
  return (
    <View style={s.wrap}>
      {tool === 'stt'
        ? <Hello title="Speech to text" sub="Speak Manipuri and get it written in Meitei Mayek. Works without internet." />
        : <Hello title="Read aloud" sub="Type Meitei Mayek and hear it in a Manipuri voice. Works without internet." />}
      <DownloadCard progress={progress} error={error} onStart={onStart} why="Runs on this phone." />
    </View>
  );
}

const s = StyleSheet.create({
  wrap: { flex: 1, justifyContent: 'center', paddingBottom: 40 },
  card: { marginHorizontal: 12, marginTop: 22, padding: 14 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 12 },
  title: { fontSize: 15, fontWeight: '600', color: C.ink },
  note: { fontSize: 13, color: C.muted, marginTop: 1 },
  tip: { fontSize: 12.5, color: C.faint, marginTop: 10 },
  bar: { height: 5, borderRadius: 3, backgroundColor: C.soft, overflow: 'hidden', marginTop: 12 },
  fill: { height: 5, borderRadius: 3, backgroundColor: C.red },
});
