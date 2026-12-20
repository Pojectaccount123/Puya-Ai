// Settings: the Gemini key, how answers are read, the speech models on this phone, and about.

import { useLayoutEffect, useState } from 'react';
import { Alert, Linking, ScrollView, Switch, Text, View } from 'react-native';
import { maskKey, removeKey, useKey } from '../key';
import { gigabytes, packBytes } from '../models';
import { lastExit } from '../native';
import { setPrefs, usePrefs } from '../prefs';
import { LargeTitle, NavBar, NavText, Row, Section, Segmented, Sheet } from './kit';
import { KeySetup, PRIVACY_URL } from './Onboarding';
import { C, F } from './theme';

const VERSION: string = require('../../app.json').expo.version;
const CODE = 'https://github.com/chingkheinganba231005/Meitei-Mayek-LLM';

export function Settings({ open, onClose, haveSpeech, downloading, onDownload, onRemove, startOnKey }: {
  open: boolean; onClose: () => void; haveSpeech: boolean; downloading: boolean; onDownload: () => void; onRemove: () => void;
  startOnKey?: boolean;
}) {
  const prefs = usePrefs();
  const key = useKey();
  const [page, setPage] = useState<'main' | 'key'>('main');
  useLayoutEffect(() => { if (open) setPage(startOnKey ? 'key' : 'main'); }, [open, startOnKey]);
  const exitLine = open ? lastExit(false) : '';

  function askRemoveKey() {
    Alert.alert('Remove your Gemini key?', 'MeiteiLon Assistant can’t answer questions until you add a key again.', [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: () => { removeKey().catch(() => {}); } },
    ]);
  }

  function askRemoveSpeech() {
    Alert.alert('Remove speech from this phone?', `This frees ${gigabytes(packBytes('voice'))}. You can download it again later.`, [
      { text: 'Cancel', style: 'cancel' },
      { text: 'Remove', style: 'destructive', onPress: onRemove },
    ]);
  }

  return (
    <Sheet open={open} onClose={() => (page === 'key' && !startOnKey ? setPage('main') : onClose())}>
      {page === 'key' ? (
        <KeySetup onDone={startOnKey ? onClose : () => setPage('main')}
          onBack={startOnKey ? onClose : () => setPage('main')} backLabel={startOnKey ? 'Cancel' : 'Settings'} />
      ) : (
        <>
          <NavBar right={<NavText title="Done" bold onPress={onClose} />} />
          <ScrollView contentContainerStyle={{ paddingBottom: 40 }}>
            <LargeTitle title="Settings" />
            <Section header="Gemini" footer="Answers come from Gemini, Google’s AI. Your key is saved only on this phone.">
              {key ? <Row icon="key" title="Your key" value={maskKey(key)} /> : null}
              <Row title={key ? 'Change Key' : 'Connect to Gemini'} icon={key ? undefined : 'key'} onPress={() => setPage('key')} chevron />
              {key ? <Row title="Remove Key" danger onPress={askRemoveKey} /> : null}
            </Section>

            <Section header="Answers">
              <Row title="Read answers aloud" right={
                <Switch value={prefs.aloud} onValueChange={on => setPrefs({ aloud: on })} trackColor={{ false: C.field, true: C.tint }}
                  thumbColor="#FFFFFF" accessibilityLabel="Read answers aloud" />
              } />
              <Row title="Voice" right={
                <View style={{ width: 170 }}>
                  <Segmented options={[['F', 'Female'], ['M', 'Male']]} value={prefs.voice} onChange={v => setPrefs({ voice: v })} />
                </View>
              } />
            </Section>

            <Section header="Speech on this phone" footer="Speech recognition and the voice run on this phone, so they work without internet. Recordings are never sent anywhere.">
              {haveSpeech
                ? <Row title="Remove Speech" sub={gigabytes(packBytes('voice'))} danger onPress={askRemoveSpeech} />
                : <Row icon="download" title={downloading ? 'Downloading…' : 'Download Speech'} sub={gigabytes(packBytes('voice'))}
                    onPress={downloading ? undefined : onDownload} chevron={!downloading} />}
            </Section>

            <Section header="About" footer={exitLine ? (
              <Text style={{ fontFamily: F.regular, fontSize: 12, lineHeight: 17, color: C.tertiary, marginHorizontal: 34, marginTop: 7 }}
                selectable>{exitLine}</Text>
            ) : undefined}>
              <Row title="Privacy Policy" onPress={() => Linking.openURL(PRIVACY_URL)} chevron />
              <Row title="Source Code" onPress={() => Linking.openURL(CODE)} chevron />
              <Row title="Version" value={VERSION} />
            </Section>
          </ScrollView>
        </>
      )}
    </Sheet>
  );
}
