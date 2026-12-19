// The one-time download of the models a tab needs, with progress.

import { Pressable, StyleSheet, Text, View } from 'react-native';
import { gigabytes, packBytes, type Pack } from '../models';
import { base, C } from './theme';

export type Progress = { loaded: number; total: number } | null;

export function Setup({ packs, progress, error, onStart }: {
  packs: Pack[]; progress: Progress; error: string; onStart: () => void;
}) {
  const voice = packs.includes('voice');
  const size = packs.reduce((a, p) => a + packBytes(p), 0);
  const frac = progress ? progress.loaded / Math.max(1, progress.total) : 0;
  return (
    <View style={[base.card, s.card]}>
      <Text style={s.title}>{voice ? 'Download the voice assistant' : 'Download MeiteiLon-2B'}</Text>
      <Text style={[base.small, { marginTop: 6 }]}>
        {voice
          ? 'The speech recogniser, the language model and the voice all run on this phone.'
          : 'Chat and translation run on this phone.'}
        {' '}They are downloaded once; after that MeiteiLon works without internet.
      </Text>
      <Text style={[base.small, { marginTop: 6 }]}>{gigabytes(size)} · use Wi-Fi · phones with 6 GB of memory or more work best.</Text>
      {progress ? (
        <View style={{ marginTop: 14 }}>
          <View style={s.bar}><View style={[s.fill, { width: `${Math.round(frac * 100)}%` }]} /></View>
          <Text style={[base.small, { marginTop: 6 }]}>
            {Math.round(frac * 100)}% · {gigabytes(progress.loaded)} of {gigabytes(progress.total)} · keep the app open
          </Text>
        </View>
      ) : (
        <Pressable style={[base.button, { marginTop: 14 }]} onPress={onStart}>
          <Text style={base.buttonText}>Download {gigabytes(size)}</Text>
        </Pressable>
      )}
      {!!error && <Text style={[base.small, { color: C.red, marginTop: 8 }]}>{error}</Text>}
    </View>
  );
}

const s = StyleSheet.create({
  card: { margin: 16 },
  title: { fontSize: 18, fontWeight: '700', color: C.ink },
  bar: { height: 8, borderRadius: 4, backgroundColor: C.paper, overflow: 'hidden' },
  fill: { height: 8, backgroundColor: C.red },
});
