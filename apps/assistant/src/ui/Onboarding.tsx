// First run: what happens to your voice and questions, then the free Gemini key, step by step.
// The key steps are also opened from Settings to change the key.

import * as Clipboard from 'expo-clipboard';
import * as Haptics from 'expo-haptics';
import { useState } from 'react';
import { Linking, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import { checkKey } from '../gemini';
import { looksLikeKey, saveKey, tidyKey } from '../key';
import { Icon, type IconName } from './icons';
import { Button, FadeIn, LargeTitle, NavBar, NavText, Section } from './kit';
import { C, F } from './theme';

export const PRIVACY_URL = 'https://chingkheinganba-meiteilon-ai.static.hf.space/assistant-privacy.html';
const KEY_PAGE = 'https://aistudio.google.com/apikey';

const POINTS: [IconName, string, string][] = [
  ['mic', 'Your voice stays on this phone', 'It is turned into text here, on the phone. Recordings are never sent anywhere.'],
  ['send', 'Your questions go to Google', 'Gemini, Google’s AI, writes the answers. With a free key, Google may read and keep '
    + 'what you ask to improve its AI, so please don’t share anything private.'],
  ['error', 'Gemini makes mistakes', 'Check anything important, like medicine or money, with someone you trust.'],
  ['person', 'For adults', 'You need to be 18 or older to use Gemini.'],
];

export function Welcome({ onAgree }: { onAgree: () => void }) {
  return (
    <View style={s.white}>
      <ScrollView contentContainerStyle={s.welcome}>
        <Text style={s.welcomeTitle} accessibilityRole="header">Before You Start</Text>
        {POINTS.map(([icon, head, text], i) => (
          <FadeIn key={head} delay={80 + i * 70} style={s.point}>
            <View style={{ marginTop: 1 }}><Icon name={icon} size={30} color={C.tint} /></View>
            <View style={{ flex: 1 }}>
              <Text style={s.pointHead}>{head}</Text>
              <Text style={s.pointText}>{text}</Text>
            </View>
          </FadeIn>
        ))}
      </ScrollView>
      <View style={s.bottom}>
        <NavText title="Privacy Policy" onPress={() => Linking.openURL(PRIVACY_URL)} />
        <Button title="I Understand" onPress={onAgree} style={{ alignSelf: 'stretch', marginTop: 14 }} />
      </View>
    </View>
  );
}

const STEPS: (string | [string, string, string])[] = [
  ['Tap ', 'Get a Free Key', '. Google’s website opens.'],
  'Sign in with your Google account, the one you use for Gmail or YouTube.',
  ['If Google asks, tick the box and tap ', 'Accept', '. You don’t need a payment card.'],
  ['Your key appears. Tap the ', 'copy', ' button next to it.'],
  ['Come back here and tap ', 'Paste My Key', '.'],
];

export function KeySetup({ onDone, onBack, backLabel = 'Back', onSkip }: {
  onDone: () => void; onBack?: () => void; backLabel?: string; onSkip?: () => void;
}) {
  const [checking, setChecking] = useState(false);
  const [error, setError] = useState('');
  const [typed, setTyped] = useState('');
  const [typing, setTyping] = useState(false);
  const [done, setDone] = useState(false);

  async function use(key: string, copied: boolean) {
    setChecking(true); setError('');
    const problem = await checkKey(key);
    if (problem) { setError(problem); setChecking(false); return; }
    try {
      await saveKey(key);
    } catch {
      setError('The key could not be saved on this phone. Please try again.'); setChecking(false); return;
    }
    if (copied) {                         // the key no longer needs to sit in the clipboard, where other apps can read it
      const still = await Clipboard.getStringAsync().catch(() => '');
      if (tidyKey(still) === key) Clipboard.setStringAsync('').catch(() => {});
    }
    Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success).catch(() => {});
    setChecking(false); setTyped(''); setDone(true);
  }

  async function paste() {
    const key = tidyKey(await Clipboard.getStringAsync().catch(() => ''));
    if (!key) {
      setError('Nothing is copied yet. In Google’s page, tap the copy button next to your key, then come back.');
      return;
    }
    if (!looksLikeKey(key)) {
      setError('What you copied doesn’t look like a key. Copy the key itself, then tap Paste My Key again.');
      return;
    }
    await use(key, true);
  }

  if (done) {
    return (
      <View style={[s.white, { justifyContent: 'center', padding: 32 }]}>
        <FadeIn style={{ alignItems: 'center' }}>
          <Icon name="check" size={64} color={C.tint} />
          <Text style={[s.welcomeTitle, { marginTop: 18, marginBottom: 10 }]}>You’re All Set</Text>
          <Text style={[s.pointText, { textAlign: 'center', fontSize: 16 }]}>Your key works. Ask anything in Manipuri.</Text>
        </FadeIn>
        <Button title="Start" onPress={onDone} style={{ marginTop: 36 }} />
      </View>
    );
  }

  return (
    <View style={s.grey}>
      <NavBar left={onBack ? <NavText title={backLabel} onPress={onBack} /> : undefined}
        right={onSkip ? <NavText title="Not Now" onPress={onSkip} /> : undefined} />
      <ScrollView contentContainerStyle={{ paddingBottom: 28 }} keyboardShouldPersistTaps="handled">
        <LargeTitle title="Connect to Gemini" sub="Answers come from Gemini, Google’s AI. To use it free, you need a key from Google. It takes about two minutes, and you only do it once." />
        <Section header="How to get it">
          {STEPS.map((step, i) => (
            <View key={i} style={s.step}>
              <Text style={s.stepNum}>{i + 1}</Text>
              <Text style={s.stepText}>
                {typeof step === 'string' ? step : <>{step[0]}<Text style={{ fontFamily: F.semibold }}>{step[1]}</Text>{step[2]}</>}
              </Text>
            </View>
          ))}
        </Section>
        <View style={{ paddingHorizontal: 16, gap: 10 }}>
          <Button kind="plain" title="Get a Free Key" icon="open" onPress={() => Linking.openURL(KEY_PAGE)} />
          <Button title={checking ? 'Checking Your Key…' : 'Paste My Key'} icon="paste" busy={checking} onPress={paste} />
          {!!error && <Text style={s.error} accessibilityLiveRegion="polite">{error}</Text>}
          <Text style={s.note}>Your key is saved only on this phone.</Text>
        </View>
        {typing ? (
          <Section header="Or type it" style={{ marginTop: 22 }}>
            <View style={s.typeRow}>
              <TextInput style={s.input} value={typed} onChangeText={setTyped} placeholder="Your key" placeholderTextColor={C.faint}
                autoCapitalize="none" autoCorrect={false} autoComplete="off" importantForAutofill="no" spellCheck={false}
                keyboardType="visible-password" maxLength={256} onSubmitEditing={() => looksLikeKey(tidyKey(typed)) && use(tidyKey(typed), false)} />
              <NavText title="Save" bold disabled={checking || !looksLikeKey(tidyKey(typed))} onPress={() => use(tidyKey(typed), false)} />
            </View>
          </Section>
        ) : (
          <View style={{ alignItems: 'center', marginTop: 18 }}>
            <NavText title="Type the key instead" onPress={() => setTyping(true)} />
          </View>
        )}
      </ScrollView>
    </View>
  );
}

