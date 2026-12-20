// Text to speech on its own: type Meitei Mayek and hear it. Only MeiteiLon TTS runs here, on the phone;
// the recogniser is freed to make room, the voice when you leave.

import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { useEffect, useRef, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Cancelled } from '../mouth';
import { ears, mouth, play, stopPlaying } from '../native';
import { setPrefs, usePrefs } from '../prefs';
import { sentences, speechPieces } from '../text';
import { Download, type Progress } from '../ui/Download';
import { Icon } from '../ui/icons';
import { Button, LargeTitle, NavBar, NavIcon, Section, Segmented } from '../ui/kit';
import { C, F, FONT } from '../ui/theme';
import { useTyping } from '../ui/Typing';

export function ReadAloud({ active, haveSpeech, progress, dlError, onDownload, onSettings, onPad }: {
  active: boolean; haveSpeech: boolean; progress: Progress; dlError: string; onDownload: () => void; onSettings: () => void;
  onPad: (open: boolean) => void;
}) {
  const prefs = usePrefs();
  const typing = useTyping(onPad);
  const [phase, setPhase] = useState<'idle' | 'working' | 'speaking'>('idle');
  const [error, setError] = useState('');
  const run = useRef(0);                              // bumped to cancel what is being read
  const top = useSafeAreaInsets().top;

  useEffect(() => { if (!active) { typing.close(); stop(); } }, [active]);
  useEffect(() => {
    return () => { run.current++; mouth.cancel(); stopPlaying(); mouth.unload().catch(() => {}); };
  }, []);

  function stop() {
    run.current++;
    mouth.cancel();
    stopPlaying();
    setPhase('idle');
    deactivateKeepAwake('tts').catch(() => {});
  }

  async function speak() {
    const t = typing.text.trim();
    if (!t) return;
    if (phase !== 'idle') { stop(); return; }
    const mine = ++run.current;
    setPhase('working'); setError('');
    typing.close();
    activateKeepAwakeAsync('tts').catch(() => {});
    try {
      await ears.unload();                          // one speech model at a time
      if (mine !== run.current) return;
      const plays: Promise<void>[] = [];
      for (const piece of sentences(t).flatMap(x => speechPieces(x))) {
        const wav = await mouth.speak(piece, prefs.voice);  // the next piece is made while this one plays
        if (mine !== run.current) return;
        setPhase('speaking');
        plays.push(play(wav));
      }
      await Promise.all(plays);
    } catch (e: any) {
      if (mine === run.current && !(e instanceof Cancelled)) setError('Something went wrong. Please try again.');
    } finally {
      if (mine === run.current) { setPhase('idle'); deactivateKeepAwake('tts').catch(() => {}); }
    }
  }

  const busy = phase !== 'idle';
  return (
    <View style={{ flex: 1, paddingTop: top, backgroundColor: C.grouped }}>
      <NavBar right={<NavIcon name="settings" label="Settings" onPress={onSettings} />} />
      <ScrollView style={{ flex: 1 }} contentContainerStyle={{ paddingBottom: 24 }} keyboardShouldPersistTaps="handled">
        <LargeTitle title="Read Aloud" sub="Type Meitei Mayek and hear it in a Manipuri voice. Works without internet." />
        {!haveSpeech ? (
          <Download progress={progress} error={dlError} onStart={onDownload} why="Hear Meitei Mayek read out" />
        ) : (
          <>
            <Section>
              <View>
                <TextInput {...typing.field} style={s.box} multiline maxLength={5000} placeholder="Type Meitei Mayek here"
                  placeholderTextColor={C.faint} accessibilityLabel="Text to read" />
                <View style={s.tools}>
                  {typing.toggle}
                  <View style={{ flex: 1 }} />
                  {!!typing.text && (
                    <Pressable onPress={() => { stop(); typing.setText(''); }} hitSlop={8} style={s.clear}
                      accessibilityRole="button" accessibilityLabel="Clear">
                      <Icon name="close" size={20} color={C.tertiary} />
                    </Pressable>
                  )}
                </View>
              </View>
            </Section>
            <Section header="Voice">
              <View style={{ padding: 12 }}>
                <Segmented options={[['F', 'Female'], ['M', 'Male']]} value={prefs.voice} onChange={v => setPrefs({ voice: v })} />
              </View>
            </Section>
            <View style={{ paddingHorizontal: 16 }}>
              <Button title={phase === 'working' ? 'Getting Ready…' : busy ? 'Stop' : 'Read Aloud'} icon={busy ? 'stop' : 'speaker'}
                onPress={speak} disabled={!typing.text.trim() && !busy} />
            </View>
            {!!error && <Text style={s.error}>{error}</Text>}
          </>
        )}
      </ScrollView>
      {typing.keypad}
    </View>
  );
}

const s = StyleSheet.create({
  box: { minHeight: 140, maxHeight: 280, paddingHorizontal: 16, paddingTop: 12, paddingBottom: 6, fontFamily: FONT, fontSize: 19,
    lineHeight: 30, color: C.label, textAlignVertical: 'top' },
  tools: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 8, paddingBottom: 6 },
  clear: { width: 36, height: 36, alignItems: 'center', justifyContent: 'center' },
  error: { fontFamily: F.regular, fontSize: 14, lineHeight: 20, color: C.tint, textAlign: 'center', marginHorizontal: 28, marginTop: 12 },
});
