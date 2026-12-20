// The one-time download of the speech models (1.4 GB), as a row in a grouped list, with its progress.

import { Text, View } from 'react-native';
import { gigabytes, packBytes } from '../models';
import { Bar, Row, Section } from './kit';
import { C, F } from './theme';

export type Progress = { loaded: number; total: number } | null;

export function Download({ progress, error, onStart, why }: { progress: Progress; error: string; onStart: () => void; why: string }) {
  const size = gigabytes(packBytes('voice'));
  return (
    <Section header="Speech" footer={
      <View style={{ marginHorizontal: 34, marginTop: 7, gap: 6 }}>
        {!!error && <Text style={{ fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: C.tint }}>{error}</Text>}
        <Text style={{ fontFamily: F.regular, fontSize: 13, lineHeight: 18, color: C.secondary }}>
          Use Wi-Fi. Speech runs on this phone, so it works without internet.
        </Text>
      </View>
    }>
      {progress ? (
        <View style={{ paddingHorizontal: 16, paddingVertical: 13, gap: 9 }}>
          <Text style={{ fontFamily: F.regular, fontSize: 16.5, color: C.label }}>Downloading Speech…</Text>
          <Bar value={progress.loaded / Math.max(1, progress.total)} />
          <Text style={{ fontFamily: F.regular, fontSize: 13.5, color: C.tertiary }}>
            {gigabytes(progress.loaded)} of {gigabytes(progress.total)} · keep the app open
          </Text>
        </View>
      ) : (
        <Row icon="download" title="Download Speech" sub={`${why} · ${size}, once`} onPress={onStart} chevron />
      )}
    </Section>
  );
}