const s = StyleSheet.create({
  white: { flex: 1, backgroundColor: C.bg },
  grey: { flex: 1, backgroundColor: C.grouped },
  welcome: { paddingHorizontal: 32, paddingTop: 40, paddingBottom: 20 },
  welcomeTitle: { fontFamily: F.bold, fontSize: 31, lineHeight: 38, letterSpacing: -0.6, color: C.label, textAlign: 'center', marginBottom: 30 },
  point: { flexDirection: 'row', gap: 16, marginBottom: 24 },
  pointHead: { fontFamily: F.semibold, fontSize: 16, lineHeight: 21, color: C.label, marginBottom: 2 },
  pointText: { fontFamily: F.regular, fontSize: 15, lineHeight: 21, color: C.secondary },
  bottom: { alignItems: 'center', paddingHorizontal: 32, paddingTop: 8, paddingBottom: 28 },
  step: { flexDirection: 'row', gap: 12, paddingVertical: 12, paddingHorizontal: 16 },
  stepNum: { width: 16, fontFamily: F.semibold, fontSize: 15.5, lineHeight: 22, color: C.tertiary },
  stepText: { flex: 1, fontFamily: F.regular, fontSize: 15.5, lineHeight: 22, color: C.label },
  error: { fontFamily: F.regular, fontSize: 14.5, lineHeight: 20, color: C.tint, textAlign: 'center', marginTop: 4 },
  note: { fontFamily: F.regular, fontSize: 13, color: C.secondary, textAlign: 'center' },
  typeRow: { flexDirection: 'row', alignItems: 'center', paddingLeft: 16, paddingRight: 14, gap: 8 },
  input: { flex: 1, height: 48, fontFamily: F.regular, fontSize: 16, color: C.label },
});
